import Link from "next/link";
import { Logo } from "@stadia/ui/components/logo";

const COLS = [
  { title: "Book", links: [{ href: "/events", label: "All events" }, { href: "/events?sport=football", label: "Football" }, { href: "/events?sport=cricket", label: "Cricket" }] },
  { title: "Your account", links: [{ href: "/account", label: "My tickets" }, { href: "/account/payments", label: "Payments" }, { href: "/account/profile", label: "Profile" }] },
  { title: "Help", links: [{ href: "/#how", label: "How it works" }, { href: "/#seat-view", label: "Seat view" }, { href: "/#trust", label: "Booking guarantee" }] },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-bg-elevated">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-fg-muted">Explore the stadium. Choose your view. Select your seat. Book your experience.</p>
        </div>
        {COLS.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <p className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">{c.title}</p>
            <ul className="mt-4 space-y-2.5">
              {c.links.map((l) => <li key={l.href}><Link href={l.href} className="text-sm text-fg-muted transition-colors hover:text-fg">{l.label}</Link></li>)}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-7xl px-5 py-6 text-xs text-fg-subtle sm:px-8">© {new Date().getFullYear()} STADIA · Test mode: no real tickets or payments. STADIA Arena fixtures are fictional; real stadiums are unofficial approximate models and real fixtures are shown for demonstration only. Not affiliated with any club, league or venue.</p>
      </div>
    </footer>
  );
}
