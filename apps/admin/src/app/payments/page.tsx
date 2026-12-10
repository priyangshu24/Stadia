import type { Metadata } from "next";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { Screen, TableWireframe } from "@/components/screen";

export const metadata: Metadata = { title: "Payments" };

export default function Page() {
  return (
    <Screen title="Payments" description="Razorpay orders, captures, failures and refunds.">
      <TableWireframe columns={["Razorpay payment", "Booking", "Method", "Amount", "Status", "Captured at"]} />
      <PhaseNote phase={7} className="mt-6">Payment monitoring with webhook and reconciliation status.</PhaseNote>
    </Screen>
  );
}
