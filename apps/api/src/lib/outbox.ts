import type { Db } from "@stadia/database";
import type { PaymentGateway } from "@stadia/payment-engine";
import type { Config } from "../config";

const BACKOFF = [10, 30, 120, 600, 1800]; // seconds

/**
 * Transactional-outbox worker: delivers side effects written in the same transaction as the state
 * change (emails, refunds). At-least-once with exponential backoff; handlers are idempotent.
 */
export function startOutbox(db: Db, cfg: Config, gateway: PaymentGateway | null, log: (msg: string, extra?: object) => void, intervalMs = 3000) {
  let busy = false;
  const tick = async () => {
    if (busy) return; busy = true;
    try {
      const due = await db.outboxEvent.findMany({ where: { status: "PENDING", nextAttemptAt: { lte: new Date() } }, orderBy: { createdAt: "asc" }, take: 20 });
      for (const ev of due) {
        const claimed = await db.outboxEvent.updateMany({ where: { id: ev.id, status: "PENDING" }, data: { status: "PROCESSING", attempts: { increment: 1 } } });
        if (!claimed.count) continue;
        try {
          await handle(db, cfg, gateway, ev.topic, ev.payload as Record<string, string>);
          await db.outboxEvent.update({ where: { id: ev.id }, data: { status: "DONE", processedAt: new Date(), lastError: null } });
        } catch (e) {
          const attempts = ev.attempts + 1, delay = BACKOFF[Math.min(attempts - 1, BACKOFF.length - 1)]!;
          await db.outboxEvent.update({ where: { id: ev.id }, data: { status: attempts >= 8 ? "FAILED" : "PENDING", lastError: (e as Error).message.slice(0, 500), nextAttemptAt: new Date(Date.now() + delay * 1000) } });
          log("outbox handler failed", { topic: ev.topic, id: ev.id, err: (e as Error).message });
        }
      }
    } finally { busy = false; }
  };
  const t = setInterval(() => void tick().catch((e) => log("outbox tick failed", { err: String(e) })), intervalMs);
  return { stop: () => clearInterval(t), tick };
}

async function handle(db: Db, cfg: Config, gateway: PaymentGateway | null, topic: string, p: Record<string, string>) {
  switch (topic) {
    case "booking.confirmed": {
      const b = await db.booking.findUniqueOrThrow({ where: { id: p.bookingId! }, include: { user: true, event: true, tickets: true } });
      const n = await db.notification.create({ data: { userId: b.userId, template: "booking.confirmed", payload: { bookingId: b.id, reference: b.reference, event: b.event.title, tickets: b.tickets.length } } });
      await sendEmail(db, cfg, n.id, b.user.email, `Your STADIA tickets — ${b.event.title} (TEST MODE)`,
        `<p>Hi ${escapeHtml(b.user.name)},</p><p>Booking <b>${b.reference}</b> is confirmed: ${b.tickets.length} ticket(s) for <b>${escapeHtml(b.event.title)}</b>.</p><p>Open your tickets in STADIA to see your gate, route and the gate-entry QR.</p><p><i>TEST MODE — demo event, no real tickets or payments.</i></p>`);
      return;
    }
    case "notification.send": {
      const pending = await db.notification.findMany({ where: { status: "PENDING" }, include: { user: true }, take: 20 });
      for (const n of pending) await sendEmail(db, cfg, n.id, n.user.email, "STADIA update (TEST MODE)", `<p>${escapeHtml(n.template)}: ${escapeHtml(JSON.stringify(n.payload))}</p>`);
      return;
    }
    case "payment.refund": {
      const r = await db.refund.findUniqueOrThrow({ where: { id: p.refundId! }, include: { payment: true } });
      if (r.status === "PROCESSED" || r.providerRefundId) return;
      if (!gateway || !r.payment.providerPaymentId) throw new Error("Refund pending: payment gateway not configured");
      const gr = await gateway.refund(r.payment.providerPaymentId, r.amountPaise, { refundId: r.id, mode: "TEST" });
      const full = r.amountPaise >= r.payment.amountPaise;
      await db.$transaction([
        db.refund.update({ where: { id: r.id }, data: { providerRefundId: gr.id, status: gr.status === "processed" ? "PROCESSED" : "PROCESSING", processedAt: gr.status === "processed" ? new Date() : null } }),
        db.payment.update({ where: { id: r.paymentId }, data: { status: full ? "REFUNDED" : "PARTIALLY_REFUNDED" } }),
        db.paymentLedgerEntry.create({ data: { paymentId: r.paymentId, bookingId: r.payment.bookingId, kind: "REFUNDED", amountPaise: r.amountPaise, meta: { providerRefundId: gr.id } } }),
      ]);
      return;
    }
    default: return; // booking.needs_review, gate.unassigned: surfaced in admin views
  }
}

async function sendEmail(db: Db, cfg: Config, notificationId: string, to: string, subject: string, html: string) {
  if (!cfg.RESEND_API_KEY) { await db.notification.update({ where: { id: notificationId }, data: { status: "SKIPPED", error: "RESEND_API_KEY not configured" } }); return; }
  const res = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${cfg.RESEND_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ from: "STADIA <onboarding@resend.dev>", to, subject, html }), signal: AbortSignal.timeout(15_000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) { await db.notification.update({ where: { id: notificationId }, data: { status: "FAILED", error: JSON.stringify(body).slice(0, 300) } }); throw new Error(`Resend ${res.status}`); }
  await db.notification.update({ where: { id: notificationId }, data: { status: "SENT", sentAt: new Date(), providerId: (body as { id?: string }).id } });
}
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
