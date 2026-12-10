import express, { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth";
import { parse } from "../../middleware/validate";
import type { Bus } from "../../lib/bus";
import { createOrder, handleWebhook, recordCancelled, verifyCheckout, type PaymentDeps } from "./service";

const verifyBody = z.object({ razorpay_order_id: z.string().min(5).max(64), razorpay_payment_id: z.string().min(5).max(64), razorpay_signature: z.string().min(16).max(256) });

export function paymentRoutes(d: PaymentDeps, bus: Bus) {
  const r = Router();
  r.get("/config", (_req, res) => { res.json({ configured: !!d.gateway, testMode: true, keyId: d.gateway?.keyId ?? null }); });
  r.post("/orders", requireAuth, async (req, res) => { res.status(201).json({ order: await createOrder(d, req.user!, parse(z.object({ bookingId: z.string().uuid() }), req.body).bookingId) }); });
  r.post("/verify", requireAuth, async (req, res) => {
    const out = await verifyCheckout(d, req.user!, parse(verifyBody, req.body));
    (out.changes ?? []).forEach((c) => bus.inventory(c));
    res.json({ bookingId: out.bookingId, status: out.status, pending: out.pending });
  });
  r.post("/cancelled", requireAuth, async (req, res) => {
    const b = parse(z.object({ orderId: z.string().min(5).max(64), reason: z.string().max(200).default("Checkout closed by customer") }), req.body);
    await recordCancelled(d.db, req.user!, b.orderId, b.reason); res.status(204).end();
  });
  return r;
}

/** Mounted BEFORE express.json(): the signature is computed over the exact raw bytes. */
export function webhookRoute(d: PaymentDeps, bus: Bus) {
  const r = Router();
  r.post("/razorpay", express.raw({ type: "*/*", limit: "256kb" }), async (req, res) => {
    const out = await handleWebhook(d, req.body as Buffer, req.header("x-razorpay-signature"), req.header("x-razorpay-event-id"));
    out.changes.forEach((c) => bus.inventory(c));
    res.json({ ok: true, duplicate: out.duplicate });
  });
  return r;
}
