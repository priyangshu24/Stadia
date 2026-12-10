import { createHash, createHmac } from "node:crypto";

/**
 * QR credentials are opaque, unguessable tokens derived from a credential id with a server secret:
 *   booking QR  "STB_" + base64url(HMAC_SHA256(QR_SECRET, "booking:" + credentialId))
 *   gate QR     "STG_" + base64url(HMAC_SHA256(QR_SECRET, "gate:" + credentialId))
 * Only sha256(token) is stored (lookup key), so a database leak doesn't leak working QR codes, yet the
 * server can re-display a ticket's QR. Different prefixes + domain-separated HMAC inputs mean a booking
 * QR can never be accepted as a gate QR (and vice versa). Tokens carry no personal or payment data.
 */
export type CredentialKind = "booking" | "gate";
const PREFIX: Record<CredentialKind, string> = { booking: "STB_", gate: "STG_" };
export function deriveToken(secret: string, kind: CredentialKind, credentialId: string) {
  return PREFIX[kind] + createHmac("sha256", secret).update(`${kind}:${credentialId}`).digest("base64url");
}
export const tokenHash = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");
export function tokenKind(token: string): CredentialKind | null {
  if (/^STB_[A-Za-z0-9_-]{43}$/.test(token)) return "booking";
  if (/^STG_[A-Za-z0-9_-]{43}$/.test(token)) return "gate";
  return null;
}
