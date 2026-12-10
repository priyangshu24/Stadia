import { createHmac, timingSafeEqual } from "node:crypto";

const hmacHex = (secret: string, data: string | Buffer) => createHmac("sha256", secret).update(data).digest("hex");
function safeEqualHex(a: string, b: string) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || !/^[0-9a-f]+$/i.test(a)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** Razorpay Checkout success handler: signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyCheckoutSignature(p: { orderId: string; paymentId: string; signature: string }, keySecret: string) {
  return safeEqualHex(hmacHex(keySecret, `${p.orderId}|${p.paymentId}`), p.signature);
}
/** Razorpay webhooks: X-Razorpay-Signature = HMAC_SHA256(raw request body, webhook_secret). */
export function verifyWebhookSignature(rawBody: Buffer | string, signature: string | undefined, webhookSecret: string) {
  return !!signature && safeEqualHex(hmacHex(webhookSecret, rawBody), signature);
}
/** For tests and tooling only: produce the signatures Razorpay would send. */
export const sign = { checkout: (orderId: string, paymentId: string, secret: string) => hmacHex(secret, `${orderId}|${paymentId}`), webhook: (body: string | Buffer, secret: string) => hmacHex(secret, body) };
