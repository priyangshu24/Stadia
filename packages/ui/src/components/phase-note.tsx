import type * as React from "react";
import { Construction } from "lucide-react";
import { cn } from "../lib/cn";

/**
 * Marks a screen region whose data arrives in a later phase. Used instead of fake data:
 * layouts show real structure, values are wireframe placeholders, and this note says when they go live.
 */
export function PhaseNote({ phase, children, className }: { phase: number; children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("inline-flex items-start gap-2 rounded-md border border-dashed border-line-strong bg-white/[0.02] px-3 py-2 text-xs text-fg-muted", className)}>
      <Construction className="mt-px size-3.5 shrink-0 text-warn" aria-hidden />
      <span><span className="font-semibold text-fg">Phase {phase}:</span> {children}</span>
    </p>
  );
}
