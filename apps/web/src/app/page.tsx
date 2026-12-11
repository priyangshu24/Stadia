import Link from "next/link";
import { ArrowRight, ArrowUpRight, QrCode, ShieldCheck, Smartphone, Timer } from "lucide-react";
import { buttonVariants } from "@stadia/ui/components/button";
import { SeatLegend } from "@stadia/ui/components/seat-legend";
import { formatINR } from "@stadia/shared";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { HeroStadium } from "@/components/hero-stadium";
import { Reveal } from "@/components/reveal";
import { SeatViewIllustration } from "@/components/seat-view-illustration";
import { TeamCrest } from "@/components/team-crest";
import { IlluGateRoute, IlluSeats, IlluStadium, IlluTicket, IlluView } from "@/components/illustrations";
import { apiGet } from "@/lib/api-server";
import { fmtTime } from "@/lib/format";
import type { EventDto, EventList } from "@/lib/events";

const STEPS = [
  { Illu: IlluStadium, title: "Explore the stadium", body: "Fly around the venue in 3D. Rotate, zoom and jump between stands." },
  { Illu: IlluView, title: "Choose your view", body: "Sit in any seat and look at the pitch exactly as you would on match day." },
  { Illu: IlluSeats, title: "Select your seat", body: "Pick exact seats, or let us find the best adjacent ones in your section." },
  { Illu: IlluTicket, title: "Book your experience", body: "Seats are held for 8 minutes while you pay. Tickets arrive with your gate." },
];
const TRUST = [
  { icon: ShieldCheck, title: "Never double-booked", body: "Each seat can be sold once per match. The database enforces it." },
  { icon: Timer, title: "Held while you pay", body: "An 8-minute hold with a visible countdown, released if you leave." },
  { icon: QrCode, title: "QR codes that can't be guessed", body: "Random, single-use codes checked online at your own gate." },
  { icon: Smartphone, title: "Pay your way", body: "UPI, cards and netbanking through Razorpay." },
];

const day = (iso: string, tz: string) => new Intl.DateTimeFormat("en-GB", { day: "2-digit", timeZone: tz }).format(new Date(iso));
const mon = (iso: string, tz: string) => new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: tz }).format(new Date(iso)).toUpperCase();
const venue = (e: EventDto) => e.stadium.name.replace(" (approx. model)", "");

export default async function Home() {
  const list = await apiGet<EventList>("/events?pageSize=50");
  const all = list.ok ? list.data.items : [];
  const ucl = all.filter((e) => e.code.startsWith("UCL-"));
  const demo = all.filter((e) => !e.code.startsWith("UCL-")).slice(0, 3);
  const first = ucl[0];

  return (
    <>
      <SiteHeader overlay />
      <main id="main" className="overflow-x-clip">
        {/* ---------- Hero ---------- */}
        <section aria-labelledby="hero-h" className="relative pt-[92px]">
          {/* Full-bleed 3D stadium behind the whole hero; scrims keep the headline and ticker readable. */}
          <HeroStadium className="absolute inset-0 hidden lg:block" />
          <div aria-hidden className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(90deg,var(--color-bg)_0%,color-mix(in_oklab,var(--color-bg)_86%,transparent)_36%,transparent_64%)] lg:block" />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-56 bg-[linear-gradient(0deg,var(--color-bg)_18%,transparent)] lg:block" />
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 hidden h-32 bg-[linear-gradient(180deg,var(--color-bg),transparent)] lg:block" />
          <div className="relative mx-auto grid max-w-7xl items-center gap-6 px-5 pb-10 pt-10 sm:px-8 lg:min-h-[calc(100svh-92px)] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:pb-24 lg:pt-0">
            <div className="relative z-10">
              <p className="rise text-sm font-medium text-pitch">Champions League nights · 3D ticketing</p>
              <h1 id="hero-h" className="rise font-display mt-4 text-[clamp(2.6rem,5.6vw,5rem)] font-semibold leading-[1] tracking-[-0.035em] [animation-delay:80ms]">
                See your seat<br />before you <span className="whitespace-nowrap text-pitch">buy it.</span>
              </h1>
              <p className="rise mt-6 max-w-lg text-[17px] leading-relaxed text-fg-muted [animation-delay:160ms]">
                Walk the stands in 3D, sit in any seat to check the view, then book. Your ticket tells you which gate to use and how to walk to your block.
              </p>
              <div className="rise mt-9 flex flex-wrap gap-3 [animation-delay:240ms]">
                <Link href={first ? `/events/${first.code}/book` : "/events"} className={buttonVariants({ size: "xl", className: "rounded-full" })}>Book a match<ArrowRight /></Link>
                <Link href="/stadiums" className={buttonVariants({ variant: "ghost", size: "xl", className: "rounded-full" })}>Explore stadiums in 3D</Link>
              </div>
            </div>
            <IlluStadium className="h-auto w-full lg:hidden" />
          </div>

          {/* Fixture ticker */}
          {ucl.length > 0 && (
            <div className="relative border-y border-line/60 py-4 [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
              <div className="marquee flex w-max gap-12 pr-12">
                {[...ucl, ...ucl].map((e, i) => (
                  <Link key={`${e.id}-${i}`} href={`/events/${e.code}/book`} className="flex shrink-0 items-center gap-3 text-sm text-fg-muted hover:text-fg" tabIndex={i >= ucl.length ? -1 : 0} aria-hidden={i >= ucl.length}>
                    <TeamCrest team={e.homeTeam} size="sm" /><span className="font-medium text-fg">{e.homeTeam.name}</span><span className="text-fg-subtle">v</span><span className="font-medium text-fg">{e.awayTeam.name}</span><TeamCrest team={e.awayTeam} size="sm" />
                    <span className="text-fg-subtle">· {day(e.startsAt, e.timezone)} {mon(e.startsAt, e.timezone)}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* ---------- Champions League fixtures ---------- */}
        {ucl.length > 0 && (
          <section aria-labelledby="ucl-h" className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
            <Reveal className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="text-sm font-medium text-volt">UEFA Champions League 2026/27 · League phase</p>
                <h2 id="ucl-h" className="font-display mt-3 text-4xl font-semibold tracking-tight sm:text-6xl">The last two matchdays.</h2>
              </div>
              <p className="max-w-sm text-sm text-fg-muted">Real fixtures and dates from UEFA&apos;s schedule, at stadiums you can walk through in 3D. Kick-offs are 21:00 CET.</p>
            </Reveal>
            <ul className="mt-12">
              {ucl.map((e, i) => (
                <Reveal as="li" key={e.id} delay={i * 60} className="group grid items-center gap-x-6 gap-y-3 border-t border-line py-6 last:border-b sm:grid-cols-[84px_minmax(0,1fr)_auto]">
                  <p className="font-display leading-none"><span className="text-4xl font-semibold">{day(e.startsAt, e.timezone)}</span><span className="ml-2 text-sm text-fg-muted sm:ml-0 sm:mt-1 sm:block">{mon(e.startsAt, e.timezone)} · MD{e.code.includes("MD7") ? 7 : 8}</span></p>
                  <Link href={`/events/${e.code}`} className="flex min-w-0 items-center gap-4">
                    <TeamCrest team={e.homeTeam} />
                    <span className="min-w-0">
                      <span className="font-display block truncate text-xl font-semibold transition-colors group-hover:text-pitch sm:text-2xl">{e.homeTeam.name} <span className="text-fg-subtle">v</span> {e.awayTeam.name}</span>
                      <span className="block truncate text-sm text-fg-muted">{venue(e)}, {e.stadium.city} · {fmtTime(e.startsAt, e.timezone)}{e.priceFromPaise !== null && <> · from {formatINR(e.priceFromPaise)}</>}</span>
                    </span>
                    <TeamCrest team={e.awayTeam} />
                  </Link>
                  <div className="flex gap-2">
                    <Link href={`/events/${e.code}/book`} className={buttonVariants({ size: "sm", className: "rounded-full" })}>Book by section</Link>
                    <Link href={`/events/${e.code}/seats`} className={buttonVariants({ variant: "secondary", size: "sm", className: "rounded-full" })}>3D seats<ArrowUpRight /></Link>
                  </div>
                </Reveal>
              ))}
            </ul>
            <p className="mt-5 text-[11px] leading-relaxed text-fg-subtle">Fixtures as published by UEFA. Demo only: unofficial approximate stadium models; STADIA is not affiliated with UEFA or any club, club marks belong to their owners, and no real tickets are sold.</p>
          </section>
        )}

        {/* ---------- How it works ---------- */}
        <section id="how" aria-labelledby="how-h" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-20 sm:px-8">
          <Reveal>
            <p className="text-sm font-medium text-pitch">How it works</p>
            <h2 id="how-h" className="font-display mt-3 max-w-2xl text-4xl font-semibold tracking-tight sm:text-6xl">Curious to confirmed in four steps.</h2>
          </Reveal>
          <ol className="mt-16 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ Illu, title, body }, i) => (
              <Reveal as="li" key={title} delay={i * 90}>
                <Illu className="h-auto w-full" />
                <p className="font-display mt-6 text-5xl font-semibold text-white/10">0{i + 1}</p>
                <h3 className="font-display mt-1 text-xl font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-fg-muted">{body}</p>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* ---------- Seat view ---------- */}
        <section id="seat-view" aria-labelledby="sv-h" className="mx-auto grid max-w-7xl scroll-mt-20 items-center gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.2fr]">
          <Reveal>
            <p className="text-sm font-medium text-volt">Seat view</p>
            <h2 id="sv-h" className="font-display mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">The view from Row 12 is no longer a guess.</h2>
            <p className="mt-5 max-w-lg text-fg-muted">Every seat has real coordinates in the stadium model. Click one and the camera sits at a seated fan&apos;s eye level. Move the mouse to look around.</p>
            <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-5">
              {[["80 m", "to the centre spot"], ["6.1 m", "eye height"], ["19°", "looking down"], ["88 mm", "sightline clearance"]].map(([v, k]) => (
                <div key={k}><dd className="font-display text-3xl font-semibold">{v}</dd><dt className="text-xs text-fg-muted">{k}</dt></div>
              ))}
            </dl>
          </Reveal>
          <Reveal delay={120}>
            <SeatViewIllustration className="aspect-[16/10] h-auto w-full [mask-image:radial-gradient(ellipse_at_center,black_55%,transparent_100%)]" />
          </Reveal>
        </section>

        {/* ---------- Gate ---------- */}
        <section aria-labelledby="gate-h" className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[1.1fr_1fr]">
          <Reveal className="order-2 lg:order-1"><IlluGateRoute className="h-auto w-full" /></Reveal>
          <Reveal delay={120} className="order-1 lg:order-2">
            <p className="text-sm font-medium text-pitch">Match day</p>
            <h2 id="gate-h" className="font-display mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">Your gate, and the way to your seat.</h2>
            <p className="mt-5 max-w-lg text-fg-muted">Each ticket gets the nearest gate that serves your stand, measured by the walking route inside the stadium. Wheelchair spaces always get a step-free route.</p>
            <ul className="mt-6 space-y-3 text-sm">
              <li className="flex gap-3"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-pitch" />Gate, route, walk time and entry window on every ticket.</li>
              <li className="flex gap-3"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-volt" />A separate gate QR opens only your gate, once.</li>
              <li className="flex gap-3"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-warn" />Staff scanners are registered devices, checked against the gate&apos;s location.</li>
            </ul>
          </Reveal>
        </section>

        {/* ---------- Live + trust ---------- */}
        <section id="trust" aria-labelledby="trust-h" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-24 sm:px-8">
          <Reveal className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <h2 id="trust-h" className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Book with confidence.</h2>
            <div><p className="mb-2 text-xs text-fg-muted">Live availability, seat by seat</p><SeatLegend className="text-sm" /></div>
          </Reveal>
          <ul className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST.map((t, i) => (
              <Reveal as="li" key={t.title} delay={i * 80}>
                <t.icon className="size-6 text-pitch" aria-hidden />
                <h3 className="mt-4 font-medium">{t.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{t.body}</p>
              </Reveal>
            ))}
          </ul>
        </section>

        {/* ---------- CTA ---------- */}
        <section className="mx-auto max-w-7xl px-5 pb-28 pt-10 sm:px-8">
          <Reveal className="flex flex-col items-start gap-8 lg:flex-row lg:items-end lg:justify-between">
            <h2 className="font-display text-[clamp(2.6rem,7vw,6rem)] font-semibold leading-[0.95] tracking-[-0.035em]">Your seat<br /><span className="text-pitch">is waiting.</span></h2>
            <div className="max-w-sm">
              {demo.length > 0 && <p className="text-sm text-fg-muted">Also on sale at STADIA Arena: {demo.map((e) => e.title).join(" · ")}.</p>}
              <Link href="/events" className={buttonVariants({ size: "xl", className: "mt-5 rounded-full" })}>Browse all events<ArrowRight /></Link>
            </div>
          </Reveal>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
