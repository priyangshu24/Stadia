import * as React from "react";
import { cn } from "../lib/cn";

/** Solid content surface. */
export function Panel({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("rounded-lg border border-line bg-surface", className)} {...props} />;
}
/** Frosted glass surface for use over the 3D stadium. */
export function GlassPanel({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("glass rounded-xl", className)} {...props} />;
}
export function PanelHeader({ title, description, action, className }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        <h2 className="font-display text-base font-semibold tracking-tight">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-fg-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
