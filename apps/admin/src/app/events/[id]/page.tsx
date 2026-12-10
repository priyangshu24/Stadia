import type { Metadata } from "next";
import Link from "next/link";
import { Lock, Plus } from "lucide-react";
import { Badge } from "@stadia/ui/components/badge";
import { Button } from "@stadia/ui/components/button";
import { Panel, PanelHeader } from "@stadia/ui/components/panel";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { SeatLegend } from "@stadia/ui/components/seat-legend";
import { Skeleton } from "@stadia/ui/components/skeleton";
import { cn } from "@stadia/ui/lib/cn";
import { Screen, TableWireframe } from "@/components/screen";

export const metadata: Metadata = { title: "Event" };
const TABS = [
  { key: "details", label: "Details" }, { key: "pricing", label: "Pricing" }, { key: "inventory", label: "Inventory" },
  { key: "bookings", label: "Bookings" }, { key: "analytics", label: "Analytics" },
];
const CATS = [{ n: "Premium", c: "#3da9ff" }, { n: "Gold", c: "#ffc53d" }, { n: "Silver", c: "#c9d3df" }, { n: "General", c: "#2bf07f" }];

export default async function EventAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "details" } = await searchParams;
  return (
    <Screen title="Event management" crumbs={[{ href: "/events", label: "Events" }]}
      description="Details, pricing, inventory, bookings and analytics for one event."
      actions={<><Badge tone="demo">Layout preview</Badge><Button size="sm" disabled>Open sales</Button></>}>
      <nav aria-label="Event sections" className="-mt-2 mb-6 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <Link key={t.key} href={`/events/${id}?tab=${t.key}`} aria-current={tab === t.key ? "page" : undefined}
            className={cn("shrink-0 border-b-2 px-4 py-2.5 text-sm transition-colors", tab === t.key ? "border-pitch text-fg" : "border-transparent text-fg-muted hover:text-fg")}>{t.label}</Link>
        ))}
      </nav>

      {tab === "details" && (
        <div className="grid gap-6 xl:grid-cols-2">
          {["Match", "Venue & timing"].map((h) => (
            <Panel key={h} className="p-6"><PanelHeader title={h} />
              <dl className="mt-4 space-y-3" aria-hidden>{[0, 1, 2, 3].map((i) => <div key={i} className="flex justify-between gap-6"><Skeleton className="h-4 w-28" /><Skeleton className="h-4 w-40" /></div>)}</dl>
            </Panel>
          ))}
        </div>
      )}

      {tab === "pricing" && (
        <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
          <Panel className="p-6">
            <PanelHeader title="Categories & prices" description="Price excludes GST; GST and fees are added at checkout." action={<Button variant="ghost" size="sm" disabled><Plus />Category</Button>} />
            <ul className="mt-5 divide-y divide-line">
              {CATS.map((c) => (
                <li key={c.n} className="flex items-center gap-4 py-3.5">
                  <span className="size-3 rounded-sm" style={{ background: c.c }} aria-hidden />
                  <span className="w-24 text-sm">{c.n}</span>
                  <span className="flex-1 text-xs text-fg-subtle">Blocks: —</span>
                  <span className="num w-24 text-right text-sm text-fg-muted">₹ —</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel className="p-6"><PanelHeader title="Assign by block" description="Click blocks in the stadium map to assign a category." />
            <div className="mt-4 aspect-square rounded-lg border border-dashed border-line-strong" aria-hidden /></Panel>
        </div>
      )}

      {tab === "inventory" && (
        <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
          <Panel className="p-6">
            <PanelHeader title="Live occupancy" action={<SeatLegend compact />} />
            <div className="mt-5 grid grid-cols-8 gap-2 sm:grid-cols-12" aria-hidden>
              {Array.from({ length: 48 }, (_, i) => <div key={i} className="aspect-square rounded-md bg-white/[0.05]" />)}
            </div>
            <p className="mt-3 text-xs text-fg-subtle">One tile per block; colour = share of seats sold.</p>
          </Panel>
          <Panel className="p-6">
            <PanelHeader title="Holds" description="Take seats off sale for sponsors, press or safety." />
            <Button variant="secondary" className="mt-4 w-full" disabled><Lock />Hold selected seats</Button>
          </Panel>
        </div>
      )}

      {tab === "bookings" && <TableWireframe columns={["Reference", "Customer", "Seats", "Total", "Payment", "Status", "Created"]} minWidth={900} />}

      {tab === "analytics" && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {["Tickets sold", "Gross revenue", "Discounts", "GST collected", "Net revenue", "Occupancy", "Avg. ticket price", "Refunds"].map((k) => (
            <Panel key={k} className="p-5"><p className="text-sm text-fg-muted">{k}</p><p className="num font-display mt-3 text-2xl font-semibold">—</p></Panel>
          ))}
        </div>
      )}
      <PhaseNote phase={tab === "analytics" || tab === "bookings" ? 7 : tab === "inventory" ? 5 : 4} className="mt-6">
        {tab === "analytics" ? "Revenue, occupancy and sales curves from real bookings." : tab === "bookings" ? "Bookings for this event, with refunds." : tab === "inventory" ? "Live seat states, admin holds and releases." : "Editable event details, categories and block assignments."}
      </PhaseNote>
    </Screen>
  );
}
