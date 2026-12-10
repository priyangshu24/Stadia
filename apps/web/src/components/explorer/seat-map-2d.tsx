"use client";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowUp, Accessibility } from "lucide-react";
import { SEAT_FLAG, type GeneratedLayout, type GeneratedSeat, type GroundSpec } from "@stadia/stadium-geometry";
import { cn } from "@stadia/ui/lib/cn";
import { SEAT } from "@/components/stadium/scene/seats";

/**
 * 2D seat map built from the same coordinates as the 3D scene. Used when WebGL is unavailable, when
 * the user prefers it, and as the screen-reader / keyboard path (roving tabindex, arrow keys, Space).
 */
export function SeatMap2D({ layout, ground, state, selected, focusedBlock, onFocusBlock, onToggleSeat, onActiveSeat }: {
  layout: GeneratedLayout;
  ground: GroundSpec;
  state: Uint8Array;
  selected: ReadonlySet<number>;
  focusedBlock: number | null;
  onFocusBlock: (b: number | null) => void;
  onToggleSeat: (seat: number) => void;
  onActiveSeat: (seat: number | null) => void;
}) {
  return focusedBlock === null
    ? <Overview layout={layout} ground={ground} state={state} onFocusBlock={onFocusBlock} />
    : <BlockGrid key={focusedBlock} layout={layout} block={focusedBlock} state={state} selected={selected} onBack={() => onFocusBlock(null)} onToggleSeat={onToggleSeat} onActiveSeat={onActiveSeat} />;
}

function Overview({ layout, ground, state, onFocusBlock }: { layout: GeneratedLayout; ground: GroundSpec; state: Uint8Array; onFocusBlock: (b: number) => void }) {
  const shapes = useMemo(() => layout.blocks.map((b) => {
    const seats = layout.seats.slice(b.seatStart, b.seatStart + b.seatCount);
    const firstRow = Math.min(...seats.map((s) => s.row)), lastRow = Math.max(...seats.map((s) => s.row));
    const front = seats.filter((s) => s.row === firstRow).sort((a, c) => a.number - c.number);
    const back = seats.filter((s) => s.row === lastRow).sort((a, c) => c.number - a.number);
    const pts = [...front, ...back].map((s) => `${s.x.toFixed(1)},${s.z.toFixed(1)}`).join(" ");
    let free = 0; for (let i = b.seatStart; i < b.seatStart + b.seatCount; i++) if (state[i] === SEAT.AVAILABLE) free++;
    return { b, pts, free };
  }), [layout, state]);
  // Bounds via a loop: spreading ~100k seats into Math.min/max overflows the argument limit.
  const { minX, maxX, minZ, maxZ } = useMemo(() => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const s of layout.seats) { if (s.x < x0) x0 = s.x; if (s.x > x1) x1 = s.x; if (s.z < z0) z0 = s.z; if (s.z > z1) z1 = s.z; }
    return { minX: x0 - 4, maxX: x1 + 4, minZ: z0 - 4, maxZ: z1 + 4 };
  }, [layout]);
  return (
    <div className="flex h-full w-full items-center justify-center p-6 pt-24">
      <svg viewBox={`${minX} ${minZ} ${maxX - minX} ${maxZ - minZ}`} className="h-full max-h-[70vh] w-full max-w-4xl" role="group" aria-label="Stadium blocks. Choose a block to see its seats.">
        {ground.kind === "FOOTBALL"
          ? <rect x={-ground.length / 2} y={-ground.width / 2} width={ground.length} height={ground.width} rx={1} fill="#1d7a36" opacity={0.55} aria-hidden />
          : <ellipse cx={0} cy={0} rx={ground.rx} ry={ground.rz} fill="#1d7a36" opacity={0.55} aria-hidden />}
        {shapes.map(({ b, pts, free }) => {
          const share = b.seatCount ? free / b.seatCount : 0;
          return (
            <g key={b.index}>
              <polygon
                points={pts} role="button" tabIndex={0}
                aria-label={`${b.sectionName}, ${b.label}, ${free} of ${b.seatCount} seats available`}
                onClick={() => onFocusBlock(b.index)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onFocusBlock(b.index); } }}
                className="cursor-pointer stroke-[#07090c] outline-none transition-opacity hover:opacity-80 focus-visible:stroke-[#3da9ff]"
                strokeWidth={0.8}
                fill={share > 0.5 ? "#22d36b" : share > 0.15 ? "#ffc53d" : share > 0 ? "#ff5a5f" : "#4a5260"}
                fillOpacity={0.35 + 0.5 * share}
              />
              <text x={b.centroid[0]} y={b.centroid[2]} textAnchor="middle" dominantBaseline="middle" fontSize={3.4} fill="#eef2f6" className="pointer-events-none select-none font-mono" aria-hidden>
                {b.sectionCode}{b.tier}-{String(b.number).padStart(2, "0")}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function BlockGrid({ layout, block, state, selected, onBack, onToggleSeat, onActiveSeat }: {
  layout: GeneratedLayout; block: number; state: Uint8Array; selected: ReadonlySet<number>;
  onBack: () => void; onToggleSeat: (seat: number) => void; onActiveSeat: (seat: number | null) => void;
}) {
  const b = layout.blocks[block]!;
  // Rows front (nearest the pitch) at the top, seat 1 on the left — the view of a fan standing behind the block.
  const rows = useMemo(() => {
    const m = new Map<number, GeneratedSeat[]>();
    for (let i = b.seatStart; i < b.seatStart + b.seatCount; i++) { const s = layout.seats[i]!; (m.get(s.row) ?? m.set(s.row, []).get(s.row)!).push(s); }
    return [...m.entries()].sort((x, y) => x[0] - y[0]).map(([row, seats]) => ({ row, seats: seats.sort((p, q) => p.number - q.number) }));
  }, [layout, b]);
  const [cursor, setCursor] = useState<number>(rows[0]?.seats[0]?.index ?? b.seatStart);
  const refs = useRef(new Map<number, HTMLButtonElement>());
  const where = useMemo(() => { const m = new Map<number, [number, number]>(); rows.forEach((r, ri) => r.seats.forEach((s, si) => m.set(s.index, [ri, si]))); return m; }, [rows]);

  const move = (e: KeyboardEvent, seat: number) => {
    const pos = where.get(seat); if (!pos) return;
    let [ri, si] = pos;
    if (e.key === "ArrowRight") si++; else if (e.key === "ArrowLeft") si--;
    else if (e.key === "ArrowDown") ri++; else if (e.key === "ArrowUp") ri--;
    else if (e.key === "Home") si = 0; else if (e.key === "End") si = Infinity;
    else return;
    e.preventDefault();
    ri = Math.max(0, Math.min(rows.length - 1, ri));
    const r = rows[ri]!;
    // Keep roughly the same horizontal position when moving between rows of different lengths.
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { const cur = rows[pos[0]]!; si = Math.round((pos[1] / Math.max(1, cur.seats.length - 1)) * (r.seats.length - 1)); }
    si = Math.max(0, Math.min(r.seats.length - 1, si));
    const next = r.seats[si]!.index;
    setCursor(next); onActiveSeat(next); refs.current.get(next)?.focus();
  };

  return (
    <div className="flex min-h-full w-full flex-col items-center px-4 pb-40 pt-24 lg:pl-[300px] lg:pr-[420px]">
      <div className="mb-4 flex w-full max-w-2xl flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-fg-muted hover:text-fg"><ArrowLeft className="size-4" aria-hidden />All blocks</button>
        <p className="text-sm"><span className="text-fg-muted">{b.sectionName} · </span>{b.label}</p>
      </div>
      <p className="mb-3 flex items-center gap-2 text-xs uppercase tracking-wider text-fg-subtle"><ArrowUp className="size-3.5" aria-hidden />Pitch</p>
      <div role="grid" aria-label={`${b.label} seats. Use arrow keys to move, Space to select.`} className="max-w-full space-y-[3px] overflow-x-auto pb-2">
        {rows.map((r) => (
          <div role="row" key={r.row} className="flex items-center gap-2">
            <span role="rowheader" className="w-10 shrink-0 text-right font-mono text-[10px] text-fg-subtle">R{r.row}</span>
            <div className="flex gap-[2px]">
              {r.seats.map((s) => {
                const st = state[s.index] ?? SEAT.AVAILABLE;
                const sel = selected.has(s.index);
                const can = st === SEAT.AVAILABLE;
                return (
                  <button
                    role="gridcell" key={s.index} type="button"
                    ref={(el) => { if (el) refs.current.set(s.index, el); else refs.current.delete(s.index); }}
                    tabIndex={s.index === cursor ? 0 : -1}
                    aria-pressed={sel}
                    aria-disabled={!can && !sel}
                    aria-label={`Row ${s.row}, seat ${s.number}${s.flags & SEAT_FLAG.ACCESSIBLE ? ", wheelchair accessible" : ""}, ${sel ? "selected" : can ? "available" : st === SEAT.BOOKED ? "sold" : st === SEAT.LOCKED ? "being booked" : "unavailable"}`}
                    title={`Row ${s.row} · Seat ${s.number}`}
                    onFocus={() => { setCursor(s.index); onActiveSeat(s.index); }}
                    onMouseEnter={() => onActiveSeat(s.index)}
                    onClick={() => { if (can || sel) onToggleSeat(s.index); }}
                    onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (can || sel) onToggleSeat(s.index); } else move(e, s.index); }}
                    className={cn("flex size-[12px] items-center justify-center rounded-[3px] transition-transform focus-visible:scale-125 focus-visible:outline-2 sm:size-[13px]",
                      sel ? "bg-seat-selected ring-1 ring-white/70" : st === SEAT.AVAILABLE ? "bg-seat-available hover:scale-110" : st === SEAT.LOCKED ? "bg-seat-locked bg-[repeating-linear-gradient(45deg,transparent_0_2px,rgb(0_0_0/0.35)_2px_4px)]" : st === SEAT.BOOKED ? "bg-seat-booked" : "bg-seat-unavailable ring-1 ring-inset ring-white/15")}
                  >
                    {s.flags & SEAT_FLAG.ACCESSIBLE ? <Accessibility className="size-2.5 text-black/70" aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
