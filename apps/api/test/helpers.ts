import request from "supertest";
import { createPrisma, type Db } from "@stadia/database";
import { seedDemoData } from "../../../packages/database/src/seed";
import { loadConfig } from "../src/config";
import { createApp, type AppOptions } from "../src/app";
import { hashPassword } from "../src/lib/password";

export const ORIGIN = "http://localhost:3000";
export const DEMO_PASSWORD = "StadiaDemo2026";

export function testConfig(extra: Record<string, string> = {}) {
  return loadConfig({ NODE_ENV: "test", DATABASE_URL: process.env.DATABASE_URL, JWT_SECRET: "test-secret-test-secret-test-secret-1234", QR_SECRET: "qr-test-secret-qr-test-secret-qr-test-1234", ...extra });
}

/** Static venue tables survive resets (regenerating ~95k seats per test file would be slow). */
const STATIC = new Set(["_prisma_migrations", "Stadium", "StadiumLayout", "Stand", "Block", "SeatingRow", "Seat", "Gate", "GateSectionAccess", "AccessNode", "AccessEdge", "GateRoute", "Team"]);
export const FB_EVENT = "DEMO-FB-CHF-KOK", CR_EVENT = "DEMO-CRI-ODW-BGT";

/** Wipes all transactional tables (TRUNCATE bypasses the append-only audit trigger), then seeds demo data. */
export async function resetDb(db: Db, withUsers = true, inventoryFor = [FB_EVENT, CR_EVENT]) {
  const rows = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  const wipe = rows.map((r) => r.tablename).filter((t) => !STATIC.has(t));
  await db.$executeRawUnsafe(`TRUNCATE ${wipe.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await seedDemoData(db, { ...(withUsers ? { users: { password: DEMO_PASSWORD, hash: hashPassword } } : {}), inventoryFor, fixtures: ["UCL-2627-MD7-MUN-FCB"] });
}

export function setup(opts: AppOptions = {}, extraConfig: Record<string, string> = {}) {
  const db = createPrisma(process.env.DATABASE_URL);
  const app = createApp(db, testConfig(extraConfig), { logger: false, gateway: null, ...opts });
  return { db, app };
}

/* ---------- payment test double (tests only — never used by the product) ---------- */
import type { GatewayPayment, PaymentGateway } from "@stadia/payment-engine";
import { sign } from "@stadia/payment-engine";
export const KEY_SECRET = "rzp_test_secret_for_tests_only", WEBHOOK_SECRET = "whsec_for_tests_only";
export const PAY_CONFIG = { RAZORPAY_KEY_ID: "rzp_test_TESTKEY", RAZORPAY_KEY_SECRET: KEY_SECRET, RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET };
export class TestGateway implements PaymentGateway {
  readonly name = "TEST"; readonly keyId = "rzp_test_TESTKEY";
  orders = new Map<string, { amount: number; currency: string }>();
  payments = new Map<string, GatewayPayment>();
  refunds: { paymentId: string; amount: number }[] = [];
  private n = 0;
  async createOrder(p: { amount: number; currency: string; receipt: string }) { const id = `order_T${++this.n}${Date.now()}`; this.orders.set(id, p); return { id, amount: p.amount, currency: p.currency, receipt: p.receipt, status: "created" }; }
  /** Simulates the customer completing (or failing) Razorpay Checkout. Returns what Checkout hands the browser. */
  pay(orderId: string, status: GatewayPayment["status"] = "captured") {
    const o = this.orders.get(orderId)!; const id = `pay_T${++this.n}`;
    this.payments.set(id, { id, orderId, amount: o.amount, currency: o.currency, status, method: "upi", errorDescription: status === "failed" ? "Card declined (test)" : undefined });
    return { razorpay_order_id: orderId, razorpay_payment_id: id, razorpay_signature: sign.checkout(orderId, id, KEY_SECRET) };
  }
  async fetchPayment(id: string) { const p = this.payments.get(id); if (!p) throw new Error("no payment"); return p; }
  async capture(id: string) { const p = this.payments.get(id)!; p.status = "captured"; return p; }
  async refund(paymentId: string, amount: number) { this.refunds.push({ paymentId, amount }); return { id: `rfnd_T${++this.n}`, paymentId, amount, status: "processed" }; }
}
export function webhookBody(event: string, p: GatewayPayment) {
  return JSON.stringify({ event, payload: { payment: { entity: { id: p.id, order_id: p.orderId, amount: p.amount, currency: p.currency, status: p.status, method: p.method } } } });
}
export const signWebhook = (body: string) => sign.webhook(body, WEBHOOK_SECRET);

export async function signIn(app: ReturnType<typeof createApp>, email: string, password = DEMO_PASSWORD) {
  const agent = request.agent(app);
  const res = await agent.post("/api/v1/auth/login").set("Origin", ORIGIN).send({ email, password });
  if (res.status !== 200) throw new Error(`login ${email} failed: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}
