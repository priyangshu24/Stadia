import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, DoorOpen } from "lucide-react";
import { Badge } from "@stadia/ui/components/badge";
import { cn } from "@stadia/ui/lib/cn";
import { PageHeading } from "@/components/page-shell";
import { Empty } from "@/components/account/empty";
import { apiGet } from "@/lib/api-server";
import { fmtDate, fmtTime } from "@/lib/format";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/bookings";

export const metadata: Metadata = { title: "My tickets" };
interface Row { id: string; reference: string; status: string; event: { id: string; title: string; startsAt: string; timezone: string; isDemo: boolean; stadium: { name: string } }; booking: { id: string; reference: string }; seat: { stand: string; block: string; row: number; seat: number; categoryLabel: string } }

export default async function MyTickets({ searchParams }: { searchParams: Promise<{ past?: string }> }) {
  const past = (await searchParams).past === "1";
  const r = await apiGet<{ items: Row[] }>("/me/tickets");
  if (!r.ok && r.status === 401) redirect("/signin?next=/account");
  const now = Date.now();
  const items = r.ok ? r.data.items.filter((t) => (Date.parse(t.event.startsAt) < now) === past) : [];
  return (
    <>
      <PageHeading title="My tickets" description="Upcoming matches first. Past matches stay here as a record." />
      <div className="mt-6 flex gap-2" role="tablist" aria-label="Ticket timeframe">
        {[["Upcoming", false], ["Past matches", true]].map(([label, p]) => (
          <Link key={String(label)} href={p ? "/account?past=1" : "/account"} role="tab" aria-selected={past === p}
            className={cn("rounded-full border px-4 py-1.5 text-sm", past === p ? "border-pitch/40 bg-pitch/10 text-pitch" : "border-line-strong text-fg-muted hover:text-fg")}>{label}</Link>
        ))}
      </div>
      {!r.ok ? <p role="alert" className="mt-6 text-sm text-danger">{r.error.message}</p>
        : !items.length ? <Empty title={past ? "No past matches" : "No upcoming tickets"} body="When you book seats, each ticket with its gate and QR codes appears here." />
        : (
          <ul className="mt-6 space-y-3">
            {items.map((t) => (
              <li key={t.id}>
                <Link href={`/tickets/${t.id}`} className="flex items-center justify-between gap-4 rounded-xl border border-line bg-surface p-4 hover:border-line-strong">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{t.event.title}</p>
                    <p className="text-sm text-fg-muted">{fmtDate(t.event.startsAt, t.event.timezone)} · {fmtTime(t.event.startsAt, t.event.timezone)} · {t.event.stadium.name}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-fg-subtle"><DoorOpen className="size-3.5" aria-hidden />{t.seat.stand} · Block {t.seat.block} · Row {t.seat.row} · Seat {t.seat.seat} · {t.seat.categoryLabel}</p>
                  </div>
                  <span className="flex shrink-0 items-center gap-2"><Badge tone={STATUS_TONE[t.status] ?? "neutral"}>{STATUS_LABEL[t.status] ?? t.status}</Badge><ChevronRight className="size-4 text-fg-subtle" aria-hidden /></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
