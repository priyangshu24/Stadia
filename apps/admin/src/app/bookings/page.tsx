import type { Metadata } from "next";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { Screen, TableWireframe } from "@/components/screen";

export const metadata: Metadata = { title: "Bookings" };

export default function Page() {
  return (
    <Screen title="Bookings" description="Search every booking by reference, customer or event.">
      <TableWireframe columns={["Reference", "Event", "Customer", "Seats", "Total", "Status", "Created"]} />
      <PhaseNote phase={7} className="mt-6">Booking search, detail and refunds.</PhaseNote>
    </Screen>
  );
}
