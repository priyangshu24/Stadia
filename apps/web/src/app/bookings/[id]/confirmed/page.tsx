import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, CheckCircle2, ChevronRight, Ticket } from "lucide-react";
import { buttonVariants } from "@stadia/ui/components/button";
import { Badge } from "@stadia/ui/components/badge";
import { Panel } from "@stadia/ui/components/panel";
import { formatINR } from "@stadia/shared";
import { PageShell } from "@/components/page-shell";
import { AddToCalendar } from "@/components/add-to-calendar";
import { apiGet } from "@/lib/api-server";
import { fmtDate, fmtTime } from "@/lib/format";
import { STATUS_LABEL, STATUS_TONE, type BookingDto } from "@/lib/bookings";

export const metadata: Metadata = { title: "Booking confirmed" };

export default async function Confirmed({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await apiGet<{ booking: BookingDto }>(`/bookings/${id}`);
  if (!r.ok && r.status === 401) redirect(`/signin?next=/bookings/${id}/confirmed`);
  if (!r.ok) notFound();
  const b = r.data.booking, tz = b.event.timezone, ok = b.status === "CONFIRMED";
  return (
    <PageShell>
      <div className="mx-auto max-w-3xl px-5 py-12 sm:px-8">
        <div className="flex flex-col items-center text-center">
          {ok ? <CheckCircle2 className="size-14 text-pitch" aria-hidden /> : <AlertTriangle className="size-14 text-warn" aria-hidden />}
          <h1 className="font-display mt-4 text-3xl font-semibold tracking-tight">{ok ? "You're going!" : STATUS_LABEL[b.status] ?? b.status}</h1>
          <p className="mt-2 text-fg-muted">
            {ok ? <>Booking <span className="font-mono text-fg">{b.reference}</span> is confirmed. Each ticket has its own gate and gate-entry QR.</>
              : b.status === "NEEDS_REVIEW" ? "Your payment arrived after the seats were released and someone else booked them. A full refund has been started automatically."
              : b.status === "PENDING_PAYMENT" ? "We're still waiting for the payment confirmation. This page updates when you refresh." : "This booking isn't active."}
          </p>
          <Badge tone="demo" className="mt-3">Test mode · demo event</Badge>
        </div>
        <Panel className="mt-8 p-6">
          <p className="font-display text-lg font-semibold">{b.event.title}</p>
          <p className="text-sm text-fg-muted">{fmtDate(b.event.startsAt, tz)} · {fmtTime(b.event.startsAt, tz)} · {b.event.stadium.name}, {b.event.stadium.city}</p>
          <ul className="mt-5 divide-y divide-line">
            {b.seats.map((s) => (
              <li key={s.id}>
                {s.ticket ? (
                  <Link href={`/tickets/${s.ticket.id}`} className="flex items-center justify-between gap-4 py-3.5 hover:text-pitch">
                    <span><span className="block text-sm font-medium">{s.stand} · Block {s.block} · Row {s.row} · Seat {s.seat}</span><span className="text-xs text-fg-subtle">{s.categoryLabel} · Ticket {s.ticket.reference}</span></span>
                    <span className="flex items-center gap-2 text-sm"><Badge tone={STATUS_TONE[s.ticket.status] ?? "neutral"}>{STATUS_LABEL[s.ticket.status] ?? s.ticket.status}</Badge><ChevronRight className="size-4" aria-hidden /></span>
                  </Link>
                ) : <p className="py-3.5 text-sm">{s.stand} · Block {s.block} · Row {s.row} · Seat {s.seat}</p>}
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1 border-t border-line pt-4 text-sm">
            {b.discountPaise > 0 && <div className="flex justify-between text-fg-muted"><dt>Discount ({b.discountCode})</dt><dd className="num">− {formatINR(b.discountPaise)}</dd></div>}
            <div className="flex justify-between text-fg-muted"><dt>GST</dt><dd className="num">{formatINR(b.taxPaise)}</dd></div>
            <div className="flex justify-between font-medium"><dt>Paid (test)</dt><dd className="num">{formatINR(b.totalPaise)}</dd></div>
          </dl>
        </Panel>
        {ok && (
          <div className="mt-6 flex flex-col items-center gap-2">
            <AddToCalendar className="justify-center" entry={{
              uid: b.reference, title: b.event.title, startsAt: b.event.startsAt, location: `${b.event.stadium.name}, ${b.event.stadium.city}`,
              details: `STADIA booking ${b.reference} (test mode)\n` + b.seats.map((s) => `${s.stand}, Block ${s.block}, Row ${s.row}, Seat ${s.seat}`).join("\n"),
            }} />
            <Link href="/account/calendar" className="text-sm text-pitch hover:underline">This match is now in your STADIA calendar →</Link>
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {ok && b.seats[0]?.ticket && <Link href={`/tickets/${b.seats[0].ticket.id}`} className={buttonVariants({ size: "lg" })}><Ticket />View tickets & gate pass</Link>}
          <Link href="/account/bookings" className={buttonVariants({ variant: "secondary", size: "lg" })}>My bookings</Link>
        </div>
      </div>
    </PageShell>
  );
}
