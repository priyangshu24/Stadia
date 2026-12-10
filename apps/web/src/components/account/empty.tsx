import Link from "next/link";
import { ArrowRight, Ticket } from "lucide-react";
import { buttonVariants } from "@stadia/ui/components/button";

export function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed border-line-strong px-6 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl border border-line-strong bg-surface-2"><Ticket className="size-6 text-fg-muted" aria-hidden /></span>
      <h2 className="font-display mt-5 text-xl font-semibold">{title}</h2>
      <p className="mt-2 max-w-sm text-sm text-fg-muted">{body}</p>
      <Link href="/events" className={buttonVariants({ className: "mt-6" })}>Find a match<ArrowRight /></Link>
    </div>
  );
}
