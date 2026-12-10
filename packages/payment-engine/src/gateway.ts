/** What STADIA needs from a payment gateway. Production uses Razorpay TEST mode via `RazorpayGateway`. */
export interface GatewayOrder { id: string; amount: number; currency: string; receipt: string; status: string }
export interface GatewayPayment { id: string; orderId: string; amount: number; currency: string; status: "created" | "authorized" | "captured" | "refunded" | "failed"; method?: string; errorDescription?: string }
export interface GatewayRefund { id: string; paymentId: string; amount: number; status: string }
export interface PaymentGateway {
  readonly name: string;
  readonly keyId: string;
  createOrder(p: { amount: number; currency: string; receipt: string; notes?: Record<string, string> }): Promise<GatewayOrder>;
  fetchPayment(paymentId: string): Promise<GatewayPayment>;
  capture(paymentId: string, amount: number, currency: string): Promise<GatewayPayment>;
  refund(paymentId: string, amount: number, notes?: Record<string, string>): Promise<GatewayRefund>;
}

export class GatewayError extends Error { constructor(message: string, public status?: number, public body?: unknown) { super(message); } }

/** Razorpay REST v1 over fetch (no SDK). Refuses live keys: this release is test mode only. */
export class RazorpayGateway implements PaymentGateway {
  readonly name = "RAZORPAY";
  private auth: string;
  constructor(readonly keyId: string, keySecret: string, private base = "https://api.razorpay.com/v1") {
    if (!keyId.startsWith("rzp_test_")) throw new Error("Only Razorpay TEST keys are allowed");
    this.auth = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  }
  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(this.base + path, { method, headers: { authorization: this.auth, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15_000) });
    const json = (await res.json().catch(() => null)) as { error?: { description?: string } } | null;
    if (!res.ok) throw new GatewayError(json?.error?.description ?? `Razorpay ${res.status}`, res.status, json);
    return json as T;
  }
  async createOrder(p: { amount: number; currency: string; receipt: string; notes?: Record<string, string> }) {
    const o = await this.call<{ id: string; amount: number; currency: string; receipt: string; status: string }>("POST", "/orders", { ...p, partial_payment: false });
    return { id: o.id, amount: o.amount, currency: o.currency, receipt: o.receipt, status: o.status };
  }
  private mapPayment(p: { id: string; order_id: string; amount: number; currency: string; status: GatewayPayment["status"]; method?: string; error_description?: string }): GatewayPayment {
    return { id: p.id, orderId: p.order_id, amount: p.amount, currency: p.currency, status: p.status, method: p.method, errorDescription: p.error_description ?? undefined };
  }
  async fetchPayment(id: string) { return this.mapPayment(await this.call("GET", `/payments/${encodeURIComponent(id)}`)); }
  async capture(id: string, amount: number, currency: string) { return this.mapPayment(await this.call("POST", `/payments/${encodeURIComponent(id)}/capture`, { amount, currency })); }
  async refund(id: string, amount: number, notes?: Record<string, string>) {
    const r = await this.call<{ id: string; payment_id: string; amount: number; status: string }>("POST", `/payments/${encodeURIComponent(id)}/refund`, { amount, notes });
    return { id: r.id, paymentId: r.payment_id, amount: r.amount, status: r.status };
  }
}
