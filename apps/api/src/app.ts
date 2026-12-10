import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { pinoHttp } from "pino-http";
import { randomUUID } from "node:crypto";
import type { Db } from "@stadia/database";
import type { Config } from "./config";
import { sessionTools } from "./lib/session";
import { errorHandler, notFound } from "./lib/errors";
import { csrfGuard } from "./middleware/csrf";
import { loadUser } from "./middleware/auth";
import { authRoutes } from "./modules/auth/routes";
import { eventRoutes } from "./modules/events/routes";
import { adminRoutes } from "./modules/admin/routes";
import { RazorpayGateway, type PaymentGateway } from "@stadia/payment-engine";
import { Bus } from "./lib/bus";
import { eventSeatRoutes, lockRoutes } from "./modules/inventory/routes";
import { bookingRoutes, meRoutes } from "./modules/bookings/routes";
import { paymentRoutes, webhookRoute } from "./modules/payments/routes";
import { myTicketRoutes, ticketRoutes } from "./modules/tickets/routes";
import { adminGateRoutes, gateRoutes } from "./modules/gates/routes";

export interface AppOptions {
  rateLimits?: { loginFailures: number; registers: number };
  logger?: boolean;
  /** Tests inject a gateway double; production builds Razorpay from config (null = not configured). */
  gateway?: PaymentGateway | null;
  bus?: Bus;
}

export function gatewayFromConfig(cfg: Config): PaymentGateway | null {
  return cfg.RAZORPAY_KEY_ID && cfg.RAZORPAY_KEY_SECRET ? new RazorpayGateway(cfg.RAZORPAY_KEY_ID, cfg.RAZORPAY_KEY_SECRET) : null;
}

export function createApp(db: Db, cfg: Config, opts: AppOptions = {}) {
  const app = express();
  const sessions = sessionTools(cfg);
  const bus = opts.bus ?? new Bus();
  const gateway = opts.gateway !== undefined ? opts.gateway : gatewayFromConfig(cfg);
  const pay = { db, gateway, keySecret: cfg.RAZORPAY_KEY_SECRET, webhookSecret: cfg.RAZORPAY_WEBHOOK_SECRET, qrSecret: cfg.QR_SECRET };
  app.disable("x-powered-by");
  app.set("trust proxy", "loopback"); // the Next.js apps proxy /api on the same host
  app.use(helmet());
  if (opts.logger !== false) {
    app.use(pinoHttp({
      level: cfg.LOG_LEVEL,
      genReqId: (req, res) => { const id = (req.headers["x-request-id"] as string) || randomUUID(); res.setHeader("x-request-id", id); return id; },
      redact: ["req.headers.cookie", "req.headers.authorization", 'res.headers["set-cookie"]', "req.body.password"],
    }));
  }
  // Razorpay webhook: raw body (signature is over the exact bytes), no cookies, own authentication.
  app.use("/api/v1/payments/webhooks", webhookRoute(pay, bus));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use(csrfGuard(cfg.webOrigins));
  app.use(loadUser(db, sessions));

  const v1 = express.Router();
  v1.get("/health", async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ ok: true, paymentsConfigured: !!gateway, webhooksConfigured: !!cfg.RAZORPAY_WEBHOOK_SECRET, testMode: true });
  });
  v1.use("/auth", authRoutes(db, sessions, opts.rateLimits));
  v1.use("/events/:id/seats", eventSeatRoutes(db));
  v1.use("/events", eventRoutes(db));
  v1.use("/seat-locks", lockRoutes(db, bus));
  v1.use("/bookings", bookingRoutes(db, bus));
  v1.use("/me", meRoutes(db));
  v1.use("/me", myTicketRoutes(db));
  v1.use("/payments", paymentRoutes(pay, bus));
  v1.use("/tickets", ticketRoutes(db, cfg.QR_SECRET));
  v1.use("/gate", gateRoutes(db));
  v1.use("/admin", adminGateRoutes(db, cfg.QR_SECRET));
  v1.use("/admin", adminRoutes(db));
  app.use("/api/v1", v1);

  app.use(notFound);
  app.use(errorHandler);
  return Object.assign(app, { bus, gateway });
}
