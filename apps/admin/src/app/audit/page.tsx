import type { Metadata } from "next";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { Screen, TableWireframe } from "@/components/screen";

export const metadata: Metadata = { title: "Audit log" };

export default function Page() {
  return (
    <Screen title="Audit log" description="Every admin change with who, when and what changed.">
      <TableWireframe columns={["When", "Actor", "Action", "Entity", "Change", "IP"]} />
      <PhaseNote phase={3} className="mt-6">Append-only audit trail for all admin actions.</PhaseNote>
    </Screen>
  );
}
