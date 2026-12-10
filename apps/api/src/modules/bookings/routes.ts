import { Router } from "express";
import { z } from "zod";
import type { Db } from "@stadia/database";
import { requireAuth } from "../../middleware/auth";
import { parse } from "../../middleware/validate";
import type { Bus } from "../../lib/bus";
import { checkout, getBooking, listMyBookings } from "./service";
import { cancelBooking } from "./cancel";

const checkoutBody = z.object({ lockId: z.string().uuid(), discountCode: z.string().trim().max(40).optional().transform((v) => v || undefined), idempotencyKey: z.string().min(8).max(80) });

export function bookingRoutes(db: Db, bus: Bus) {
  const r = Router();
  r.post("/checkout", requireAuth, async (req, res) => { res.status(201).json({ booking: await checkout(db, req.user!, parse(checkoutBody, req.body)) }); });
  r.get("/:id", requireAuth, async (req, res) => { res.json({ booking: await getBooking(db, req.user!, parse(z.string().uuid(), req.params.id)) }); });
  r.post("/:id/cancel", requireAuth, async (req, res) => {
    const out = await cancelBooking(db, req.user!, parse(z.string().uuid(), req.params.id), req.ip);
    out.changes.forEach((c) => bus.inventory(c));
    res.json({ refundPaise: out.refundPaise, refundId: out.refundId });
  });
  return r;
}
export function meRoutes(db: Db) {
  const r = Router();
  r.get("/bookings", requireAuth, async (req, res) => { res.json({ items: await listMyBookings(db, req.user!) }); });
  return r;
}
