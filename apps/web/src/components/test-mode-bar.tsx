import { FlaskConical } from "lucide-react";

/** Shown on every page: all fixtures are fictional and every payment is a Razorpay TEST transaction. */
export function TestModeBar() {
  return (
    <div role="note" className="flex h-7 items-center justify-center gap-2 border-b border-dashed border-warn/40 bg-warn/10 px-4 text-[11px] font-semibold uppercase tracking-wider text-warn">
      <FlaskConical className="size-3.5" aria-hidden />
      <span className="truncate">Test mode · Demo events<span className="hidden sm:inline"> · No real tickets or payments</span></span>
    </div>
  );
}
