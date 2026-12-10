import type { Metadata } from "next";
import { CalendarX2, Search, SlidersHorizontal, WifiOff } from "lucide-react";
import { Input, Select } from "@stadia/ui/components/input";
import { cn } from "@stadia/ui/lib/cn";
import { PageShell, PageHeading } from "@/components/page-shell";
import { EventCard } from "@/components/event-card";
import { apiGet } from "@/lib/api-server";
import type { EventList } from "@/lib/events";

export const metadata: Metadata = { title: "Events" };

const SPORTS = [{ value: "", label: "All sports" }, { value: "FOOTBALL", label: "Football" }, { value: "CRICKET", label: "Cricket" }];
const PRICES = [{ value: "", label: "Any price" }, { value: "1000", label: "Tickets up to ₹1,000" }, { value: "2500", label: "Tickets up to ₹2,500" }, { value: "5000", label: "Tickets up to ₹5,000" }];

type SP = { sport?: string; q?: string; from?: string; maxPrice?: string };
const qs = (sp: SP, patch: Partial<SP> = {}) => {
  const m = { ...sp, ...patch }; const u = new URLSearchParams();
  for (const [k, v] of Object.entries(m)) if (v) u.set(k, v);
  const s = u.toString(); return s ? `?${s}` : "";
};

export default async function EventsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const sport = (sp.sport ?? "").toUpperCase();
  const api = new URLSearchParams({ pageSize: "50" });
  if (sport) api.set("sport", sport);
  if (sp.q) api.set("q", sp.q);
  if (sp.from) api.set("from", sp.from);
  if (sp.maxPrice && /^\d+$/.test(sp.maxPrice)) api.set("maxPrice", String(Number(sp.maxPrice) * 100));
  const res = await apiGet<EventList>(`/events?${api}`);

  return (
    <PageShell>
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8">
        <PageHeading eyebrow="Events" title="Find your next match" description="Fictional demo fixtures at STADIA Arena. Every listing opens its 3D stadium." />

        <form role="search" aria-label="Filter events" className="mt-8 rounded-xl border border-line bg-surface p-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Sport">
            {SPORTS.map((s) => (
              <a key={s.value} href={`/events${qs({ ...sp, sport: undefined }, { sport: s.value || undefined })}`} aria-current={sport === s.value ? "true" : undefined}
                className={cn("rounded-full border px-4 py-1.5 text-sm transition-colors", sport === s.value ? "border-pitch/50 bg-pitch/10 text-pitch" : "border-line-strong text-fg-muted hover:text-fg")}>
                {s.label}
              </a>
            ))}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-[2fr_1fr_1fr_auto]">
            <label className="relative">
              <span className="sr-only">Search teams or events</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
              <Input name="q" defaultValue={sp.q} placeholder="Search teams or events" className="pl-9" />
            </label>
            <label><span className="sr-only">From date</span><Input name="from" type="date" defaultValue={sp.from} aria-label="From date" /></label>
            <label><span className="sr-only">Price</span>
              <Select name="maxPrice" defaultValue={sp.maxPrice ?? ""} aria-label="Price">{PRICES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
            </label>
            {sport && <input type="hidden" name="sport" value={sport} />}
            <button type="submit" className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-line-strong bg-surface-2 px-4 text-sm font-medium hover:bg-surface-3"><SlidersHorizontal className="size-4" aria-hidden />Apply</button>
          </div>
        </form>

        {!res.ok ? (
          <div role="alert" className="mt-10 flex flex-col items-center rounded-xl border border-line bg-surface px-6 py-14 text-center">
            <WifiOff className="size-8 text-fg-subtle" aria-hidden />
            <p className="mt-3 font-medium">Couldn&apos;t load events</p>
            <p className="mt-1 text-sm text-fg-muted">{res.error.message}</p>
          </div>
        ) : res.data.items.length === 0 ? (
          <div className="mt-10 flex flex-col items-center rounded-xl border border-line bg-surface px-6 py-14 text-center">
            <CalendarX2 className="size-8 text-fg-subtle" aria-hidden />
            <p className="mt-3 font-medium">No events match these filters</p>
            <a href="/events" className="mt-2 text-sm text-pitch underline underline-offset-4">Clear filters</a>
          </div>
        ) : (
          <>
            <p className="mt-6 text-sm text-fg-muted" aria-live="polite">{res.data.total} {res.data.total === 1 ? "event" : "events"}</p>
            <div className="mt-3 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{res.data.items.map((e) => <EventCard key={e.id} e={e} />)}</div>
          </>
        )}
      </section>
    </PageShell>
  );
}
