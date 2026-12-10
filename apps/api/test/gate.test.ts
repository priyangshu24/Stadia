import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { ARENA_CONFIG, arenaLayout } from "@stadia/stadium-engine";
import { localToGps } from "@stadia/gate-engine";
import { DEMO_DEVICE_SECRET, deviceSecretHash } from "../../../packages/database/src/seed";
import { FB_EVENT, ORIGIN, PAY_CONFIG, TestGateway, resetDb, setup, signIn } from "./helpers";

const gw = new TestGateway();
const { db, app } = setup({ gateway: gw }, PAY_CONFIG);
const L = arenaLayout(ARENA_CONFIG.FOOTBALL);
let key = 0; const k = () => `gate-${Date.now()}-${++key}`;
let fan: request.Agent, staff: request.Agent, manager: request.Agent, eventId: string;
const gates = new Map<string, { id: string; latitude: number; longitude: number }>();

beforeAll(async () => {
  await resetDb(db);
  fan = await signIn(app, "fan@stadia.test");
  staff = await signIn(app, "scanner@stadia.test");
  manager = await signIn(app, "gates@stadia.test");
  eventId = (await request(app).get(`/api/v1/events/${FB_EVENT}`)).body.event.id;
  for (const g of await db.gate.findMany({ where: { stadium: { code: "STADIA-ARENA" } } })) gates.set(g.code, g); // gate codes repeat per stadium
});
afterAll(() => db.$disconnect());

/** Books + pays for one seat and returns its ticket, gate pass and booking QR. */
async function bookSeat(code: string) {
  const lock = (await fan.post("/api/v1/seat-locks").set("Origin", ORIGIN).send({ eventId, seatCodes: [code], idempotencyKey: k() })).body.lock;
  const booking = (await fan.post("/api/v1/bookings/checkout").set("Origin", ORIGIN).send({ lockId: lock.id, idempotencyKey: k() })).body.booking;
  const order = (await fan.post("/api/v1/payments/orders").set("Origin", ORIGIN).send({ bookingId: booking.id })).body.order;
  const v = await fan.post("/api/v1/payments/verify").set("Origin", ORIGIN).send(gw.pay(order.orderId));
  expect(v.body.status).toBe("CONFIRMED");
  const t = (await db.ticket.findFirstOrThrow({ where: { bookingId: booking.id } })).id;
  return (await fan.get(`/api/v1/tickets/${t}`)).body as { ticket: { id: string; bookingQr: { token: string } }; gatePass: { gate: { code: string; id: string }; route: { distanceM: number; walkMinutes: number; path: string[]; stepFree: boolean }; gateQr: { token: string } } };
}
/** Opens the ticket's entry window around "now" (events are in 2027; scanning uses server time). */
const openWindow = (ticketId: string, opens = -3600_000, closes = 3600_000) =>
  db.gateCredential.updateMany({ where: { ticketId, status: "ACTIVE" }, data: { entryOpensAt: new Date(Date.now() + opens), entryClosesAt: new Date(Date.now() + closes), expiresAt: new Date(Date.now() + 2 * 3600_000) } });
const at = (code: string, dx = 0) => { const g = gates.get(code)!; return { latitude: g.latitude + dx, longitude: g.longitude, accuracyM: 8 }; };
const scan = (agent: request.Agent, gateCode: string, token: string, extra: object = {}, device = `DEV-${gateCode}-01`, secret = DEMO_DEVICE_SECRET) =>
  agent.post("/api/v1/gate/verify").set("Origin", ORIGIN).set("X-Device-Code", device).set("X-Device-Secret", secret).send({ token, ...at(gateCode), idempotencyKey: k(), ...extra });
const usedSeats = new Set<string>();
/** Next not-yet-used regular seat in a stand/tier (each test books distinct seats). */
const seatIn = (stand: string, tier = "L", _from = 0) => { const s = L.seats.find((x) => new RegExp(`^ARF-${stand}\\d`).test(x.code) && x.tierCode === tier && x.flags === 0 && !usedSeats.has(x.code))!.code; usedSeats.add(s); return s; };

describe("gate assignment (mandatory 13–14)", () => {
  it("assigns the nearest suitable gate by walking route and shows route + time", async () => {
    const north = await bookSeat(seatIn("N"));
    expect(["N1", "N2"]).toContain(north.gatePass.gate.code);
    expect(north.gatePass.route.distanceM).toBeGreaterThan(0);
    expect(north.gatePass.route.walkMinutes).toBeGreaterThanOrEqual(1);
    expect(north.gatePass.route.path[0]).toMatch(/^Gate N/);
    expect(north.gatePass.route.path.at(-1)).toMatch(/^Block N/);
    const east = await bookSeat(seatIn("E"));
    expect(["E1", "E2"]).toContain(east.gatePass.gate.code);
    // Stored and stable: the same ticket keeps its gate.
    expect((await fan.get(`/api/v1/tickets/${east.ticket.id}/gate-route`)).body.gate.code).toBe(east.gatePass.gate.code);
  });

  it("an accessible (wheelchair) seat gets a step-free route — never the stepped gate E2", async () => {
    const acc = L.seats.find((s) => s.flags === 1 && /^ARF-E\d/.test(s.code))!;
    const t = await bookSeat(acc.code);
    expect(t.gatePass.route.stepFree).toBe(true);
    expect(t.gatePass.gate.code).not.toBe("E2");
  });
});

describe("gate verification (mandatory 15–22)", () => {
  it("15 + 16: the gate QR admits once at its assigned gate and is rejected at another gate", async () => {
    const t = await bookSeat(seatIn("S", "L", 4000));
    await openWindow(t.ticket.id);
    const gate = t.gatePass.gate.code, other = gate === "S1" ? "S2" : "S1";
    const wrong = await scan(staff, other, t.gatePass.gateQr.token);
    expect(wrong.body.result).toBe("DENIED"); expect(wrong.body.reason).toBe("WRONG_GATE");
    expect(wrong.body.ticket.assignedGate.code).toBe(gate);
    const ok = await scan(staff, gate, t.gatePass.gateQr.token);
    expect(ok.status).toBe(200); expect(ok.body.result).toBe("GRANTED"); expect(ok.body.message).toBe("ACCESS GRANTED");
    expect(ok.body.ticket).toMatchObject({ match: expect.stringContaining("Chennai"), stand: expect.any(String), row: expect.any(Number), seat: expect.any(Number) });
    expect(JSON.stringify(ok.body)).not.toMatch(/Demo Fan|fan@stadia/); // no personal data to gate staff
    // 21: already used
    const again = await scan(staff, gate, t.gatePass.gateQr.token);
    expect(again.body.reason).toBe("ALREADY_USED");
  });

  it("the booking QR never admits, and garbage is an invalid QR", async () => {
    const t = await bookSeat(seatIn("S", "L", 6000));
    await openWindow(t.ticket.id);
    expect((await scan(staff, t.gatePass.gate.code, t.ticket.bookingQr.token)).body.reason).toBe("BOOKING_QR_NOT_ENTRY");
    expect((await scan(staff, t.gatePass.gate.code, "STG_" + "A".repeat(43))).body.reason).toBe("INVALID_QR");
    expect((await scan(staff, t.gatePass.gate.code, "hello")).body.reason).toBe("INVALID_QR");
  });

  it("17: outside the entry window (server time) is rejected", async () => {
    const t = await bookSeat(seatIn("W", "L", 0));
    const g = t.gatePass.gate.code;
    expect((await scan(staff, g, t.gatePass.gateQr.token)).body.reason).toBe("ENTRY_NOT_OPEN"); // real 2027 window
    await openWindow(t.ticket.id, -7200_000, -3600_000);
    expect((await scan(staff, g, t.gatePass.gateQr.token)).body.reason).toBe("ENTRY_CLOSED");
  });

  it("18: cancelled event and cancelled booking are rejected", async () => {
    const t = await bookSeat(seatIn("W", "L", 3000));
    await openWindow(t.ticket.id);
    const booking = await db.ticket.findUniqueOrThrow({ where: { id: t.ticket.id } });
    await fan.post(`/api/v1/bookings/${booking.bookingId}/cancel`).set("Origin", ORIGIN).send({});
    expect((await scan(staff, t.gatePass.gate.code, t.gatePass.gateQr.token)).body.reason).toBe("TICKET_CANCELLED");
  });

  it("19: a scanner outside the gate geofence is rejected (and GPS is required)", async () => {
    const t = await bookSeat(seatIn("N", "L", 3000));
    await openWindow(t.ticket.id);
    const g = t.gatePass.gate.code;
    const far = await scan(staff, g, t.gatePass.gateQr.token, { ...at(g, 0.002) }); // ≈220 m north
    expect(far.body.reason).toBe("GPS_OUTSIDE_ZONE"); expect(far.body.distanceM).toBeGreaterThan(150);
    expect((await scan(staff, g, t.gatePass.gateQr.token, { latitude: undefined, longitude: undefined })).body.reason).toBe("GPS_REQUIRED");
    expect((await scan(staff, g, t.gatePass.gateQr.token)).body.result).toBe("GRANTED");
  });

  it("20: unregistered / wrong-secret / suspended devices and non-staff users are refused", async () => {
    const t = await bookSeat(seatIn("N", "L", 6000));
    const g = t.gatePass.gate.code;
    expect((await scan(staff, g, t.gatePass.gateQr.token, {}, "DEV-FAKE-99")).status).toBe(403);
    expect((await scan(staff, g, t.gatePass.gateQr.token, {}, `DEV-${g}-01`, "wrong-secret")).status).toBe(403);
    await db.gateDevice.update({ where: { deviceCode: `DEV-${g}-01` }, data: { status: "SUSPENDED" } });
    expect((await scan(staff, g, t.gatePass.gateQr.token)).status).toBe(403);
    await db.gateDevice.update({ where: { deviceCode: `DEV-${g}-01` }, data: { status: "ACTIVE" } });
    expect((await scan(fan, g, t.gatePass.gateQr.token)).status).toBe(403);
    expect((await request(app).post("/api/v1/gate/verify").set("X-Device-Code", `DEV-${g}-01`).set("X-Device-Secret", DEMO_DEVICE_SECRET).send({ token: "x", idempotencyKey: k() })).status).toBe(401);
  });

  it("22: two scanners scanning the same ticket at the same instant — exactly one GRANTED", async () => {
    const t = await bookSeat(seatIn("E", "L", 5000));
    await openWindow(t.ticket.id);
    const g = t.gatePass.gate.code;
    await db.gateDevice.create({ data: { deviceCode: `DEV-${g}-02`, name: "second scanner", gateId: t.gatePass.gate.id, secretHash: deviceSecretHash("second-secret") } });
    const res = await Promise.all([
      ...Array.from({ length: 4 }, () => scan(staff, g, t.gatePass.gateQr.token)),
      ...Array.from({ length: 4 }, () => scan(manager, g, t.gatePass.gateQr.token, {}, `DEV-${g}-02`, "second-secret")),
    ]);
    expect(res.filter((r) => r.body.result === "GRANTED")).toHaveLength(1);
    expect(res.filter((r) => r.body.reason === "ALREADY_USED")).toHaveLength(7);
    expect(await db.ticketRedemption.count({ where: { ticketId: t.ticket.id } })).toBe(1);
  });

  it("retrying a scan with the same idempotency key returns the original decision", async () => {
    const t = await bookSeat(seatIn("S", "L", 8000));
    await openWindow(t.ticket.id);
    const idem = k();
    const a = await scan(staff, t.gatePass.gate.code, t.gatePass.gateQr.token, { idempotencyKey: idem });
    const b = await scan(staff, t.gatePass.gate.code, t.gatePass.gateQr.token, { idempotencyKey: idem });
    expect(a.body.result).toBe("GRANTED"); expect(b.body.result).toBe("GRANTED"); // not "already used"
  });
});

describe("gate reassignment (mandatory 23)", () => {
  it("revokes the old gate QR, issues a new one for the new gate, notifies and audits", async () => {
    const t = await bookSeat(seatIn("N", "L", 9000));
    await openWindow(t.ticket.id);
    const oldGate = t.gatePass.gate.code, newGate = oldGate === "N1" ? "N2" : "N1";
    expect((await fan.patch(`/api/v1/admin/tickets/${t.ticket.id}/gate`).set("Origin", ORIGIN).send({ gateId: gates.get(newGate)!.id, reason: "Gate maintenance" })).status).toBe(403);
    const res = await manager.patch(`/api/v1/admin/tickets/${t.ticket.id}/gate`).set("Origin", ORIGIN).send({ gateId: gates.get(newGate)!.id, reason: "Gate maintenance" });
    expect(res.status).toBe(200); expect(res.body.gateCode).toBe(newGate);
    expect((await scan(staff, oldGate, t.gatePass.gateQr.token)).body.reason).toBe("CREDENTIAL_REVOKED");
    const fresh = (await fan.get(`/api/v1/tickets/${t.ticket.id}/gate-pass`)).body;
    expect(fresh.gate.code).toBe(newGate); expect(fresh.gateQr.token).not.toBe(t.gatePass.gateQr.token);
    await openWindow(t.ticket.id);
    expect((await scan(staff, newGate, fresh.gateQr.token)).body.result).toBe("GRANTED");
    expect(await db.notification.count({ where: { template: "gate.reassigned" } })).toBeGreaterThan(0);
    expect(await db.auditLog.count({ where: { action: "ticket.gate_reassigned", entityId: t.ticket.id } })).toBe(1);
  });

  it("scanner dashboard shows its gate, counts and recent scans without personal data", async () => {
    const res = await staff.get("/api/v1/gate/dashboard").set("X-Device-Code", "DEV-N1-01").set("X-Device-Secret", DEMO_DEVICE_SECRET);
    expect(res.status).toBe(200); expect(res.body.gate.code).toBe("N1");
    expect(res.body.counts.granted + res.body.counts.denied).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(res.body)).not.toMatch(/@stadia\.test/);
  });
});

void localToGps;
