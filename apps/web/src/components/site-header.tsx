"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Menu, Ticket, UserRound, X } from "lucide-react";
import { api } from "@/lib/api-client";
import { announceSessionChange, useSession } from "@/components/session/use-session";
import { TestModeBar } from "@/components/test-mode-bar";
import { Logo } from "@stadia/ui/components/logo";
import { buttonVariants } from "@stadia/ui/components/button";
import { cn } from "@stadia/ui/lib/cn";

const NAV = [
  { href: "/events", label: "Events" },
  { href: "/stadiums", label: "Stadiums" },
  { href: "/#how", label: "How it works" },
  { href: "/#seat-view", label: "Seat view" },
];

/** Transparent over the hero, frosted once you scroll. */
export function SiteHeader({ overlay = false }: { overlay?: boolean }) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [pathname]);
  const solid = !overlay || scrolled || open;
  const { user } = useSession();
  const router = useRouter();
  const signOut = async () => { await api("/auth/logout", { method: "POST" }).catch(() => {}); announceSessionChange(); router.push("/"); router.refresh(); };
  const first = user?.name.split(" ")[0];

  return (
    <header className={cn("fixed inset-x-0 top-0 z-40 transition-[background,border-color,backdrop-filter] duration-300",
      solid ? "border-b border-line bg-bg/75 backdrop-blur-xl" : "border-b border-transparent")}>
      <TestModeBar />
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
        <Link href="/" aria-label="STADIA home"><Logo /></Link>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={pathname === n.href ? "page" : undefined}
              className={cn("rounded-md px-3 py-2 text-sm transition-colors", pathname === n.href ? "text-fg" : "text-fg-muted hover:text-fg")}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <Link href="/account" className={buttonVariants({ variant: "ghost", size: "sm" })}><Ticket />My tickets</Link>
          {user ? (
            <>
              <Link href="/account/profile" className={buttonVariants({ variant: "ghost", size: "sm" })} title={user.email}><UserRound />{first}</Link>
              <button type="button" onClick={signOut} className={buttonVariants({ variant: "ghost", size: "icon" })} aria-label="Sign out"><LogOut /></button>
            </>
          ) : user === null ? (
            <Link href="/signin" className={buttonVariants({ variant: "secondary", size: "sm" })}>Sign in</Link>
          ) : <span className="w-[72px]" aria-hidden />}
          <Link href="/events" className={buttonVariants({ size: "sm" })}>Book tickets</Link>
        </div>
        <button type="button" className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "md:hidden")} aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((o) => !o)}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" aria-label="Mobile" className="border-t border-line px-5 pb-5 pt-2 md:hidden">
          {[...NAV, { href: "/account", label: "My tickets" }, ...(user ? [] : [{ href: "/signin", label: "Sign in" }])].map((n) => (
            <Link key={n.href} href={n.href} className="block rounded-md px-2 py-3 text-base text-fg-muted hover:text-fg">{n.label}</Link>
          ))}
          {user && <button type="button" onClick={signOut} className="block w-full rounded-md px-2 py-3 text-left text-base text-fg-muted hover:text-fg">Sign out ({user.email})</button>}
          <Link href="/events" className={cn(buttonVariants({ size: "lg" }), "mt-3 w-full")}>Book tickets</Link>
        </nav>
      )}
    </header>
  );
}
