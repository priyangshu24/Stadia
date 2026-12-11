"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Accessibility, ArrowLeft, Sunset, Armchair, IndianRupee, Moon, Palette, Sun, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Eye, Plus, Info, Layers, Map as MapIcon, Maximize2, Minimize2, Rotate3d, Timer, Trash2, X,
} from "lucide-react";
import { SEAT_FLAG, seatViewMetrics, tierName, type GeneratedLayout } from "@stadia/stadium-geometry";
import { Button, buttonVariants } from "@stadia/ui/components/button";
import { Badge } from "@stadia/ui/components/badge";
import { GlassPanel } from "@stadia/ui/components/panel";
import { SeatLegend } from "@stadia/ui/components/seat-legend";
import { PhaseNote } from "@stadia/ui/components/phase-note";
import { cn } from "@stadia/ui/lib/cn";
import type { CameraCommand, CameraPreset } from "@/components/stadium/stadium-canvas";
import { Stadia3D, type Light } from "@/components/stadia3d";
import { seatCategory, venueFeatures, type EngineBlock, type EngineSeat, type SeatCategory } from "@stadia/stadium-engine";
import { api, ApiClientError } from "@/lib/api-client";
import { formatINR, ticketTaxPaise } from "@stadia/shared";
import { CATEGORY_COLOR, type BookingContext } from "./booking-context";
import { useLiveInventory } from "./use-live-inventory";
import { getExplorerVenue, venueKeyForSlug, VENUES, type Venue } from "@/components/stadium/venues";
import { CATEGORIES, gstOn, inr, seatPrice, venuePricing } from "@/components/stadium/pricing";
import { useRouter } from "next/navigation";
import { SEAT } from "@/components/stadium/scene/seats";
import { SeatMap2D } from "./seat-map-2d";

const PANEL_INSET = { left: 288, right: 412 };
const PREVIEW_W = 320, PREVIEW_H = 180;
const PRESETS: { key: CameraPreset; label: string }[] = [
  { key: "overview", label: "Overview" }, { key: "city", label: "City" }, { key: "N", label: "North" }, { key: "E", label: "East" }, { key: "S", label: "South" }, { key: "W", label: "West" }, { key: "broadcast", label: "Broadcast" },
];

function webglAvailable() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}

export function ExplorerShell({ slug, backHref, backLabel = "Back to event", booking }: { slug: string; backHref?: string; backLabel?: string; booking?: BookingContext }) {
  const venueKey = booking?.configKey ?? venueKeyForSlug(slug);
  const MAX_SEATS = booking?.maxSeats ?? 10;
  const router = useRouter();
  // Generate the layout on the client only (≈100–300 ms); SSR renders the frame.
  const [venue, setVenue] = useState<Venue | null>(null);
  useEffect(() => { setVenue(getExplorerVenue(venueKey)); }, [venueKey]);
  const layout = venue?.layout ?? null;
  // DEMO prices by viewing position (real prices are set per event and recalculated server-side).
  const pricing = useMemo(() => (venue ? venuePricing(venue.layout, venue.params.ground, venue.priceFactor) : null), [venue]);
  const blockColors = useMemo(() => (pricing ? Array.from(pricing.blockCategory, (c) => CATEGORIES[c]!.color) : undefined), [pricing]);
  const [colourBy, setColourBy] = useState<"availability" | "price" | "real">("availability");
  const [light, setLight] = useState<Light>("day");
  const [roofClosed, setRoofClosed] = useState(false);
  const [seatQuery, setSeatQuery] = useState("");
  // Booking mode: each seat's ticket category (same rule the server uses) and the event's DB prices.
  const eventCats = useMemo(() => {
    if (!booking || !layout) return null;
    const price = new Map(booking.categories.map((c) => [c.category, c]));
    const cats = layout.seats.map((s) => seatCategory(s as unknown as EngineSeat, layout.blocks[s.blockIndex] as unknown as EngineBlock));
    return { cats, price };
  }, [booking, layout]);
  const priceOf = (seat: number): { price: number; category: { name: string; color: string } } | null => {
    if (eventCats) {
      const c = eventCats.cats[seat] as SeatCategory, p = eventCats.price.get(c);
      return p ? { price: p.pricePaise / 100, category: { name: p.label, color: CATEGORY_COLOR[c] } } : null;
    }
    return pricing && layout ? seatPrice(pricing, layout, seat) : null;
  };
  /** Selection totals: exact paise with the server's GST rule for events; whole rupees for demo stadiums. */
  const totals = () => {
    const items = [...selected].map((i) => priceOf(i)?.price ?? 0);
    const fmt = booking ? (r: number) => formatINR(Math.round(r * 100)) : inr;
    const sub = items.reduce((a, b) => a + b, 0), gst = items.reduce((a, p) => a + (booking ? ticketTaxPaise(Math.round(p * 100)) / 100 : gstOn(p)), 0);
    return { sub, gst, fmt };
  };
  const gstText = (price: number) => (booking ? formatINR(ticketTaxPaise(Math.round(price * 100))) : inr(gstOn(price)));
  const eventBlockColors = useMemo(() => {
    if (!eventCats || !layout) return undefined;
    return layout.blocks.map((b) => { const n = new Map<string, number>(); for (let i = b.seatStart; i < b.seatStart + b.seatCount; i++) { const c = eventCats.cats[i]!; n.set(c, (n.get(c) ?? 0) + 1); } return CATEGORY_COLOR[[...n].sort((a, z) => z[1] - a[1])[0]![0] as SeatCategory]; });
  }, [eventCats, layout]);

  const live = useLiveInventory(booking, layout);
  // Demo stadiums (no event): every generated seat shows as available and nothing can be reserved.
  const demoState = useMemo(() => new Uint8Array(layout?.seatCount ?? 0).fill(SEAT.AVAILABLE), [layout]);
  const loadingState = useMemo(() => new Uint8Array(layout?.seatCount ?? 0).fill(SEAT.UNAVAILABLE), [layout]);
  const state = booking ? (live.state ?? loadingState) : demoState;
  const [reserving, setReserving] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [hover, setHover] = useState<{ seat: number; x: number; y: number } | null>(null);
  const [active, setActive] = useState<number | null>(null); // seat whose metrics are shown
  const [focusedBlock, setFocusedBlock] = useState<number | null>(null);
  const [command, setCommand] = useState<CameraCommand | null>(null);
  const [preset, setPreset] = useState<CameraPreset>("overview");
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [view, setView] = useState<"3d" | "2d">("3d");
  const [panelOpen, setPanelOpen] = useState(false);
  const [focus, setFocus] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [seatView, setSeatView] = useState<number | null>(null); // seat whose eye the camera is at
  const [seatBarHidden, setSeatBarHidden] = useState(false); // collapse the seat panel to see the whole view

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!webglAvailable() || reduced) setView("2d");
  }, []);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(null), 3200); return () => clearTimeout(t); }, [notice]);

  const n = useCallback(() => Date.now(), []);
  const goPreset = (p: CameraPreset) => { if (p === "city") setColourBy("real"); setSeatView(null); setPreset(p); setFocusedBlock(null); setCommand({ kind: "preset", preset: p, n: n() }); };
  const goBlock = (b: number) => { setSeatView(null); setFocusedBlock(b); setOpenSection(layout?.blocks[b]?.sectionCode ?? null); setCommand({ kind: "block", block: b, n: n() }); };
  /** Put the camera at the seat's eye position, facing the pitch. */
  const viewFromSeat = (seat: number) => {
    if (!layout) return;
    const blockIdx = layout.seats[seat]!.blockIndex;
    setView("3d"); setHover(null); setActive(seat); setSeatView(seat); setFocusedBlock(blockIdx);
    setOpenSection(layout.blocks[blockIdx]!.sectionCode);
    setCommand({ kind: "seat", seat, n: n() });
  };
  /** Find a seat by its code: full ("OTR-V1-N3-B02-R05-S011") or the part after the venue ("N3-B02-R05-S011"). */
  const findSeat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!layout) return;
    const q = seatQuery.trim().toUpperCase().replace(/\s+/g, "");
    if (!q) return;
    const hit = layout.seats.find((s) => s.code === q || s.code.endsWith("-" + q));
    if (hit) { setSeatQuery(""); viewFromSeat(hit.index); }
    else setNotice(`No seat ${q} in this stadium. Format: S03-L-10-012 (stand+block, tier, row, seat).`);
  };
  const hasRetractable = venueFeatures(venueKey).retractableRoof;
  const leaveSeatView = () => { if (seatView !== null && layout) goBlock(layout.seats[seatView]!.blockIndex); };
  /** Neighbouring seat in the same row (skipping gaps), dir = −1 left / +1 right. */
  const neighbour = (seat: number, dir: -1 | 1) => {
    if (!layout) return null;
    const s = layout.seats[seat]!, b = layout.blocks[s.blockIndex]!;
    let best: number | null = null, bestGap = Infinity;
    for (let i = b.seatStart; i < b.seatStart + b.seatCount; i++) {
      const t = layout.seats[i]!;
      if (t.rowIndex !== s.rowIndex) continue;
      const gap = (t.number - s.number) * dir;
      if (gap > 0 && gap < bestGap) { best = i; bestGap = gap; }
    }
    return best;
  };
  // A seat someone else just took drops out of your selection.
  useEffect(() => {
    if (!live.lastChange) return;
    const lost = live.lastChange.filter(([o, c]) => c !== SEAT.AVAILABLE && selected.has(o)).map(([o]) => o);
    if (!lost.length) return;
    setSelected((cur) => { const n = new Set(cur); lost.forEach((o) => n.delete(o)); return n; });
    setNotice(lost.length === 1 ? "A seat you picked was just taken by another fan." : `${lost.length} seats you picked were just taken.`);
  }, [live.lastChange]); // eslint-disable-line react-hooks/exhaustive-deps
  // Restore a selection made before signing in.
  useEffect(() => {
    if (!booking || !layout || !live.state) return;
    const raw = sessionStorage.getItem(`stadia:sel:${booking.eventId}`);
    if (!raw) return;
    sessionStorage.removeItem(`stadia:sel:${booking.eventId}`);
    const byCode = new Map(layout.seats.map((s) => [s.code, s.index]));
    const ok = (JSON.parse(raw) as string[]).map((c) => byCode.get(c)).filter((i): i is number => i !== undefined && live.state![i] === SEAT.AVAILABLE);
    if (ok.length) setSelected(new Set(ok.slice(0, MAX_SEATS)));
  }, [booking, layout, live.state]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Holds the selected seats on the server, then continues to checkout. */
  const reserve = async () => {
    if (!booking || !layout || !selected.size) return;
    const codes = [...selected].map((i) => layout.seats[i]!.code);
    setReserving(true);
    try {
      const r = await api<{ lock: { id: string } }>("/seat-locks", { body: { eventId: booking.eventId, seatCodes: codes, idempotencyKey: crypto.randomUUID() } });
      router.push(`/checkout/${r.lock.id}`);
    } catch (e) {
      setReserving(false);
      const ae = e instanceof ApiClientError ? e : null;
      if (ae?.status === 401) { sessionStorage.setItem(`stadia:sel:${booking.eventId}`, JSON.stringify(codes)); router.push(`/signin?next=${encodeURIComponent(location.pathname)}`); return; }
      if (ae?.status === 409 && (ae as unknown as { details?: { unavailable?: string[] } }).details?.unavailable) {
        const gone = new Set((ae as unknown as { details: { unavailable: string[] } }).details.unavailable);
        setSelected((cur) => new Set([...cur].filter((i) => !gone.has(layout.seats[i]!.code))));
        void live.reload();
      }
      setNotice(ae?.message ?? "Couldn't hold those seats. Please try again.");
    }
  };

  const toggleSeat = useCallback((seat: number) => {
    if (!layout) return;
    if (state[seat] !== SEAT.AVAILABLE && !selected.has(seat)) { setNotice("That seat isn't available."); return; }
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(seat)) next.delete(seat);
      else if (next.size >= MAX_SEATS) { setNotice(`You can select up to ${MAX_SEATS} seats per booking.`); return cur; }
      else next.add(seat);
      return next;
    });
    setActive(seat);
  }, [layout, state, selected]);

  // Escape: leave the block / close the sheet.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { if (seatView !== null) leaveSeatView(); else if (focusedBlock !== null) goPreset(preset); else setPanelOpen(false); }
      if (seatView !== null && (e.key === "[" || e.key === "]")) { const nb = neighbour(seatView, e.key === "[" ? -1 : 1); if (nb !== null) viewFromSeat(nb); }
    };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  });

  const sections = useMemo(() => layout ? layout.sections.map((s) => ({ ...s, blocks: layout.blocks.filter((b) => b.sectionCode === s.code) })) : [], [layout]);
  const focused = focusedBlock !== null && layout ? layout.blocks[focusedBlock]! : null;
  const metricsSeat = active ?? (selected.size ? [...selected].at(-1)! : null);
  const metrics = layout && venue && metricsSeat !== null ? seatViewMetrics(layout, venue.params.ground, layout.seats[metricsSeat]!) : null;
  const hoverSeat = hover && layout ? layout.seats[hover.seat]! : null;
  const hoverMetrics = hoverSeat && layout && venue ? seatViewMetrics(layout, venue.params.ground, hoverSeat) : null;
  // Hover card: live 3D preview window (drawn by the canvas underneath) + details, kept clear of the side panels.
  const card = (() => {
    if (!hover || view !== "3d" || typeof window === "undefined") return null;
    const panels = !focus && seatView === null;
    const w = PREVIEW_W, h = PREVIEW_H, infoH = 118, gap = 22;
    const leftLimit = panels && window.innerWidth >= 1024 ? PANEL_INSET.left : 12;
    const rightLimit = window.innerWidth - (panels && window.innerWidth >= 1024 ? PANEL_INSET.right : 12);
    let x = hover.x + gap;
    if (x + w > rightLimit) x = hover.x - gap - w;
    x = Math.max(leftLimit, Math.min(rightLimit - w, x));
    let y = hover.y - h - infoH / 2;
    if (y < 76) y = hover.y + gap;
    // Keep clear of the seat-view bar at the bottom.
    y = Math.min(window.innerHeight - h - infoH - (seatView !== null ? 236 : 12), y);
    y = Math.max(76, y);
    return { x, y, w, h, infoH };
  })();

  return (
    <div className="fixed inset-0 overflow-hidden bg-bg">
      {view === "3d" ? (
        <Stadia3D
          venue={venueKey} className="absolute inset-0" inset={focus || seatView !== null ? undefined : PANEL_INSET}
          state={state} selected={selected} command={command}
          paint={seatView !== null || colourBy === "real" ? "neutral" : colourBy === "price" ? "price" : "state"}
          blockColors={eventBlockColors ?? blockColors}
          light={light}
          // Roof shown in the realistic views; lifted off while choosing seats by availability or price.
          showRoof={seatView !== null || colourBy === "real"}
          roofClosed={roofClosed}
          previewSeat={card ? hover!.seat : null}
          previewRect={card ? { x: card.x, y: card.y, w: card.w, h: card.h } : null}
          onHover={(seat, x, y) => { setHover(seat === null ? null : { seat, x, y }); if (seat !== null && focusedBlock !== null && seatView === null) setActive(seat); }}
          onSeatClick={viewFromSeat /* hover previews the view; click moves you into the seat */}
        />
      ) : layout ? (
        <div className="absolute inset-0 overflow-auto">
          <SeatMap2D layout={layout} ground={venue!.params.ground} state={state} selected={selected} focusedBlock={focusedBlock}
            onFocusBlock={(b) => (b === null ? setFocusedBlock(null) : goBlock(b))} onToggleSeat={toggleSeat} onActiveSeat={setActive} />
        </div>
      ) : null}

      {/* Hover card (3D): the window is transparent — the canvas draws the seat's view right behind it */}
      {card && hoverSeat && hoverMetrics && layout && (
        <div role="tooltip" className="pointer-events-none fixed z-30" style={{ left: card.x, top: card.y, width: card.w }}>
          <div className="relative overflow-hidden rounded-t-xl ring-1 ring-white/25 shadow-[0_0_0_1px_rgb(61_169_255/0.35)]" style={{ height: card.h }}>
            <span className="absolute left-2 top-2 rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-volt">Live view from this seat</span>
          </div>
          <div className="glass rounded-b-xl rounded-t-none border-t-0 px-3.5 py-3">
            <p className="text-sm font-semibold">{layout.blocks[hoverSeat.blockIndex]!.label} · Row {hoverSeat.row} · Seat {hoverSeat.number}</p>
            <p className="truncate text-xs text-fg-muted">{layout.blocks[hoverSeat.blockIndex]!.sectionName} · {tierName(layout.blocks[hoverSeat.blockIndex]!.tier)} · {hoverMetrics.positionLabel}{hoverSeat.flags & SEAT_FLAG.ACCESSIBLE ? " · ♿" : ""}</p>
            <div className="num mt-2 flex justify-between text-[11px] text-fg-muted">
              <span><span className="text-fg">{hoverMetrics.distanceToCentre.toFixed(0)} m</span> to centre</span>
              <span><span className="text-fg">{hoverMetrics.eyeHeight.toFixed(1)} m</span> high</span>
              <span><span className="text-fg">{hoverMetrics.elevationDeg.toFixed(0)}°</span> down</span>
            </div>
            {priceOf(hoverSeat.index) && (() => { const p = priceOf(hoverSeat.index)!; return (
              <div className="mt-2 flex items-center justify-between rounded-md bg-black/30 px-2.5 py-1.5">
                <span className="flex items-center gap-1.5 text-xs"><span className="size-2.5 rounded-sm" style={{ background: p.category.color }} aria-hidden />{p.category.name}</span>
                <span className="num text-sm font-semibold">{inr(p.price)} <span className="text-[10px] font-normal text-fg-subtle">+ GST</span></span>
              </div>
            ); })()}
            <p className="mt-2 text-[11px] text-volt">{hoverSeat.index === seatView ? "You are sitting here" : <>{selected.has(hoverSeat.index) ? "In your selection · " : ""}{seatView !== null ? "Click to move to this seat" : "Click to sit here"}</>}</p>
          </div>
        </div>
      )}

      {/* Top bar */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 p-3 sm:p-4">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          <Link href={backHref ?? `/events/${slug}`} className={buttonVariants({ variant: "glass", size: "icon" })} aria-label={backLabel}><ArrowLeft /></Link>
          <GlassPanel className="flex min-w-0 items-center gap-3 rounded-lg px-3 py-2 sm:px-4">
            <div className="min-w-0">
{booking ? (
                <p className="max-w-[260px] truncate text-sm font-medium leading-tight" title={booking.title}>{booking.title}</p>
              ) : (<>
              <label className="sr-only" htmlFor="venue-switch">Stadium</label>
              <select id="venue-switch" value={venueKey} onChange={(e) => router.push(`/stadiums/${e.target.value}`)}
                className="-ml-1 max-w-[220px] cursor-pointer truncate rounded bg-transparent px-1 text-sm font-medium leading-tight text-fg outline-none hover:bg-white/5 focus-visible:ring-1 focus-visible:ring-volt">
                {VENUES.filter((v) => !v.key.startsWith("stadia-arena")).map((v) => <option key={v.key} value={v.key} className="bg-surface text-fg">{v.name}{v.kind === "original" ? " (STADIA demo)" : ""}</option>)}
              </select></>)}
              <nav aria-label="Location in stadium" className="flex items-center gap-1 truncate text-xs text-fg-muted">
                <button type="button" onClick={() => goPreset("overview")} className="hover:text-fg">Overview</button>
                {focused && <><ChevronRight className="size-3 shrink-0" aria-hidden /><span className="truncate">{focused.sectionName}</span><ChevronRight className="size-3 shrink-0" aria-hidden />{seatView !== null ? <button type="button" onClick={leaveSeatView} className="truncate hover:text-fg">{focused.label}</button> : <span className="truncate text-fg">{focused.label}</span>}</>}
                {seatView !== null && layout && <><ChevronRight className="size-3 shrink-0" aria-hidden /><span className="truncate text-fg">Row {layout.seats[seatView]!.row} · Seat {layout.seats[seatView]!.number}</span></>}
              </nav>
            </div>
            <Badge tone="demo" className="hidden sm:inline-flex" title={venue?.kind === "approximate" ? "Unofficial approximate model of the real stadium — not the official seat map" : "Fictional STADIA demo venue"}>{venue?.kind === "approximate" ? "Approx. model" : "Demo"}</Badge>
          </GlassPanel>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          {layout && (
            <form onSubmit={findSeat} role="search" className="hidden md:block">
              <input value={seatQuery} onChange={(e) => setSeatQuery(e.target.value)} placeholder="Seat ID, e.g. S03-L-10-012" aria-label="Find a seat by its ID"
                className="h-9 w-56 rounded-lg border border-white/10 bg-black/40 px-3 font-mono text-xs text-fg placeholder:text-fg-muted backdrop-blur focus:outline-none focus:ring-2 focus:ring-accent" />
            </form>
          )}
          {view === "3d" && hasRetractable && (
            <Button variant="glass" size="sm" onClick={() => { if (!roofClosed) setColourBy("real"); setRoofClosed((c) => !c); } /* roof is only drawn in the realistic view */} aria-pressed={roofClosed} title="Slide the retractable roof">
              {roofClosed ? "Open roof" : "Close roof"}
            </Button>
          )}
          {view === "3d" && (
            <Button variant="glass" size="icon" onClick={() => setLight((t) => (t === "day" ? "evening" : t === "evening" ? "night" : "day"))}
              aria-label={`Lighting: ${light}. Switch to ${light === "day" ? "evening" : light === "evening" ? "night" : "day"}`} title={light === "day" ? "Evening match" : light === "evening" ? "Night match (floodlights)" : "Day match"}>
              {light === "day" ? <Sunset /> : light === "evening" ? <Moon /> : <Sun />}
            </Button>
          )}
          <Button variant="glass" size="sm" onClick={() => setView((v) => (v === "3d" ? "2d" : "3d"))} aria-pressed={view === "2d"}>
            {view === "3d" ? <><MapIcon />2D map</> : <><Rotate3d />3D view</>}
          </Button>
          <GlassPanel className="hidden items-center gap-2 rounded-lg px-3 py-2 text-sm sm:flex" aria-label="Seat hold timer">
            <Timer className="size-4 text-fg-subtle" aria-hidden /><span className="num text-fg-muted">No hold</span>
          </GlassPanel>
          <Button variant="glass" size="icon" className="hidden lg:inline-flex" onClick={() => setFocus((f) => !f)} aria-pressed={focus} aria-label={focus ? "Show panels" : "Hide panels"}>
            {focus ? <Minimize2 /> : <Maximize2 />}
          </Button>
        </div>
      </header>

      {/* Left: sections → blocks */}
      <nav aria-label="Stadium sections" className={cn("absolute bottom-24 left-4 top-20 z-10 hidden w-64 transition-[opacity,transform] duration-300 lg:block", (focus || seatView !== null) && "pointer-events-none -translate-x-4 opacity-0")}>
        <GlassPanel className="flex max-h-full flex-col p-3">
          <p className="flex items-center gap-2 px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-fg-subtle"><Layers className="size-3.5" aria-hidden />Sections</p>
          <ul className="space-y-1 overflow-y-auto">
            {sections.map((s) => {
              const open = openSection === s.code;
              return (
                <li key={s.code}>
                  <button type="button" onClick={() => setOpenSection(open ? null : s.code)} aria-expanded={open}
                    className={cn("flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-sm transition-colors", open ? "bg-white/[0.06] text-fg" : "text-fg-muted hover:bg-white/5 hover:text-fg")}>
                    <span className="flex items-center gap-3"><span className="font-mono text-xs text-fg-subtle">{s.code}</span>{s.name}</span>
                    <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} aria-hidden />
                  </button>
                  {open && [...new Set(s.blocks.map((b) => b.tier))].map((tier) => (
                    <div key={tier} className="mb-2 ml-3 mt-1 border-l border-line pl-3">
                      <p className="py-1 text-[11px] uppercase tracking-wider text-fg-subtle">{tierName(tier)}</p>
                      <div className="grid grid-cols-4 gap-1">
                        {s.blocks.filter((b) => b.tier === tier).map((b) => (
                          <button key={b.index} type="button" onClick={() => goBlock(b.index)} aria-pressed={focusedBlock === b.index}
                            aria-label={`${b.label}, ${b.seatCount} seats`} title={`${b.label} · ${b.seatCount} seats`}
                            className={cn("rounded-md py-1.5 font-mono text-[11px] transition-colors", focusedBlock === b.index ? "bg-volt text-volt-ink" : "bg-white/[0.04] text-fg-muted hover:bg-white/10 hover:text-fg")}>
                            {String(b.number).padStart(2, "0")}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </li>
              );
            })}
            {!layout && <li className="px-3 py-2 text-sm text-fg-subtle">Loading…</li>}
          </ul>
        </GlassPanel>
      </nav>

      {/* Bottom-left: camera presets + legend */}
      {view === "3d" && seatView === null && (
        <div className={cn("absolute bottom-4 left-4 right-4 z-10 flex flex-col gap-3 transition-opacity duration-300 lg:right-auto max-lg:bottom-24", focus && "pointer-events-none opacity-0")}>
          <GlassPanel className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-lg p-1" role="toolbar" aria-label="Camera views">
            <Rotate3d className="mx-2 size-4 shrink-0 text-fg-subtle" aria-hidden />
            {PRESETS.map((p) => (
              <button key={p.key} type="button" onClick={() => goPreset(p.key)} aria-pressed={preset === p.key && focusedBlock === null}
                className={cn("shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors", preset === p.key && focusedBlock === null ? "bg-white/10 text-fg" : "text-fg-muted hover:text-fg")}>{p.label}</button>
            ))}
          </GlassPanel>
          <GlassPanel className="hidden w-fit items-center gap-3 rounded-lg py-1.5 pl-1.5 pr-4 sm:flex">
            <div className="flex rounded-md bg-black/30 p-0.5" role="radiogroup" aria-label="Colour seats by">
              <button type="button" role="radio" aria-checked={colourBy === "availability"} onClick={() => setColourBy("availability")}
                className={cn("flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium", colourBy === "availability" ? "bg-white/10 text-fg" : "text-fg-muted hover:text-fg")}><Palette className="size-3" aria-hidden />Availability</button>
              <button type="button" role="radio" aria-checked={colourBy === "price"} onClick={() => setColourBy("price")}
                className={cn("flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium", colourBy === "price" ? "bg-white/10 text-fg" : "text-fg-muted hover:text-fg")}><IndianRupee className="size-3" aria-hidden />Price</button>
              <button type="button" role="radio" aria-checked={colourBy === "real"} onClick={() => setColourBy("real")} title="The stadium's actual seat colours"
                className={cn("flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium", colourBy === "real" ? "bg-white/10 text-fg" : "text-fg-muted hover:text-fg")}><Sun className="size-3" aria-hidden />Real</button>
            </div>
            {colourBy === "availability" ? <SeatLegend /> : colourBy === "real" ? (
              <p className="text-xs text-fg-muted">Real seat colours · switch to Availability or Price to choose seats</p>
            ) : (
              <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted" aria-label="Price categories">
                {booking ? booking.categories.map((c) => <li key={c.category} className="flex items-center gap-1.5"><span className="size-3 rounded-[3px]" style={{ background: CATEGORY_COLOR[c.category] }} aria-hidden />{c.label} <span className="num text-fg">{inr(c.pricePaise / 100)}</span></li>)
                  : CATEGORIES.map((c, i) => <li key={c.key} className="flex items-center gap-1.5"><span className="size-3 rounded-[3px]" style={{ background: c.color }} aria-hidden />{c.name} <span className="num text-fg">{pricing ? inr(pricing.prices[i]!) : "—"}</span></li>)}
                <li className="text-[10px] text-fg-subtle">{booking ? "Event prices + GST" : "Demo prices + GST"}</li>
              </ul>
            )}
          </GlassPanel>
        </div>
      )}

      {/* Seat view bar: you are sitting in this seat */}
      {view === "3d" && seatView !== null && layout && venue && (() => {
        const s = layout.seats[seatView]!, b = layout.blocks[s.blockIndex]!;
        const metrics = seatViewMetrics(layout, venue.params.ground, s); // always the seat you are in, not the hovered one
        const prev = neighbour(seatView, -1), next = neighbour(seatView, 1);
        const isSel = selected.has(seatView);
        return (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-3 sm:p-4">
            <button type="button" onClick={() => setSeatBarHidden((h) => !h)} aria-expanded={!seatBarHidden} aria-controls="seat-view-panel"
              aria-label={seatBarHidden ? "Show seat details" : "Hide seat details"} title={seatBarHidden ? "Show seat details" : "Hide seat details"}
              className="glass pointer-events-auto grid h-9 w-14 place-items-center rounded-full text-fg hover:text-pitch">
              {seatBarHidden ? <ChevronUp className="size-5" aria-hidden /> : <ChevronDown className="size-5" aria-hidden />}
            </button>
            <GlassPanel id="seat-view-panel" className={cn("pointer-events-auto w-full max-w-2xl rounded-xl p-4", seatBarHidden && "hidden")} role="region" aria-label="Your seat view">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-volt"><Eye className="size-3.5" aria-hidden />View from your seat</p>
                  <p className="font-display mt-1 truncate text-lg font-semibold">{b.label} · Row {s.row} · Seat {s.number}</p>
                  <p className="truncate text-xs text-fg-muted">{b.sectionName} · {tierName(b.tier)} · {metrics.positionLabel}{s.flags & SEAT_FLAG.ACCESSIBLE ? " · Wheelchair space" : ""}</p>
                  {priceOf(seatView) && <p className="mt-1.5 flex items-center gap-2 text-sm"><span className="size-2.5 rounded-sm" style={{ background: priceOf(seatView)!.category.color }} aria-hidden />{priceOf(seatView)!.category.name} · <span className="num font-semibold">{inr(priceOf(seatView)!.price)}</span><span className="text-xs text-fg-subtle">+ {gstText(priceOf(seatView)!.price)} GST</span></p>}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button variant="secondary" size="icon" disabled={prev === null} onClick={() => prev !== null && viewFromSeat(prev)} aria-label="Seat to the left" title="Seat to the left ( [ )"><ChevronLeft /></Button>
                  <Button variant="secondary" size="icon" disabled={next === null} onClick={() => next !== null && viewFromSeat(next)} aria-label="Seat to the right" title="Seat to the right ( ] )"><ChevronRight /></Button>
                  <Button variant={isSel ? "secondary" : "volt"} onClick={() => toggleSeat(seatView)}>{isSel ? <><Check />Selected</> : <><Plus />Select seat</>}</Button>
                  <Button variant="ghost" onClick={leaveSeatView}><X />Exit</Button>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
                <Metric k="To centre" v={`${metrics.distanceToCentre.toFixed(0)} m`} />
                <Metric k="To pitch edge" v={`${metrics.distanceToNearEdge.toFixed(0)} m`} />
                <Metric k="Eye height" v={`${metrics.eyeHeight.toFixed(1)} m`} />
                <Metric k="Looking down" v={`${metrics.elevationDeg.toFixed(0)}°`} />
                <Metric k="Sightline" v={metrics.cValueMm === null ? "Front row" : `${metrics.cValueMm} mm`} />
              </dl>
              {selected.size > 0 && (() => {
                const t = totals();
                return (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-pitch/30 bg-pitch/10 px-3 py-2.5">
                    <p className="text-sm"><span className="font-semibold">{selected.size} seat{selected.size === 1 ? "" : "s"} selected</span><span className="text-fg-muted"> · {t.fmt(t.sub + t.gst)} incl. GST</span>
                      <span className="block text-[11px] text-fg-subtle">Keep looking around with ‹ › or Exit to pick more — or reserve now.</span></p>
                    {booking ? (
                      <Button onClick={reserve} disabled={!booking.onSale || reserving || !!live.error || !live.state}>
                        {reserving ? "Holding seats…" : <>Reserve {selected.size} seat{selected.size === 1 ? "" : "s"}<ChevronRight /></>}
                      </Button>
                    ) : <span className="text-xs text-fg-muted">Preview stadium — choose an event to book.</span>}
                  </div>
                );
              })()}
              <p className="mt-2.5 text-center text-[11px] text-fg-subtle">Move the mouse to look around (drag on touch screens) · Scroll or pinch to zoom · Esc to go back · Rendered from this seat&apos;s exact position in the stadium model</p>
            </GlassPanel>
          </div>
        );
      })()}

      {/* Notices */}
      <div aria-live="polite" className="pointer-events-none absolute inset-x-0 top-20 z-30 flex justify-center px-4">
        {notice && <p className="glass rounded-full px-4 py-2 text-sm">{notice}</p>}
      </div>

      {/* Right: your seats + seat view */}
      <aside aria-label="Your seats"
        className={cn("absolute z-20 flex flex-col transition-[transform,opacity] duration-300",
          "inset-x-0 bottom-0 lg:inset-x-auto lg:bottom-4 lg:right-4 lg:top-20 lg:w-[380px]",
          panelOpen ? "translate-y-0" : "max-lg:translate-y-[calc(100%-76px)]",
          (focus || seatView !== null) && "pointer-events-none opacity-0 max-lg:translate-y-full lg:translate-x-4")}>
        <GlassPanel className="flex max-h-[80vh] flex-col overflow-hidden rounded-b-none lg:max-h-none lg:flex-1 lg:rounded-xl">
          <button type="button" onClick={() => setPanelOpen((o) => !o)} aria-expanded={panelOpen} className="flex items-center justify-between px-5 py-4 text-left lg:pointer-events-none">
            <span>
              <span className="block font-display text-base font-semibold">Your seats</span>
              <span className="text-xs text-fg-muted">{selected.size} selected · max {MAX_SEATS}</span>
            </span>
            <span className="lg:hidden">{panelOpen ? <X className="size-5" aria-hidden /> : <ChevronUp className="size-5" aria-hidden />}</span>
          </button>
          <div className="flex-1 space-y-5 overflow-y-auto border-t border-line px-5 py-5">
            <section aria-labelledby="sv-h">
              <h3 id="sv-h" className="flex items-center gap-2 text-sm font-medium"><Eye className="size-4 text-volt" aria-hidden />View from seat</h3>
              {metrics && layout && metricsSeat !== null ? (
                <>
                  <p className="mt-2 text-xs text-fg-muted">{layout.seats[metricsSeat]!.label}</p>
                  <p className="mt-1 text-sm font-medium">{metrics.positionLabel}</p>
                  <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                    <Metric k="To centre" v={`${metrics.distanceToCentre.toFixed(0)} m`} />
                    <Metric k="Height" v={`${metrics.eyeHeight.toFixed(1)} m`} />
                    <Metric k="Angle" v={`${metrics.elevationDeg.toFixed(0)}°`} />
                    <Metric k="To pitch edge" v={`${metrics.distanceToNearEdge.toFixed(0)} m`} />
                    <Metric k="Sightline" v={metrics.cValueMm === null ? "Front row" : `${metrics.cValueMm} mm`} />
                    <Metric k="Bearing" v={`${metrics.bearingDeg.toFixed(0)}°`} />
                  </dl>
                  {seatView !== metricsSeat && <Button variant="volt" size="sm" className="mt-3 w-full" onClick={() => viewFromSeat(metricsSeat)}><Eye />View the pitch from this seat</Button>}
                </>
              ) : (
                <div className="mt-3 rounded-lg border border-dashed border-line-strong bg-black/30 px-4 py-6 text-center text-xs text-fg-muted">
                  Hover any seat to preview the view; click it to sit there.
                </div>
              )}
              <p className="mt-2 flex items-start gap-1.5 text-[11px] text-fg-subtle"><Info className="mt-px size-3 shrink-0" aria-hidden />Measured from the seat&apos;s exact position in the stadium model. </p>
            </section>

            <section aria-labelledby="sel-h">
              <div className="flex items-center justify-between">
                <h3 id="sel-h" className="flex items-center gap-2 text-sm font-medium"><Armchair className="size-4 text-pitch" aria-hidden />Selected seats</h3>
                {selected.size > 0 && <button type="button" onClick={() => setSelected(new Set())} className="text-xs text-fg-muted hover:text-fg">Clear all</button>}
              </div>
              {selected.size === 0 ? (
                <div className="mt-3 rounded-lg border border-line bg-black/20 px-4 py-6 text-center text-sm text-fg-muted">
                  Hover any seat to preview its view. Click to sit there, then press “Select seat”.
                </div>
              ) : layout && (
                <ul className="mt-3 space-y-1.5">
                  {[...selected].map((i) => {
                    const s = layout.seats[i]!, b = layout.blocks[s.blockIndex]!;
                    return (
                      <li key={i} className="flex items-center gap-3 rounded-md border border-line bg-black/20 px-3 py-2">
                        <span className="size-2.5 shrink-0 rounded-[3px] bg-seat-selected" aria-hidden />
                        <button type="button" onClick={() => { setActive(i); goBlock(s.blockIndex); }} className="min-w-0 flex-1 text-left">
                          <span className="block truncate text-sm">{b.label} · Row {s.row} · Seat {s.number}</span>
                          <span className="block truncate text-xs text-fg-subtle">{b.sectionName} · {tierName(b.tier)}{s.flags & SEAT_FLAG.ACCESSIBLE ? " · ♿" : ""}{priceOf(i) ? ` · ${priceOf(i)!.category.name}` : ""}</span>
                        </button>
                        {priceOf(i) && <span className="num shrink-0 text-sm">{inr(priceOf(i)!.price)}</span>}
                        <button type="button" onClick={() => viewFromSeat(i)} aria-label={`View from row ${s.row} seat ${s.number}`} title="View from this seat" className="flex size-7 items-center justify-center rounded-md text-fg-subtle hover:bg-white/5 hover:text-volt"><Eye className="size-3.5" aria-hidden /></button>
                        <button type="button" onClick={() => toggleSeat(i)} aria-label={`Remove row ${s.row} seat ${s.number}`} className="flex size-7 items-center justify-center rounded-md text-fg-subtle hover:bg-white/5 hover:text-fg"><Trash2 className="size-3.5" aria-hidden /></button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
            {venue?.kind === "approximate" && (
              <p className="rounded-md border border-warn/30 bg-warn/5 px-3 py-2 text-[11px] leading-relaxed text-fg-muted">
                <span className="font-semibold text-warn">Unofficial approximate model.</span> Built from public information (capacity{venue.realCapacity ? ` ≈ ${venue.realCapacity.toLocaleString("en-IN")}` : ""}, shape, tiers, roof). Blocks, rows and seat numbers are generated and won&apos;t match the venue&apos;s official plan. Not affiliated with {venue.name} or its clubs.
              </p>
            )}
            {booking ? (
              <div className="space-y-2">
                {live.myLock && (
                  <Link href={`/checkout/${live.myLock.id}`} className="block rounded-md border border-volt/40 bg-volt/10 px-3 py-2 text-xs text-fg hover:bg-volt/15">
                    <span className="font-semibold">You have seats on hold.</span> Continue to checkout →
                  </Link>
                )}
                {live.error ? <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{live.error}</p> : (
                  <p className="flex items-center gap-2 text-[11px] text-fg-subtle"><span className={cn("size-2 rounded-full", live.live ? "bg-pitch" : "bg-warn")} aria-hidden />{live.live ? "Live availability" : "Connecting to live availability…"} · Seats are held for {booking.lockMinutes} min while you pay.</p>
                )}
              </div>
            ) : (
              <PhaseNote phase={5}>Demo stadium: every seat shows as available and nothing can be reserved here. Book seats from an event to use live availability.</PhaseNote>
            )}
          </div>
          <div className="border-t border-line px-5 py-4">
            {(() => {
              // Booking mode: exact paise with the server's GST rule (checkout recalculates authoritatively).
              const { sub, gst, fmt } = totals();
              return (
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between text-fg-muted"><dt>{selected.size} seat{selected.size === 1 ? "" : "s"}</dt><dd className="num">{fmt(sub)}</dd></div>
                  <div className="flex justify-between text-fg-muted"><dt>GST (18% on tickets over ₹500)</dt><dd className="num">{fmt(gst)}</dd></div>
                  <div className="flex items-baseline justify-between border-t border-line pt-1.5"><dt className="font-medium">Total <span className="text-[10px] font-normal text-warn">{booking ? "TEST MODE" : "DEMO PRICES"}</span></dt><dd className="num font-display text-xl font-semibold">{fmt(sub + gst)}</dd></div>
                </dl>
              );
            })()}
            <Button size="lg" className="mt-3 w-full" disabled={!booking || !booking.onSale || !selected.size || reserving || !!live.error || !live.state} onClick={reserve}>
              {reserving ? "Holding seats…" : `Reserve ${selected.size || ""} seat${selected.size === 1 ? "" : "s"}`}
            </Button>
            <p className="mt-2 text-center text-[11px] text-fg-subtle">{!booking ? "This is a stadium preview. Choose an event to book." : !booking.onSale ? "Tickets for this event aren't on sale." : "Prices are confirmed on the server at checkout."}</p>
          </div>
        </GlassPanel>
      </aside>

      {view === "3d" && seatView === null && (
        <p className={cn("pointer-events-none absolute bottom-4 left-1/2 hidden -translate-x-1/2 text-xs text-fg-subtle xl:block", focus && "opacity-0")}>
          {"Hover a seat to preview its view · Click to sit there · Drag to rotate · Scroll to zoom"}
        </p>
      )}
      {layout && <SrSummary layout={layout} />}
    </div>
  );
}

function Metric({ k, v }: { k: string; v: string }) {
  return <div className="rounded-md border border-line bg-black/20 px-2 py-2"><dt className="text-[10px] uppercase tracking-wider text-fg-subtle">{k}</dt><dd className="num mt-0.5 text-sm">{v}</dd></div>;
}

function SrSummary({ layout }: { layout: GeneratedLayout }) {
  const acc = layout.seats.filter((s) => s.flags & SEAT_FLAG.ACCESSIBLE).length;
  return <p className="sr-only">{layout.seatCount.toLocaleString("en-IN")} seats in {layout.blocks.length} blocks. {acc} wheelchair spaces. Use the 2D map for keyboard seat selection.<Accessibility aria-hidden /></p>;
}
