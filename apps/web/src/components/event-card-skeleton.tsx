import { CalendarDays, MapPin } from "lucide-react";
import { Skeleton } from "@stadia/ui/components/skeleton";

/** Wireframe of an event card: real structure, no real values (events load from the catalogue in Phase 4). */
export function EventCardSkeleton() {
  return (
    <article aria-hidden className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="relative aspect-[16/9] bg-gradient-to-br from-surface-2 to-bg-elevated">
        <div className="absolute inset-0 flex items-center justify-center gap-6">
          <Skeleton className="size-14 rounded-full" />
          <span className="font-display text-sm font-semibold text-fg-subtle">VS</span>
          <Skeleton className="size-14 rounded-full" />
        </div>
        <Skeleton className="absolute left-3 top-3 h-5 w-16 rounded-full" />
      </div>
      <div className="space-y-3 p-5">
        <Skeleton className="h-5 w-3/4" />
        <div className="flex items-center gap-2 text-fg-subtle"><CalendarDays className="size-3.5" /><Skeleton className="h-3.5 w-32" /></div>
        <div className="flex items-center gap-2 text-fg-subtle"><MapPin className="size-3.5" /><Skeleton className="h-3.5 w-40" /></div>
        <div className="flex items-center justify-between border-t border-line pt-4">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-8 w-28 rounded-md" />
        </div>
      </div>
    </article>
  );
}
