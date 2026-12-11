import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "@/components/page-shell";
import { QuickBook } from "@/components/quickbook/quick-book";
import type { BookingContext } from "@/components/explorer/booking-context";
import { apiGet } from "@/lib/api-server";
import type { EventDto, EventList } from "@/lib/events";

export const metadata: Metadata = { title: "Book by section" };

/** 2D quick booking: choose a section, ticket class and quantity; the server holds the best adjacent seats. */
export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ev = await apiGet<{ event: EventDto }>(`/events/${encodeURIComponent(slug)}`);
  if (!ev.ok) notFound();
  const e = ev.data.event;
  const [seats, list] = await Promise.all([
    apiGet<{ layout: { configKey: string; hash: string } }>(`/events/${e.id}/seats`),
    apiGet<EventList>("/events?pageSize=50"),
  ]);
  if (!seats.ok) notFound();
  const booking: BookingContext = {
    eventId: e.id, eventCode: e.code, title: e.title, isDemo: e.isDemo, onSale: e.onSale,
    configKey: seats.data.layout.configKey, layoutHash: seats.data.layout.hash, maxSeats: e.maxSeatsPerBooking, lockMinutes: e.lockMinutes,
    categories: e.categories.map((c) => ({ category: c.category as BookingContext["categories"][number]["category"], label: c.label, pricePaise: c.pricePaise })),
  };
  const all = list.ok ? list.data.items : [e];
  const ucl = all.filter((m) => m.code.startsWith("UCL-"));
  const matches = (e.code.startsWith("UCL-") ? ucl : all.filter((m) => !m.code.startsWith("UCL-"))).slice(0, 8);
  return <PageShell footer={false}><QuickBook key={e.id} event={e} booking={booking} matches={matches.length ? matches : [e]} /></PageShell>;
}
