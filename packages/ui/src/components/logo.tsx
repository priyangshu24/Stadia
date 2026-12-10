import type * as React from "react";
import { cn } from "../lib/cn";

/** STADIA mark: a stadium bowl seen from above, pitch in the centre. Original artwork. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden>
      <rect x="2.5" y="5.5" width="27" height="21" rx="10.5" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.35" />
      <rect x="6.5" y="9" width="19" height="14" rx="6.5" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.7" />
      <rect x="10.5" y="12.5" width="11" height="7" rx="1.5" fill="var(--pitch)" />
      <path d="M16 12.5v7" stroke="var(--pitch-ink)" strokeWidth="1" />
    </svg>
  );
}

export function Logo({ className, suffix }: { className?: string; suffix?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className="text-fg" />
      <span className="font-display text-[17px] font-semibold tracking-[0.22em]">STADIA</span>
      {suffix && <span className="rounded-md border border-line-strong px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-fg-muted">{suffix}</span>}
    </span>
  );
}
