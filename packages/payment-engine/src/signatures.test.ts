import { describe, expect, it } from "vitest";
import { sign, verifyCheckoutSignature, verifyWebhookSignature, RazorpayGateway } from "./index";

describe("Razorpay signatures", () => {
  it("accepts a correct checkout signature and rejects tampered values", () => {
    const s = sign.checkout("order_1", "pay_1", "secret");
    expect(verifyCheckoutSignature({ orderId: "order_1", paymentId: "pay_1", signature: s }, "secret")).toBe(true);
    expect(verifyCheckoutSignature({ orderId: "order_1", paymentId: "pay_2", signature: s }, "secret")).toBe(false);
    expect(verifyCheckoutSignature({ orderId: "order_1", paymentId: "pay_1", signature: s }, "other")).toBe(false);
    expect(verifyCheckoutSignature({ orderId: "order_1", paymentId: "pay_1", signature: "zz" }, "secret")).toBe(false);
  });
  it("verifies webhook bodies byte-for-byte", () => {
    const body = JSON.stringify({ event: "payment.captured", amount: 100 });
    const sig = sign.webhook(body, "whsec");
    expect(verifyWebhookSignature(body, sig, "whsec")).toBe(true);
    expect(verifyWebhookSignature(body.replace("100", "1"), sig, "whsec")).toBe(false);
    expect(verifyWebhookSignature(body, undefined, "whsec")).toBe(false);
  });
  it("refuses live keys", () => {
    expect(() => new RazorpayGateway("rzp_live_x", "s")).toThrow(/TEST/);
    expect(() => new RazorpayGateway("rzp_test_x", "s")).not.toThrow();
  });
});
