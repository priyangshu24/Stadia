import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().url().default("postgresql://stadia:stadia_dev@127.0.0.1:15432/stadia"),
  /** HS256 session signing key, ≥ 32 chars. */
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  /** Derives booking/gate QR tokens (HMAC). ≥ 32 chars; rotating it invalidates every issued QR. */
  QR_SECRET: z.string().min(32, "QR_SECRET must be at least 32 characters"),
  SESSION_HOURS: z.coerce.number().int().min(1).max(720).default(72),
  /** Comma-separated browser origins allowed to make cookie-authenticated mutating requests. */
  WEB_ORIGINS: z.string().default("http://localhost:3000,http://localhost:3001,http://localhost:3002"),
  COOKIE_SECURE: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  RAZORPAY_KEY_ID: z.string().optional().transform((v) => v || undefined),
  RAZORPAY_KEY_SECRET: z.string().optional().transform((v) => v || undefined),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().transform((v) => v || undefined),
  RESEND_API_KEY: z.string().optional().transform((v) => v || undefined),
  LOG_LEVEL: z.string().default("info"),
  /** Socket.IO CORS: browser origins allowed to subscribe to live seat updates. */
  PUBLIC_API_URL: z.string().default("http://localhost:4000"),
});
export type Config = z.infer<typeof schema> & { webOrigins: string[] };

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const c = schema.parse(env);
  if (c.NODE_ENV === "production" && !c.COOKIE_SECURE) throw new Error("COOKIE_SECURE must be true in production");
  if (c.RAZORPAY_KEY_ID && !c.RAZORPAY_KEY_ID.startsWith("rzp_test_")) throw new Error("Only Razorpay TEST keys (rzp_test_…) are allowed in this release");
  return { ...c, webOrigins: c.WEB_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean) };
}
