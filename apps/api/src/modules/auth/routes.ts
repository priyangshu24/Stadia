import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { Db } from "@stadia/database";
import { loginSchema, registerSchema } from "@stadia/shared";
import { requireAuth } from "../../middleware/auth";
import { parse } from "../../middleware/validate";
import { SESSION_COOKIE, type sessionTools } from "../../lib/session";
import { login, register, revokeSessions } from "./service";

const limited = (message: string) => (_req: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }) =>
  res.status(429).json({ error: { code: "RATE_LIMITED", message } });

export function authRoutes(db: Db, sessions: ReturnType<typeof sessionTools>, limits = { loginFailures: 10, registers: 5 }) {
  const r = Router();
  const emailKey = (req: { body?: { email?: unknown } }) => String(req.body?.email ?? "").trim().toLowerCase();
  // Failed logins counted per email (not per IP: users may share an IP behind NAT or the web proxy).
  const loginLimiter = rateLimit({ windowMs: 15 * 60_000, limit: limits.loginFailures, skipSuccessfulRequests: true, keyGenerator: (req) => "login:" + emailKey(req), validate: false, handler: limited("Too many attempts. Please wait 15 minutes and try again.") });
  const registerLimiter = rateLimit({ windowMs: 15 * 60_000, limit: limits.registers, keyGenerator: (req) => "reg:" + emailKey(req), validate: false, handler: limited("Too many attempts. Please wait 15 minutes and try again.") });

  const start = async (res: import("express").Response, u: { id: string; tokenVersion: number }) =>
    res.cookie(SESSION_COOKIE, await sessions.sign(u.id, u.tokenVersion), sessions.cookieOptions);

  r.post("/register", registerLimiter, async (req, res) => {
    const u = await register(db, parse(registerSchema, req.body), req.ip);
    await start(res, u);
    const { tokenVersion: _t, ...user } = u;
    res.status(201).json({ user });
  });
  r.post("/login", loginLimiter, async (req, res) => {
    const u = await login(db, parse(loginSchema, req.body));
    await start(res, u);
    const { tokenVersion: _t, ...user } = u;
    res.json({ user });
  });
  r.post("/logout", (_req, res) => { res.clearCookie(SESSION_COOKIE, { ...sessions.cookieOptions, maxAge: undefined }); res.status(204).end(); });
  r.post("/logout-all", requireAuth, async (req, res) => {
    await revokeSessions(db, req.user!.id);
    res.clearCookie(SESSION_COOKIE, { ...sessions.cookieOptions, maxAge: undefined }); res.status(204).end();
  });
  /** Always 200: lets the site check sign-in state without logging 401s for anonymous visitors. */
  r.get("/session", (req, res) => { res.json({ user: req.user ?? null }); });
  r.get("/me", requireAuth, (req, res) => { res.json({ user: req.user }); });
  return r;
}
