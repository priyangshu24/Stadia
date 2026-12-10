import type { Metadata } from "next";
import { ExplorerShell } from "@/components/explorer/explorer-shell";
import type { BookingContext } from "@/components/explorer/booking-context";
import { apiGet } from "@/lib/api-server";
import type { EventDto } from "@/lib/events";

export const metadata: Metadata = { title: "Choose your seats" };

interface SeatsInfo { eventId: string; layout: { configKey: string; hash: string } }

/**
 * For a real (database) event the explorer runs in booking mode: live availability, the event's prices
 * and real holds. Unknown slugs (e.g. "demo") fall back to the stadium preview, where nothing is sold.
 */
export default async function SeatsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ev = await apiGet<{ event: EventDto }>(`/events/${encodeURIComponent(slug)}`);
  let booking: BookingContext | undefined;
  if (ev.ok) {
    const seats = await apiGet<SeatsInfo>(`/events/${ev.data.event.id}/seats`);
    if (seats.ok) {
      const e = ev.data.event;
      booking = {
        eventId: e.id, eventCode: e.code, title: e.title, isDemo: e.isDemo, onSale: e.onSale,
        configKey: seats.data.layout.configKey, layoutHash: seats.data.layout.hash,
        maxSeats: e.maxSeatsPerBooking, lockMinutes: e.lockMinutes,
        categories: e.categories.map((c) => ({ category: c.category as BookingContext["categories"][number]["category"], label: c.label, pricePaise: c.pricePaise })),
      };
    }
  }
  return <ExplorerShell slug={slug} booking={booking} />;
}
