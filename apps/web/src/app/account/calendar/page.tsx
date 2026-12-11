import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@stadia/ui/components/button";
import { cn } from "@stadia/ui/lib/cn";
import { PageHeading } from "@/components/page-shell";
import { AddToCalendar } from "@/components/add-to-calendar";
import { apiGet } from "@/lib/api-server";
import { fmtDate, fmtTime } from "@/lib/format";

export const metadata: Metadata = { title: "My calendar" };
interface Row { id: string; status: string; event: { id: string; title: string; startsAt: string; timezone: string; stadium: { name: string } }; booking: { id: string; reference: string }; seat: { stand: string; block: string; row: number; seat: number } }
interface Match { event: Row["event"]; day: string; tickets: Row[] }

/** YYYY-MM-DD of the match in its stadium's timezone. */
const dayKey = (iso: string, tz: string) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: tz }).format(new Date(iso));
const shiftMonth = (month: string, by: number) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y!, m! - 1 + by, 1)).toISOString().slice(0, 7); };

export default async function MyCalendar({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const asked = (await searchParams).month;
  const r = await apiGet<{ items: Row[] }>("/me/tickets");
  if (!r.ok && r.status === 401) redirect("/signin?next=/account/calendar");
  if (!r.ok) return <><PageHeading title="My calendar" /><p role="alert" className="mt-6 text-sm text-danger">{r.error.message}</p></>;

  // One entry per match, holding all of the user's valid tickets for it.
  const byEvent = new Map<string, Match>();
  for (const t of r.data.items.filter((t) => t.status === "ISSUED" || t.status === "USED")) {
    const m = byEvent.get(t.event.id) ?? { event: t.event, day: dayKey(t.event.startsAt, t.event.timezone), tickets: [] };
    m.tickets.push(t); byEvent.set(t.event.id, m);
  }
  const matches = [...byEvent.values()].sort((a, b) => Date.parse(a.event.startsAt) - Date.parse(b.event.startsAt));
  const today = dayKey(new Date().toISOString(), "Asia/Kolkata");
  const next = matches.find((m) => m.day >= today);
  // Opens on the month of the next booked match.
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked ?? "") ? asked! : (next?.day ?? today).slice(0, 7);
  const [year, mon] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year!, mon! - 1, 1));
  const blanks = (first.getUTCDay() + 6) % 7; // weeks start on Monday
  const days = new Date(Date.UTC(year!, mon!, 0)).getUTCDate();
  const inMonth = matches.filter((m) => m.day.startsWith(month));
  const title = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);

  return (
    <>
      <PageHeading title="My calendar" description="Every match you hold a ticket for." />
      <div className="mt-6 flex items-center justify-between gap-3">
        <Link href={`/account/calendar?month=${shiftMonth(month, -1)}`} aria-label="Previous month" className={buttonVariants({ variant: "ghost", size: "sm" })}><ChevronLeft /></Link>
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        <Link href={`/account/calendar?month=${shiftMonth(month, 1)}`} aria-label="Next month" className={buttonVariants({ variant: "ghost", size: "sm" })}><ChevronRight /></Link>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-1 text-fg-subtle">{d}</div>)}
        {Array.from({ length: blanks }, (_, i) => <div key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const key = `${month}-${String(i + 1).padStart(2, "0")}`;
          const here = inMonth.filter((m) => m.day === key);
          return (
            <div key={key} className={cn("min-h-16 rounded-md border p-1 text-left sm:min-h-20", here.length ? "border-pitch/50 bg-pitch/10" : "border-line", key === today && "ring-1 ring-fg/40")}>
              <span className={cn("num", here.length ? "font-semibold text-pitch" : "text-fg-muted")}>{i + 1}</span>
              {here.map((m) => (
                <Link key={m.event.id} href={`/tickets/${m.tickets[0]!.id}`} title={m.event.title} className="mt-1 block truncate rounded bg-pitch px-1 py-0.5 text-[10px] font-medium text-pitch-ink sm:text-[11px]">{m.event.title}</Link>
              ))}
            </div>
          );
        })}
      </div>

      {inMonth.length ? (
        <ul className="mt-6 space-y-3">
          {inMonth.map((m) => (
            <li key={m.event.id} className="rounded-xl border border-line bg-surface p-4">
              <Link href={`/tickets/${m.tickets[0]!.id}`} className="font-medium hover:text-pitch">{m.event.title}</Link>
              <p className="text-sm text-fg-muted">{fmtDate(m.event.startsAt, m.event.timezone)} · {fmtTime(m.event.startsAt, m.event.timezone)} · {m.event.stadium.name} · {m.tickets.length} ticket{m.tickets.length > 1 ? "s" : ""}</p>
              <AddToCalendar size="sm" className="mt-3" entry={{
                uid: `${m.tickets[0]!.booking.reference}`, title: m.event.title, startsAt: m.event.startsAt, location: m.event.stadium.name,
                details: `STADIA booking ${m.tickets[0]!.booking.reference} (test mode)\n` + m.tickets.map((t) => `${t.seat.stand}, Block ${t.seat.block}, Row ${t.seat.row}, Seat ${t.seat.seat}`).join("\n"),
              }} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-sm text-fg-muted">
          No booked matches in {title}.{" "}
          {next ? <Link href={`/account/calendar?month=${next.day.slice(0, 7)}`} className="text-pitch hover:underline">Go to your next match</Link>
            : <Link href="/events" className="text-pitch hover:underline">Find a match</Link>}
        </p>
      )}
    </>
  );
}
