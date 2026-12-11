import { Router } from "express";
import { z } from "zod";
import type { Db } from "@stadia/database";
import { requireAuth } from "../../middleware/auth";
import { parse } from "../../middleware/validate";
import type { Bus } from "../../lib/bus";
import { autoLock, createLock, getAvailability, getLock, releaseLock } from "./service";
import { SEAT_CATEGORIES } from "@stadia/shared";

const lockBody = z.object({
  eventId: z.string().min(1).max(80),
  seatCodes: z.array(z.string().min(3).max(40)).min(1).max(20),
  idempotencyKey: z.string().min(8).max(80),
});

export function eventSeatRoutes(db: Db) {
  const r = Router({ mergeParams: true });
  r.get("/", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(await getAvailability(db, (req.params as { id: string }).id, req.user?.id));
  });
  return r;
}

export function lockRoutes(db: Db, bus: Bus) {
  const r = Router();
  r.post("/", requireAuth, async (req, res) => {
    const { lock, changes } = await createLock(db, req.user!, parse(lockBody, req.body));
    changes.forEach((c) => bus.inventory(c));
    res.status(201).json({ lock });
  });
  /** 2D booking: best available adjacent seats in a section. */
  r.post("/auto", requireAuth, async (req, res) => {
    const body = parse(z.object({ eventId: z.string().min(1).max(80), blockCode: z.string().min(2).max(20), category: z.enum(SEAT_CATEGORIES), quantity: z.number().int().min(1).max(20), idempotencyKey: z.string().min(8).max(80) }), req.body);
    const { lock, changes } = await autoLock(db, req.user!, body);
    changes.forEach((c) => bus.inventory(c));
    res.status(201).json({ lock });
  });
  r.get("/:id", requireAuth, async (req, res) => { res.json({ lock: await getLock(db, req.user!, parse(z.string().uuid(), req.params.id)) }); });
  r.delete("/:id", requireAuth, async (req, res) => {
    (await releaseLock(db, req.user!, parse(z.string().uuid(), req.params.id))).forEach((c) => bus.inventory(c));
    res.status(204).end();
  });
  return r;
}
