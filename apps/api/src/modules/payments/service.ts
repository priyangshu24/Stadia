import type { Db, Prisma } from "@stadia/database";
import { Prisma as P } from "@stadia/database";
import { GatewayError, verifyCheckoutSignature, verifyWebhookSignature, type GatewayPayment, type PaymentGateway } from "@stadia/payment-engine";
import { ApiError } from "../../lib/errors";
import { audit } from "../../lib/audit";
import type { InventoryChange } from "../../lib/bus";
import { STATUS_CODE } from "../inventory/service";
import { issueTickets } from "../tickets/service";
import { assignGatesForBooking } from "../gates/service";

type Tx = Prisma.TransactionClient;
export interface PaymentDeps { db: Db; gateway: PaymentGateway | null; keySecret?: string; webhookSecret?: string; qrSecret: string }

const EXTENSION_MS = 5 * 60_000;
async function phoneOf(db: Db, userId: string) {
  const u = await db.user.findUnique({ where: { id: userId }, select: { phone: true } });
  const digits = u?.phone?.replace(/[^\d+]/g, "");
  return digits ? { contact: digits } : {};
}
const notConfigured = () => new ApiError("PAYMENTS_NOT_CONFIGURED", "Razorpay test keys not configured. Payments are disabled until an administrator adds them.");

/**
 * Creates (or reuses) a Razorpay TEST order for a pending booking. The amount is the booking total
 * computed on the server. Opening payment extends the seat hold once by up to 5 minutes, capped at
 * lockMinutes + 5 from when the hold started.
 */
export async function createOrder(d: PaymentDeps, user: { id: string; name: string; email: string }, bookingId: string) {
  if (!d.gateway) throw notConfigured();
  const b = await d.db.booking.findUnique({ where: { id: bookingId }, include: { lock: true, event: { select: { title: true, lockMinutes: true } }, payments: true } });
  if (!b || b.userId !== user.id) throw new ApiError("NOT_FOUND", "Booking not found");
  if (b.status !== "PENDING_PAYMENT") throw new ApiError("CONFLICT", b.status === "CONFIRMED" ? "This booking is already paid" : "This booking can no longer be paid");
  if (!b.lock || b.lock.status !== "ACTIVE" || b.lock.expiresAt <= new Date()) throw new ApiError("CONFLICT", "Your seat hold has expired. Please choose your seats again.");

  let payment = b.payments.find((p) => (p.status === "CREATED" || p.status === "PENDING") && p.amountPaise === b.totalPaise);
  if (!payment) {
    const order = await d.gateway.createOrder({ amount: b.totalPaise, currency: b.currency, receipt: b.reference, notes: { bookingId: b.id, mode: "TEST" } });
    if (order.amount !== b.totalPaise) throw new ApiError("INTERNAL", "Gateway returned a different amount");
    payment = await d.db.payment.create({ data: { bookingId: b.id, providerOrderId: order.id, amountPaise: b.totalPaise, currency: b.currency, status: "CREATED", testMode: true } });
    await d.db.paymentLedgerEntry.create({ data: { paymentId: payment.id, bookingId: b.id, kind: "ORDER_CREATED", amountPaise: b.totalPaise, meta: { orderId: order.id } } });
  }
  // One-time extension so the hold can't lapse mid-payment (bounded).
  const cap = new Date(b.lock.createdAt.getTime() + b.event.lockMinutes * 60_000 + EXTENSION_MS);
  const want = new Date(Math.min(cap.getTime(), Date.now() + EXTENSION_MS));
  if (want > b.lock.expiresAt) {
    await d.db.$transaction([
      d.db.seatLock.update({ where: { id: b.lock.id }, data: { expiresAt: want } }),
      d.db.booking.update({ where: { id: b.id }, data: { expiresAt: want } }),
    ]);
  }
  return {
    keyId: d.gateway.keyId, orderId: payment.providerOrderId, amount: payment.amountPaise, currency: payment.currency,
    bookingId: b.id, reference: b.reference, description: `${b.event.title} — TEST MODE`,
    // Pre-fill Razorpay's contact step when the customer saved a mobile number.
    prefill: { name: user.name, email: user.email, ...(await phoneOf(d.db, user.id)) },
    holdExpiresAt: want > b.lock.expiresAt ? want : b.lock.expiresAt, testMode: true,
  };
}

export interface ConfirmResult { bookingId: string; status: string; changes: InventoryChange[]; alreadyDone: boolean }

/**
 * The single, idempotent path from "gateway says captured" to a confirmed booking. Everything happens in
 * one transaction with the payment and booking rows locked (FOR UPDATE), so a checkout verify and a
 * webhook arriving together can't double-process. Inventory is re-validated: seats still held by this
 * booking's lock are converted to BOOKED; seats released by an expired hold are re-taken only if still
 * AVAILABLE. If any seat was lost, the booking goes to NEEDS_REVIEW and a full refund is queued —
 * a paid customer never silently loses money, and no seat is ever sold twice.
 */
export async function confirmCapturedPayment(d: PaymentDeps, p: { orderId: string; paymentId: string; amount: number; method?: string; via: "checkout" | "webhook" }): Promise<ConfirmResult> {
  return d.db.$transaction(async (tx) => {
    const [pay] = await tx.$queryRaw<{ id: string; bookingId: string; status: string; amountPaise: number }[]>`
      SELECT id, "bookingId", status, "amountPaise" FROM "Payment" WHERE "providerOrderId" = ${p.orderId} FOR UPDATE`;
    if (!pay) throw new ApiError("NOT_FOUND", "Unknown payment order");
    const [bk] = await tx.$queryRaw<{ id: string; status: string; lockId: string | null; eventId: string; userId: string; discountId: string | null; totalPaise: number }[]>`
      SELECT id, status, "lockId", "eventId", "userId", "discountId", "totalPaise" FROM "Booking" WHERE id = ${pay.bookingId}::uuid FOR UPDATE`;
    if (!bk) throw new ApiError("NOT_FOUND", "Booking not found");
    if (pay.status === "CAPTURED" && (bk.status === "CONFIRMED" || bk.status === "NEEDS_REVIEW")) return { bookingId: bk.id, status: bk.status, changes: [], alreadyDone: true };
    if (p.amount !== pay.amountPaise) throw new ApiError("CONFLICT", "Captured amount doesn't match the order");

    await tx.payment.update({ where: { id: pay.id }, data: { status: "CAPTURED", providerPaymentId: p.paymentId, method: p.method, signatureVerified: true, failureReason: null } });
    await tx.paymentLedgerEntry.create({ data: { paymentId: pay.id, bookingId: bk.id, kind: "CAPTURED", amountPaise: p.amount, meta: { paymentId: p.paymentId, via: p.via } } });

    if (bk.status === "CONFIRMED") return { bookingId: bk.id, status: bk.status, changes: [], alreadyDone: true }; // paid twice? second capture is refunded below by reconciliation
    const seats = await tx.bookingSeat.findMany({ where: { bookingId: bk.id }, select: { eventSeatId: true, eventSeat: { select: { status: true, lockId: true, seat: { select: { ordinal: true } } } } } });
    const ids = seats.map((s) => s.eventSeatId);
    // Take back any seat whose hold lapsed but that nobody else has taken; then everything must be ours.
    await tx.$executeRaw`UPDATE "EventSeat" SET status = 'LOCKED', "lockId" = ${bk.lockId}::uuid, version = version + 1, "updatedAt" = now()
      WHERE id = ANY(${ids}::uuid[]) AND status = 'AVAILABLE'`;
    const ours = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "EventSeat" WHERE id = ANY(${ids}::uuid[]) AND status = 'LOCKED' AND "lockId" = ${bk.lockId}::uuid FOR UPDATE`;

    if (ours.length !== ids.length) {
      // Some seat now belongs to someone else: release what we grabbed, flag for review, refund in full.
      await tx.$executeRaw`UPDATE "EventSeat" SET status = 'AVAILABLE', "lockId" = NULL, version = version + 1, "updatedAt" = now() WHERE id = ANY(${ids}::uuid[]) AND "lockId" = ${bk.lockId}::uuid AND status = 'LOCKED'`;
      await tx.booking.update({ where: { id: bk.id }, data: { status: "NEEDS_REVIEW" } });
      if (bk.lockId) await tx.seatLock.update({ where: { id: bk.lockId }, data: { status: "EXPIRED", releasedAt: new Date() } });
      const refund = await tx.refund.create({ data: { paymentId: pay.id, amountPaise: p.amount, reason: "SEATS_UNAVAILABLE_AFTER_HOLD_EXPIRY" } });
      await tx.paymentLedgerEntry.create({ data: { paymentId: pay.id, bookingId: bk.id, kind: "REFUND_REQUESTED", amountPaise: p.amount, meta: { refundId: refund.id } } });
      await tx.outboxEvent.create({ data: { topic: "payment.refund", aggregateId: refund.id, payload: { refundId: refund.id } } });
      await tx.outboxEvent.create({ data: { topic: "booking.needs_review", aggregateId: bk.id, payload: { bookingId: bk.id } } });
      await audit(tx, { action: "booking.needs_review", entityType: "Booking", entityId: bk.id, after: { reason: "seats lost after hold expiry", refundPaise: p.amount } });
      return { bookingId: bk.id, status: "NEEDS_REVIEW", changes: [], alreadyDone: false };
    }

    await tx.$executeRaw`UPDATE "EventSeat" SET status = 'BOOKED', "bookingId" = ${bk.id}::uuid, "lockId" = NULL, version = version + 1, "updatedAt" = now() WHERE id = ANY(${ids}::uuid[])`;
    if (bk.lockId) await tx.seatLock.update({ where: { id: bk.lockId }, data: { status: "CONVERTED", releasedAt: new Date() } });
    await tx.booking.update({ where: { id: bk.id }, data: { status: "CONFIRMED", confirmedAt: new Date() } });
    if (bk.discountId) await tx.discount.update({ where: { id: bk.discountId }, data: { usedCount: { increment: 1 } } });
    await issueTickets(tx, bk.id, bk.eventId, d.qrSecret);
    await assignGatesForBooking(tx, bk.id, d.qrSecret);
    await tx.outboxEvent.create({ data: { topic: "booking.confirmed", aggregateId: bk.id, payload: { bookingId: bk.id, userId: bk.userId } } });
    await audit(tx, { actorId: bk.userId, action: "booking.confirmed", entityType: "Booking", entityId: bk.id, after: { paymentId: p.paymentId, via: p.via } });
    return {
      bookingId: bk.id, status: "CONFIRMED", alreadyDone: false,
      changes: [{ eventId: bk.eventId, changes: seats.map((s) => [s.eventSeat.seat.ordinal, STATUS_CODE.BOOKED] as [number, number]) }],
    };
  }, { timeout: 30_000 });
}

/** Records a failed/cancelled attempt. The booking stays payable until its hold expires (customer can retry). */
export async function markFailed(db: Db | Tx, orderId: string, reason: string, status: "FAILED" | "CANCELLED" = "FAILED") {
  const pay = await db.payment.findUnique({ where: { providerOrderId: orderId } });
  if (!pay || pay.status === "CAPTURED" || pay.status === "REFUNDED") return null;
  await db.payment.update({ where: { id: pay.id }, data: { status, failureReason: reason.slice(0, 300) } });
  await db.paymentLedgerEntry.create({ data: { paymentId: pay.id, bookingId: pay.bookingId, kind: "FAILED", amountPaise: 0, meta: { reason, status } } });
  return pay.bookingId;
}

async function settle(d: PaymentDeps, gp: GatewayPayment, via: "checkout" | "webhook") {
  let p = gp;
  if (p.status === "authorized") p = await d.gateway!.capture(p.id, p.amount, p.currency); // if auto-capture is off
  if (p.status === "captured") return confirmCapturedPayment(d, { orderId: p.orderId, paymentId: p.id, amount: p.amount, method: p.method, via });
  if (p.status === "failed") { await markFailed(d.db, p.orderId, p.errorDescription ?? "Payment failed"); }
  return null;
}

/**
 * Razorpay Checkout success callback. Never trusted on its own: the signature must verify with the key
 * secret, then the payment is fetched from Razorpay and must belong to this order and amount.
 */
export async function verifyCheckout(d: PaymentDeps, user: { id: string }, body: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) {
  if (!d.gateway || !d.keySecret) throw notConfigured();
  const pay = await d.db.payment.findUnique({ where: { providerOrderId: body.razorpay_order_id }, include: { booking: { select: { userId: true, id: true } } } });
  if (!pay || pay.booking.userId !== user.id) throw new ApiError("NOT_FOUND", "Payment not found");
  if (!verifyCheckoutSignature({ orderId: body.razorpay_order_id, paymentId: body.razorpay_payment_id, signature: body.razorpay_signature }, d.keySecret)) {
    await d.db.paymentLedgerEntry.create({ data: { paymentId: pay.id, bookingId: pay.bookingId, kind: "FAILED", amountPaise: 0, meta: { reason: "INVALID_SIGNATURE" } } });
    throw new ApiError("VALIDATION", "Payment signature is invalid", { code: "INVALID_SIGNATURE" });
  }
  let gp: GatewayPayment;
  try { gp = await d.gateway.fetchPayment(body.razorpay_payment_id); }
  catch (e) {
    // Gateway unreachable: leave PENDING — the webhook (or reconciliation) will settle it.
    await d.db.payment.update({ where: { id: pay.id }, data: { status: "PENDING" } });
    return { bookingId: pay.bookingId, status: "PENDING_PAYMENT", pending: true, message: e instanceof GatewayError ? e.message : "Waiting for payment confirmation" };
  }
  if (gp.orderId !== body.razorpay_order_id || gp.amount !== pay.amountPaise) throw new ApiError("CONFLICT", "Payment doesn't match this order");
  const r = await settle(d, gp, "checkout");
  return { bookingId: pay.bookingId, status: r?.status ?? (gp.status === "failed" ? "PAYMENT_FAILED" : "PENDING_PAYMENT"), pending: !r, changes: r?.changes ?? [] };
}

/**
 * Razorpay webhook. Authenticity: HMAC of the raw body with the webhook secret. Idempotency: the gateway
 * event id is unique in PaymentWebhookEvent, so redeliveries are acknowledged and ignored.
 */
export async function handleWebhook(d: PaymentDeps, raw: Buffer, signature: string | undefined, eventIdHeader: string | undefined) {
  if (!d.webhookSecret) throw notConfigured();
  const valid = verifyWebhookSignature(raw, signature, d.webhookSecret);
  let body: { event?: string; payload?: { payment?: { entity?: Record<string, unknown> }; refund?: { entity?: Record<string, unknown> } } } = {};
  try { body = JSON.parse(raw.toString("utf8")); } catch { /* recorded below */ }
  const providerEventId = eventIdHeader || `nohdr_${valid ? "v" : "x"}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  try {
    await d.db.paymentWebhookEvent.create({ data: { providerEventId, eventType: String(body.event ?? "unknown"), payload: (body as object) ?? {}, signatureValid: valid } });
  } catch (e) {
    if (e instanceof P.PrismaClientKnownRequestError && e.code === "P2002") return { duplicate: true, changes: [] as InventoryChange[] };
    throw e;
  }
  if (!valid) throw new ApiError("VALIDATION", "Invalid webhook signature", { code: "INVALID_SIGNATURE" });

  let changes: InventoryChange[] = [];
  try {
    const pe = body.payload?.payment?.entity as { id?: string; order_id?: string; amount?: number; currency?: string; status?: string; method?: string; error_description?: string } | undefined;
    switch (body.event) {
      case "payment.captured":
      case "order.paid":
      case "payment.authorized":
        if (pe?.id && pe.order_id && typeof pe.amount === "number") {
          const r = await settle(d, { id: pe.id, orderId: pe.order_id, amount: pe.amount, currency: pe.currency ?? "INR", status: (pe.status as GatewayPayment["status"]) ?? "captured", method: pe.method }, "webhook");
          changes = r?.changes ?? [];
        }
        break;
      case "payment.failed":
        if (pe?.order_id) await markFailed(d.db, pe.order_id, pe.error_description ?? "Payment failed");
        break;
      case "refund.processed": {
        const re = body.payload?.refund?.entity as { id?: string } | undefined;
        if (re?.id) await d.db.refund.updateMany({ where: { providerRefundId: re.id }, data: { status: "PROCESSED", processedAt: new Date() } });
        break;
      }
    }
    await d.db.paymentWebhookEvent.update({ where: { providerEventId }, data: { processedAt: new Date() } });
  } catch (e) {
    await d.db.paymentWebhookEvent.update({ where: { providerEventId }, data: { error: (e as Error).message.slice(0, 500) } });
    throw e;
  }
  return { duplicate: false, changes };
}

/** Customer-reported cancel/dismiss of the Razorpay modal. */
export async function recordCancelled(db: Db, user: { id: string }, orderId: string, reason: string) {
  const pay = await db.payment.findUnique({ where: { providerOrderId: orderId }, include: { booking: { select: { userId: true } } } });
  if (!pay || pay.booking.userId !== user.id) throw new ApiError("NOT_FOUND", "Payment not found");
  await markFailed(db, orderId, reason, "CANCELLED");
}
