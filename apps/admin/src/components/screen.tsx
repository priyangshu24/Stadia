import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Skeleton } from "@stadia/ui/components/skeleton";

export function Screen({ title, description, crumbs, actions, children }: {
  title: string; description?: string; crumbs?: { href: string; label: string }[]; actions?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <>
      {crumbs && (
        <nav aria-label="Breadcrumb" className="mb-3">
          <ol className="flex flex-wrap items-center gap-1 text-xs text-fg-subtle">
            {crumbs.map((c) => <li key={c.href} className="flex items-center gap-1"><Link href={c.href} className="hover:text-fg">{c.label}</Link><ChevronRight className="size-3" aria-hidden /></li>)}
            <li aria-current="page" className="text-fg-muted">{title}</li>
          </ol>
        </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <div className="mt-6">{children}</div>
    </>
  );
}

/** Data table wireframe: real column headers, placeholder rows. */
export function TableWireframe({ columns, rows = 5, minWidth = 760 }: { columns: string[]; rows?: number; minWidth?: number }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-left text-sm" style={{ minWidth }}>
        <thead className="bg-surface-2 text-xs uppercase tracking-wider text-fg-subtle">
          <tr>{columns.map((c) => <th key={c} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">{c}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line bg-surface" aria-hidden>
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r}>{columns.map((c, i) => <td key={c} className="px-4 py-4"><Skeleton className={i === 0 ? "h-4 w-32" : "h-4 w-16"} /></td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, body, action }: { icon: React.ComponentType<{ className?: string }>; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-line-strong px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-xl border border-line-strong bg-surface-2"><Icon className="size-5 text-fg-muted" /></span>
      <h2 className="font-display mt-4 text-lg font-semibold">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-fg-muted">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
