"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, CreditCard, History, Ticket, UserRound } from "lucide-react";
import { cn } from "@stadia/ui/lib/cn";

const ITEMS = [
  { href: "/account", label: "My tickets", icon: Ticket },
  { href: "/account/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/account/bookings", label: "Bookings", icon: History },
  { href: "/account/payments", label: "Payments", icon: CreditCard },
  { href: "/account/profile", label: "Profile", icon: UserRound },
];

export function AccountNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Account" className="flex gap-1 overflow-x-auto lg:flex-col">
      {ITEMS.map((i) => {
        const active = pathname === i.href;
        return (
          <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined}
            className={cn("flex shrink-0 items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors",
              active ? "bg-surface-2 font-medium text-fg ring-1 ring-line-strong" : "text-fg-muted hover:bg-white/5 hover:text-fg")}>
            <i.icon className={cn("size-4", active && "text-pitch")} aria-hidden />{i.label}
          </Link>
        );
      })}
    </nav>
  );
}
