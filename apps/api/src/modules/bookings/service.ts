import type { Db, Prisma } from "@stadia/database";
import { Prisma as P } from "@stadia/database";
import { SEAT_CATEGORY_LABEL } from "@stadia/shared";
import { ApiError } from "../../lib/errors";
import { priceBooking } from "./pricing";
import { makeReference } from "./reference";

export interface CheckoutInput { lockId: string; discountCode?: string; idempotencyKey: string }

/**
 * Creates a PENDING_PAYMENT booking from an active hold. Prices come only from EventPricing in the
 * database; the client never sends amounts. One booking per hold (unique lockId) and idempotent per
 * (user, key), so retries return the same booking.
 */
export async function checkout(db: Db, user: { id: string }, input: CheckoutInput) {
  const existing = await db.booking.findFirst({ where: { userId: user.id, OR: [{ idempotencyKey: input.idempotencyKey }, { lockId: input.lockId }] }, include: { discount: true, payments: { select: { id: true } } } });
  if (existing) {
    const wanted = input.discountCode?.trim().toUpperCase() ?? null;
    // Changing the discount is allowed until a payment order exists; the booking is repriced on the server.
    if (existing.status === "PENDING_PAYMENT" && existing.lockId === input.lockId && !existing.payments.length && wanted !== (existing.discount?.code ?? null)) {
      await db.$transaction(async (tx) => {
        await tx.bookingSeat.deleteMany({ where: { bookingId: existing.id } });
        await tx.booking.delete({ where: { id: existing.id } });
      });
    } else if (existing.lockId === input.lockId || existing.idempotencyKey === input.idempotencyKey) return getBooking(db, user, existing.id);
  }
  let id: string;
  try { id = await create(); }
  catch (e) {
    // Concurrent identical checkout (double click, retry, React dev double-effect): the unique lockId /
    // idempotency constraint picked one winner — return that booking instead of an error.
    if (e instanceof ApiError && e.code === "CONFLICT" && e.message.startsWith("A booking for this hold")) {
      const won = await db.booking.findFirst({ where: { userId: user.id, lockId: input.lockId } });
      if (won) return getBooking(db, user, won.id);
    }
    throw e;
  }
  return getBooking(db, user, id);

  async function create() { return db.$transaction(async (tx) => {
    const lock = await tx.seatLock.findUnique({ where: { id: input.lockId }, include: { event: { include: { pricing: true } }, eventSeats: { include: { seat: true } } } });
    if (!lock || lock.userId !== user.id) throw new ApiError("NOT_FOUND", "Hold not found");
    if (lock.status !== "ACTIVE" || lock.expiresAt <= new Date()) throw new ApiError("CONFLICT", "Your seat hold has expired. Please choose your seats again.");
    if (!lock.eventSeats.length) throw new ApiError("CONFLICT", "This hold has no seats");
    const price = new Map(lock.event.pricing.map((p) => [p.category, p.pricePaise]));
    const lines = lock.eventSeats.map((es) => {
      const p = price.get(es.seat.category);
      if (p === undefined) throw new ApiError("CONFLICT", `No price is set for ${SEAT_CATEGORY_LABEL[es.seat.category]} seats at this event`);
      return { eventSeatId: es.id, category: es.seat.category, pricePaise: p };
    });

    let discount: { id: string; kind: "PERCENT" | "FLAT"; value: number } | null = null;
    if (input.discountCode) {
      const now = new Date();
      const d = await tx.discount.findUnique({ where: { code: input.discountCode.trim().toUpperCase() } });
      const valid = d && d.active && d.validFrom <= now && now <= d.validTo && (!d.eventId || d.eventId === lock.eventId) && (d.maxUses === null || d.usedCount < d.maxUses);
      if (!valid) throw new ApiError("VALIDATION", "That discount code isn't valid for this booking", { field: "discountCode" });
      discount = { id: d.id, kind: d.kind, value: d.value };
    }
    const q = priceBooking(lines, discount);

    for (let attempt = 0; ; attempt++) {
      try {
        const b = await tx.booking.create({
          data: {
            reference: makeReference("STD"), userId: user.id, eventId: lock.eventId, lockId: lock.id, status: "PENDING_PAYMENT",
            subtotalPaise: q.subtotalPaise, discountPaise: q.discountPaise, taxPaise: q.taxPaise, totalPaise: q.totalPaise,
            discountId: discount?.id, idempotencyKey: input.idempotencyKey, expiresAt: lock.expiresAt,
            seats: { create: q.lines.map((l) => ({ eventSeatId: l.eventSeatId, category: l.category as never, pricePaise: l.pricePaise, taxPaise: l.taxPaise })) },
          },
        });
        return b.id;
      } catch (e) {
        if (e instanceof P.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 3 && String(e.meta?.target ?? "").includes("reference")) continue;
        if (e instanceof P.PrismaClientKnownRequestError && e.code === "P2002") throw new ApiError("CONFLICT", "A booking for this hold already exists");
        throw e;
      }
    }
  }); }
}

const STAFF_VIEW = new Set(["SUPER_ADMIN", "CUSTOMER_SUPPORT", "FINANCE_ADMIN"]);

export const bookingInclude = {
  event: { select: { id: true, code: true, title: true, startsAt: true, timezone: true, isDemo: true, gatesOpenAt: true, lastEntryAt: true, cancellationPolicy: true, stadium: { select: { name: true, city: true } } } },
  seats: { include: { eventSeat: { include: { seat: { include: { block: { include: { stand: true } }, row: true } } } }, ticket: { select: { id: true, reference: true, status: true } } } },
  payments: { select: { id: true, status: true, amountPaise: true, providerOrderId: true, providerPaymentId: true, method: true, failureReason: true, createdAt: true, testMode: true }, orderBy: { createdAt: "desc" as const } },
  discount: { select: { code: true } },
  lock: { select: { id: true, status: true, expiresAt: true } },
} satisfies Prisma.BookingInclude;

export function bookingDto(b: Prisma.BookingGetPayload<{ include: typeof bookingInclude }>) {
  return {
    id: b.id, reference: b.reference, status: b.status, createdAt: b.createdAt, confirmedAt: b.confirmedAt, cancelledAt: b.cancelledAt, expiresAt: b.expiresAt,
    subtotalPaise: b.subtotalPaise, discountPaise: b.discountPaise, taxPaise: b.taxPaise, totalPaise: b.totalPaise, currency: b.currency,
    discountCode: b.discount?.code ?? null, event: b.event, lock: b.lock,
    seats: b.seats.map((s) => ({
      id: s.id, code: s.eventSeat.seat.code, stand: s.eventSeat.seat.block.stand.name, block: s.eventSeat.seat.block.code, tier: s.eventSeat.seat.block.tierName,
      row: s.eventSeat.seat.row.rowNumber, seat: s.eventSeat.seat.seatNumber, category: s.category, categoryLabel: SEAT_CATEGORY_LABEL[s.category],
      pricePaise: s.pricePaise, taxPaise: s.taxPaise, ticket: s.ticket,
    })),
    payments: b.payments,
  };
}
export type BookingDto = ReturnType<typeof bookingDto>;

export async function getBooking(db: Db, user: { id: string; role?: string }, id: string) {
  const b = await db.booking.findUnique({ where: { id }, include: bookingInclude });
  if (!b || (b.userId !== user.id && !STAFF_VIEW.has(user.role ?? ""))) throw new ApiError("NOT_FOUND", "Booking not found");
  return bookingDto(b);
}

export async function listMyBookings(db: Db, user: { id: string }) {
  const rows = await db.booking.findMany({ where: { userId: user.id }, include: bookingInclude, orderBy: { createdAt: "desc" }, take: 100 });
  return rows.map(bookingDto);
}
