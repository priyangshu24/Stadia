import type { Metadata } from "next";
import Link from "next/link";
import { CalendarRange, Plus } from "lucide-react";
import { buttonVariants } from "@stadia/ui/components/button";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { EmptyState, Screen, TableWireframe } from "@/components/screen";

export const metadata: Metadata = { title: "Events" };
const STATUSES = ["All", "Draft", "On sale", "Sold out", "Completed", "Cancelled"];

export default function Events() {
  return (
    <Screen title="Events" description="Matches, their stadium layout, pricing and sales status."
      actions={<Link href="/events/new" className={buttonVariants({ size: "sm" })}><Plus />New event</Link>}>
      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Status">
        {STATUSES.map((s, i) => <span key={s} role="tab" aria-selected={i === 0} className={i === 0 ? "rounded-full border border-pitch/40 bg-pitch/10 px-3 py-1 text-xs text-pitch" : "rounded-full border border-line-strong px-3 py-1 text-xs text-fg-muted"}>{s}</span>)}
      </div>
      <TableWireframe columns={["Event", "Sport", "Date", "Stadium", "Sold / capacity", "Revenue", "Status"]} rows={4} minWidth={900} />
      <div className="mt-6"><EmptyState icon={CalendarRange} title="No events yet" body="Events need a stadium with a published layout. Create the stadium first, then the event and its prices."
        action={<Link href="/events/demo" className={buttonVariants({ variant: "secondary", size: "sm" })}>Preview event management</Link>} /></div>
      <PhaseNote phase={4} className="mt-6">Event CRUD, status workflow and sales windows.</PhaseNote>
    </Screen>
  );
}
