import Link from "next/link";
import { buttonVariants } from "@stadia/ui/components/button";
import { PageShell } from "@/components/page-shell";

export default function NotFound() {
  return (
    <PageShell>
      <div className="mx-auto flex max-w-xl flex-col items-center px-5 py-28 text-center">
        <p className="font-mono text-sm text-fg-subtle">404</p>
        <h1 className="font-display mt-3 text-4xl font-semibold tracking-tight">Off the pitch.</h1>
        <p className="mt-3 text-fg-muted">We couldn&apos;t find that page. It may have moved, or the match has ended.</p>
        <Link href="/events" className={buttonVariants({ className: "mt-8" })}>Browse events</Link>
      </div>
    </PageShell>
  );
}
