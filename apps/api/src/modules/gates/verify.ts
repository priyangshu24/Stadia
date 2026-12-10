import { createHash, timingSafeEqual } from "node:crypto";
import type { Db } from "@stadia/database";
import { Prisma } from "@stadia/database";
import { geofenceCheck } from "@stadia/gate-engine";
import { SEAT_CATEGORY_LABEL } from "@stadia/shared";
import { ApiError } from "../../lib/errors";
import { audit } from "../../lib/audit";
import { tokenHash, tokenKind } from "../tickets/tokens";

export const DENY_MESSAGES = {
  INVALID_QR: "Invalid QR code",
  BOOKING_QR_NOT_ENTRY: "This is a booking QR. Show the gate-entry QR from the ticket.",
  WRONG_GATE: "Wrong gate for this ticket",
  WRONG_EVENT: "Ticket is for a different event",
  EXPIRED: "Ticket credential has expired",
  ENTRY_NOT_OPEN: "Entry hasn't opened yet for this ticket",
  ENTRY_CLOSED: "Entry deadline has passed",
  ALREADY_USED: "Ticket already used",
  TICKET_CANCELLED: "Ticket cancelled, refunded or revoked",
  CREDENTIAL_REVOKED: "This gate QR was replaced or revoked",
  EVENT_CANCELLED: "Event cancelled",
  DEVICE_UNAUTHORIZED: "Scanner device not authorised",
  GATE_CLOSED: "This gate is closed",
  GPS_OUTSIDE_ZONE: "Scanner is outside this gate's permitted area",
  GPS_REQUIRED: "Scanner location is required",
} as const;
export type DenyReason = keyof typeof DENY_MESSAGES;

export interface VerifyInput { token: string; latitude?: number; longitude?: number; accuracyM?: number; idempotencyKey: string }
export interface DeviceCreds { deviceCode?: string; secret?: string }

const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const eqHex = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));

/** Authenticates a scanner device (registered code + secret). Throws 403 if unknown/suspended. */
export async function authDevice(db: Db, creds: DeviceCreds) {
  if (!creds.deviceCode || !creds.secret) throw new ApiError("FORBIDDEN", DENY_MESSAGES.DEVICE_UNAUTHORIZED, { reason: "DEVICE_UNAUTHORIZED" });
  const d = await db.gateDevice.findUnique({ where: { deviceCode: creds.deviceCode }, include: { gate: { include: { stadium: { select: { id: true, name: true, timezone: true } } } } } });
  if (!d || d.status !== "ACTIVE" || !eqHex(d.secretHash, sha(creds.secret))) {
    await audit(db, { action: "gate.device_rejected", entityType: "GateDevice", entityId: creds.deviceCode.slice(0, 60), after: { reason: !d ? "unknown" : d.status !== "ACTIVE" ? d.status : "bad secret" } });
    throw new ApiError("FORBIDDEN", DENY_MESSAGES.DEVICE_UNAUTHORIZED, { reason: "DEVICE_UNAUTHORIZED" });
  }
  return d;
}

/**
 * Online gate verification with atomic, one-time redemption. Order of checks follows the brief:
 * staff → device → gate → location → token → ticket → event → window → gate binding → redemption.
 * Time is the server's clock. Every decision is written to EntryLog. Two scanners redeeming the same
 * ticket at once: the unique TicketRedemption.ticketId lets exactly one transaction commit.
 * Returns only what gate staff need — no customer name, email or payment data.
 */
export async function verifyAtGate(db: Db, staff: { id: string }, creds: DeviceCreds, input: VerifyInput, now = new Date()) {
  const device = await authDevice(db, creds);
  const gate = device.gate;
  await db.gateDevice.update({ where: { id: device.id }, data: { lastSeenAt: now, lastLatitude: input.latitude ?? null, lastLongitude: input.longitude ?? null } });

  // Idempotent retry (same device + key) returns the original decision.
  const prior = await db.entryLog.findUnique({ where: { deviceId_idempotencyKey: { deviceId: device.id, idempotencyKey: input.idempotencyKey } } });
  if (prior) return decisionFromLog(db, prior.id);

  const deny = async (reason: DenyReason, extra: { ticketId?: string; credentialId?: string; eventId?: string; distanceM?: number } = {}) => {
    const log = await db.entryLog.create({ data: { gateId: gate.id, deviceId: device.id, staffId: staff.id, result: "DENIED", reason, latitude: input.latitude, longitude: input.longitude, accuracyM: input.accuracyM, distanceM: extra.distanceM, idempotencyKey: input.idempotencyKey, ticketId: extra.ticketId, credentialId: extra.credentialId, eventId: extra.eventId } });
    return decisionFromLog(db, log.id);
  };

  if (gate.status !== "OPEN") return deny("GATE_CLOSED");
  if (typeof input.latitude !== "number" || typeof input.longitude !== "number") return deny("GPS_REQUIRED");
  const fence = geofenceCheck({ lat: gate.latitude, lng: gate.longitude, radiusM: gate.geofenceRadiusM }, { lat: input.latitude, lng: input.longitude, accuracyM: input.accuracyM });
  if (!fence.inside) return deny("GPS_OUTSIDE_ZONE", { distanceM: fence.distanceM });

  const kind = tokenKind(input.token.trim());
  if (kind === "booking") return deny("BOOKING_QR_NOT_ENTRY", { distanceM: fence.distanceM });
  if (kind !== "gate") return deny("INVALID_QR", { distanceM: fence.distanceM });
  const cred = await db.gateCredential.findUnique({ where: { tokenHash: tokenHash(input.token.trim()) }, include: { ticket: true, event: true } });
  if (!cred) return deny("INVALID_QR", { distanceM: fence.distanceM });
  const ids = { ticketId: cred.ticketId, credentialId: cred.id, eventId: cred.eventId, distanceM: fence.distanceM };

  if (cred.ticket.status === "USED" || cred.status === "USED") return deny("ALREADY_USED", ids);
  if (["CANCELLED", "REFUNDED", "REVOKED"].includes(cred.ticket.status)) return deny("TICKET_CANCELLED", ids);
  if (cred.status === "REVOKED") return deny("CREDENTIAL_REVOKED", ids);
  if (cred.event.status === "CANCELLED") return deny("EVENT_CANCELLED", ids);
  if (cred.event.stadiumId !== gate.stadiumId) return deny("WRONG_EVENT", ids);
  if (now > cred.expiresAt || cred.status === "EXPIRED") return deny("EXPIRED", ids);
  if (now < cred.entryOpensAt) return deny("ENTRY_NOT_OPEN", ids);
  if (now > cred.entryClosesAt) return deny("ENTRY_CLOSED", ids);
  if (cred.gateId !== gate.id) return deny("WRONG_GATE", ids);

  try {
    const logId = await db.$transaction(async (tx) => {
      const log = await tx.entryLog.create({ data: { gateId: gate.id, deviceId: device.id, staffId: staff.id, result: "GRANTED", latitude: input.latitude, longitude: input.longitude, accuracyM: input.accuracyM, distanceM: fence.distanceM, idempotencyKey: input.idempotencyKey, ticketId: cred.ticketId, credentialId: cred.id, eventId: cred.eventId } });
      await tx.ticketRedemption.create({ data: { ticketId: cred.ticketId, entryLogId: log.id, gateId: gate.id, redeemedAt: now } });
      const t = await tx.ticket.updateMany({ where: { id: cred.ticketId, status: "ISSUED" }, data: { status: "USED" } });
      const c = await tx.gateCredential.updateMany({ where: { id: cred.id, status: "ACTIVE" }, data: { status: "USED", usedAt: now } });
      if (t.count !== 1 || c.count !== 1) throw new Prisma.PrismaClientKnownRequestError("state changed", { code: "P2002", clientVersion: "x" });
      return log.id;
    });
    return decisionFromLog(db, logId);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return deny("ALREADY_USED", { ...ids, distanceM: fence.distanceM });
    throw e;
  }
}

async function decisionFromLog(db: Db, logId: string) {
  const l = await db.entryLog.findUniqueOrThrow({
    where: { id: logId },
    include: {
      gate: { select: { code: true, name: true } },
      ticket: { select: { reference: true, assignments: { where: { active: true }, select: { gate: { select: { code: true, name: true } } } }, event: { select: { title: true } }, bookingSeat: { select: { category: true, eventSeat: { select: { seat: { select: { seatNumber: true, row: { select: { rowNumber: true } }, block: { select: { code: true, stand: { select: { name: true } } } } } } } } } } } },
    },
  });
  const seat = l.ticket?.bookingSeat.eventSeat.seat;
  return {
    result: l.result, reason: l.reason as DenyReason | null,
    message: l.result === "GRANTED" ? "ACCESS GRANTED" : DENY_MESSAGES[l.reason as DenyReason] ?? "Access denied",
    scannedAt: l.scannedAt, scanGate: l.gate,
    ticket: l.ticket ? {
      reference: l.ticket.reference, match: l.ticket.event.title,
      stand: seat!.block.stand.name, block: seat!.block.code, row: seat!.row.rowNumber, seat: seat!.seatNumber,
      category: SEAT_CATEGORY_LABEL[l.ticket.bookingSeat.category], assignedGate: l.ticket.assignments[0]?.gate ?? null,
    } : null,
    distanceM: l.distanceM !== null ? Math.round(l.distanceM) : null,
  };
}

/** Scanner home: its gate, live counts and recent scans (no personal data). */
export async function gateDashboard(db: Db, creds: DeviceCreds) {
  const d = await authDevice(db, creds);
  const since = new Date(Date.now() - 24 * 3600_000);
  const [granted, denied, recent] = await Promise.all([
    db.entryLog.count({ where: { gateId: d.gateId, result: "GRANTED", scannedAt: { gte: since } } }),
    db.entryLog.count({ where: { gateId: d.gateId, result: "DENIED", scannedAt: { gte: since } } }),
    db.entryLog.findMany({ where: { gateId: d.gateId }, orderBy: { scannedAt: "desc" }, take: 25, select: { id: true, result: true, reason: true, scannedAt: true, ticket: { select: { reference: true } } } }),
  ]);
  return {
    device: { code: d.deviceCode, name: d.name, status: d.status },
    gate: { code: d.gate.code, name: d.gate.name, status: d.gate.status, latitude: d.gate.latitude, longitude: d.gate.longitude, geofenceRadiusM: d.gate.geofenceRadiusM, stadium: d.gate.stadium.name },
    counts: { granted, denied },
    recent: recent.map((r) => ({ id: r.id, result: r.result, reason: r.reason, message: r.result === "GRANTED" ? "Granted" : DENY_MESSAGES[r.reason as DenyReason] ?? r.reason, scannedAt: r.scannedAt, ticketRef: r.ticket?.reference ?? null })),
    serverTime: new Date(),
  };
}
