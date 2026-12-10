import * as React from "react";
import { cn } from "../lib/cn";

export function Field({ id, label, hint, error, children, className }: { id: string; label: string; hint?: React.ReactNode; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-fg">{label}</label>
      {children}
      {error ? <p id={`${id}-err`} role="alert" className="text-sm text-danger">{error}</p> : hint ? <p className="text-xs text-fg-subtle">{hint}</p> : null}
    </div>
  );
}

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-11 w-full rounded-md border border-line-strong bg-bg-elevated px-3 text-sm text-fg outline-none transition-[border-color,box-shadow] placeholder:text-fg-subtle",
        "focus-visible:border-volt focus-visible:shadow-[0_0_0_3px_rgb(61_169_255/0.25)] focus-visible:outline-none aria-[invalid=true]:border-danger",
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn("h-11 w-full appearance-none rounded-md border border-line-strong bg-bg-elevated px-3 text-sm text-fg outline-none focus-visible:border-volt focus-visible:shadow-[0_0_0_3px_rgb(61_169_255/0.25)] focus-visible:outline-none", className)}
      {...props}
    >
      {children}
    </select>
  );
}
