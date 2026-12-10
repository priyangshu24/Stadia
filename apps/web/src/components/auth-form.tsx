"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@stadia/ui/components/button";
import { Field, Input } from "@stadia/ui/components/input";
import { api, ApiClientError } from "@/lib/api-client";
import { announceSessionChange, type SessionUser } from "@/components/session/use-session";

/** Only same-site relative paths are allowed as a post-login destination (no open redirects). */
function safeNext(v: string | null) { return v && v.startsWith("/") && !v.startsWith("//") ? v : "/account"; }

export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const signin = mode === "signin";
  const router = useRouter();
  const params = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [show, setShow] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await submit(new FormData(e.currentTarget));
  }
  async function submit(f: FormData) {
    const body = signin
      ? { email: String(f.get("email") ?? ""), password: String(f.get("password") ?? "") }
      : { name: String(f.get("name") ?? ""), email: String(f.get("email") ?? ""), password: String(f.get("password") ?? ""), ...(f.get("phone") ? { phone: String(f.get("phone")) } : {}) };
    setBusy(true); setError(null); setFieldErrors({});
    try {
      await api<{ user: SessionUser }>(signin ? "/auth/login" : "/auth/register", { body });
      announceSessionChange();
      router.push(safeNext(params.get("next")));
      router.refresh();
    } catch (err) {
      const ae = err instanceof ApiClientError ? err : null;
      if (ae?.code === "VALIDATION" && ae.details) { const m: Record<string, string> = {}; for (const d of ae.details) m[d.path] ??= d.message; setFieldErrors(m); }
      else setError(ae?.message ?? "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  /** Development only: one click signs in as the seeded demo fan. Never rendered in production builds. */
  const demo = signin && process.env.NODE_ENV !== "production";

  return (
    <form className="mt-7 space-y-4" noValidate onSubmit={onSubmit}>
      {!signin && <Field id="name" label="Full name" error={fieldErrors.name}><Input id="name" name="name" autoComplete="name" required aria-invalid={!!fieldErrors.name} className="h-11" /></Field>}
      <Field id="email" label="Email" error={fieldErrors.email}><Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required aria-invalid={!!fieldErrors.email} className="h-11" /></Field>
      {!signin && <Field id="phone" label="Mobile number" hint="Optional, for match-day updates." error={fieldErrors.phone}><Input id="phone" name="phone" type="tel" autoComplete="tel" className="h-11" /></Field>}
      <Field id="password" label="Password" hint={signin ? undefined : "At least 10 characters, with a letter and a number."} error={fieldErrors.password}>
        <div className="relative">
          <Input id="password" name="password" type={show ? "text" : "password"} autoComplete={signin ? "current-password" : "new-password"} required aria-invalid={!!fieldErrors.password} className="h-11 pr-11" />
          <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded text-fg-subtle hover:text-fg" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Field>
      {error && <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      <Button type="submit" size="lg" className="h-11 w-full" disabled={busy}>
        {busy && <Loader2 className="animate-spin" aria-hidden />}{signin ? "Sign in" : "Create account"}
      </Button>
      {demo && (
        <p className="text-center text-xs text-fg-subtle">
          Just looking? <button type="button" disabled={busy} className="text-fg-muted underline underline-offset-4 hover:text-fg"
            onClick={() => { const f = new FormData(); f.set("email", "fan@stadia.test"); f.set("password", "StadiaDemo2026"); void submit(f); }}>Use the demo account</button>
        </p>
      )}
    </form>
  );
}
