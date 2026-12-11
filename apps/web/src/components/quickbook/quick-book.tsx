"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Box, CalendarDays, Check, Loader2, MapPin, Minus, Plus, Ticket } from "lucide-react";
import { seatCategory, type EngineBlock, type EngineSeat, type SeatCategory } from "@stadia/stadium-engine";
import type { GeneratedLayout } from "@stadia/stadium-geometry";
import { formatINR, ticketTaxPaise } from "@stadia/shared";
import { cn } from "@stadia/ui/lib/cn";
import { api, ApiClientError } from "@/lib/api-client";
import { fmtDate, fmtTime } from "@/lib/format";
import type { EventDto } from "@/lib/events";
import { getExplorerVenue } from "@/components/stadium/venues";
import { TeamCrest } from "@/components/team-crest";
import { CATEGORY_COLOR, type BookingContext } from "@/components/explorer/booking-context";
import { useLiveInventory } from "@/components/explorer/use-live-inventory";

type Pt = [number, number];
/** Convex hull (monotone chain) of a block's seat positions → its outline on the 2D map. */
function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Pt[] = [], up: Pt[] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2]!, lo[lo.length - 1]!, q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cross(up[up.length - 2]!, up[up.length - 1]!, q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

export function QuickBook({ event, booking, matches }: { event: EventDto; booking: BookingContext; matches: EventDto[] }) {
  const router = useRouter();
  const [layout, setLayout] = useState<GeneratedLayout | null>(null);
  useEffect(() => { setLayout(getExplorerVenue(booking.configKey).layout); }, [booking.configKey]);
  const live = useLiveInventory(booking, layout);

  const [cat, setCat] = useState<SeatCategory>(booking.categories[0]!.category);
  const [qty, setQty] = useState(2);
  const [block, setBlock] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Per block: outline, seat counts per category, and (live) free seats per category. */
  const geo = useMemo(() => {
    if (!layout) return null;
    let ext = 0;
    const blocks = layout.blocks.map((b) => {
      const pts: Pt[] = [], total = new Map<SeatCategory, number>(), cats: SeatCategory[] = [];
      for (let i = b.seatStart; i < b.seatStart + b.seatCount; i++) {
        const s = layout.seats[i]!, c = seatCategory(s as unknown as EngineSeat, b as unknown as EngineBlock);
        cats.push(c); if (s.flags === 0) total.set(c, (total.get(c) ?? 0) + 1);
        pts.push([s.x, s.z]); ext = Math.max(ext, Math.abs(s.x), Math.abs(s.z));
      }
      const main = [...total].sort((a, z) => z[1] - a[1])[0]?.[0] ?? "GENERAL";
      return { b, path: hull(pts).map(([x, z], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${z.toFixed(1)}`).join(" ") + "Z", total, cats, main: main as SeatCategory };
    });
    const labels = layout.sections.filter((s) => s.code.length === 1).map((s) => {
      const bs = blocks.filter((x) => x.b.sectionCode === s.code);
      const cx = bs.reduce((a, x) => a + x.b.centroid[0], 0) / bs.length, cz = bs.reduce((a, x) => a + x.b.centroid[2], 0) / bs.length, l = Math.hypot(cx, cz) || 1;
      return { name: s.name, x: (cx / l) * (ext + 14) * (Math.abs(cx) > Math.abs(cz) ? 1 : 0), z: (cz / l) * (ext + 12) * (Math.abs(cz) >= Math.abs(cx) ? 1 : 0), vertical: Math.abs(cx) > Math.abs(cz) };
    });
    return { blocks, ext: ext + 26, labels };
  }, [layout]);

  const free = useMemo(() => {
    if (!geo || !live.state) return null;
    return geo.blocks.map(({ b, cats }) => { let n = 0; for (let i = 0; i < cats.length; i++) if (cats[i] === cat && live.state![b.seatStart + i] === 0 && layout!.seats[b.seatStart + i]!.flags === 0) n++; return n; });
  }, [geo, live.state, cat, layout]);

  const price = booking.categories.find((c) => c.category === cat)!;
  const sub = price.pricePaise * qty, tax = ticketTaxPaise(price.pricePaise) * qty;
  const sel = block !== null && geo ? geo.blocks[block]! : null;
  const selFree = block !== null && free ? free[block]! : 0;
  const pickBlock = (i: number) => {
    if (!geo) return;
    const g = geo.blocks[i]!;
    if (!g.total.get(cat)) setCat(g.main); // the section has no seats of the chosen class → switch class
    setBlock(i); setError(null);
  };
  const pickCat = (c: SeatCategory) => { setCat(c); setError(null); if (block !== null && geo && !geo.blocks[block]!.total.get(c)) setBlock(null); };

  const go = async () => {
    if (!sel) return;
    setBusy(true); setError(null);
    try {
      const r = await api<{ lock: { id: string } }>("/seat-locks/auto", { body: { eventId: booking.eventId, blockCode: sel.b.code, category: cat, quantity: qty, idempotencyKey: crypto.randomUUID() } });
      router.push(`/checkout/${r.lock.id}`);
    } catch (e) {
      const ae = e instanceof ApiClientError ? e : null;
      if (ae?.status === 401) { router.push(`/signin?next=${encodeURIComponent(location.pathname)}`); return; }
      setError(ae?.message ?? "Couldn't hold those seats. Please try again."); setBusy(false); void live.reload();
    }
  };

  const E = geo?.ext ?? 150, vb = E / zoom;
  return (
    <div className="mx-auto max-w-[1400px] px-5 py-8 sm:px-8">
      {/* Match strip */}
      <div className="flex flex-col gap-5 xl:flex-row xl:items-center">
        <div className="shrink-0 xl:w-56">
          <h1 className="font-display text-3xl font-semibold tracking-tight">Select a match</h1>
          <p className="mt-1 text-sm text-fg-muted">Champions League nights, section by section.</p>
        </div>
        <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8 xl:mx-0 xl:px-0">
          {matches.map((m) => {
            const on = m.code === event.code;
            return (
              <Link key={m.id} href={`/events/${m.code}/book`} aria-current={on ? "true" : undefined}
                className={cn("group relative w-60 shrink-0 rounded-2xl p-4 transition-colors", on ? "bg-gradient-to-br from-pitch/25 via-volt/15 to-transparent ring-1 ring-pitch/50" : "bg-surface hover:bg-surface-2")}>
                <div className="flex items-center gap-2">
                  <TeamCrest team={m.homeTeam} size="sm" /><TeamCrest team={m.awayTeam} size="sm" />
                  <p className="min-w-0 flex-1 text-sm font-semibold leading-tight">{m.homeTeam.name}<span className="block font-normal text-fg-muted">vs {m.awayTeam.name}</span></p>
                  <ArrowUpRight className="size-4 shrink-0 text-fg-subtle transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
                </div>
                <div className="mt-3 flex items-end justify-between gap-2 text-xs text-fg-muted">
                  <p><span className="flex items-center gap-1"><CalendarDays className="size-3" aria-hidden />{fmtDate(m.startsAt, m.timezone)}</span><span className="mt-0.5 flex items-center gap-1"><MapPin className="size-3" aria-hidden />{m.stadium.name.replace(" (approx. model)", "")}</span></p>
                  {m.priceFromPaise !== null && <p className="text-right">From<span className="block font-display text-lg font-semibold text-fg">{formatINR(m.priceFromPaise)}</span></p>}
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,0.8fr)_minmax(0,0.7fr)]">
        {/* Map */}
        <section aria-label="Stadium sections" className="relative rounded-3xl bg-surface p-4">
          <div className="flex items-center justify-between px-2">
            <p className="text-sm font-semibold">{event.stadium.name}</p>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => setZoom((z) => Math.max(1, z - 0.4))} className="flex size-8 items-center justify-center rounded-full bg-surface-2 hover:bg-surface-3" aria-label="Zoom out"><Minus className="size-4" /></button>
              <button type="button" onClick={() => setZoom((z) => Math.min(2.6, z + 0.4))} className="flex size-8 items-center justify-center rounded-full bg-surface-2 hover:bg-surface-3" aria-label="Zoom in"><Plus className="size-4" /></button>
            </div>
          </div>
          {!geo ? <div className="flex aspect-[4/3] items-center justify-center text-sm text-fg-muted"><Loader2 className="mr-2 size-4 animate-spin" />Drawing the stadium…</div> : (
            <svg viewBox={`${-vb} ${-vb * 0.95} ${vb * 2} ${vb * 1.9}`} className="mt-1 aspect-[20/19] w-full" role="group" aria-label="Choose a section">
              <rect x={-52.5} y={-34} width={105} height={68} rx={2} fill="#1f8f4a" />
              {Array.from({ length: 7 }, (_, i) => <rect key={i} x={-52.5 + i * 15} y={-34} width={7.5} height={68} fill="#fff" opacity={0.05} />)}
              <g fill="none" stroke="#fff" strokeOpacity={0.7} strokeWidth={0.5}><rect x={-52.5} y={-34} width={105} height={68} /><line x1={0} y1={-34} x2={0} y2={34} /><circle r={9.15} /><rect x={-52.5} y={-20.15} width={16.5} height={40.3} /><rect x={36} y={-20.15} width={16.5} height={40.3} /></g>
              {geo.blocks.map((g, i) => {
                const has = !!g.total.get(cat), left = free ? free[i]! : null, on = block === i, out = has && left === 0;
                return (
                  <path key={g.b.code} d={g.path} tabIndex={0} role="button" aria-pressed={on}
                    aria-label={`${g.b.sectionName}, block ${g.b.code}${left !== null && has ? `, ${left} seats free` : ""}`}
                    onClick={() => pickBlock(i)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickBlock(i); } }}
                    fill={on ? "#fff" : out ? "#3a414d" : CATEGORY_COLOR[g.main]} fillOpacity={on ? 1 : has ? 0.9 : 0.22}
                    stroke="#0b0f14" strokeWidth={0.8} className="cursor-pointer outline-none transition-[fill-opacity] hover:fill-opacity-100 focus-visible:stroke-white" />
                );
              })}
              {geo.labels.map((l) => (
                <text key={l.name} x={l.x} y={l.z} textAnchor="middle" dominantBaseline="middle" fontSize={5.2} fill="#9aa4b2" transform={l.vertical ? `rotate(${l.x < 0 ? -90 : 90} ${l.x} ${l.z})` : undefined}>{l.name}</text>
              ))}
            </svg>
          )}
          <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 px-2 pb-1 text-[11px] text-fg-muted">
            {booking.categories.map((c) => <li key={c.category} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: CATEGORY_COLOR[c.category] }} />{c.label}</li>)}
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-white" />Selected</li>
            <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#3a414d]" />Sold out</li>
          </ul>
          {live.error && <p role="alert" className="mt-2 px-2 text-xs text-danger">{live.error}</p>}
        </section>

        {/* Choices */}
        <div className="space-y-5">
          <section className="rounded-3xl bg-surface p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold"><Ticket className="size-4" aria-hidden />Ticket class</h2>
            <div className="mt-4 grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Ticket class">
              {booking.categories.map((c) => {
                const on = c.category === cat;
                return (
                  <button key={c.category} type="button" role="radio" aria-checked={on} onClick={() => pickCat(c.category)}
                    className={cn("flex items-center gap-3 rounded-2xl p-3 text-left transition-colors", on ? "bg-gradient-to-br from-pitch/30 via-volt/20 to-surface-2 ring-1 ring-pitch/50" : "bg-surface-2 hover:bg-surface-3")}>
                    <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full", on ? "bg-fg text-bg" : "bg-white/10")}>{on && <Check className="size-3.5" />}</span>
                    <span><span className="flex items-center gap-1.5 text-sm font-semibold"><span className="size-2 rounded-full" style={{ background: CATEGORY_COLOR[c.category] }} />{c.label}</span><span className="text-xs text-fg-muted">{formatINR(c.pricePaise)}</span></span>
                  </button>
                );
              })}
            </div>
          </section>
          <section className="flex items-center justify-between rounded-3xl bg-surface p-5">
            <h2 className="text-sm font-semibold">Seats</h2>
            <div className="flex items-center gap-5">
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} className="flex size-9 items-center justify-center rounded-full bg-surface-2 hover:bg-surface-3 disabled:opacity-40" aria-label="Fewer seats"><Minus className="size-4" /></button>
              <span className="num w-5 text-center font-display text-xl font-semibold" aria-live="polite">{qty}</span>
              <button type="button" onClick={() => setQty((q) => Math.min(booking.maxSeats, q + 1))} disabled={qty >= booking.maxSeats} className="flex size-9 items-center justify-center rounded-full bg-surface-2 hover:bg-surface-3 disabled:opacity-40" aria-label="More seats"><Plus className="size-4" /></button>
            </div>
          </section>
          <section className="rounded-3xl bg-surface p-5">
            <h2 className="text-sm font-semibold">Selected section</h2>
            {sel ? (
              <div className="mt-2 flex items-start justify-between gap-3">
                <p className="text-sm font-medium">{sel.b.sectionName}<span className="block text-xs font-normal text-fg-muted">Block {sel.b.code} · {selFree} {price.label} seats free</span></p>
                <button type="button" onClick={() => setBlock(null)} className="text-xs font-medium text-warn hover:underline">Change</button>
              </div>
            ) : <p className="mt-2 text-sm text-fg-muted">Tap a coloured section on the map.</p>}
            <Link href={`/events/${event.code}/seats`} className="mt-4 flex items-center gap-2 text-xs text-fg-muted hover:text-fg"><Box className="size-3.5" aria-hidden />Prefer exact seats? Pick them in 3D</Link>
          </section>
        </div>

        {/* Summary */}
        <aside className="flex flex-col rounded-3xl bg-gradient-to-b from-volt/20 via-surface to-pitch/10 p-6 ring-1 ring-white/10">
          <p className="text-xs text-fg-muted">Match</p>
          <p className="font-display mt-1 text-xl font-semibold leading-tight">{event.homeTeam.name} vs {event.awayTeam.name}</p>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-fg-muted"><CalendarDays className="size-3.5" aria-hidden />{fmtDate(event.startsAt, event.timezone)} · {fmtTime(event.startsAt, event.timezone)}</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-fg-muted"><MapPin className="size-3.5" aria-hidden />{event.stadium.name}</p>
          <dl className="mt-6 space-y-2.5 border-t border-white/10 pt-5 text-sm">
            <div className="flex justify-between"><dt>{qty} × {price.label}</dt><dd className="num">{formatINR(sub)}</dd></div>
            <div className="flex justify-between text-fg-muted"><dt>GST</dt><dd className="num">{formatINR(tax)}</dd></div>
            <div className="flex items-baseline justify-between border-t border-white/10 pt-3"><dt className="font-medium">Total</dt><dd className="num font-display text-3xl font-semibold">{formatINR(sub + tax)}</dd></div>
          </dl>
          {error && <p role="alert" className="mt-4 rounded-xl bg-danger/15 px-3 py-2 text-xs text-danger">{error}</p>}
          <button type="button" onClick={go} disabled={!sel || busy || !booking.onSale || selFree < qty || !live.state}
            className="mt-auto flex h-12 items-center justify-center gap-2 rounded-full bg-fg text-sm font-semibold text-bg transition-opacity hover:opacity-90 disabled:opacity-40">
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{!sel ? "Choose a section" : selFree < qty ? "Not enough seats here" : "Continue to checkout"}
          </button>
          <p className="mt-3 text-center text-[11px] text-fg-subtle">We hold the best adjacent seats in your section for {booking.lockMinutes} minutes. Test mode.</p>
        </aside>
      </div>
      <p className="mt-6 text-[11px] text-fg-subtle">Fixtures as published by UEFA. Demo only: unofficial approximate stadium models, not affiliated with UEFA or any club; no real tickets are sold.</p>
    </div>
  );
}
