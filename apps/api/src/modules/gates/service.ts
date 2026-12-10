import { randomUUID } from "node:crypto";
import QRCode from "qrcode";
import type { Db, Prisma, SeatCategory } from "@stadia/database";
import { chooseGate, routeTo, shortestRoutes, type CandidateGate, type Graph, type Route } from "@stadia/gate-engine";
import { ApiError } from "../../lib/errors";
import { audit } from "../../lib/audit";
import { deriveToken, tokenHash } from "../tickets/tokens";

type Tx = Prisma.TransactionClient;

/* ---------- access graph (loaded from the DB, cached per layout) ---------- */
const graphCache = new Map<string, { g: Graph; gateNode: Map<string, string>; blockNode: Map<string, string> }>();
export const invalidateGraph = (layoutId?: string) => (layoutId ? graphCache.delete(layoutId) : graphCache.clear());

async function loadGraph(db: Db | Tx, layoutId: string) {
  const hit = graphCache.get(layoutId);
  if (hit) return hit;
  const nodes = await db.accessNode.findMany({ where: { layoutId } });
  const ids = nodes.map((n) => n.id);
  const edges = await db.accessEdge.findMany({ where: { fromId: { in: ids } } });
  const code = new Map(nodes.map((n) => [n.id, n.code]));
  const g: Graph = {
    nodes: nodes.map((n) => ({ code: n.code, kind: n.kind, label: n.label, x: n.x, z: n.z, level: n.level })),
    edges: edges.map((e) => ({ from: code.get(e.fromId)!, to: code.get(e.toId)!, distanceM: e.distanceM, stepFree: e.stepFree })),
  };
  const v = { g, gateNode: new Map(nodes.filter((n) => n.gateId).map((n) => [n.gateId!, n.code])), blockNode: new Map(nodes.filter((n) => n.blockId).map((n) => [n.blockId!, n.code])) };
  graphCache.set(layoutId, v);
  return v;
}

/** Entry window for a seat category: category override, else the event default. */
export function entryWindow(e: { gatesOpenAt: Date; lastEntryAt: Date; entryWindows: { category: SeatCategory; opensAt: Date; closesAt: Date }[] }, category: SeatCategory) {
  const w = e.entryWindows.find((x) => x.category === category);
  return { opensAt: w?.opensAt ?? e.gatesOpenAt, closesAt: w?.closesAt ?? e.lastEntryAt };
}

/** Computes the nearest suitable gate for one ticket (pure w.r.t. DB writes). */
async function bestGateFor(db: Db | Tx, ticketId: string, opts: { excludeGateId?: string; forceGateId?: string } = {}) {
  const t = await db.ticket.findUnique({
    where: { id: ticketId },
    include: {
      event: { include: { entryWindows: true } },
      bookingSeat: { include: { eventSeat: { include: { seat: { include: { block: true } } } } } },
    },
  });
  if (!t) throw new ApiError("NOT_FOUND", "Ticket not found");
  const seat = t.bookingSeat.eventSeat.seat, layoutId = seat.layoutId;
  const gates = await db.gate.findMany({ where: { stadiumId: t.event.stadiumId }, include: { sections: true } });
  const { g, gateNode, blockNode } = await loadGraph(db, layoutId);
  const target = blockNode.get(seat.blockId);
  if (!target) throw new ApiError("CONFLICT", "No access route data for this block");
  const cands: (CandidateGate & { gateName: string; lat: number; lng: number })[] = gates.map((gt) => {
    const src = gateNode.get(gt.id);
    const serves = gt.sections.some((s) => s.blockId === seat.blockId || s.standId === seat.block.standId);
    return {
      id: gt.id, code: gt.code, gateName: gt.name, lat: gt.latitude, lng: gt.longitude,
      status: opts.forceGateId ? (gt.id === opts.forceGateId ? "OPEN" : "DISABLED") : gt.id === opts.excludeGateId ? "DISABLED" : gt.status,
      servesSeat: opts.forceGateId ? gt.id === opts.forceGateId : serves,
      route: src ? routeTo(g, shortestRoutes(g, src), target) : null,
      stepFreeRoute: src && gt.stepFree ? routeTo(g, shortestRoutes(g, src, true), target) : null,
    };
  });
  const pick = chooseGate(cands, seat.accessible);
  return { ticket: t, seat, pick: pick ? { ...pick, gate: cands.find((c) => c.id === pick.gate.id)! } : null };
}

async function issueGateCredential(tx: Tx, p: { ticketId: string; assignmentId: string; eventId: string; gateId: string; opensAt: Date; closesAt: Date; expiresAt: Date }, qrSecret: string) {
  const id = randomUUID();
  return tx.gateCredential.create({ data: { id, ticketId: p.ticketId, assignmentId: p.assignmentId, eventId: p.eventId, gateId: p.gateId, tokenHash: tokenHash(deriveToken(qrSecret, "gate", id)), entryOpensAt: p.opensAt, entryClosesAt: p.closesAt, expiresAt: p.expiresAt } });
}

const routeJson = (r: Route) => ({ path: r.path, stepFree: r.stepFree });

/**
 * Assigns the nearest suitable gate to every ticket of a confirmed booking and issues each ticket's
 * separate gate-entry credential. Runs inside the confirmation transaction; idempotent.
 */
export async function assignGatesForBooking(tx: Tx, bookingId: string, qrSecret: string) {
  const tickets = await tx.ticket.findMany({ where: { bookingId, status: "ISSUED" }, select: { id: true, assignments: { where: { active: true }, select: { id: true } } } });
  for (const t of tickets) {
    if (t.assignments.length) continue;
    const { ticket, seat, pick } = await bestGateFor(tx, t.id);
    if (!pick) { await tx.outboxEvent.create({ data: { topic: "gate.unassigned", aggregateId: t.id, payload: { ticketId: t.id } } }); continue; }
    const a = await tx.gateAssignment.create({ data: { ticketId: t.id, eventId: ticket.eventId, gateId: pick.gate.id, distanceM: pick.route.distanceM, walkSeconds: pick.route.walkSeconds, route: routeJson(pick.route), reason: "AUTO_NEAREST" } });
    const w = entryWindow(ticket.event, seat.category);
    await issueGateCredential(tx, { ticketId: t.id, assignmentId: a.id, eventId: ticket.eventId, gateId: pick.gate.id, opensAt: w.opensAt, closesAt: w.closesAt, expiresAt: ticket.event.gatesCloseAt }, qrSecret);
  }
}

/**
 * Admin reassignment (GATE_MANAGER): deactivates the current assignment, REVOKES the old gate QR,
 * issues a new one for the new gate, notifies the customer and writes an audit record — atomically.
 */
export async function reassignGate(db: Db, actor: { id: string }, ticketId: string, gateId: string, reason: string, qrSecret: string, ip?: string) {
  return db.$transaction(async (tx) => {
    const cur = await tx.gateAssignment.findFirst({ where: { ticketId, active: true } });
    const t = await tx.ticket.findUnique({ where: { id: ticketId }, select: { status: true, booking: { select: { userId: true } } } });
    if (!t) throw new ApiError("NOT_FOUND", "Ticket not found");
    if (t.status !== "ISSUED") throw new ApiError("CONFLICT", "Only issued tickets can be reassigned");
    if (cur?.gateId === gateId) throw new ApiError("CONFLICT", "The ticket is already assigned to that gate");
    const { ticket, seat, pick } = await bestGateFor(tx, ticketId, { forceGateId: gateId });
    if (!pick) throw new ApiError("CONFLICT", seat.accessible ? "That gate has no step-free route to this seat" : "That gate can't reach this seat");
    if (cur) await tx.gateAssignment.update({ where: { id: cur.id }, data: { active: false } });
    await tx.gateCredential.updateMany({ where: { ticketId, status: "ACTIVE" }, data: { status: "REVOKED", revokedAt: new Date(), revokeReason: `Gate reassigned: ${reason}` } });
    const a = await tx.gateAssignment.create({ data: { ticketId, eventId: ticket.eventId, gateId, distanceM: pick.route.distanceM, walkSeconds: pick.route.walkSeconds, route: routeJson(pick.route), reason: "ADMIN_REASSIGN", assignedById: actor.id } });
    const w = entryWindow(ticket.event, seat.category);
    await issueGateCredential(tx, { ticketId, assignmentId: a.id, eventId: ticket.eventId, gateId, opensAt: w.opensAt, closesAt: w.closesAt, expiresAt: ticket.event.gatesCloseAt }, qrSecret);
    await tx.notification.create({ data: { userId: t.booking.userId, template: "gate.reassigned", payload: { ticketId, gateCode: pick.gate.code, reason } } });
    await tx.outboxEvent.create({ data: { topic: "notification.send", aggregateId: ticketId, payload: { template: "gate.reassigned", ticketId } } });
    await audit(tx, { actorId: actor.id, action: "ticket.gate_reassigned", entityType: "Ticket", entityId: ticketId, before: cur ? { gateId: cur.gateId } : null, after: { gateId, reason }, ip });
    return { assignmentId: a.id, gateCode: pick.gate.code };
  });
}

/** Gate pass for the ticket owner: assigned gate, route, window and the gate-entry QR (separate from the booking QR). */
export async function getGatePass(db: Db, user: { id: string; role?: string }, ticketId: string, qrSecret: string) {
  const t = await db.ticket.findUnique({
    where: { id: ticketId },
    include: {
      booking: { select: { userId: true } },
      event: { select: { title: true, timezone: true, status: true } },
      assignments: { where: { active: true }, include: { gate: true } },
      gateCreds: { where: { status: "ACTIVE" } },
    },
  });
  if (!t || (t.booking.userId !== user.id && !["SUPER_ADMIN", "CUSTOMER_SUPPORT", "GATE_MANAGER"].includes(user.role ?? ""))) throw new ApiError("NOT_FOUND", "Ticket not found");
  const a = t.assignments[0], c = t.gateCreds[0];
  if (!a) return { status: "UNASSIGNED" as const, gate: null, route: null, window: null, gateQr: null };
  const token = t.status === "ISSUED" && c && t.event.status !== "CANCELLED" ? deriveToken(qrSecret, "gate", c.id) : null;
  const route = a.route as { path: string[]; stepFree: boolean };
  return {
    status: (t.status === "USED" ? "USED" : token ? "ACTIVE" : "INACTIVE") as "USED" | "ACTIVE" | "INACTIVE",
    gate: { id: a.gate.id, code: a.gate.code, name: a.gate.name, latitude: a.gate.latitude, longitude: a.gate.longitude, status: a.gate.status, stepFree: a.gate.stepFree },
    route: { distanceM: Math.round(a.distanceM), walkSeconds: a.walkSeconds, walkMinutes: Math.max(1, Math.round(a.walkSeconds / 60)), path: route.path, stepFree: route.stepFree, assignedReason: a.reason },
    window: c ? { opensAt: c.entryOpensAt, closesAt: c.entryClosesAt, timezone: t.event.timezone } : null,
    gateQr: token ? { kind: "GATE" as const, token, svg: await QRCode.toString(token, { type: "svg", errorCorrectionLevel: "M", margin: 1 }) } : null,
  };
}
