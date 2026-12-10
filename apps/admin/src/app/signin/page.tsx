import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { Logo } from "@stadia/ui/components/logo";
import { Button } from "@stadia/ui/components/button";
import { Field, Input } from "@stadia/ui/components/input";
import { PhaseNote } from "@stadia/ui/components/phase-note";

export const metadata: Metadata = { title: "Admin sign in" };

export default function AdminSignIn() {
  return (
    <main id="main" className="stage-vignette flex min-h-dvh items-center justify-center px-5">
      <div className="w-full max-w-sm">
        <Logo suffix="Admin" />
        <div className="mt-8 rounded-xl border border-line bg-surface p-7">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Admin sign in</h1>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm text-fg-muted"><ShieldCheck className="size-4 text-pitch" aria-hidden />Staff accounts only. All actions are audited.</p>
          <form className="mt-6 space-y-4" noValidate>
            <Field id="email" label="Work email"><Input id="email" type="email" autoComplete="username" required /></Field>
            <Field id="password" label="Password"><Input id="password" type="password" autoComplete="current-password" required /></Field>
            <Button type="submit" size="lg" className="w-full" disabled>Sign in</Button>
          </form>
        </div>
        <PhaseNote phase={3} className="mt-4">Admin authentication and role checks.</PhaseNote>
      </div>
    </main>
  );
}
