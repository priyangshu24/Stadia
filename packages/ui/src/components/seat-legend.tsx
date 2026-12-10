import type * as React from "react";
import { cn } from "../lib/cn";

export const SEAT_STATES = [
  { key: "available", label: "Available", className: "bg-seat-available" },
  { key: "selected", label: "Your selection", className: "bg-seat-selected" },
  { key: "locked", label: "Being booked", className: "bg-seat-locked" },
  { key: "booked", label: "Sold", className: "bg-seat-booked" },
  { key: "unavailable", label: "Unavailable", className: "bg-seat-unavailable ring-1 ring-inset ring-white/15" },
] as const;

/** Colour + text legend; colour is never the only signal. */
export function SeatLegend({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-fg-muted", className)} aria-label="Seat colours">
      {SEAT_STATES.map((s) => (
        <li key={s.key} className="flex items-center gap-2">
          <span className={cn("inline-block size-3 rounded-[3px]", s.className)} aria-hidden />
          {compact ? s.label.split(" ")[0] : s.label}
        </li>
      ))}
    </ul>
  );
}
