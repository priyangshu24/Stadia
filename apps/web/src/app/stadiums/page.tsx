import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Box, Info, Users } from "lucide-react";
import { Badge } from "@stadia/ui/components/badge";
import { PageShell, PageHeading } from "@/components/page-shell";
import { VENUES } from "@/components/stadium/venues";

export const metadata: Metadata = { title: "Stadiums" };

const FEATURE_LABEL: Record<string, string> = {
  ARCH: "Iconic arch", TOWERS: "Spiral towers", GLOW_FACADE: "Glowing facade", STEEL_SKIN: "Steel skin", PYLONS: "Yellow pylons", FLOODLIGHT_TOWERS: "Open-air bowl",
};

export default function Stadiums() {
  const famous = VENUES.filter((v) => v.kind === "approximate");
  const originals = VENUES.filter((v) => v.kind === "original" && !v.key.startsWith("stadia-arena"));
  return (
    <PageShell>
      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8">
        <PageHeading eyebrow="Stadiums" title="Explore famous stadiums in 3D"
          description="Walk the stands, hover any seat to preview its view, and click to sit there. Prices shown are demo prices." />
        <p className="mt-5 flex max-w-3xl items-start gap-2 rounded-lg border border-warn/30 bg-warn/5 px-4 py-3 text-sm text-fg-muted">
          <Info className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
          <span>These are <strong className="text-fg">unofficial approximate models</strong> built from public information: capacity, bowl shape, tiers, roof and signature features. Blocks, rows and seat numbers are generated and won&apos;t match each venue&apos;s official seating plan. STADIA is not affiliated with these venues or clubs; real ticket sales need each venue&apos;s licence and official layout.</span>
        </p>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {famous.map((v, i) => {
            const pal = v.params.structure.seatPalette ?? ["#2b3546"];
            const feature = v.params.structure.features?.[0];
            return (
              <li key={v.key}>
                <Link href={`/stadiums/${v.key}`} className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface transition-[border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-line-strong">
                  {/* Seat-colour band: the stadium's real seat paint */}
                  <div className="relative h-28 overflow-hidden" aria-hidden>
                    <div className="absolute inset-0 flex">{pal.map((c, j) => <span key={j} className="flex-1" style={{ background: c }} />)}</div>
                    <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/40 to-transparent" />
                    <span className="font-display absolute bottom-3 left-4 text-4xl font-semibold text-white/15">{String(i + 1).padStart(2, "0")}</span>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-lg font-semibold">{v.name}</h2>
                        <p className="text-sm text-fg-muted">{v.city}, {v.country} · {v.opened}</p>
                      </div>
                      <Badge tone="demo">Approx.</Badge>
                    </div>
                    <p className="mt-3 flex-1 text-sm text-fg-muted">{v.note}</p>
                    <div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-sm">
                      <span className="flex items-center gap-1.5 text-fg-muted"><Users className="size-4" aria-hidden /><span className="num text-fg">{v.realCapacity?.toLocaleString("en-IN")}</span></span>
                      {feature && <span className="text-xs text-fg-subtle">{FEATURE_LABEL[feature]}</span>}
                      <span className="flex items-center gap-1 font-medium text-pitch">3D<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>

        <h2 className="font-display mt-16 text-2xl font-semibold tracking-tight">STADIA demo venues</h2>
        <p className="mt-1 text-sm text-fg-muted">Original, fictional stadiums used for demos.</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {originals.map((v) => (
            <li key={v.key}>
              <Link href={`/stadiums/${v.key}`} className="flex items-center gap-4 rounded-xl border border-line bg-surface p-5 transition-colors hover:border-line-strong">
                <span className="flex size-11 items-center justify-center rounded-lg bg-surface-2"><Box className="size-5 text-pitch" aria-hidden /></span>
                <div className="flex-1"><p className="font-medium">{v.name}</p><p className="text-sm text-fg-muted">{v.note}</p></div>
                <ArrowRight className="size-4 text-fg-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </PageShell>
  );
}
