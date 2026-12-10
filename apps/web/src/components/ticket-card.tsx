import { CalendarDays, MapPin } from "lucide-react";
import { Skeleton } from "@stadia/ui/components/skeleton";
import { LogoMark } from "@stadia/ui/components/logo";

/**
 * Ticket layout. In Phase 1 every value is a placeholder and the QR is a non-scannable pattern
 * stamped SAMPLE — real tickets (Phase 6) carry an Ed25519-signed QR token.
 */
export function TicketCard() {
  return (
    <article aria-label="Ticket layout preview" className="relative mx-auto w-full max-w-sm overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-[var(--shadow-lift)]">
      <div className="relative bg-gradient-to-br from-pitch/20 via-surface-2 to-volt/20 px-6 pb-6 pt-5">
        <div className="flex items-center justify-between"><LogoMark /><span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-fg-muted">Match ticket</span></div>
        <div className="mt-6 space-y-2" aria-hidden><Skeleton className="h-6 w-4/5 bg-white/10" /><Skeleton className="h-4 w-1/2 bg-white/10" /></div>
        <div className="mt-5 space-y-2 text-sm text-fg-muted">
          <div className="flex items-center gap-2"><CalendarDays className="size-4" aria-hidden /><Skeleton className="h-3.5 w-36 bg-white/10" /></div>
          <div className="flex items-center gap-2"><MapPin className="size-4" aria-hidden /><Skeleton className="h-3.5 w-44 bg-white/10" /></div>
        </div>
      </div>
      {/* perforation */}
      <div aria-hidden className="relative h-6">
        <span className="absolute -left-3 top-0 size-6 rounded-full bg-bg" /><span className="absolute -right-3 top-0 size-6 rounded-full bg-bg" />
        <span className="absolute inset-x-5 top-1/2 border-t-2 border-dashed border-line-strong" />
      </div>
      <div className="px-6 pb-6">
        <dl className="grid grid-cols-4 gap-2 text-center">
          {["Stand", "Block", "Row", "Seat"].map((k) => (
            <div key={k} className="rounded-md bg-bg-elevated px-1 py-2"><dt className="text-[10px] uppercase tracking-wider text-fg-subtle">{k}</dt><dd className="num mt-0.5 font-display font-semibold text-fg-muted">—</dd></div>
          ))}
        </dl>
        <div className="relative mx-auto mt-6 w-fit rounded-xl bg-white p-3">
          <svg viewBox="0 0 21 21" className="size-44" aria-hidden shapeRendering="crispEdges">
            {Array.from({ length: 441 }, (_, i) => {
              const x = i % 21, y = Math.floor(i / 21);
              const finder = (fx: number, fy: number) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7 && (x === fx || x === fx + 6 || y === fy || y === fy + 6 || (x >= fx + 2 && x <= fx + 4 && y >= fy + 2 && y <= fy + 4));
              const inFinderArea = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
              const on = inFinderArea ? finder(0, 0) || finder(14, 0) || finder(0, 14) : (x * 7 + y * 13 + x * y) % 5 < 2;
              return on ? <rect key={i} x={x} y={y} width="1" height="1" fill="#07090c" /> : null;
            })}
          </svg>
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="-rotate-12 rounded-md border-2 border-danger bg-white/90 px-3 py-1 text-sm font-black tracking-[0.3em] text-danger">SAMPLE</span>
          </span>
        </div>
        <p className="mt-4 text-center font-mono text-xs text-fg-subtle">Ticket code appears here</p>
      </div>
    </article>
  );
}
