import type { Metadata } from "next";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { Screen, TableWireframe } from "@/components/screen";

export const metadata: Metadata = { title: "Discounts" };

export default function Page() {
  return (
    <Screen title="Discounts" description="Codes with limits, validity windows and scope.">
      <TableWireframe columns={["Code", "Type", "Value", "Used / limit", "Valid", "Scope", "Active"]} />
      <PhaseNote phase={6} className="mt-6">Discount codes applied server-side at checkout.</PhaseNote>
    </Screen>
  );
}
