import type { Metadata } from "next";
import { PageShell } from "@/components/page-shell";
import { CheckoutView } from "@/components/checkout/checkout-view";

export const metadata: Metadata = { title: "Checkout" };

export default async function Checkout({ params }: { params: Promise<{ holdId: string }> }) {
  const { holdId } = await params;
  return <PageShell footer={false}><CheckoutView holdId={holdId} /></PageShell>;
}
