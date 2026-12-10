import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, CalendarRange, IndianRupee, Percent, Plus, Ticket } from "lucide-react";
import { buttonVariants } from "@stadia/ui/components/button";
import { Panel, PanelHeader } from "@stadia/ui/components/panel";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { Skeleton } from "@stadia/ui/components/skeleton";
import { Screen } from "@/components/screen";

export const metadata: Metadata = { title: "Overview" };

const KPIS = [
  { label: "Tickets sold today", icon: Ticket },
  { label: "Revenue today (net)", icon: IndianRupee },
  { label: "Average occupancy", icon: Percent },
  { label: "Events on sale", icon: CalendarRange },
];

export default function Overview() {
  return (
    <Screen title="Overview" description="Today across all stadiums and events."
      actions={<Link href="/events/new" className={buttonVariants({ size: "sm" })}><Plus />New event</Link>}>
      <PhaseNote phase={7}>Figures come from bookings and payments. Until then every value shows “—”.</PhaseNote>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {KPIS.map((k) => (
          <Panel key={k.label} className="p-5">
            <div className="flex items-center justify-between"><p className="text-sm text-fg-muted">{k.label}</p><k.icon className="size-4 text-fg-subtle" aria-hidden /></div>
            <p className="num font-display mt-4 text-3xl font-semibold">—</p>
            <p className="mt-1 text-xs text-fg-subtle">vs. yesterday —</p>
          </Panel>
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel className="p-6">
          <PanelHeader title="Sales, last 14 days" description="Tickets sold per day, all events." />
          <div className="mt-6 flex h-56 items-end gap-2" aria-hidden>
            {Array.from({ length: 14 }, (_, i) => <div key={i} className="flex-1 rounded-t-sm bg-white/[0.05]" style={{ height: `${18 + ((i * 37) % 60)}%` }} />)}
          </div>
          <p className="mt-3 text-xs text-fg-subtle">Chart layout only — bars are placeholders.</p>
        </Panel>
        <Panel className="p-6">
          <PanelHeader title="Needs attention" />
          <ul className="mt-4 space-y-3 text-sm">
            {["Payments awaiting reconciliation", "Refunds failed", "Events closing in 24 h"].map((t) => (
              <li key={t} className="flex items-center justify-between gap-3 rounded-md border border-line bg-bg-elevated px-3 py-2.5">
                <span className="flex items-center gap-2 text-fg-muted"><AlertTriangle className="size-4 text-warn" aria-hidden />{t}</span>
                <span className="num text-fg-subtle">—</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel className="mt-6 p-6">
        <PanelHeader title="Upcoming events" action={<Link href="/events" className="flex items-center gap-1 text-sm text-fg-muted hover:text-fg">All events<ArrowUpRight className="size-4" aria-hidden /></Link>} />
        <ul className="mt-4 divide-y divide-line" aria-hidden>
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex items-center gap-4 py-4">
              <Skeleton className="size-10 rounded-md" />
              <div className="flex-1 space-y-2"><Skeleton className="h-4 w-56" /><Skeleton className="h-3 w-32" /></div>
              <div className="hidden w-48 sm:block"><Skeleton className="h-2 w-full rounded-full" /></div>
            </li>
          ))}
        </ul>
      </Panel>
    </Screen>
  );
}
