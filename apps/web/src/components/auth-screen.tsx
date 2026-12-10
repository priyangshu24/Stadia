import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { Logo } from "@stadia/ui/components/logo";
import { formatINR } from "@stadia/shared";
import { AuthForm } from "@/components/auth-form";
import { TestModeBar } from "@/components/test-mode-bar";
import { StadiumCanvas } from "@/components/stadium/stadium-canvas";
import { TeamCrest } from "@/components/team-crest";
import { apiGet } from "@/lib/api-server";
import type { EventDto } from "@/lib/events";

const FEATURED = "UCL-2627-MD7-MUN-FCB";
const when = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: tz, timeZoneName: "short" }).format(new Date(iso));

/** Fits one screen (no page scroll on desktop). Left: the form. Right: the featured match from the database. */
export async function AuthScreen({ mode }: { mode: "signin" | "signup" }) {
  const signin = mode === "signin";
  const r = await apiGet<{ event: EventDto }>(`/events/${FEATURED}`);
  const ev = r.ok ? r.data.event : undefined;

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      <TestModeBar />
      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="flex min-h-0 flex-col px-6 py-6 sm:px-12">
          <Link href="/" aria-label="STADIA home" className="w-fit"><Logo /></Link>
          <main id="main" className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-8">
            <h1 className="font-display text-3xl font-semibold tracking-tight">{signin ? "Sign in" : "Create your account"}</h1>
            <p className="mt-2 text-sm text-fg-muted">{signin ? "Hold seats, pay, and keep your tickets and gate pass in one place." : "Pick seats in 3D, pay, and get your gate on match day."}</p>
            <Suspense fallback={<div className="mt-7 h-56" />}><AuthForm mode={mode} /></Suspense>
            <p className="mt-6 text-sm text-fg-muted">
              {signin ? <>No account? <Link href="/signup" className="font-medium text-fg underline underline-offset-4">Create one</Link></>
                : <>Already registered? <Link href="/signin" className="font-medium text-fg underline underline-offset-4">Sign in</Link></>}
            </p>
          </main>
        </div>

        <aside className="relative hidden min-h-0 overflow-hidden border-l border-line lg:block">
          <StadiumCanvas mode="hero" className="absolute inset-0" />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-bg via-bg/40 to-transparent" />
          {ev && (
            <div className="absolute inset-x-10 bottom-10">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-fg-muted">UEFA Champions League · League phase · Matchday 7</p>
              <div className="mt-4 flex items-center gap-4">
                <TeamCrest team={ev.homeTeam} size="lg" />
                <div className="min-w-0">
                  <p className="font-display text-3xl font-semibold leading-tight tracking-tight xl:text-4xl">{ev.homeTeam.name}<span className="text-fg-subtle"> v </span>{ev.awayTeam.name}</p>
                  <p className="mt-1 text-sm text-fg-muted">{when(ev.startsAt, ev.timezone)} · {ev.stadium.name}</p>
                </div>
                <TeamCrest team={ev.awayTeam} size="lg" />
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <Link href={`/events/${ev.code}/seats`} className="inline-flex h-11 items-center gap-2 rounded-md bg-fg px-5 text-sm font-semibold text-bg hover:bg-fg/90">
                  Choose seats{ev.priceFromPaise !== null && <> · from {formatINR(ev.priceFromPaise)}</>}<ArrowRight className="size-4" aria-hidden />
                </Link>
                <Link href={`/events/${ev.code}`} className="text-sm text-fg-muted underline-offset-4 hover:text-fg hover:underline">Match details</Link>
              </div>
              <p className="mt-5 max-w-xl text-[11px] leading-relaxed text-fg-subtle">Fixture as published by UEFA. Demo only: unofficial approximate stadium model, not affiliated with UEFA or either club, no real tickets sold.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
