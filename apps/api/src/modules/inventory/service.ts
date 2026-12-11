import type { Db, EventSeatStatus, Prisma } from "@stadia/database";
import { SEAT_CATEGORY_LABEL } from "@stadia/shared";
import { ApiError } from "../../lib/errors";
import type { InventoryChange } from "../../lib/bus";

type Tx = Prisma.TransactionClient;
export const STATUS_CODE: Record<EventSeatStatus, number> = { AVAILABLE: 0, LOCKED: 1, BOOKED: 2, UNAVAILABLE: 3, BLOCKED: 3 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Resolves an event by id or code (public statuses only). */
export async function findEvent(db: Db | Tx, idOrCode: string) {
  const e = await db.event.findFirst({
    where: { status: { not: "DRAFT" }, ...(UUID.test(idOrCode) ? { id: idOrCode } : { code: idOrCode }) },
    include: { layout: true, pricing: true },
  });
  if (!e) throw new ApiError("NOT_FOUND", "Event not found");
  return e;
}

/**
 * Availability for an event: one status byte per seat in stadium-engine order (base64), plus the
 * layout fingerprint the browser checks before trusting the mapping. Seats held by an expired lock
 * read as available even before the sweeper runs. `mine` marks seats in the caller's own active hold.
 */
export async function getAvailability(db: Db, idOrCode: string, userId?: string) {
  const e = await findEvent(db, idOrCode);
  if (!e.layout) throw new ApiError("CONFLICT", "This event has no seating layout yet");
  const rows = await db.$queryRaw<{ ordinal: number; status: EventSeatStatus; mine: boolean }[]>`
    SELECT s.ordinal,
           CASE WHEN es.status = 'LOCKED' AND l."expiresAt" < now() THEN 'AVAILABLE'::"EventSeatStatus" ELSE es.status END AS status,
           (l."userId" IS NOT NULL AND l."userId" = ${userId ?? null}::uuid AND l.status = 'ACTIVE' AND l."expiresAt" > now()) AS mine
    FROM "EventSeat" es JOIN "Seat" s ON s.id = es."seatId" LEFT JOIN "SeatLock" l ON l.id = es."lockId"
    WHERE es."eventId" = ${e.id}::uuid`;
  const buf = new Uint8Array(e.layout.seatCount).fill(STATUS_CODE.UNAVAILABLE);
  const mine: number[] = [];
  for (const r of rows) { buf[r.ordinal] = STATUS_CODE[r.status]; if (r.mine) mine.push(r.ordinal); }
  const myLock = userId ? await db.seatLock.findFirst({ where: { eventId: e.id, userId, status: "ACTIVE", expiresAt: { gt: new Date() } }, select: { id: true, expiresAt: true } }) : null;
  return {
    eventId: e.id,
    layout: { id: e.layout.id, version: e.layout.version, configKey: e.layout.generatorKey, hash: e.layout.paramsHash, seatCount: e.layout.seatCount },
    statuses: Buffer.from(buf).toString("base64"),
    mine, myLock,
    serverTime: new Date(),
  };
}

/** Releases expired holds (all events, or one). Returns the public changes to broadcast. */
export async function sweepExpired(db: Db | Tx, eventId?: string): Promise<InventoryChange[]> {
  const rows = await db.$queryRaw<{ eventId: string; ordinal: number }[]>`
    WITH exp AS (
      UPDATE "SeatLock" SET status = 'EXPIRED', "releasedAt" = now()
      WHERE status = 'ACTIVE' AND "expiresAt" < now() AND (${eventId ?? null}::uuid IS NULL OR "eventId" = ${eventId ?? null}::uuid)
      RETURNING id),
    rel AS (
      UPDATE "EventSeat" es SET status = 'AVAILABLE', "lockId" = NULL, version = es.version + 1, "updatedAt" = now()
      FROM exp WHERE es."lockId" = exp.id AND es.status = 'LOCKED'
      RETURNING es."eventId", es."seatId")
    SELECT rel."eventId", s.ordinal FROM rel JOIN "Seat" s ON s.id = rel."seatId"`;
  await db.booking.updateMany({ where: { status: "PENDING_PAYMENT", expiresAt: { lt: new Date() } }, data: { status: "EXPIRED" } });
  return groupChanges(rows, STATUS_CODE.AVAILABLE);
}

function groupChanges(rows: { eventId: string; ordinal: number }[], code: number): InventoryChange[] {
  const by = new Map<string, [number, number][]>();
  for (const r of rows) { let a = by.get(r.eventId); if (!a) by.set(r.eventId, (a = [])); a.push([r.ordinal, code]); }
  return [...by].map(([eventId, changes]) => ({ eventId, changes }));
}

/** Releases a lock's seats inside a transaction (lock → RELEASED, pending booking → CANCELLED). */
async function releaseLockTx(tx: Tx, lockId: string, status: "RELEASED" | "EXPIRED" = "RELEASED") {
  await tx.seatLock.update({ where: { id: lockId }, data: { status, releasedAt: new Date() } });
  const rows = await tx.$queryRaw<{ eventId: string; ordinal: number }[]>`
    WITH rel AS (
      UPDATE "EventSeat" es SET status = 'AVAILABLE', "lockId" = NULL, version = es.version + 1, "updatedAt" = now()
      WHERE es."lockId" = ${lockId}::uuid AND es.status = 'LOCKED' RETURNING es."eventId", es."seatId")
    SELECT rel."eventId", s.ordinal FROM rel JOIN "Seat" s ON s.id = rel."seatId"`;
  await tx.booking.updateMany({ where: { lockId, status: "PENDING_PAYMENT" }, data: { status: "CANCELLED", cancelledAt: new Date() } });
  return rows;
}

export interface LockInput { eventId: string; seatCodes: string[]; idempotencyKey: string }

/**
 * Atomically holds seats for the user. All-or-nothing: a single conditional UPDATE moves only
 * AVAILABLE seats to LOCKED; if any requested seat is not available the transaction rolls back and the
 * caller learns which seats were taken. Row locks serialise concurrent requests for the same seats, and
 * READ COMMITTED re-checks `status = 'AVAILABLE'` after waiting, so two holds can never share a seat.
 * A new hold replaces the user's previous hold for the same event. Idempotent per (user, key).
 */
export async function createLock(db: Db, user: { id: string }, input: LockInput) {
  const codes = [...new Set(input.seatCodes.map((c) => c.trim().toUpperCase()))];
  const changes: InventoryChange[] = [];
  const lock = await db.$transaction(async (tx) => {
    const prior = await tx.seatLock.findUnique({ where: { userId_idempotencyKey: { userId: user.id, idempotencyKey: input.idempotencyKey } } });
    if (prior) return prior;

    const e = await findEvent(tx, input.eventId);
    const now = new Date();
    if (e.status !== "ON_SALE" || now < e.salesOpenAt || now >= e.salesCloseAt) throw new ApiError("CONFLICT", "Tickets for this event aren't on sale right now");
    if (!e.layoutId) throw new ApiError("CONFLICT", "This event has no seating layout yet");
    if (codes.length < 1) throw new ApiError("VALIDATION", "Choose at least one seat");
    if (codes.length > e.maxSeatsPerBooking) throw new ApiError("VALIDATION", `You can hold up to ${e.maxSeatsPerBooking} seats per booking`);

    changes.push(...(await sweepExpired(tx, e.id)));
    for (const old of await tx.seatLock.findMany({ where: { eventId: e.id, userId: user.id, status: "ACTIVE" }, select: { id: true } })) {
      changes.push(...groupChanges(await releaseLockTx(tx, old.id), STATUS_CODE.AVAILABLE));
    }

    const known = await tx.$queryRaw<{ code: string }[]>`
      SELECT s.code FROM "EventSeat" es JOIN "Seat" s ON s.id = es."seatId" WHERE es."eventId" = ${e.id}::uuid AND s.code = ANY(${codes})`;
    if (known.length !== codes.length) {
      const k = new Set(known.map((r) => r.code));
      throw new ApiError("VALIDATION", "Some seats don't exist at this event", { unknown: codes.filter((c) => !k.has(c)) });
    }

    const lock = await tx.seatLock.create({ data: { eventId: e.id, userId: user.id, idempotencyKey: input.idempotencyKey, expiresAt: new Date(now.getTime() + e.lockMinutes * 60_000) } });
    const got = await tx.$queryRaw<{ code: string; ordinal: number }[]>`
      WITH upd AS (
        UPDATE "EventSeat" es SET status = 'LOCKED', "lockId" = ${lock.id}::uuid, version = es.version + 1, "updatedAt" = now()
        FROM "Seat" s
        WHERE es."seatId" = s.id AND es."eventId" = ${e.id}::uuid AND s.code = ANY(${codes}) AND es.status = 'AVAILABLE'
        RETURNING s.code, s.ordinal)
      SELECT code, ordinal FROM upd`;
    if (got.length !== codes.length) {
      const g = new Set(got.map((r) => r.code));
      throw new ApiError("CONFLICT", "Some of those seats were just taken", { unavailable: codes.filter((c) => !g.has(c)) });
    }
    changes.push({ eventId: e.id, changes: got.map((r) => [r.ordinal, STATUS_CODE.LOCKED] as [number, number]) });
    return lock;
  }, { timeout: 20_000 });
  return { lock: await getLock(db, user, lock.id), changes };
}

export async function releaseLock(db: Db, user: { id: string }, lockId: string) {
  const changes = await db.$transaction(async (tx) => {
    const l = await tx.seatLock.findUnique({ where: { id: lockId } });
    if (!l || l.userId !== user.id) throw new ApiError("NOT_FOUND", "Hold not found");
    if (l.status !== "ACTIVE") return [];
    const confirmed = await tx.booking.findFirst({ where: { lockId, status: { in: ["CONFIRMED", "NEEDS_REVIEW"] } } });
    if (confirmed) throw new ApiError("CONFLICT", "This hold has already been booked");
    return groupChanges(await releaseLockTx(tx, lockId), STATUS_CODE.AVAILABLE);
  });
  return changes;
}

/** Hold details for its owner: seats with location, category and the event's current price. */
export async function getLock(db: Db, user: { id: string }, lockId: string) {
  const l = await db.seatLock.findUnique({
    where: { id: lockId },
    include: {
      event: { include: { pricing: true, stadium: { select: { name: true, city: true } }, homeTeam: { select: { name: true } }, awayTeam: { select: { name: true } } } },
      eventSeats: { include: { seat: { include: { block: { include: { stand: true } }, row: true } } } },
      booking: { select: { id: true, status: true, reference: true } },
    },
  });
  if (!l || l.userId !== user.id) throw new ApiError("NOT_FOUND", "Hold not found");
  const price = new Map(l.event.pricing.map((p) => [p.category, p.pricePaise]));
  const active = l.status === "ACTIVE" && l.expiresAt > new Date();
  return {
    id: l.id, status: active ? "ACTIVE" : l.status === "ACTIVE" ? "EXPIRED" : l.status, expiresAt: l.expiresAt, serverTime: new Date(),
    event: { id: l.event.id, code: l.event.code, title: l.event.title, startsAt: l.event.startsAt, timezone: l.event.timezone, stadium: l.event.stadium, isDemo: l.event.isDemo },
    booking: l.booking,
    seats: l.eventSeats
      .map((es) => ({
        code: es.seat.code, ordinal: es.seat.ordinal, stand: es.seat.block.stand.name, block: es.seat.block.code, tier: es.seat.block.tierName,
        row: es.seat.row.rowNumber, seat: es.seat.seatNumber, category: es.seat.category, categoryLabel: SEAT_CATEGORY_LABEL[es.seat.category],
        accessible: es.seat.accessible, pricePaise: price.get(es.seat.category) ?? null,
      }))
      .sort((a, b) => a.ordinal - b.ordinal),
  };
}
export type LockDto = Awaited<ReturnType<typeof getLock>>;
export { releaseLockTx };

export interface AutoLockInput { eventId: string; blockCode: string; category: string; quantity: number; idempotencyKey: string }

/** Picks `n` seats from candidates (sorted by row, seat): adjacent in one row if possible, else same row, else nearest rows. */
export function pickBestSeats(c: { code: string; row: number; seat: number }[], n: number): string[] | null {
  if (c.length < n) return null;
  const rows = new Map<number, { code: string; seat: number }[]>();
  for (const s of c) (rows.get(s.row) ?? rows.set(s.row, []).get(s.row)!).push(s);
  for (const list of rows.values()) list.sort((a, b) => a.seat - b.seat);
  for (const list of rows.values()) {
    for (let i = 0; i + n <= list.length; i++) if (list[i + n - 1]!.seat - list[i]!.seat === n - 1) return list.slice(i, i + n).map((s) => s.code);
  }
  for (const list of rows.values()) if (list.length >= n) return list.slice(0, n).map((s) => s.code);
  return c.slice(0, n).map((s) => s.code);
}

/**
 * "Best available" hold for 2D booking: the customer chooses a section (block), ticket class and
 * quantity; the server picks adjacent free seats and holds them through the same atomic createLock.
 * If another fan takes a picked seat in the meantime, it re-picks (up to 3 attempts).
 */
export async function autoLock(db: Db, user: { id: string }, input: AutoLockInput) {
  const prior = await db.seatLock.findUnique({ where: { userId_idempotencyKey: { userId: user.id, idempotencyKey: input.idempotencyKey } } });
  if (prior) return { lock: await getLock(db, user, prior.id), changes: [] as InventoryChange[] };
  const e = await findEvent(db, input.eventId);
  if (input.quantity > e.maxSeatsPerBooking) throw new ApiError("VALIDATION", `You can hold up to ${e.maxSeatsPerBooking} seats per booking`);
  for (let attempt = 0; ; attempt++) {
    const cands = await db.$queryRaw<{ code: string; row: number; seat: number }[]>`
      SELECT s.code, r."rowNumber" AS row, s."seatNumber" AS seat
      FROM "EventSeat" es JOIN "Seat" s ON s.id = es."seatId" JOIN "SeatingRow" r ON r.id = s."rowId" JOIN "Block" b ON b.id = s."blockId"
      LEFT JOIN "SeatLock" l ON l.id = es."lockId"
      WHERE es."eventId" = ${e.id}::uuid AND b.code = ${input.blockCode} AND s.category::text = ${input.category} AND s.accessible = false
        AND (es.status = 'AVAILABLE' OR (es.status = 'LOCKED' AND l."expiresAt" < now()))
      ORDER BY r."rowNumber", s."seatNumber"`;
    const codes = pickBestSeats(cands, input.quantity);
    if (!codes) throw new ApiError("CONFLICT", cands.length ? `Only ${cands.length} seat${cands.length === 1 ? "" : "s"} left in this section for that ticket class` : "No seats left in this section for that ticket class", { available: cands.length });
    try { return await createLock(db, user, { eventId: e.id, seatCodes: codes, idempotencyKey: input.idempotencyKey }); }
    catch (err) { if (err instanceof ApiError && err.code === "CONFLICT" && attempt < 2 && /just taken/.test(err.message)) continue; throw err; }
  }
}
