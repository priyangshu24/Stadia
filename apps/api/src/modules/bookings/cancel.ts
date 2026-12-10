import type { Db } from "@stadia/database";
import { ApiError } from "../../lib/errors";
import { audit } from "../../lib/audit";
import type { InventoryChange } from "../../lib/bus";
import { STATUS_CODE } from "../inventory/service";

/**
 * Customer cancellation under the event's policy (refundableUntilHours / refundPercent). Atomically:
 * booking → CANCELLED, tickets → REFUNDED, booking + gate QRs → REVOKED, seats → AVAILABLE, refund queued.
 */
export async function cancelBooking(db: Db, user: { id: string; role?: string }, bookingId: string, ip?: string) {
  return db.$transaction(async (tx) => {
    const [b] = await tx.$queryRaw<{ id: string; userId: string; status: string; eventId: string; totalPaise: number }[]>`SELECT id, "userId", status, "eventId", "totalPaise" FROM "Booking" WHERE id = ${bookingId}::uuid FOR UPDATE`;
    if (!b || (b.userId !== user.id && !["SUPER_ADMIN", "CUSTOMER_SUPPORT"].includes(user.role ?? ""))) throw new ApiError("NOT_FOUND", "Booking not found");
    if (b.status !== "CONFIRMED") throw new ApiError("CONFLICT", "Only confirmed bookings can be cancelled");
    const ev = await tx.event.findUniqueOrThrow({ where: { id: b.eventId } });
    const pol = ev.cancellationPolicy as { refundableUntilHours?: number; refundPercent?: number };
    const deadline = new Date(ev.startsAt.getTime() - (pol.refundableUntilHours ?? 0) * 3600_000);
    if (new Date() > deadline) throw new ApiError("CONFLICT", `Cancellations closed ${pol.refundableUntilHours ?? 0} hours before the start`);
    const used = await tx.ticket.count({ where: { bookingId, status: "USED" } });
    if (used) throw new ApiError("CONFLICT", "A ticket in this booking has already been used");
    const pay = await tx.payment.findFirst({ where: { bookingId, status: "CAPTURED" } });
    const refundPaise = Math.floor((b.totalPaise * (pol.refundPercent ?? 100)) / 100);

    const seats = await tx.$queryRaw<{ ordinal: number }[]>`
      WITH rel AS (UPDATE "EventSeat" SET status = 'AVAILABLE', "bookingId" = NULL, "lockId" = NULL, version = version + 1, "updatedAt" = now()
                   WHERE "bookingId" = ${bookingId}::uuid AND status = 'BOOKED' RETURNING "seatId")
      SELECT s.ordinal FROM rel JOIN "Seat" s ON s.id = rel."seatId"`;
    await tx.booking.update({ where: { id: bookingId }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    await tx.ticket.updateMany({ where: { bookingId }, data: { status: "REFUNDED" } });
    const tickets = (await tx.ticket.findMany({ where: { bookingId }, select: { id: true } })).map((t) => t.id);
    await tx.ticketCredential.updateMany({ where: { ticketId: { in: tickets }, status: "ACTIVE" }, data: { status: "REVOKED", revokedAt: new Date(), revokeReason: "Booking cancelled" } });
    await tx.gateCredential.updateMany({ where: { ticketId: { in: tickets }, status: "ACTIVE" }, data: { status: "REVOKED", revokedAt: new Date(), revokeReason: "Booking cancelled" } });
    await tx.gateAssignment.updateMany({ where: { ticketId: { in: tickets }, active: true }, data: { active: false } });
    let refundId: string | null = null;
    if (pay && refundPaise > 0) {
      const r = await tx.refund.create({ data: { paymentId: pay.id, amountPaise: refundPaise, reason: "CUSTOMER_CANCELLATION" } });
      refundId = r.id;
      await tx.paymentLedgerEntry.create({ data: { paymentId: pay.id, bookingId, kind: "REFUND_REQUESTED", amountPaise: refundPaise, meta: { refundId: r.id } } });
      await tx.outboxEvent.create({ data: { topic: "payment.refund", aggregateId: r.id, payload: { refundId: r.id } } });
    }
    await audit(tx, { actorId: user.id, action: "booking.cancelled", entityType: "Booking", entityId: bookingId, after: { refundPaise, refundId }, ip });
    const changes: InventoryChange[] = [{ eventId: b.eventId, changes: seats.map((s) => [s.ordinal, STATUS_CODE.AVAILABLE] as [number, number]) }];
    return { refundPaise, refundId, changes };
  });
}
