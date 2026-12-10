import type { Metadata } from "next";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { Screen, TableWireframe } from "@/components/screen";

export const metadata: Metadata = { title: "Teams" };

export default function Page() {
  return (
    <Screen title="Teams" description="Team names, short codes, logos and colours used on listings and tickets.">
      <TableWireframe columns={["Team", "Short code", "Sport", "Colours", "Events"]} />
      <PhaseNote phase={4} className="mt-6">Team management with logo upload to object storage.</PhaseNote>
    </Screen>
  );
}
