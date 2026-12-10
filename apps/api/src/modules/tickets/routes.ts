import { Router } from "express";
import { z } from "zod";
import type { Db } from "@stadia/database";
import { requireAuth } from "../../middleware/auth";
import { parse } from "../../middleware/validate";
import { getTicket, listMyTickets } from "./service";
import { getGatePass } from "../gates/service";
import { ticketPdf } from "./pdf";

export function ticketRoutes(db: Db, qrSecret: string) {
  const r = Router();
  const id = (v: unknown) => parse(z.string().uuid(), v);
  r.get("/:id", requireAuth, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const ticketId = id(req.params.id);
    res.json({ ticket: await getTicket(db, req.user!, ticketId, qrSecret), gatePass: await getGatePass(db, req.user!, ticketId, qrSecret) });
  });
  r.get("/:id/gate-pass", requireAuth, async (req, res) => { res.setHeader("Cache-Control", "no-store"); res.json(await getGatePass(db, req.user!, id(req.params.id), qrSecret)); });
  r.get("/:id/gate-route", requireAuth, async (req, res) => { const p = await getGatePass(db, req.user!, id(req.params.id), qrSecret); res.json({ gate: p.gate, route: p.route, window: p.window }); });
  r.get("/:id/pdf", requireAuth, async (req, res) => {
    const ticketId = id(req.params.id);
    const t = await getTicket(db, req.user!, ticketId, qrSecret), pass = await getGatePass(db, req.user!, ticketId, qrSecret);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="STADIA-${t.reference}.pdf"`);
    res.setHeader("Cache-Control", "no-store");
    res.send(await ticketPdf(t, pass));
  });
  return r;
}
export function myTicketRoutes(db: Db) {
  const r = Router();
  r.get("/tickets", requireAuth, async (req, res) => { res.json({ items: await listMyTickets(db, req.user!) }); });
  return r;
}
