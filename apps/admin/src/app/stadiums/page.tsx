import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import { buttonVariants } from "@stadia/ui/components/button";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { EmptyState, Screen, TableWireframe } from "@/components/screen";

export const metadata: Metadata = { title: "Stadiums & layouts" };

export default function Stadiums() {
  return (
    <Screen title="Stadiums & layouts" description="Venues, their seating layouts and published layout versions."
      actions={<button type="button" disabled className={buttonVariants({ size: "sm" })}><Plus />New stadium</button>}>
      <EmptyState icon={Building2} title="No stadiums yet" body="Create a stadium, then design its seating in the layout builder: stands, tiers, blocks, rows and seats."
        action={<Link href="/stadiums/new/layout" className={buttonVariants({ variant: "secondary", size: "sm" })}>Open layout builder preview</Link>} />
      <div className="mt-8"><TableWireframe columns={["Stadium", "City", "Ground", "Seats", "Layout version", "Status"]} rows={3} /></div>
      <PhaseNote phase={4} className="mt-6">Stadium CRUD, layout builder with 3D preview and publishing.</PhaseNote>
    </Screen>
  );
}
