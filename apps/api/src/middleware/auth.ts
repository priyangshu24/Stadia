import type { RequestHandler } from "express";
import type { Db } from "@stadia/database";
import type { Role } from "@stadia/shared";
import { ApiError } from "../lib/errors";
import { SESSION_COOKIE, type sessionTools } from "../lib/session";

/** Reads the session cookie, verifies it and the user's current tokenVersion. Never throws. */
export function loadUser(db: Db, sessions: ReturnType<typeof sessionTools>): RequestHandler {
  return async (req, _res, next) => {
    try {
      const tok = req.cookies?.[SESSION_COOKIE];
      if (typeof tok === "string" && tok) {
        const c = await sessions.verify(tok);
        if (c) {
          const u = await db.user.findUnique({ where: { id: c.sub }, select: { id: true, email: true, name: true, role: true, tokenVersion: true, disabledAt: true } });
          if (u && !u.disabledAt && u.tokenVersion === c.tv) req.user = { id: u.id, email: u.email, name: u.name, role: u.role };
        }
      }
      next();
    } catch (e) { next(e); }
  };
}

export const requireAuth: RequestHandler = (req, _res, next) => next(req.user ? undefined : new ApiError("UNAUTHENTICATED", "Please sign in"));

/** Role gate for routes. Services re-check with `assertRole` — hiding UI is never the control. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(new ApiError("UNAUTHENTICATED", "Please sign in"));
    if (req.user.role !== "SUPER_ADMIN" && !roles.includes(req.user.role)) return next(new ApiError("FORBIDDEN", "You don't have access to this"));
    next();
  };
}
export function assertRole(user: { role: Role } | undefined, ...roles: Role[]): asserts user is { role: Role } & NonNullable<typeof user> {
  if (!user) throw new ApiError("UNAUTHENTICATED", "Please sign in");
  if (user.role !== "SUPER_ADMIN" && !roles.includes(user.role)) throw new ApiError("FORBIDDEN", "You don't have access to this");
}
