import { Router } from "express";
import type { Db } from "@stadia/database";
import { eventsQuerySchema } from "@stadia/shared";
import { parse } from "../../middleware/validate";
import { getEvent, listEvents } from "./service";

export function eventRoutes(db: Db) {
  const r = Router();
  r.get("/", async (req, res) => { res.json(await listEvents(db, parse(eventsQuerySchema, req.query))); });
  r.get("/:id", async (req, res) => { res.json({ event: await getEvent(db, req.params.id) }); });
  return r;
}
