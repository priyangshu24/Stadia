import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { cn } from "@stadia/ui/lib/cn";

export function PageShell({ children, className, footer = true }: { children: React.ReactNode; className?: string; footer?: boolean }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className={cn("min-h-[70vh] pt-[92px]", className)}>{children}</main>
      {footer && <SiteFooter />}
    </>
  );
}

export function PageHeading({ eyebrow, title, description, children }: { eyebrow?: string; title: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6">
      <div className="max-w-2xl">
        {eyebrow && <p className="text-sm font-medium text-pitch">{eyebrow}</p>}
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 text-fg-muted">{description}</p>}
      </div>
      {children}
    </div>
  );
}
