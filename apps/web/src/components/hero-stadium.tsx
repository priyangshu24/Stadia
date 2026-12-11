"use client";
import { useEffect, useState } from "react";
import { Stadia3D } from "@/components/stadia3d";

/** Stadiums the hero cycles through. Approximate, unofficial models; each has its own researched city. */
const VENUES = [
  { key: "old-trafford", name: "Old Trafford", city: "Manchester" },
  { key: "bernabeu", name: "Santiago Bernabéu", city: "Madrid" },
  { key: "camp-nou", name: "Camp Nou", city: "Barcelona" },
  { key: "allianz-arena", name: "Allianz Arena", city: "Munich" },
  { key: "san-siro", name: "San Siro", city: "Milan" },
  { key: "signal-iduna-park", name: "Signal Iduna Park", city: "Dortmund" },
  { key: "anfield", name: "Anfield", city: "Liverpool" },
  { key: "wembley", name: "Wembley", city: "London" },
] as const;
const HOLD_MS = 14000; // time each stadium stays on screen
const FADE_MS = 700;

/**
 * Landing hero: a detailed stadium model with its city, slowly turning, filling the whole hero.
 * The stadium changes every HOLD_MS: fade out, swap the model while hidden, fade back in.
 * Display only (pointer events off). Mounted after first paint so the page text renders immediately.
 * The rotation stops cycling while the tab is hidden, and for people who prefer reduced motion.
 */
export function HeroStadium({ className }: { className?: string }) {
  const [on, setOn] = useState(false);
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [cmd, setCmd] = useState<{ kind: "preset"; preset: "overview"; n: number } | null>(null);
  // Full-bleed hero: shift the stadium right so it sits clear of the headline on the left.
  const [inset, setInset] = useState({ left: 0, right: 0 });
  useEffect(() => {
    const fit = () => setInset({ left: Math.round(window.innerWidth * 0.4), right: 0 });
    fit(); window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  useEffect(() => { const t = setTimeout(() => setOn(true), 150); return () => clearTimeout(t); }, []);
  // After each swap: frame the new stadium, then fade it in.
  useEffect(() => {
    if (!on) return;
    setCmd({ kind: "preset", preset: "overview", n: i + 1 });
    const t = setTimeout(() => setShown(true), 120);
    return () => clearTimeout(t);
  }, [on, i]);
  useEffect(() => {
    if (!on || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let swap: ReturnType<typeof setTimeout> | undefined;
    const tick = setInterval(() => {
      if (document.hidden) return;
      setShown(false);
      swap = setTimeout(() => setI((n) => (n + 1) % VENUES.length), FADE_MS);
    }, HOLD_MS);
    return () => { clearInterval(tick); clearTimeout(swap); };
  }, [on]);
  const v = VENUES[i]!;
  return (
    <div className={className} aria-hidden>
      <div className="absolute inset-0 transition-opacity ease-out" style={{ opacity: shown ? 1 : 0, transitionDuration: `${FADE_MS}ms` }}>
        {on && <Stadia3D venue={v.key} className="pointer-events-none absolute inset-0" paint="neutral" light="evening" showRoof command={cmd} autoRotate={0.7} inset={inset} />}
      </div>
      <div className="absolute bottom-0 right-0 z-10 bg-[radial-gradient(ellipse_at_100%_100%,rgb(0_0_0/0.78),transparent_70%)] pb-28 pl-40 pr-8 pt-24 text-right transition-opacity [text-shadow:0_1px_10px_rgb(0_0_0/0.9)]" style={{ opacity: shown ? 1 : 0, transitionDuration: `${FADE_MS}ms` }}>
        <p className="font-display text-lg font-semibold tracking-tight text-fg">{v.name}</p>
        <p className="text-xs text-fg/80">{v.city} · approximate model</p>
        <div className="mt-2 flex justify-end gap-1">
          {VENUES.map((x, n) => <span key={x.key} className={n === i ? "h-0.5 w-5 rounded bg-pitch" : "h-0.5 w-2 rounded bg-fg/25"} />)}
        </div>
      </div>
    </div>
  );
}
