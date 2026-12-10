import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin, QrCode, ShieldCheck, Smartphone, Timer } from "lucide-react";
import { buttonVariants } from "@stadia/ui/components/button";
import { SeatLegend } from "@stadia/ui/components/seat-legend";
import { cn } from "@stadia/ui/lib/cn";
import { formatINR } from "@stadia/shared";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { StadiumCanvas } from "@/components/stadium/stadium-canvas";
import { SeatViewIllustration } from "@/components/seat-view-illustration";
import { TeamCrest } from "@/components/team-crest";
import { IlluGateRoute, IlluSeats, IlluStadium, IlluTicket, IlluView } from "@/components/illustrations";
import { apiGet } from "@/lib/api-server";
import { fmtDate, fmtTime } from "@/lib/format";
import type { EventDto, EventList } from "@/lib/events";

const STEPS = [
  { Illu: IlluStadium, title: "Explore the stadium", body: "Fly around the venue in 3D. Rotate, zoom and jump between stands." },
  { Illu: IlluView, title: "Choose your view", body: "Sit in any seat and look at the pitch exactly as you would on match day." },
  { Illu: IlluSeats, title: "Select your seat", body: "Pick individual seats. Colours change live as other fans hold and book." },
  { Illu: IlluTicket, title: "Book your experience", body: "Seats are held for 8 minutes while you pay. Tickets arrive with your gate." },
];

const TRUST = [
  { icon: ShieldCheck, title: "Never double-booked", body: "Each seat can be sold once per match. The database enforces it, not just the app." },
  { icon: Timer, title: "Seats held while you pay", body: "An 8-minute hold with a visible countdown, released automatically if you leave." },
  { icon: QrCode, title: "QR codes that can't be guessed", body: "Random, single-use codes checked online at your gate. Screenshots can't be reused." },
  { icon: Smartphone, title: "Pay your way", body: "UPI, cards and netbanking through Razorpay. Card details never reach STADIA." },
];

const FEATURED = "UCL-2627-MD7-MUN-FCB";

function MatchRow({ e }: { e: EventDto }) {
  return (
    <Link href={`/events/${e.code}`} className="group flex items-center gap-4 rounded-xl border border-line bg-surface px-4 py-3 transition-colors hover:border-line-strong">
      <div className="flex shrink-0 -space-x-2"><TeamCrest team={e.homeTeam} /><TeamCrest team={e.awayTeam} /></div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium group-hover:text-pitch">{e.title}</p>
        <p className="truncate text-xs text-fg-muted">{fmtDate(e.startsAt, e.timezone)} · {fmtTime(e.startsAt, e.timezone)} · {e.stadium.name}</p>
      </div>
      {e.priceFromPaise !== null && <p className="hidden shrink-0 text-sm text-fg-muted sm:block">from <span className="font-semibold text-fg">{formatINR(e.priceFromPaise)}</span></p>}
      <ArrowRight className="size-4 shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

export default async function Home() {
  const [list, feat] = await Promise.all([apiGet<EventList>("/events?pageSize=8"), apiGet<{ event: EventDto }>(`/events/${FEATURED}`)]);
  const featured = feat.ok ? feat.data.event : undefined;
  const others = list.ok ? list.data.items.filter((e) => e.code !== FEATURED).slice(0, 4) : [];

  return (
    <>
      <SiteHeader overlay />
      <main id="main">
        {/* ---------- Hero ---------- */}
        <section aria-labelledby="hero-h" className="relative overflow-hidden border-b border-line pt-[92px]">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:py-20">
            <div>
              <p className="text-sm font-medium text-pitch">3D stadium ticketing</p>
              <h1 id="hero-h" className="font-display mt-4 text-[clamp(2.4rem,5.2vw,4.6rem)] font-semibold leading-[1.02] tracking-[-0.03em]">
                See your seat<br />before you <span className="whitespace-nowrap text-pitch">buy it.</span>
              </h1>
              <p className="mt-6 max-w-lg text-[17px] leading-relaxed text-fg-muted">
                Walk the stands in 3D, sit in any seat to see the pitch from there, then book the seats you actually want. Your ticket tells you which gate to use.
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link href="/events" className={buttonVariants({ size: "xl" })}>Find a match<ArrowRight /></Link>
                <Link href="/stadiums" className={buttonVariants({ variant: "secondary", size: "xl" })}>Explore famous stadiums</Link>
              </div>
            </div>
            <IlluStadium className="h-auto w-full lg:hidden" />
            {/* Unboxed: the stadium sits on the page, bleeding slightly right; edges fade into the background. */}
            <div className="relative hidden aspect-[4/3] [mask-image:radial-gradient(ellipse_62%_60%_at_50%_48%,black_62%,transparent_100%)] lg:-mr-16 lg:block xl:-mr-28">
              <StadiumCanvas mode="hero" className="absolute inset-0" />
            </div>
          </div>
        </section>

        {/* ---------- Featured match (real data) ---------- */}
        {featured && (
          <section aria-labelledby="feat-h" className="border-b border-line bg-bg-elevated">
            <div className="mx-auto grid max-w-7xl gap-8 px-5 py-14 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:items-center">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-fg-muted">UEFA Champions League · League phase · Matchday 7</p>
                <div className="mt-5 flex items-center gap-5">
                  <TeamCrest team={featured.homeTeam} size="lg" />
                  <span className="font-display text-xl text-fg-subtle">v</span>
                  <TeamCrest team={featured.awayTeam} size="lg" />
                </div>
                <h2 id="feat-h" className="font-display mt-5 text-3xl font-semibold tracking-tight sm:text-4xl">{featured.homeTeam.name} v {featured.awayTeam.name}</h2>
                <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted">
                  <span className="flex items-center gap-1.5"><CalendarDays className="size-4" aria-hidden />{fmtDate(featured.startsAt, featured.timezone)}, {fmtTime(featured.startsAt, featured.timezone)}</span>
                  <span className="flex items-center gap-1.5"><MapPin className="size-4" aria-hidden />{featured.stadium.name}</span>
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <Link href={`/events/${featured.code}/seats`} className={buttonVariants({ size: "lg" })}>Choose seats{featured.priceFromPaise !== null && <> · from {formatINR(featured.priceFromPaise)}</>}<ArrowRight /></Link>
                  <Link href={`/events/${featured.code}`} className="text-sm text-fg-muted underline-offset-4 hover:text-fg hover:underline">Match details</Link>
                </div>
                <p className="mt-5 max-w-xl text-[11px] leading-relaxed text-fg-subtle">Fixture as published by UEFA. Demo only: unofficial approximate stadium model, not affiliated with UEFA or either club, no real tickets sold. Team badges are STADIA-generated, not official crests.</p>
              </div>
              {others.length > 0 && (
                <div>
                  <div className="flex items-baseline justify-between"><h3 className="text-sm font-semibold">More matches</h3><Link href="/events" className="text-xs text-fg-muted hover:text-fg">All events →</Link></div>
                  <div className="mt-3 space-y-2">{others.map((e) => <MatchRow key={e.id} e={e} />)}</div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ---------- How it works (illustrated) ---------- */}
        <section id="how" aria-labelledby="how-h" className="scroll-mt-20">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
            <p className="text-sm font-medium text-pitch">How it works</p>
            <h2 id="how-h" className="font-display mt-3 max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">Four steps from curious to confirmed.</h2>
            <ol className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(({ Illu, title, body }, i) => (
                <li key={title} className="flex flex-col">
                  <Illu className="h-auto w-full" />
                  <div className="mt-4 border-t border-line pt-5">
                    <p className="font-mono text-xs text-fg-subtle">Step {i + 1}</p>
                    <h3 className="font-display mt-1 text-lg font-semibold">{title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-fg-muted">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------- Seat view ---------- */}
        <section id="seat-view" aria-labelledby="sv-h" className="scroll-mt-20 border-y border-line bg-bg-elevated">
          <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[1fr_1.15fr]">
            <div>
              <p className="text-sm font-medium text-volt">Seat view</p>
              <h2 id="sv-h" className="font-display mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">The view from Row 12 is no longer a guess.</h2>
              <p className="mt-5 max-w-lg text-fg-muted">Every seat has real coordinates in the stadium model. Click one and the camera sits at a seated fan&apos;s eye level, so you see the angle, the distance and whether the roof is overhead. Move the mouse to look around.</p>
              <dl className="mt-8 grid max-w-md grid-cols-2 gap-3 text-sm">
                {[["To the centre spot", "80 m"], ["Eye height", "6.1 m"], ["Looking down", "19°"], ["Sightline clearance", "88 mm"]].map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-line bg-surface p-4"><dt className="text-xs text-fg-subtle">{k}</dt><dd className="mt-1 font-semibold">{v}</dd></div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-fg-subtle">Example: West Stand, Block W07, Row 13, Seat 16.</p>
            </div>
            <figure className="relative overflow-hidden rounded-xl border border-line-strong">
              <SeatViewIllustration className="aspect-[16/10] h-auto w-full" />
              <figcaption className="border-t border-line bg-surface px-4 py-3 text-xs text-fg-muted">Illustration. In the explorer, the view is rendered live from the seat&apos;s exact position.</figcaption>
            </figure>
          </div>
        </section>

        {/* ---------- Gate (illustrated) ---------- */}
        <section aria-labelledby="gate-h" className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-24 sm:px-8 lg:grid-cols-[1.05fr_1fr]">
          <div className="order-2 rounded-xl border border-line bg-surface p-6 lg:order-1"><IlluGateRoute className="h-auto w-full" /></div>
          <div className="order-1 lg:order-2">
            <p className="text-sm font-medium text-pitch">Match day</p>
            <h2 id="gate-h" className="font-display mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">Your gate, and the way to your seat.</h2>
            <p className="mt-5 max-w-lg text-fg-muted">Each ticket is assigned the nearest gate that serves your stand, measured by the walking route inside the stadium, not a straight line. Wheelchair spaces always get a step-free route.</p>
            <ul className="mt-6 space-y-3 text-sm">
              <li className="flex gap-3"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-pitch" />Your ticket shows the gate, the route, the walk time and your entry window.</li>
              <li className="flex gap-3"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-volt" />A separate gate QR opens only your gate, once, during that window.</li>
              <li className="flex gap-3"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-warn" />Staff scanners are registered devices, checked against the gate&apos;s location.</li>
            </ul>
          </div>
        </section>

        {/* ---------- Seat states ---------- */}
        <section aria-labelledby="live-h" className="border-y border-line bg-bg-elevated">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-12 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 id="live-h" className="font-display text-2xl font-semibold tracking-tight">Live availability, seat by seat.</h2>
              <p className="mt-1 text-sm text-fg-muted">When another fan holds or books a seat, it changes colour on your screen.</p>
            </div>
            <SeatLegend className="text-sm" />
          </div>
        </section>

        {/* ---------- Trust ---------- */}
        <section id="trust" aria-labelledby="trust-h" className="scroll-mt-20">
          <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8">
            <h2 id="trust-h" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Book with confidence.</h2>
            <ul className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
              {TRUST.map((t) => (
                <li key={t.title}>
                  <t.icon className="size-5 text-pitch" aria-hidden />
                  <h3 className="mt-4 font-medium">{t.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{t.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------- CTA ---------- */}
        <section className="px-5 pb-24 sm:px-8">
          <div className="mx-auto flex max-w-7xl flex-col items-center gap-6 rounded-2xl border border-line-strong bg-surface px-8 py-14 text-center sm:py-16">
            <h2 className="font-display max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">Your seat is waiting.</h2>
            <p className="max-w-md text-fg-muted">Pick a match, walk the stands in 3D and lock in the view you want.</p>
            <Link href="/events" className={cn(buttonVariants({ size: "xl" }))}>Browse events<ArrowRight /></Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
