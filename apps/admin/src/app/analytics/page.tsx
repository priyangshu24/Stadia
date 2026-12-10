import type { Metadata } from "next";
import { Panel, PanelHeader } from "@stadia/ui/components/panel";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { Select } from "@stadia/ui/components/input";
import { Screen } from "@/components/screen";

export const metadata: Metadata = { title: "Analytics" };

export default function Analytics() {
  return (
    <Screen title="Analytics" description="Revenue, occupancy and sales across events."
      actions={<Select aria-label="Period" defaultValue="30" className="h-9 w-40" disabled><option value="30">Last 30 days</option></Select>}>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {["Gross revenue", "Net revenue", "Tickets sold", "Avg. occupancy"].map((k) => (
          <Panel key={k} className="p-5"><p className="text-sm text-fg-muted">{k}</p><p className="num font-display mt-3 text-3xl font-semibold">—</p></Panel>
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel className="p-6"><PanelHeader title="Revenue by event" /><div className="mt-5 space-y-3" aria-hidden>{[70, 52, 38, 21].map((w, i) => <div key={i} className="h-6 rounded-sm bg-white/[0.05]" style={{ width: `${w}%` }} />)}</div></Panel>
        <Panel className="p-6"><PanelHeader title="Occupancy by stand" /><div className="mt-5 grid grid-cols-4 gap-3" aria-hidden>{["N", "E", "S", "W"].map((s) => <div key={s} className="flex aspect-square items-center justify-center rounded-lg bg-white/[0.05] font-mono text-sm text-fg-subtle">{s}</div>)}</div></Panel>
      </div>
      <PhaseNote phase={7} className="mt-6">Analytics computed from confirmed bookings and payments; totals reconcile with the payments ledger.</PhaseNote>
    </Screen>
  );
}
