/**
 * END-TO-END TEST HARNESS — never used in production. Runs the real API against the `stadia_test`
 * database on :4100 with the TestGateway standing in for Razorpay (so browser tests can complete a
 * payment without real keys), plus two test-only routes under /api/v1/__test. The product API has no
 * such routes and refuses to "succeed" a payment without a verified Razorpay signature.
 */
import express from "express";
import { createServer } from "node:http";
import { createPrisma } from "@stadia/database";
import { loadConfig } from "../src/config";
import { createApp } from "../src/app";
import { attachRealtime } from "../src/realtime";
import { PAY_CONFIG, TestGateway, resetDb } from "./helpers";

const url = "postgresql://stadia:stadia_dev@127.0.0.1:15432/stadia_test";
const cfg = loadConfig({ NODE_ENV: "test", DATABASE_URL: url, PORT: "4100", JWT_SECRET: "e2e-secret-e2e-secret-e2e-secret-12345", QR_SECRET: "e2e-qr-secret-e2e-qr-secret-e2e-qr-1234", WEB_ORIGINS: "http://localhost:3010,http://localhost:3012", ...PAY_CONFIG });
const db = createPrisma(url);
await resetDb(db);
const gw = new TestGateway();
const app = createApp(db, cfg, { gateway: gw, logger: false });
const outer = express();
outer.post("/api/v1/__test/pay", express.json(), (req, res) => { res.json(gw.pay(String(req.body.orderId))); });
outer.post("/api/v1/__test/open-window", express.json(), async (req, res) => {
  const n = await db.gateCredential.updateMany({ where: { ticketId: String(req.body.ticketId), status: "ACTIVE" }, data: { entryOpensAt: new Date(Date.now() - 3600_000), entryClosesAt: new Date(Date.now() + 3600_000), expiresAt: new Date(Date.now() + 7200_000) } });
  res.json({ updated: n.count });
});
outer.use(app);
const server = createServer(outer);
attachRealtime(server, app.bus, cfg.webOrigins);
server.listen(4100, () => console.log("E2E harness API on :4100 (stadia_test, TestGateway)"));
