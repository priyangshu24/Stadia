"use client";
import { useEffect, useRef } from "react";
import type { CameraCommand } from "@/components/stadium/scene/camera";
import { buildCity, type BuiltCity } from "@/components/stadium/environment/build-city";
import { ENVIRONMENTS } from "@/components/stadium/environment/presets";
import { createEngine } from "@stadia/stadium-engine";

/**
 * The researched city presets were written for the old model's frame. Where this engine places a
 * venue's named stands on the opposite side (checked stand-by-stand against the old layouts),
 * the city is mirrored on that axis so landmarks stay on the correct side of each named stand.
 */
const CITY_AXES: Record<string, [number, number]> = {
  "camp-nou": [1, -1], anfield: [-1, -1], "signal-iduna-park": [-1, 1], "san-siro": [1, -1],
};

function cityFor(venue: string, seats: { x: number; z: number }[] | undefined): BuiltCity | null {
  const spec = ENVIRONMENTS[venue];
  if (!spec || !seats?.length) return null;
  let hx = 0, hz = 0;
  for (const p of seats) { if (Math.abs(p.x) > hx) hx = Math.abs(p.x); if (Math.abs(p.z) > hz) hz = Math.abs(p.z); }
  const c = buildCity(venue, spec, { hx: hx + 8, hz: hz + 8 });
  const [sx, sz] = CITY_AXES[venue] ?? [1, 1];
  c.group.scale.set(sx, 1, sz);
  return c;
}

export type Light = "day" | "evening" | "night";

export interface Stadia3DProps {
  venue: string;
  className?: string;
  /** Pixels covered by overlay panels; the stadium is centred between them. */
  inset?: { left: number; right: number };
  command?: CameraCommand | null;
  paint?: "state" | "neutral" | "price";
  /** Price-category colour per block (paint = "price"). */
  blockColors?: string[];
  state?: Uint8Array;
  selected?: ReadonlySet<number>;
  light?: Light;
  showRoof?: boolean;
  roofClosed?: boolean;
  /** Showcase mode: slow turntable speed (0/undefined = off). */
  autoRotate?: number;
  previewSeat?: number | null;
  previewRect?: { x: number; y: number; w: number; h: number } | null;
  onHover?: (seat: number | null, clientX: number, clientY: number) => void;
  onSeatClick?: (seat: number) => void;
  onMissed?: () => void;
}

type Engine = ReturnType<typeof createEngine>;

/** The STADIA 3D engine (ported prototype) as a React component. One engine per mount. */
export default function Stadia3DView(p: Stadia3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const eng = useRef<Engine | null>(null);
  const cbs = useRef(p);
  const city = useRef<BuiltCity | null>(null);
  cbs.current = p;

  useEffect(() => {
    const e = createEngine(host.current!, {
      onHover: (s: number | null, x: number, y: number) => cbs.current.onHover?.(s, x, y),
      onSeatClick: (s: number) => cbs.current.onSeatClick?.(s),
      onMissed: () => cbs.current.onMissed?.(),
    });
    eng.current = e;
    return () => { e.dispose(); eng.current = null; city.current?.dispose(); city.current = null; };
  }, []);
  // Order matters: load the venue first, then re-apply every setting to the fresh build.
  useEffect(() => {
    const e = eng.current; if (!e) return;
    e.load(p.venue);
    city.current?.dispose();
    city.current = cityFor(p.venue, e.layout()?.seats);
    e.setSurroundings(city.current);
    e.setState(cbs.current.state); e.setSelected(cbs.current.selected); e.setPaint(cbs.current.paint ?? "neutral", cbs.current.blockColors);
    e.setRoofVisible(cbs.current.showRoof ?? true); e.setRoofClosed(!!cbs.current.roofClosed); e.setLight(cbs.current.light ?? "day"); e.setInset(cbs.current.inset);
  }, [p.venue]);
  useEffect(() => { eng.current?.setState(p.state); }, [p.state]);
  useEffect(() => { eng.current?.setSelected(p.selected); }, [p.selected]);
  useEffect(() => { eng.current?.setPaint(p.paint ?? "neutral", p.blockColors); }, [p.paint, p.blockColors]);
  useEffect(() => { eng.current?.setLight(p.light ?? "day"); }, [p.light]);
  useEffect(() => { eng.current?.setRoofVisible(p.showRoof ?? true); }, [p.showRoof]);
  useEffect(() => { eng.current?.setRoofClosed(!!p.roofClosed); }, [p.roofClosed]);
  useEffect(() => { eng.current?.setInset(p.inset); }, [p.inset?.left, p.inset?.right]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { eng.current?.setPreview(p.previewSeat ?? null, p.previewRect ?? null); }, [p.previewSeat, p.previewRect?.x, p.previewRect?.y, p.previewRect?.w, p.previewRect?.h]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (p.command) eng.current?.command(p.command); }, [p.command]);
  useEffect(() => { eng.current?.setAutoRotate(p.autoRotate ?? 0); }, [p.autoRotate, p.venue]);

  return <div ref={host} className={p.className} aria-label="Interactive 3D stadium" role="application" />;
}
