"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3, Building2, CalendarRange, CreditCard, LayoutDashboard, LogOut, Menu, ReceiptText, ScrollText, Shield, TicketPercent, Users, X, type LucideIcon,
} from "lucide-react";
import { Logo } from "@stadia/ui/components/logo";
import { cn } from "@stadia/ui/lib/cn";

const GROUPS: { label: string; items: { href: string; label: string; icon: LucideIcon }[] }[] = [
  { label: "Operate", items: [
    { href: "/", label: "Overview", icon: LayoutDashboard },
    { href: "/events", label: "Events", icon: CalendarRange },
    { href: "/bookings", label: "Bookings", icon: ReceiptText },
    { href: "/payments", label: "Payments", icon: CreditCard },
  ] },
  { label: "Configure", items: [
    { href: "/stadiums", label: "Stadiums & layouts", icon: Building2 },
    { href: "/teams", label: "Teams", icon: Users },
    { href: "/discounts", label: "Discounts", icon: TicketPercent },
  ] },
  { label: "Insight", items: [
    { href: "/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/audit", label: "Audit log", icon: ScrollText },
  ] },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  if (pathname === "/signin") return <>{children}</>;

  const nav = (
    <nav aria-label="Admin" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {GROUPS.map((g) => (
        <div key={g.label}>
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">{g.label}</p>
          <ul className="space-y-0.5">
            {g.items.map((i) => {
              const active = isActive(pathname, i.href);
              return (
                <li key={i.href}>
                  <Link href={i.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
                    className={cn("relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                      active ? "bg-white/[0.06] font-medium text-fg before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-pitch" : "text-fg-muted hover:bg-white/[0.04] hover:text-fg")}>
                    <i.icon className={cn("size-4", active && "text-pitch")} aria-hidden />{i.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-bg-elevated lg:flex">
        <div className="flex h-16 items-center border-b border-line px-5"><Link href="/" aria-label="Admin home"><Logo suffix="Admin" /></Link></div>
        {nav}
        <div className="flex items-center gap-3 border-t border-line p-4">
          <span className="flex size-8 items-center justify-center rounded-full bg-surface-3"><Shield className="size-4 text-fg-muted" aria-hidden /></span>
          <div className="min-w-0 flex-1"><p className="truncate text-sm">Not signed in</p><p className="text-xs text-fg-subtle">Admin access · Phase 3</p></div>
          <Link href="/signin" className="flex size-8 items-center justify-center rounded-md text-fg-muted hover:bg-white/5 hover:text-fg" aria-label="Sign in"><LogOut className="size-4" aria-hidden /></Link>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/85 px-4 backdrop-blur lg:hidden">
          <Link href="/"><Logo suffix="Admin" /></Link>
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="admin-mobile-nav" aria-label={open ? "Close menu" : "Open menu"}
            className="flex size-10 items-center justify-center rounded-md text-fg-muted hover:bg-white/5">{open ? <X className="size-5" /> : <Menu className="size-5" />}</button>
        </header>
        {open && <div id="admin-mobile-nav" className="border-b border-line bg-bg-elevated lg:hidden">{nav}</div>}
        <main id="main" className="mx-auto max-w-[1400px] px-4 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
