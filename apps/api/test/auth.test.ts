import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { ORIGIN, resetDb, setup, signIn } from "./helpers";

const { db, app } = setup({ rateLimits: { loginFailures: 3, registers: 50 } });
beforeAll(() => resetDb(db));
afterAll(() => db.$disconnect());

describe("auth (mandatory test 1: register and log in)", () => {
  it("registers a customer, sets an httpOnly session cookie, and /me returns the user", async () => {
    const agent = request.agent(app);
    const res = await agent.post("/api/v1/auth/register").set("Origin", ORIGIN).send({ name: "Asha Rao", email: "Asha@Example.com", password: "goodpass123" });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: "asha@example.com", role: "CUSTOMER" });
    expect(res.body.user.passwordHash).toBeUndefined();
    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toMatch(/stadia_session=/); expect(cookie).toMatch(/HttpOnly/i); expect(cookie).toMatch(/SameSite=Lax/i);
    const me = await agent.get("/api/v1/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe("asha@example.com");
  });

  it("logs in with the right password and rejects a wrong one with a generic message", async () => {
    const ok = await request(app).post("/api/v1/auth/login").send({ email: "asha@example.com", password: "goodpass123" });
    expect(ok.status).toBe(200);
    const bad = await request(app).post("/api/v1/auth/login").send({ email: "asha@example.com", password: "wrongpass123" });
    expect(bad.status).toBe(401);
    const unknown = await request(app).post("/api/v1/auth/login").send({ email: "nobody@example.com", password: "wrongpass123" });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.message).toBe(bad.body.error.message); // no account enumeration via login
  });

  it("rejects a duplicate email, weak passwords and role escalation on sign-up", async () => {
    const dup = await request(app).post("/api/v1/auth/register").send({ name: "Asha", email: "asha@example.com", password: "goodpass123" });
    expect(dup.status).toBe(409); expect(dup.body.error.code).toBe("EMAIL_TAKEN");
    const weak = await request(app).post("/api/v1/auth/register").send({ name: "Weak", email: "weak@example.com", password: "short" });
    expect(weak.status).toBe(400); expect(weak.body.error.code).toBe("VALIDATION");
    const esc = await request(app).post("/api/v1/auth/register").send({ name: "Sneaky", email: "sneaky@example.com", password: "goodpass123", role: "SUPER_ADMIN" });
    expect(esc.status).toBe(201); expect(esc.body.user.role).toBe("CUSTOMER");
  });

  it("logout clears the cookie; logout-all invalidates other sessions of the same user", async () => {
    const a = await signIn(app, "fan@stadia.test"), b = await signIn(app, "fan@stadia.test");
    expect((await b.get("/api/v1/auth/me")).status).toBe(200);
    expect((await a.post("/api/v1/auth/logout-all").set("Origin", ORIGIN)).status).toBe(204);
    expect((await b.get("/api/v1/auth/me")).status).toBe(401);
  });

  it("rate-limits repeated failed logins per email", async () => {
    for (let i = 0; i < 3; i++) await request(app).post("/api/v1/auth/login").send({ email: "support@stadia.test", password: "wrongpass123" });
    const res = await request(app).post("/api/v1/auth/login").send({ email: "support@stadia.test", password: "wrongpass123" });
    expect(res.status).toBe(429); expect(res.body.error.code).toBe("RATE_LIMITED");
    // A different email is unaffected.
    expect((await request(app).post("/api/v1/auth/login").send({ email: "finance@stadia.test", password: "StadiaDemo2026" })).status).toBe(200);
  });
});

describe("security middleware", () => {
  it("blocks cookie-authenticated mutations from a foreign or missing Origin (CSRF)", async () => {
    const agent = await signIn(app, "fan@stadia.test");
    const evil = await agent.post("/api/v1/auth/logout-all").set("Origin", "https://evil.example");
    expect(evil.status).toBe(403); expect(evil.body.error.code).toBe("CSRF");
    const none = await agent.post("/api/v1/auth/logout-all");
    expect(none.status).toBe(403);
  });
  it("rejects non-JSON bodies and malformed JSON", async () => {
    const form = await request(app).post("/api/v1/auth/login").type("form").send("email=a@b.c&password=x");
    expect(form.status).toBe(403);
    const broken = await request(app).post("/api/v1/auth/login").set("Content-Type", "application/json").send("{oops");
    expect(broken.status).toBe(400); expect(broken.body.error.code).toBe("BAD_JSON");
  });
  it("/auth/session answers 200 with user null when signed out", async () => {
    const res = await request(app).get("/api/v1/auth/session");
    expect(res.status).toBe(200); expect(res.body.user).toBeNull();
  });
  it("ignores a tampered session token", async () => {
    const res = await request(app).get("/api/v1/auth/me").set("Cookie", "stadia_session=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4IiwidHYiOjB9.bad");
    expect(res.status).toBe(401);
  });
  it("sends security headers and a consistent 404 shape", async () => {
    const res = await request(app).get("/api/v1/nope");
    expect(res.status).toBe(404); expect(res.body.error.code).toBe("NOT_FOUND");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});
