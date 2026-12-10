"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Check, CreditCard, FlaskConical, Loader2, Lock, Tag, Timer, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@stadia/ui/components/button";
import { Input } from "@stadia/ui/components/input";
import { Panel, PanelHeader } from "@stadia/ui/components/panel";
import { Skeleton } from "@stadia/ui/components/skeleton";
import { cn } from "@stadia/ui/lib/cn";
import { formatINR } from "@stadia/shared";
import { api, ApiClientError } from "@/lib/api-client";
import { fmtDate, fmtTime } from "@/lib/format";
import { useSession } from "@/components/session/use-session";

interface LockSeat { code: string; stand: string; block: string; tier: string; row: number; seat: number; categoryLabel: string; accessible: boolean; pricePaise: number | null }
interface Lock { id: string; status: string; expiresAt: string; serverTime: string; event: { id: string; code: string; title: string; startsAt: string; timezone: string; stadium: { name: string; city: string }; isDemo: boolean }; booking: { id: string; status: string; reference: string } | null; seats: LockSeat[] }
interface Booking { id: string; reference: string; status: string; subtotalPaise: number; discountPaise: number; taxPaise: number; totalPaise: number; discountCode: string | null; seats: { code: string; pricePaise: number; taxPaise: number }[] }
interface Order { keyId: string; orderId: string; amount: number; currency: string; bookingId: string; reference: string; description: string; prefill: { name: string; email: string }; holdExpiresAt: string }

declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: { error?: { description?: string } }) => void) => void } } }
const STEPS = ["Seats", "Review & pay", "Tickets"];

function loadRazorpay() {
  return new Promise<void>((res, rej) => {
    if (window.Razorpay) return res();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.async = true;
    s.onload = () => res(); s.onerror = () => rej(new Error("Couldn't load Razorpay Checkout. Check your connection."));
    document.body.appendChild(s);
  });
}

export function CheckoutView({ holdId }: { holdId: string }) {
  const router = useRouter();
  const { user, loading: sessionLoading } = useSession();
  const [lock, setLock] = useState<Lock | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [payConfigured, setPayConfigured] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "discount" | "pay" | "release" | "verify">(null);
  const [left, setLeft] = useState<number | null>(null);
  const skew = useRef(0);
  const idem = useRef(`co-${holdId}-${Math.random().toString(36).slice(2)}`);

  const priceBooking = useCallback(async (discountCode?: string) => {
    const r = await api<{ booking: Booking }>("/bookings/checkout", { body: { lockId: holdId, discountCode, idempotencyKey: `${idem.current}-${discountCode ?? "none"}` } });
    setBooking(r.booking); return r.booking;
  }, [holdId]);

  useEffect(() => {
    if (sessionLoading) return;
    if (!user) { router.replace(`/signin?next=/checkout/${holdId}`); return; }
    (async () => {
      try {
        const [l, cfg] = await Promise.all([api<{ lock: Lock }>(`/seat-locks/${holdId}`), api<{ configured: boolean }>("/payments/config")]);
        setLock(l.lock); setPayConfigured(cfg.configured);
        skew.current = Date.parse(l.lock.serverTime) - Date.now();
        if (l.lock.booking?.status === "CONFIRMED") { router.replace(`/bookings/${l.lock.booking.id}/confirmed`); return; }
        if (l.lock.status === "ACTIVE") await priceBooking();
      } catch (e) { setError(e instanceof ApiClientError ? e.message : "Couldn't load your hold."); }
    })();
  }, [holdId, user, sessionLoading, router, priceBooking]);

  // Countdown on server time.
  useEffect(() => {
    if (!lock) return;
    const tick = () => setLeft(Math.max(0, Math.floor((Date.parse(lock.expiresAt) - (Date.now() + skew.current)) / 1000)));
    tick(); const t = setInterval(tick, 1000); return () => clearInterval(t);
  }, [lock]);
  const expired = lock?.status !== "ACTIVE" || left === 0;

  const applyCode = async (e: React.FormEvent) => {
    e.preventDefault(); setCodeError(null); setBusy("discount");
    try { await priceBooking(code.trim() || undefined); }
    catch (err) { setCodeError(err instanceof ApiClientError ? err.message : "Couldn't apply that code"); }
    finally { setBusy(null); }
  };
  const removeCode = async () => { setBusy("discount"); setCode(""); try { await priceBooking(); } finally { setBusy(null); } };

  const release = async () => {
    setBusy("release");
    await api(`/seat-locks/${holdId}`, { method: "DELETE" }).catch(() => {});
    router.push(`/events/${lock?.event.code ?? ""}/seats`);
  };

  const pay = async () => {
    if (!booking) return;
    setBusy("pay"); setError(null);
    try {
      const { order } = await api<{ order: Order }>("/payments/orders", { body: { bookingId: booking.id } });
      setLock((l) => (l ? { ...l, expiresAt: order.holdExpiresAt } : l));
      await loadRazorpay();
      const rzp = new window.Razorpay!({
        key: order.keyId, order_id: order.orderId, amount: order.amount, currency: order.currency,
        name: "STADIA (TEST MODE)", description: order.description, prefill: order.prefill, notes: { reference: order.reference },
        theme: { color: "#2bf07f" },
        handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          setBusy("verify");
          try {
            const v = await api<{ bookingId: string; status: string }>("/payments/verify", { body: resp });
            if (v.status === "PAYMENT_FAILED") { setError("The payment failed. You can try again while your seats are held."); setBusy(null); return; }
            router.push(`/bookings/${v.bookingId}/confirmed`);
          } catch (e) { setError(e instanceof ApiClientError ? e.message : "We couldn't confirm the payment yet. Check My bookings in a minute."); setBusy(null); }
        },
        modal: { ondismiss: () => { void api("/payments/cancelled", { body: { orderId: order.orderId, reason: "Checkout closed by customer" } }).catch(() => {}); setBusy(null); } },
      });
      rzp.on("payment.failed", (r) => setError(r.error?.description ?? "Payment failed. You can try again."));
      rzp.open();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : (e as Error).message); setBusy(null);
    }
  };

  const mm = left !== null ? `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}` : "--:--";
  const priceOf = (c: string) => booking?.seats.find((s) => s.code === c);

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link href={lock ? `/events/${lock.event.code}/seats` : "/events"} className={buttonVariants({ variant: "ghost", size: "sm", className: "-ml-3" })}><ArrowLeft />Back to seats</Link>
        <ol className="flex items-center gap-2 text-xs" aria-label="Checkout progress">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-2" aria-current={i === 1 ? "step" : undefined}>
              <span className={cn("flex size-5 items-center justify-center rounded-full border text-[10px] font-semibold", i < 1 ? "border-pitch bg-pitch text-pitch-ink" : i === 1 ? "border-volt bg-volt text-volt-ink" : "border-line-strong text-fg-subtle")}>{i < 1 ? <Check className="size-3" aria-hidden /> : i + 1}</span>
              <span className={i === 1 ? "text-fg" : "text-fg-muted"}>{s}</span>
              {i < STEPS.length - 1 && <span className="h-px w-6 bg-line-strong" aria-hidden />}
            </li>
          ))}
        </ol>
      </div>

      {error && !lock ? (
        <div role="alert" className="mt-10 rounded-xl border border-danger/30 bg-danger/10 p-6 text-sm">{error} <Link href="/events" className="ml-2 underline">Find a match</Link></div>
      ) : (
        <>
          <div className={cn("mt-6 flex items-center justify-between gap-4 rounded-xl border px-5 py-3", expired ? "border-danger/40 bg-danger/10" : "border-warn/30 bg-warn/5")}>
            <p className="flex items-center gap-2 text-sm"><Timer className={cn("size-4", expired ? "text-danger" : "text-warn")} aria-hidden />{expired ? "Your hold has ended and the seats were released." : "Your seats are held for"}</p>
            {expired ? <Link href={lock ? `/events/${lock.event.code}/seats` : "/events"} className={buttonVariants({ size: "sm" })}>Choose seats again</Link>
              : <p className="num font-mono text-lg font-semibold text-warn" aria-live="polite" aria-label={`Time left ${mm}`}>{mm}</p>}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_400px]">
            <div className="space-y-6">
              <Panel className="p-6">
                <PanelHeader title={lock?.event.title ?? "Your seats"} description={lock ? `${fmtDate(lock.event.startsAt, lock.event.timezone)} · ${fmtTime(lock.event.startsAt, lock.event.timezone)} · ${lock.event.stadium.name}` : "Loading your hold…"} />
                <ul className="mt-5 divide-y divide-line">
                  {!lock ? [0, 1].map((i) => <li key={i} className="flex justify-between py-4"><Skeleton className="h-4 w-64" /><Skeleton className="h-4 w-16" /></li>)
                    : lock.seats.map((s) => {
                      const p = priceOf(s.code);
                      return (
                        <li key={s.code} className="flex items-center justify-between gap-4 py-4">
                          <div>
                            <p className="text-sm font-medium">{s.stand} · Block {s.block} · Row {s.row} · Seat {s.seat}</p>
                            <p className="mt-0.5 text-xs text-fg-subtle">{s.categoryLabel} · {s.tier} tier{s.accessible ? " · Wheelchair space" : ""} · <span className="font-mono">{s.code}</span></p>
                          </div>
                          <p className="num shrink-0 text-right text-sm">{formatINR(p?.pricePaise ?? s.pricePaise ?? 0)}{p?.taxPaise ? <span className="block text-[11px] text-fg-subtle">+ {formatINR(p.taxPaise)} GST</span> : null}</p>
                        </li>
                      );
                    })}
                </ul>
                {lock && !expired && <button type="button" onClick={release} disabled={!!busy} className="mt-2 flex items-center gap-1.5 text-xs text-fg-muted hover:text-danger"><Trash2 className="size-3.5" aria-hidden />Release these seats</button>}
              </Panel>
              {user && (
                <Panel className="p-6">
                  <PanelHeader title="Tickets go to" description="Your tickets and gate passes are saved to your account." />
                  <p className="mt-4 text-sm">{user.name} · <span className="text-fg-muted">{user.email}</span></p>
                </Panel>
              )}
            </div>

            <aside className="space-y-4">
              <Panel className="p-6">
                <PanelHeader title="Order summary" />
                <form onSubmit={applyCode} className="mt-4 flex gap-2">
                  <label className="relative flex-1"><span className="sr-only">Discount code</span>
                    <Tag className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
                    <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder={booking?.discountCode ?? "Discount code (try DEMO10)"} className="pl-9" disabled={expired || !!busy} aria-invalid={!!codeError} />
                  </label>
                  <Button type="submit" variant="secondary" disabled={expired || !!busy || !code.trim()}>{busy === "discount" ? <Loader2 className="animate-spin" /> : "Apply"}</Button>
                </form>
                {codeError && <p role="alert" className="mt-2 text-xs text-danger">{codeError}</p>}
                {booking?.discountCode && <p className="mt-2 flex items-center justify-between text-xs text-pitch">Code {booking.discountCode} applied <button type="button" onClick={removeCode} className="text-fg-muted underline">Remove</button></p>}
                <dl className="mt-5 space-y-2 text-sm">
                  {!booking ? <Skeleton className="h-20 w-full" /> : <>
                    <div className="flex justify-between text-fg-muted"><dt>{lock?.seats.length} ticket{lock?.seats.length === 1 ? "" : "s"}</dt><dd className="num">{formatINR(booking.subtotalPaise)}</dd></div>
                    {booking.discountPaise > 0 && <div className="flex justify-between text-pitch"><dt>Discount</dt><dd className="num">− {formatINR(booking.discountPaise)}</dd></div>}
                    <div className="flex justify-between text-fg-muted"><dt>GST</dt><dd className="num">{formatINR(booking.taxPaise)}</dd></div>
                    <div className="flex items-baseline justify-between border-t border-line pt-2"><dt className="font-medium">Total</dt><dd className="num font-display text-2xl font-semibold">{formatINR(booking.totalPaise)}</dd></div>
                  </>}
                </dl>
                {payConfigured === false && (
                  <p role="status" className="mt-5 flex gap-2 rounded-md border border-warn/40 bg-warn/10 px-3 py-2.5 text-xs text-fg">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
                    <span><b>Razorpay test keys not configured.</b> Payments are disabled until an administrator adds them to the API. Your seats stay held until the timer ends.</span>
                  </p>
                )}
                {error && lock && <p role="alert" className="mt-4 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
                <Button size="lg" className="mt-5 w-full" onClick={pay} disabled={!booking || expired || !!busy || payConfigured !== true}>
                  {busy === "pay" || busy === "verify" ? <Loader2 className="animate-spin" aria-hidden /> : <CreditCard aria-hidden />}
                  {busy === "verify" ? "Confirming payment…" : booking ? `Pay ${formatINR(booking.totalPaise)}` : "Pay"}
                </Button>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-fg-subtle"><Lock className="size-3" aria-hidden />Razorpay Checkout · card details never touch STADIA</p>
                <p className="mt-1 flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-warn"><FlaskConical className="size-3" aria-hidden />Test mode — no real money moves</p>
              </Panel>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
