import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Badge } from "@stadia/ui/components/badge";
import { formatINR } from "@stadia/shared";
import { PageHeading } from "@/components/page-shell";
import { Empty } from "@/components/account/empty";
import { apiGet } from "@/lib/api-server";
import { fmtDate, fmtTime } from "@/lib/format";
import type { BookingDto } from "@/lib/bookings";

export const metadata: Metadata = { title: "Payments" };
const TONE: Record<string, "pitch" | "warn" | "danger" | "neutral"> = { CAPTURED: "pitch", CREATED: "neutral", PENDING: "warn", FAILED: "danger", CANCELLED: "neutral", REFUNDED: "neutral", PARTIALLY_REFUNDED: "neutral" };
const LABEL: Record<string, string> = { CAPTURED: "Paid", CREATED: "Started", PENDING: "Pending", FAILED: "Failed", CANCELLED: "Cancelled", REFUNDED: "Refunded", PARTIALLY_REFUNDED: "Partly refunded" };

export default async function Payments() {
  const r = await apiGet<{ items: BookingDto[] }>("/me/bookings");
  if (!r.ok && r.status === 401) redirect("/signin?next=/account/payments");
  const rows = r.ok ? r.data.items.flatMap((b) => b.payments.map((p) => ({ ...p, booking: b }))).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)) : [];
  return (
    <>
      <PageHeading title="Payments" description="Razorpay TEST mode transactions. No real money moves." />
      {!rows.length ? <Empty title="No payments yet" body="Payments appear here once you pay for a booking." /> : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface-2 text-left text-xs uppercase tracking-wider text-fg-subtle"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Booking</th><th className="px-4 py-3">Method</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3">Status</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 text-fg-muted">{fmtDate(p.createdAt, p.booking.event.timezone)}, {fmtTime(p.createdAt, p.booking.event.timezone)}</td>
                  <td className="px-4 py-3"><span className="font-mono">{p.booking.reference}</span><span className="block text-xs text-fg-subtle">{p.booking.event.title}</span></td>
                  <td className="px-4 py-3 text-fg-muted">{p.method ?? "—"}{p.failureReason && <span className="block text-xs text-danger">{p.failureReason}</span>}</td>
                  <td className="num px-4 py-3 text-right">{formatINR(p.amountPaise)}</td>
                  <td className="px-4 py-3"><Badge tone={TONE[p.status] ?? "neutral"}>{LABEL[p.status] ?? p.status}</Badge>{p.testMode && <span className="ml-1 text-[10px] text-warn">TEST</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
