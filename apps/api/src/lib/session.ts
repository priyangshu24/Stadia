import { SignJWT, jwtVerify } from "jose";
import type { Config } from "../config";

export const SESSION_COOKIE = "stadia_session";
export interface SessionClaims { sub: string; tv: number }

export function sessionTools(cfg: Config) {
  const key = new TextEncoder().encode(cfg.JWT_SECRET);
  return {
    async sign(userId: string, tokenVersion: number) {
      return new SignJWT({ tv: tokenVersion }).setProtectedHeader({ alg: "HS256" }).setSubject(userId)
        .setIssuedAt().setIssuer("stadia-api").setAudience("stadia").setExpirationTime(`${cfg.SESSION_HOURS}h`).sign(key);
    },
    async verify(token: string): Promise<SessionClaims | null> {
      try {
        const { payload } = await jwtVerify(token, key, { issuer: "stadia-api", audience: "stadia", algorithms: ["HS256"] });
        if (typeof payload.sub !== "string" || typeof payload.tv !== "number") return null;
        return { sub: payload.sub, tv: payload.tv };
      } catch { return null; }
    },
    cookieOptions: { httpOnly: true, sameSite: "lax" as const, secure: cfg.COOKIE_SECURE, path: "/", maxAge: cfg.SESSION_HOURS * 3600 * 1000 },
  };
}
