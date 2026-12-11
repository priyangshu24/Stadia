import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Box, CalendarDays, Clock, DoorOpen, Info, MapPin, ShieldCheck, Ticket, WifiOff } from "lucide-react";
import { buttonVariants } from "@stadia/ui/components/button";
import { Badge } from "@stadia/ui/components/badge";
import { Panel, PanelHeader } from "@stadia/ui/components/panel";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { formatINR, ticketTaxPaise } from "@stadia/shared";
import { PageShell } from "@/components/page-shell";
import { StadiumCanvas } from "@/components/stadium/stadium-canvas";
import { TeamCrest } from "@/components/team-crest";
import { apiGet } from "@/lib/api-server";
import { fmtDate, fmtTime } from "@/lib/format";
import { SPORT_LABEL, type EventDto } from "@/lib/events";

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) { return apiGet<{ event: EventDto }>(`/events/${encodeURIComponent(slug)}`); }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load((await params).slug);
  return { title: r.ok ? r.data.event.title : "Event" };
}

export default async function EventDetail({ params }: Props) {
  const { slug } = await params;
  const r = await load(slug);
  if (!r.ok && r.status === 404) notFound();
  if (!r.ok) {
    return (
      <PageShell>
        <div role="alert" className="mx-auto my-20 flex max-w-md flex-col items-center rounded-xl border border-line bg-surface px-6 py-14 text-center">
          <WifiOff className="size-8 text-fg-subtle" aria-hidden /><p className="mt-3 font-medium">Couldn&apos;t load this event</p><p className="mt-1 text-sm text-fg-muted">{r.error.message}</p>
        </div>
      </PageShell>
    );
  }
  const e = r.data.event, tz = e.timezone;
  const early = e.entryWindows.filter((w) => Date.parse(w.opensAt) < Date.parse(e.gatesOpenAt));
  const policy = e.cancellationPolicy;

  return (
    <PageShell>
      <section className="relative overflow-hidden border-b border-line">
        <div aria-hidden className="stage-vignette absolute inset-0" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <div className="flex flex-wrap gap-2"><Badge tone="pitch">{SPORT_LABEL[e.sport]}</Badge>{e.isDemo && <Badge tone="demo">Demo event</Badge>}{!e.onSale && <Badge tone="warn">Not on sale</Badge>}</div>
            <div className="mt-8 flex items-center gap-6">
              <div className="flex flex-col items-center gap-3"><TeamCrest team={e.homeTeam} size="lg" /><span className="text-sm text-fg-muted">{e.homeTeam.name}</span></div>
              <span className="font-display text-2xl font-semibold text-fg-subtle" aria-hidden>VS</span>
              <div className="flex flex-col items-center gap-3"><TeamCrest team={e.awayTeam} size="lg" /><span className="text-sm text-fg-muted">{e.awayTeam.name}</span></div>
            </div>
            <h1 className="font-display mt-8 text-3xl font-semibold tracking-tight sm:text-4xl">{e.title}</h1>
            <dl className="mt-6 grid max-w-md gap-3 text-sm">
              <div className="flex items-center gap-3"><CalendarDays className="size-4 text-fg-subtle" aria-hidden /><dt className="sr-only">Date</dt><dd>{fmtDate(e.startsAt, tz)}</dd></div>
              <div className="flex items-center gap-3"><Clock className="size-4 text-fg-subtle" aria-hidden /><dt className="sr-only">Start</dt><dd>Starts {fmtTime(e.startsAt, tz)}</dd></div>
              <div className="flex items-center gap-3"><MapPin className="size-4 text-fg-subtle" aria-hidden /><dt className="sr-only">Stadium</dt><dd>{e.stadium.name}, {e.stadium.city}{e.stadium.isDemo && " (demo venue)"}</dd></div>
            </dl>
          </div>
          <Link href={`/events/${e.code}/seats`} className="group relative block aspect-[16/10] overflow-hidden rounded-xl border border-line-strong focus-visible:outline-volt">
            <StadiumCanvas mode="hero" className="absolute inset-0" />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-bg via-bg/10 to-transparent" />
            <div className="absolute inset-x-5 bottom-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 text-sm text-fg-muted"><Box className="size-4" aria-hidden />3D seat selection</p>
                <p className="font-display mt-1 text-2xl font-semibold">Choose your seats in 3D</p>
              </div>
              <span className={buttonVariants({ size: "lg" })}>Enter stadium<ArrowRight className="transition-transform group-hover:translate-x-0.5" /></span>
            </div>
          </Link>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-6 px-5 py-12 sm:px-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {e.description && <p className="rounded-lg border border-dashed border-warn/40 bg-warn/5 px-4 py-3 text-sm text-fg-muted">{e.description}</p>}
          <Panel className="p-6">
            <PanelHeader title="Ticket categories" description="Prices set for this event. GST is added at checkout where it applies." />
            <ul className="mt-5 divide-y divide-line">
              {e.categories.map((c) => {
                const tax = ticketTaxPaise(c.pricePaise);
                return (
                  <li key={c.category} className="flex items-center justify-between py-3.5">
                    <span className="text-sm">{c.label}</span>
                    <span className="text-right"><span className="font-semibold">{formatINR(c.pricePaise)}</span>
                      <span className="block text-xs text-fg-subtle">{tax ? `+ ${formatINR(tax)} GST` : "GST exempt"}</span></span>
                  </li>
                );
              })}
            </ul>
          </Panel>
          <Panel className="p-6">
            <PanelHeader title="Match-day entry" description="Each ticket gets its own gate and entry window after booking." />
            <ul className="mt-4 space-y-2.5 text-sm">
              <li className="flex gap-3"><DoorOpen className="mt-0.5 size-4 shrink-0 text-pitch" aria-hidden />Gates open {fmtTime(e.gatesOpenAt, tz)}</li>
              {early.map((w) => <li key={w.category} className="flex gap-3"><DoorOpen className="mt-0.5 size-4 shrink-0 text-volt" aria-hidden />{e.categories.find((c) => c.category === w.category)?.label ?? w.category}: entry from {fmtTime(w.opensAt, tz)}</li>)}
              <li className="flex gap-3"><Clock className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />Last entry {fmtTime(e.lastEntryAt, tz)}</li>
            </ul>
          </Panel>
        </div>
        <aside className="space-y-4">
          <Panel className="p-6">
            <p className="text-sm text-fg-muted">Tickets from</p>
            <p className="font-display mt-1 text-3xl font-semibold">{e.priceFromPaise !== null ? formatINR(e.priceFromPaise) : "—"}</p>
            <Link href={`/events/${e.code}/book`} className={buttonVariants({ size: "lg", className: "mt-5 w-full" })}><Ticket />Book by section</Link>
            <Link href={`/events/${e.code}/seats`} className={buttonVariants({ variant: "secondary", size: "lg", className: "mt-2 w-full" })}><Box />Pick exact seats in 3D</Link>
            <p className="mt-3 text-xs text-fg-subtle">Up to {e.maxSeatsPerBooking} seats per booking. Seats are held for {e.lockMinutes} minutes while you pay.</p>
          </Panel>
          <Panel className="p-6">
            <PanelHeader title="Cancellation policy" />
            <ul className="mt-4 space-y-2 text-sm text-fg-muted">
              {policy.refundableUntilHours !== undefined && <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-pitch" aria-hidden />Cancel up to {policy.refundableUntilHours} h before the start for a {policy.refundPercent ?? 100}% refund</li>}
              <li className="flex gap-2"><Info className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />{policy.refundableUntilHours !== undefined ? `Less than ${policy.refundableUntilHours} h before: no refund` : (policy.note ?? "Tickets are non-refundable.")}</li>
            </ul>
          </Panel>
        </aside>
      </section>
    </PageShell>
  );
}
