import type { RequestHandler } from "express";
import { ApiError } from "../lib/errors";
import { SESSION_COOKIE } from "../lib/session";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);
/**
 * CSRF defence for cookie sessions (on top of SameSite=Lax):
 * - mutating requests that carry the session cookie must come from an allowed Origin;
 * - request bodies must be JSON (forms can't send application/json cross-site without CORS preflight).
 * Webhooks don't use cookies and verify their own signatures.
 */
export function csrfGuard(allowed: string[]): RequestHandler {
  const ok = new Set(allowed);
  return (req, _res, next) => {
    if (SAFE.has(req.method)) return next();
    const hasBody = Number(req.headers["content-length"] ?? 0) > 0 || !!req.headers["transfer-encoding"];
    if (hasBody && !req.is("application/json")) return next(new ApiError("CSRF", "Requests must be JSON"));
    if (req.cookies?.[SESSION_COOKIE]) {
      const origin = req.headers.origin;
      if (!origin || !ok.has(origin)) return next(new ApiError("CSRF", "Request origin not allowed"));
    }
    next();
  };
}
