import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin } from "lucide-react";
import { Badge } from "@stadia/ui/components/badge";
import { formatINR } from "@stadia/shared";
import { fmtDate, fmtTime } from "@/lib/format";
import { SPORT_LABEL, type EventDto } from "@/lib/events";
import { TeamCrest } from "./team-crest";

export function EventCard({ e }: { e: EventDto }) {
  return (
    <article className="group relative overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-line-strong">
      <div className="relative aspect-[16/9] overflow-hidden"
        style={{ background: `linear-gradient(120deg, color-mix(in oklab, ${e.homeTeam.primaryColor} 35%, #0b0f14) 0%, #0b0f14 50%, color-mix(in oklab, ${e.awayTeam.primaryColor} 35%, #0b0f14) 100%)` }}>
        <div className="absolute inset-0 flex items-center justify-center gap-6">
          <TeamCrest team={e.homeTeam} /><span className="font-display text-sm font-semibold text-fg-subtle">VS</span><TeamCrest team={e.awayTeam} />
        </div>
        <div className="absolute left-3 top-3 flex gap-1.5"><Badge tone="pitch">{SPORT_LABEL[e.sport]}</Badge>{e.isDemo && <Badge tone="demo">Demo event</Badge>}</div>
      </div>
      <div className="space-y-2.5 p-5">
        <h2 className="font-display text-lg font-semibold leading-snug">
          <Link href={`/events/${e.code}`} className="after:absolute after:inset-0 focus-visible:outline-none">{e.title}</Link>
        </h2>
        <p className="flex items-center gap-2 text-sm text-fg-muted"><CalendarDays className="size-3.5" aria-hidden />{fmtDate(e.startsAt, e.timezone)} · {fmtTime(e.startsAt, e.timezone)}</p>
        <p className="flex items-center gap-2 text-sm text-fg-muted"><MapPin className="size-3.5" aria-hidden />{e.stadium.name}, {e.stadium.city}</p>
        <div className="flex items-center justify-between border-t border-line pt-4">
          <p className="text-sm">{e.priceFromPaise !== null ? <>From <span className="font-semibold">{formatINR(e.priceFromPaise)}</span></> : "Prices soon"}</p>
          <span className="flex items-center gap-1 text-sm font-medium text-pitch">{e.onSale ? "Book seats" : "Details"}<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
        </div>
      </div>
    </article>
  );
}
