import { randomUUID } from "node:crypto";
import QRCode from "qrcode";
import type { Db, Prisma } from "@stadia/database";
import { SEAT_CATEGORY_LABEL } from "@stadia/shared";
import { ApiError } from "../../lib/errors";
import { makeReference } from "../bookings/reference";
import { deriveToken, tokenHash } from "./tokens";

type Tx = Prisma.TransactionClient;

/** Issues one ticket + one booking-QR credential per booked seat. Runs inside the confirmation transaction. */
export async function issueTickets(tx: Tx, bookingId: string, eventId: string, qrSecret: string) {
  const seats = await tx.bookingSeat.findMany({ where: { bookingId }, select: { id: true, ticket: { select: { id: true } } } });
  const issued: string[] = [];
  for (const s of seats) {
    if (s.ticket) { issued.push(s.ticket.id); continue; } // idempotent
    const t = await tx.ticket.create({ data: { reference: makeReference("TKT", 3), bookingId, bookingSeatId: s.id, eventId } });
    const credId = randomUUID();
    await tx.ticketCredential.create({ data: { id: credId, ticketId: t.id, tokenHash: tokenHash(deriveToken(qrSecret, "booking", credId)) } });
    issued.push(t.id);
  }
  return issued;
}

const STAFF_VIEW = new Set(["SUPER_ADMIN", "CUSTOMER_SUPPORT"]);
const ticketInclude = {
  booking: { select: { id: true, reference: true, userId: true, status: true, user: { select: { name: true } } } },
  event: { select: { id: true, code: true, title: true, startsAt: true, timezone: true, isDemo: true, gatesOpenAt: true, lastEntryAt: true, stadium: { select: { name: true, city: true } } } },
  bookingSeat: { include: { eventSeat: { include: { seat: { include: { block: { include: { stand: true } }, row: true } } } } } },
  credentials: { where: { status: "ACTIVE" as const }, select: { id: true, createdAt: true } },
} satisfies Prisma.TicketInclude;

export async function getTicket(db: Db, user: { id: string; role?: string }, id: string, qrSecret: string) {
  const t = await db.ticket.findUnique({ where: { id }, include: ticketInclude });
  if (!t || (t.booking.userId !== user.id && !STAFF_VIEW.has(user.role ?? ""))) throw new ApiError("NOT_FOUND", "Ticket not found");
  const seat = t.bookingSeat.eventSeat.seat, cred = t.credentials[0];
  const token = t.status === "ISSUED" && cred ? deriveToken(qrSecret, "booking", cred.id) : null;
  return {
    id: t.id, reference: t.reference, status: t.status, issuedAt: t.issuedAt,
    holderName: t.booking.user.name,
    booking: { id: t.booking.id, reference: t.booking.reference, status: t.booking.status },
    event: t.event,
    seat: { code: seat.code, stand: seat.block.stand.name, block: seat.block.code, tier: seat.block.tierName, row: seat.row.rowNumber, seat: seat.seatNumber, category: seat.category, categoryLabel: SEAT_CATEGORY_LABEL[seat.category], accessible: seat.accessible },
    pricePaise: t.bookingSeat.pricePaise, taxPaise: t.bookingSeat.taxPaise,
    bookingQr: token ? { kind: "BOOKING" as const, token, svg: await QRCode.toString(token, { type: "svg", errorCorrectionLevel: "M", margin: 1 }) } : null,
  };
}
export type TicketDto = Awaited<ReturnType<typeof getTicket>>;

export async function listMyTickets(db: Db, user: { id: string }) {
  const rows = await db.ticket.findMany({ where: { booking: { userId: user.id } }, include: ticketInclude, orderBy: [{ event: { startsAt: "asc" } }, { reference: "asc" }], take: 200 });
  return rows.map((t) => {
    const seat = t.bookingSeat.eventSeat.seat;
    return { id: t.id, reference: t.reference, status: t.status, event: t.event, booking: { id: t.booking.id, reference: t.booking.reference },
      seat: { stand: seat.block.stand.name, block: seat.block.code, row: seat.row.rowNumber, seat: seat.seatNumber, categoryLabel: SEAT_CATEGORY_LABEL[seat.category] } };
  });
}
