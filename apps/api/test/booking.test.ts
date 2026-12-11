import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { ARENA_CONFIG, arenaLayout, layoutHash, seatCategory } from "@stadia/stadium-engine";
import { ticketTaxPaise } from "@stadia/shared";
import { sweepExpired } from "../src/modules/inventory/service";
import { FB_EVENT, ORIGIN, PAY_CONFIG, TestGateway, resetDb, setup, signIn, signWebhook, webhookBody } from "./helpers";

const gw = new TestGateway();
const { db, app } = setup({ gateway: gw }, PAY_CONFIG);
const noPay = setup({ gateway: null }).app;
const L = arenaLayout(ARENA_CONFIG.FOOTBALL);
const cat = (i: number) => seatCategory(L.seats[i]!, L.blocks[L.seats[i]!.blockIndex]!);
/** Seats far apart per test so cases never collide. */
const pick = (from: number, n = 1, c?: string) => { const out: string[] = []; for (let i = from; out.length < n; i++) if (!c || cat(i) === c) out.push(L.seats[i]!.code); return out; };
let key = 0; const k = () => `idem-${Date.now()}-${++key}`;
let fan: request.Agent, eventId: string;

beforeAll(async () => {
  await resetDb(db);
  fan = await signIn(app, "fan@stadia.test");
  eventId = (await request(app).get(`/api/v1/events/${FB_EVENT}`)).body.event.id;
});
afterAll(() => db.$disconnect());

async function hold(agent: request.Agent, codes: string[]) {
  return agent.post("/api/v1/seat-locks").set("Origin", ORIGIN).send({ eventId, seatCodes: codes, idempotencyKey: k() });
}
async function newCustomer(i: number) {
  const a = request.agent(app);
  await a.post("/api/v1/auth/register").set("Origin", ORIGIN).send({ name: `Buyer ${i}`, email: `buyer${i}.${Date.now()}@example.com`, password: "goodpass123" });
  return a;
}
async function book(agent: request.Agent, codes: string[]) {
  const lock = (await hold(agent, codes)).body.lock;
  const booking = (await agent.post("/api/v1/bookings/checkout").set("Origin", ORIGIN).send({ lockId: lock.id, idempotencyKey: k() })).body.booking;
  const order = (await agent.post("/api/v1/payments/orders").set("Origin", ORIGIN).send({ bookingId: booking.id })).body.order;
  return { lock, booking, order };
}
const statusAt = async (ordinal: number) => Buffer.from((await request(app).get(`/api/v1/events/${FB_EVENT}/seats`)).body.statuses, "base64")[ordinal];

describe("inventory and holds (mandatory 4–7)", () => {
  it("serves one status per seat with the layout fingerprint the browser checks", async () => {
    const res = await request(app).get(`/api/v1/events/${FB_EVENT}/seats`);
    expect(res.status).toBe(200);
    expect(res.body.layout.hash).toBe(layoutHash(L));
    expect(Buffer.from(res.body.statuses, "base64").length).toBe(L.seats.length);
    expect(res.body.layout.configKey).toBe(ARENA_CONFIG.FOOTBALL);
  });

  it("holds available seats atomically and shows them locked (and as mine)", async () => {
    const codes = pick(100, 2);
    const res = await hold(fan, codes);
    expect(res.status).toBe(201);
    expect(res.body.lock.seats.map((s: { code: string }) => s.code).sort()).toEqual([...codes].sort());
    expect(res.body.lock.seats[0].pricePaise).toBeGreaterThan(0);
    expect(await statusAt(L.seats.findIndex((s) => s.code === codes[0]))).toBe(1);
    const mine = (await fan.get(`/api/v1/events/${FB_EVENT}/seats`)).body;
    expect(mine.mine.length).toBe(2); expect(mine.myLock.id).toBe(res.body.lock.id);
  });

  it("is idempotent per key, rejects unknown seats, too many seats and anonymous users", async () => {
    const key1 = k(), codes = pick(300);
    const a = await fan.post("/api/v1/seat-locks").set("Origin", ORIGIN).send({ eventId, seatCodes: codes, idempotencyKey: key1 });
    const b = await fan.post("/api/v1/seat-locks").set("Origin", ORIGIN).send({ eventId, seatCodes: codes, idempotencyKey: key1 });
    expect(b.body.lock.id).toBe(a.body.lock.id);
    expect((await hold(fan, ["ARF-ZZ99-L-01-001"])).status).toBe(400);
    expect((await hold(fan, pick(400, 11))).status).toBe(400);
    expect((await request(app).post("/api/v1/seat-locks").send({ eventId, seatCodes: pick(500), idempotencyKey: k() })).status).toBe(401);
  });

  it("a new hold replaces the customer's previous hold for the event", async () => {
    const first = (await hold(fan, pick(600))).body.lock;
    const second = (await hold(fan, pick(700))).body.lock;
    expect((await fan.get(`/api/v1/seat-locks/${first.id}`)).body.lock.status).toBe("RELEASED");
    expect(await statusAt(first.seats[0].ordinal)).toBe(0);
    expect(second.status).toBe("ACTIVE");
  });

  it("mandatory 6: twelve customers racing for the same seat — exactly one wins", async () => {
    const agents = await Promise.all(Array.from({ length: 12 }, (_, i) => newCustomer(i)));
    const seat = pick(900);
    const res = await Promise.all(agents.map((a) => hold(a, seat)));
    expect(res.filter((r) => r.status === 201)).toHaveLength(1);
    const losers = res.filter((r) => r.status === 409);
    expect(losers).toHaveLength(11);
    expect(losers[0]!.body.error.details.unavailable).toEqual(seat);
    expect(await db.eventSeat.count({ where: { status: "LOCKED", seat: { code: seat[0] } } })).toBe(1);
  });

  it("overlapping multi-seat holds are all-or-nothing", async () => {
    const [a, b] = await Promise.all([newCustomer(50), newCustomer(51)]);
    const s = pick(1200, 3);
    const [r1, r2] = await Promise.all([hold(a, [s[0]!, s[1]!]), hold(b, [s[1]!, s[2]!])]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    const loserFirst = r1.status === 409 ? s[0]! : s[2]!; // the loser's non-contested seat must not be held
    expect(await db.eventSeat.count({ where: { status: "LOCKED", seat: { code: loserFirst } } })).toBe(0);
  });

  it("mandatory 7: expired holds release inventory (reads at once, sweeper persists)", async () => {
    const other = await newCustomer(60);
    const lock = (await hold(other, pick(1500))).body.lock;
    await db.seatLock.update({ where: { id: lock.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await statusAt(lock.seats[0].ordinal)).toBe(0); // shown available before the sweep
    const changes = await sweepExpired(db);
    expect(changes.find((c) => c.eventId === eventId)?.changes).toContainEqual([lock.seats[0].ordinal, 0]);
    expect((await db.seatLock.findUniqueOrThrow({ where: { id: lock.id } })).status).toBe("EXPIRED");
    expect((await hold(fan, [lock.seats[0].code])).status).toBe(201);
  });
});

describe("2D booking: best available seats in a section", () => {
  it("holds adjacent seats of the chosen class in the chosen block, and reports shortage", async () => {
    const a = await newCustomer(200);
    const blk = L.blocks.find((b) => b.sectionCode === "S" && b.tierCode === "U")!;
    const res = await a.post("/api/v1/seat-locks/auto").set("Origin", ORIGIN).send({ eventId, blockCode: blk.code, category: "UPPER", quantity: 4, idempotencyKey: k() });
    expect(res.status, JSON.stringify(res.body) + " block " + blk.code).toBe(201);
    const seats = res.body.lock.seats as { block: string; row: number; seat: number; category: string }[];
    expect(seats).toHaveLength(4);
    expect(new Set(seats.map((s) => s.block))).toEqual(new Set([blk.code]));
    expect(new Set(seats.map((s) => s.row)).size).toBe(1);
    const nums = seats.map((s) => s.seat).sort((x, y) => x - y);
    expect(nums[3]! - nums[0]!).toBe(3); // adjacent
    expect(seats.every((s) => s.category === "UPPER")).toBe(true);
    // Two fans asking at once get different seats.
    const [b, c] = await Promise.all([newCustomer(201), newCustomer(202)]);
    const [r1, r2] = await Promise.all([b, c].map((x) => x.post("/api/v1/seat-locks/auto").set("Origin", ORIGIN).send({ eventId, blockCode: blk.code, category: "UPPER", quantity: 2, idempotencyKey: k() })));
    expect([r1!.status, r2!.status]).toEqual([201, 201]);
    const codes = [...r1!.body.lock.seats, ...r2!.body.lock.seats].map((s: { code: string }) => s.code);
    expect(new Set(codes).size).toBe(4);
    const none = await a.post("/api/v1/seat-locks/auto").set("Origin", ORIGIN).send({ eventId, blockCode: blk.code, category: "VIP", quantity: 1, idempotencyKey: k() });
    expect(none.status).toBe(409);
  });
});

describe("checkout and pricing", () => {
  it("prices from the database with GST and the DEMO10 discount; totals add up", async () => {
    const codes = [...pick(2000, 1, "GENERAL"), ...pick(2000, 1, "LOWER")];
    const lock = (await hold(fan, codes)).body.lock;
    const res = await fan.post("/api/v1/bookings/checkout").set("Origin", ORIGIN).send({ lockId: lock.id, discountCode: "demo10", idempotencyKey: k(), totalPaise: 1 });
    expect(res.status).toBe(201);
    const b = res.body.booking;
    expect(b.subtotalPaise).toBe(49_900 + 129_900);
    expect(b.discountPaise).toBe(Math.floor(179_800 * 0.1));
    const lowerAfter = 129_900 - b.seats.find((s: { category: string }) => s.category === "LOWER").pricePaise + 129_900; // sanity: price unchanged
    expect(lowerAfter).toBe(129_900);
    expect(b.totalPaise).toBe(b.subtotalPaise - b.discountPaise + b.taxPaise);
    expect(b.taxPaise).toBe(b.seats.reduce((a: number, s: { taxPaise: number }) => a + s.taxPaise, 0));
    expect(b.seats.find((s: { category: string }) => s.category === "GENERAL").taxPaise).toBe(0); // under ₹500 → exempt
    expect(ticketTaxPaise(116_910)).toBeGreaterThan(0);
    const again = await fan.post("/api/v1/bookings/checkout").set("Origin", ORIGIN).send({ lockId: lock.id, discountCode: "DEMO10", idempotencyKey: k() });
    expect(again.body.booking.id).toBe(b.id); // same hold + same discount → same booking
    // Removing the discount before paying reprices on the server.
    const repriced = (await fan.post("/api/v1/bookings/checkout").set("Origin", ORIGIN).send({ lockId: lock.id, idempotencyKey: k() })).body.booking;
    expect(repriced.discountPaise).toBe(0); expect(repriced.totalPaise).toBe(179_800 + repriced.taxPaise);
    expect((await fan.post("/api/v1/bookings/checkout").set("Origin", ORIGIN).send({ lockId: lock.id, discountCode: "NOPE", idempotencyKey: k() })).status).toBe(400);
  });

  it("concurrent identical checkouts return the same booking (no error)", async () => {
    const other = await newCustomer(75);
    const lock = (await hold(other, pick(2150))).body.lock;
    const key1 = k();
    const res = await Promise.all(Array.from({ length: 5 }, () => other.post("/api/v1/bookings/checkout").set("Origin", ORIGIN).send({ lockId: lock.id, idempotencyKey: key1 })));
    expect(res.map((r) => r.status).every((s) => s === 201)).toBe(true);
    expect(new Set(res.map((r) => r.body.booking.id)).size).toBe(1);
  });

  it("rejects an invalid discount and an expired hold", async () => {
    const other = await newCustomer(70);
    const lock = (await hold(other, pick(2100))).body.lock;
    expect((await other.post("/api/v1/bookings/checkout").set("Origin", ORIGIN).send({ lockId: lock.id, discountCode: "FAKE", idempotencyKey: k() })).status).toBe(400);
    await db.seatLock.update({ where: { id: lock.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await other.post("/api/v1/bookings/checkout").set("Origin", ORIGIN).send({ lockId: lock.id, idempotencyKey: k() })).status).toBe(409);
  });

  it("without Razorpay keys, paying is refused with PAYMENTS_NOT_CONFIGURED (never faked)", async () => {
    const a = await signIn(noPay, "fan@stadia.test");
    const lock = (await a.post("/api/v1/seat-locks").set("Origin", ORIGIN).send({ eventId, seatCodes: pick(2200), idempotencyKey: k() })).body.lock;
    const b = (await a.post("/api/v1/bookings/checkout").set("Origin", ORIGIN).send({ lockId: lock.id, idempotencyKey: k() })).body.booking;
    const res = await a.post("/api/v1/payments/orders").set("Origin", ORIGIN).send({ bookingId: b.id });
    expect(res.status).toBe(503); expect(res.body.error.code).toBe("PAYMENTS_NOT_CONFIGURED");
    expect((await request(noPay).get("/api/v1/payments/config")).body.configured).toBe(false);
  });
});

describe("payment → confirmation → tickets (mandatory 8–12)", () => {
  it("8 + 11 + 12: verified payment confirms the booking, issues tickets with a booking QR and a separate gate QR", async () => {
    const codes = pick(3000, 2);
    const { booking, order } = await book(fan, codes);
    expect(order.amount).toBe(booking.totalPaise); expect(order.keyId).toMatch(/^rzp_test_/);
    const res = await fan.post("/api/v1/payments/verify").set("Origin", ORIGIN).send(gw.pay(order.orderId));
    expect(res.status).toBe(200); expect(res.body.status).toBe("CONFIRMED");
    const b = (await fan.get(`/api/v1/bookings/${booking.id}`)).body.booking;
    expect(b.status).toBe("CONFIRMED"); expect(b.seats.every((s: { ticket: unknown }) => s.ticket)).toBe(true);
    expect(await statusAt(L.seats.findIndex((s) => s.code === codes[0]))).toBe(2);
    const t = (await fan.get(`/api/v1/tickets/${b.seats[0].ticket.id}`)).body;
    expect(t.ticket.bookingQr.token).toMatch(/^STB_/); expect(t.ticket.bookingQr.svg).toContain("<svg");
    expect(t.gatePass.gateQr.token).toMatch(/^STG_/);
    expect(t.gatePass.gateQr.token).not.toBe(t.ticket.bookingQr.token);
    const stored = await db.ticketCredential.findFirstOrThrow({ where: { ticketId: t.ticket.id } });
    expect(stored.tokenHash).not.toContain(t.ticket.bookingQr.token); // only the hash is stored
    expect(JSON.stringify(t)).not.toMatch(/fan@stadia\.test|pay_T/); // no email or payment ids in ticket payload
    const ledger = await db.paymentLedgerEntry.findMany({ where: { bookingId: booking.id } });
    expect(ledger.map((l) => l.kind).sort()).toEqual(["CAPTURED", "ORDER_CREATED"]);
    const outbox = await db.outboxEvent.findMany({ where: { aggregateId: booking.id, topic: "booking.confirmed" } });
    expect(outbox).toHaveLength(1);
  });

  it("another customer can't see someone else's booking or ticket", async () => {
    const b = await db.booking.findFirstOrThrow({ where: { status: "CONFIRMED" }, include: { tickets: true } });
    const other = await newCustomer(80);
    expect((await other.get(`/api/v1/bookings/${b.id}`)).status).toBe(404);
    expect((await other.get(`/api/v1/tickets/${b.tickets[0]!.id}`)).status).toBe(404);
  });

  it("9: a failed or tampered payment never confirms", async () => {
    const { booking, order } = await book(fan, pick(3100));
    const failed = await fan.post("/api/v1/payments/verify").set("Origin", ORIGIN).send(gw.pay(order.orderId, "failed"));
    expect(failed.body.status).toBe("PAYMENT_FAILED");
    expect((await db.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe("PENDING_PAYMENT");
    const good = gw.pay(order.orderId);
    const forged = await fan.post("/api/v1/payments/verify").set("Origin", ORIGIN).send({ ...good, razorpay_signature: "0".repeat(64) });
    expect(forged.status).toBe(400);
    expect((await db.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe("PENDING_PAYMENT");
    expect((await db.payment.findFirstOrThrow({ where: { bookingId: booking.id } })).status).toBe("FAILED");
  });

  it("10: duplicate webhooks and a racing verify produce exactly one confirmation", async () => {
    const { booking, order } = await book(fan, pick(3200, 2));
    const pay = gw.pay(order.orderId);
    const body = webhookBody("payment.captured", gw.payments.get(pay.razorpay_payment_id)!);
    const hook = () => request(app).post("/api/v1/payments/webhooks/razorpay").set("Content-Type", "application/json").set("X-Razorpay-Signature", signWebhook(body)).set("X-Razorpay-Event-Id", "evt_dup_1").send(body);
    const [h1, h2, v] = await Promise.all([hook(), hook(), fan.post("/api/v1/payments/verify").set("Origin", ORIGIN).send(pay)]);
    expect([h1.status, h2.status, v.status]).toEqual([200, 200, 200]);
    expect([h1.body.duplicate, h2.body.duplicate].filter(Boolean)).toHaveLength(1);
    expect(await db.ticket.count({ where: { bookingId: booking.id } })).toBe(2);
    expect(await db.paymentLedgerEntry.count({ where: { bookingId: booking.id, kind: "CAPTURED" } })).toBe(1);
    expect(await db.paymentWebhookEvent.count({ where: { providerEventId: "evt_dup_1" } })).toBe(1);
  });

  it("rejects a webhook with an invalid signature (recorded, not processed)", async () => {
    const body = JSON.stringify({ event: "payment.captured", payload: {} });
    const res = await request(app).post("/api/v1/payments/webhooks/razorpay").set("Content-Type", "application/json").set("X-Razorpay-Signature", "f".repeat(64)).set("X-Razorpay-Event-Id", "evt_bad_1").send(body);
    expect(res.status).toBe(400);
    expect((await db.paymentWebhookEvent.findUniqueOrThrow({ where: { providerEventId: "evt_bad_1" } })).signatureValid).toBe(false);
  });

  it("payment after hold expiry: confirms if the seats are still free…", async () => {
    const { booking, order, lock } = await book(fan, pick(3300));
    await db.seatLock.update({ where: { id: lock.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await sweepExpired(db);
    const res = await fan.post("/api/v1/payments/verify").set("Origin", ORIGIN).send(gw.pay(order.orderId));
    expect(res.body.status).toBe("CONFIRMED");
    expect((await db.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe("CONFIRMED");
  });

  it("…and goes to NEEDS_REVIEW with a full refund queued if someone else took them", async () => {
    const seat = pick(3400);
    const { booking, order, lock } = await book(fan, seat);
    await db.seatLock.update({ where: { id: lock.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await sweepExpired(db);
    const rival = await newCustomer(90);
    expect((await hold(rival, seat)).status).toBe(201);
    const res = await fan.post("/api/v1/payments/verify").set("Origin", ORIGIN).send(gw.pay(order.orderId));
    expect(res.body.status).toBe("NEEDS_REVIEW");
    const refund = await db.refund.findFirstOrThrow({ where: { payment: { bookingId: booking.id } } });
    expect(refund.amountPaise).toBe(booking.totalPaise);
    expect(await db.outboxEvent.count({ where: { topic: "payment.refund", aggregateId: refund.id } })).toBe(1);
    expect(await db.eventSeat.count({ where: { status: "LOCKED", seat: { code: seat[0] } } })).toBe(1); // still the rival's
    expect(await db.ticket.count({ where: { bookingId: booking.id } })).toBe(0);
  });

  it("18 (part): cancellation refunds per policy, revokes both QRs and frees the seats", async () => {
    const codes = pick(3600);
    const { booking, order } = await book(fan, codes);
    await fan.post("/api/v1/payments/verify").set("Origin", ORIGIN).send(gw.pay(order.orderId));
    const res = await fan.post(`/api/v1/bookings/${booking.id}/cancel`).set("Origin", ORIGIN).send({});
    expect(res.status).toBe(200);
    expect(res.body.refundPaise).toBe(Math.floor(booking.totalPaise * 0.9));
    expect(await statusAt(L.seats.findIndex((s) => s.code === codes[0]))).toBe(0);
    const t = await db.ticket.findFirstOrThrow({ where: { bookingId: booking.id }, include: { credentials: true, gateCreds: true } });
    expect(t.status).toBe("REFUNDED");
    expect(t.credentials.every((c) => c.status === "REVOKED")).toBe(true);
    expect(t.gateCreds.every((c) => c.status === "REVOKED")).toBe(true);
    expect((await fan.get(`/api/v1/tickets/${t.id}`)).body.ticket.bookingQr).toBeNull();
  });
});
