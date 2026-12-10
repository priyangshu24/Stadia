import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Badge } from "@stadia/ui/components/badge";
import { formatINR } from "@stadia/shared";
import { PageHeading } from "@/components/page-shell";
import { Empty } from "@/components/account/empty";
import { CancelBookingButton } from "@/components/account/cancel-button";
import { apiGet } from "@/lib/api-server";
import { fmtDate, fmtTime } from "@/lib/format";
import { STATUS_LABEL, STATUS_TONE, type BookingDto } from "@/lib/bookings";

export const metadata: Metadata = { title: "My bookings" };

export default async function Bookings() {
  const r = await apiGet<{ items: BookingDto[] }>("/me/bookings");
  if (!r.ok && r.status === 401) redirect("/signin?next=/account/bookings");
  const now = Date.now();
  return (
    <>
      <PageHeading title="My bookings" description="Every booking, its seats and what you paid. Cancel under each event's policy." />
      {!r.ok ? <p role="alert" className="mt-6 text-sm text-danger">{r.error.message}</p> : !r.data.items.length ? <Empty title="No bookings yet" body="Pick seats in a stadium, pay with Razorpay (test mode) and your booking shows up here." /> : (
        <ul className="mt-6 space-y-3">
          {r.data.items.map((b) => {
            const tz = b.event.timezone, pol = b.event.cancellationPolicy;
            const deadline = Date.parse(b.event.startsAt) - (pol.refundableUntilHours ?? 0) * 3600_000;
            const cancellable = b.status === "CONFIRMED" && now < deadline && b.seats.every((s) => s.ticket?.status !== "USED");
            return (
              <li key={b.id} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{b.event.title}</p>
                    <p className="text-sm text-fg-muted">{fmtDate(b.event.startsAt, tz)} · {fmtTime(b.event.startsAt, tz)} · {b.seats.length} seat{b.seats.length === 1 ? "" : "s"}</p>
                    <p className="mt-1 text-xs text-fg-subtle">Booking <span className="font-mono">{b.reference}</span> · {formatINR(b.totalPaise)} (test)</p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Badge tone={STATUS_TONE[b.status] ?? "neutral"}>{STATUS_LABEL[b.status] ?? b.status}</Badge>
                    {b.status === "CONFIRMED" && <Link href={`/bookings/${b.id}/confirmed`} className="text-sm text-pitch underline underline-offset-4">Tickets</Link>}
                    {b.status === "PENDING_PAYMENT" && b.lock?.status === "ACTIVE" && Date.parse(b.lock.expiresAt) > now && <Link href={`/checkout/${b.lock.id}`} className="text-sm text-volt underline underline-offset-4">Finish paying</Link>}
                    {cancellable && <CancelBookingButton bookingId={b.id} refundPaise={Math.floor((b.totalPaise * (pol.refundPercent ?? 100)) / 100)} deadline={`${fmtDate(new Date(deadline), tz)}, ${fmtTime(new Date(deadline), tz)}`} />}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
