import { describe, expect, it } from "vitest";
import { formatINR, registerSchema, ticketTaxPaise, toPaise } from "./index";

describe("money", () => {
  it("converts rupees to integer paise without float drift", () => { expect(toPaise(1299)).toBe(129_900); expect(toPaise(0.1 + 0.2)).toBe(30); });
  it("applies the configurable GST rule: exempt up to ₹500, 18% above", () => {
    expect(ticketTaxPaise(49_900)).toBe(0);
    expect(ticketTaxPaise(50_000)).toBe(0);
    expect(ticketTaxPaise(79_900)).toBe(14_382);
    expect(ticketTaxPaise(100_000, { exemptUpToPaise: 0, ratePercent: 12 })).toBe(12_000);
  });
  it("formats INR", () => { expect(formatINR(129_900)).toBe("₹1,299"); expect(formatINR(14_382)).toBe("₹143.82"); });
});

describe("registerSchema", () => {
  it("normalises email and requires a letter + digit password of 10+ chars", () => {
    expect(registerSchema.parse({ name: "Asha", email: " Asha@X.COM ", password: "abcdefghi1" }).email).toBe("asha@x.com");
    expect(registerSchema.safeParse({ name: "Asha", email: "a@x.com", password: "abcdefghij" }).success).toBe(false);
    expect(registerSchema.safeParse({ name: "Asha", email: "a@x.com", password: "1234567890" }).success).toBe(false);
    expect(registerSchema.safeParse({ name: "Asha", email: "a@x.com", password: "short1" }).success).toBe(false);
  });
  it("strips unknown keys such as role", () => {
    expect(registerSchema.parse({ name: "Asha", email: "a@x.com", password: "abcdefghi1", role: "SUPER_ADMIN" } as never)).not.toHaveProperty("role");
  });
});
