import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Db } from "@stadia/database";
import { assertRole, requireRole } from "../../middleware/auth";
import { parse } from "../../middleware/validate";
import { gateDashboard, verifyAtGate } from "./verify";
import { reassignGate } from "./service";

const verifyBody = z.object({
  token: z.string().min(4).max(200),
  latitude: z.number().min(-90).max(90).optional(), longitude: z.number().min(-180).max(180).optional(), accuracyM: z.number().min(0).max(100_000).optional(),
  idempotencyKey: z.string().min(8).max(80),
});
const creds = (req: import("express").Request) => ({ deviceCode: req.header("x-device-code") ?? undefined, secret: req.header("x-device-secret") ?? undefined });

/** Scanner API: staff session (GATE_STAFF / GATE_MANAGER) AND a registered device are both required. */
export function gateRoutes(db: Db) {
  const r = Router();
  const perDevice = rateLimit({ windowMs: 60_000, limit: 240, keyGenerator: (req) => "dev:" + (req.header("x-device-code") ?? "none"), validate: false, handler: (_q, s) => s.status(429).json({ error: { code: "RATE_LIMITED", message: "Too many scans from this device" } }) });
  r.post("/verify", requireRole("GATE_STAFF", "GATE_MANAGER"), perDevice, async (req, res) => {
    assertRole(req.user, "GATE_STAFF", "GATE_MANAGER");
    res.json(await verifyAtGate(db, req.user, creds(req), parse(verifyBody, req.body)));
  });
  r.get("/dashboard", requireRole("GATE_STAFF", "GATE_MANAGER"), async (req, res) => { res.json(await gateDashboard(db, creds(req))); });
  r.get("/scans", requireRole("GATE_STAFF", "GATE_MANAGER"), async (req, res) => { res.json({ items: (await gateDashboard(db, creds(req))).recent }); });
  return r;
}

export function adminGateRoutes(db: Db, qrSecret: string) {
  const r = Router();
  r.patch("/tickets/:id/gate", requireRole("GATE_MANAGER"), async (req, res) => {
    assertRole(req.user, "GATE_MANAGER");
    const b = parse(z.object({ gateId: z.string().uuid(), reason: z.string().trim().min(3).max(200) }), req.body);
    res.json(await reassignGate(db, req.user, parse(z.string().uuid(), req.params.id), b.gateId, b.reason, qrSecret, req.ip));
  });
  return r;
}
