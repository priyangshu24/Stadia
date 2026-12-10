"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Keyboard, LocateFixed, LogOut, MapPinOff, RefreshCw, ScanLine, ShieldCheck, Smartphone, XCircle } from "lucide-react";
import jsQR from "jsqr";
import { Button } from "@stadia/ui/components/button";
import { Field, Input } from "@stadia/ui/components/input";
import { cn } from "@stadia/ui/lib/cn";
import { api, ApiError, deviceStore } from "@/lib/api";

type Role = "SUPER_ADMIN" | "GATE_MANAGER" | "GATE_STAFF" | string;
interface User { id: string; name: string; email: string; role: Role }
interface Dashboard { device: { code: string; name: string }; gate: { code: string; name: string; status: string; latitude: number; longitude: number; geofenceRadiusM: number; stadium: string }; counts: { granted: number; denied: number }; recent: { id: string; result: string; message: string; scannedAt: string; ticketRef: string | null }[] }
interface Decision { result: "GRANTED" | "DENIED"; reason: string | null; message: string; ticket: { reference: string; match: string; stand: string; block: string; row: number; seat: number; category: string; assignedGate: { code: string; name: string } | null } | null; distanceM: number | null }
interface Fix { lat: number; lng: number; accuracy: number; at: number }
const STAFF: Role[] = ["GATE_STAFF", "GATE_MANAGER", "SUPER_ADMIN"];

const rad = (d: number) => (d * Math.PI) / 180;
const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => 2 * 6_371_008.8 * Math.asin(Math.sqrt(Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2));

function feedback(ok: boolean) {
  try { navigator.vibrate?.(ok ? 120 : [120, 80, 120, 80, 220]); } catch { /* not supported */ }
  try {
    const ctx = new AudioContext(), o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = ok ? 880 : 220; o.type = ok ? "sine" : "square"; g.gain.value = 0.15;
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + (ok ? 0.18 : 0.5));
  } catch { /* no audio */ }
}

export function ScannerApp() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [device, setDevice] = useState<{ code: string; secret: string } | null>(null);
  const [dash, setDash] = useState<Dashboard | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [fix, setFix] = useState<Fix | null>(null);
  const [geoErr, setGeoErr] = useState<string | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [mode, setMode] = useState<"idle" | "camera" | "manual">("idle");
  const [busy, setBusy] = useState(false);
  const fixRef = useRef<Fix | null>(null);

  useEffect(() => { setDevice(deviceStore.get()); api<{ user: User | null }>("/auth/session").then((r) => setUser(r.user), () => setUser(null)); }, []);
  const loadDash = useCallback(async () => {
    if (!device) return;
    try { setDash(await api<Dashboard>("/gate/dashboard", { device })); setErr(null); }
    catch (e) { setErr((e as Error).message); if (e instanceof ApiError && e.status === 403) setDash(null); }
  }, [device]);
  useEffect(() => { if (user && device && STAFF.includes(user.role)) void loadDash(); }, [user, device, loadDash]);
  useEffect(() => {
    if (!("geolocation" in navigator)) { setGeoErr("This device has no location service."); return; }
    const id = navigator.geolocation.watchPosition(
      (p) => { const f = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, at: Date.now() }; fixRef.current = f; setFix(f); setGeoErr(null); },
      (e) => setGeoErr(e.code === 1 ? "Location permission denied — scans will be refused." : "Waiting for a location fix…"),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  const verify = useCallback(async (token: string) => {
    if (!device || busy) return;
    setBusy(true);
    const f = fixRef.current;
    try {
      const d = await api<Decision>("/gate/verify", { device, body: { token, idempotencyKey: crypto.randomUUID(), ...(f ? { latitude: f.lat, longitude: f.lng, accuracyM: f.accuracy } : {}) } });
      setDecision(d); feedback(d.result === "GRANTED"); void loadDash();
    } catch (e) {
      // Fail closed: if the server can't be reached or refuses, the screen says DENIED.
      setDecision({ result: "DENIED", reason: (e as ApiError).code ?? "ERROR", message: (e as Error).message, ticket: null, distanceM: null }); feedback(false);
    } finally { setBusy(false); setMode("idle"); }
  }, [device, busy, loadDash]);

  if (user === undefined) return <Centered><RefreshCw className="size-6 animate-spin text-fg-muted" /></Centered>;
  if (!user) return <SignIn onDone={setUser} />;
  if (!STAFF.includes(user.role)) return <Centered><XCircle className="size-10 text-danger" /><p className="mt-3 text-center">This account ({user.email}) isn&apos;t gate staff.</p><SignOutBtn /></Centered>;
  if (!device) return <DeviceSetup onDone={(d) => { deviceStore.set(d); setDevice(d); }} />;

  const dist = dash && fix ? metres(fix, { lat: dash.gate.latitude, lng: dash.gate.longitude }) : null;
  const inside = dist !== null && dash ? dist <= dash.gate.geofenceRadiusM + Math.min(fix!.accuracy, 50) : null;

  return (
    <main className="mx-auto flex min-h-[calc(100dvh-28px)] max-w-md flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <div><p className="font-display text-lg font-semibold">{dash ? `Gate ${dash.gate.code}` : "Gate scanner"}</p><p className="text-xs text-fg-muted">{dash ? `${dash.gate.name} · ${dash.gate.stadium}` : device.code} · {user.name}</p></div>
        <SignOutBtn />
      </header>
      {err && <p role="alert" className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm">{err} <button className="ml-2 underline" onClick={() => { deviceStore.clear(); setDevice(null); }}>Re-register device</button></p>}
      {dash && (
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Gate" value={dash.gate.status} tone={dash.gate.status === "OPEN" ? "ok" : "bad"} />
          <Stat label="Admitted 24h" value={String(dash.counts.granted)} />
          <Stat label="Denied 24h" value={String(dash.counts.denied)} tone={dash.counts.denied ? "warn" : undefined} />
        </div>
      )}
      <div className={cn("flex items-center gap-2 rounded-md border px-3 py-2 text-xs", inside ? "border-pitch/40 bg-pitch/10" : "border-warn/40 bg-warn/10")}>
        {fix ? <LocateFixed className="size-4 shrink-0" aria-hidden /> : <MapPinOff className="size-4 shrink-0" aria-hidden />}
        <span aria-live="polite">{geoErr ?? (dist === null ? "Getting location…" : inside ? `Inside gate zone · ${Math.round(dist)} m from gate (±${Math.round(fix!.accuracy)} m)` : `Outside gate zone · ${Math.round(dist)} m away — scans will be refused`)}</span>
      </div>

      {mode === "camera" ? <CameraScan onToken={verify} onCancel={() => setMode("idle")} /> : mode === "manual" ? <ManualEntry onToken={verify} onCancel={() => setMode("idle")} busy={busy} /> : (
        <div className="grid gap-3">
          <Button size="lg" className="h-20 text-lg" onClick={() => setMode("camera")} disabled={!dash || busy}><ScanLine className="size-6" />Scan gate QR</Button>
          <Button variant="secondary" onClick={() => setMode("manual")} disabled={!dash || busy}><Keyboard />Enter code manually</Button>
        </div>
      )}

      {dash && (
        <section aria-label="Recent scans" className="mt-2">
          <div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Recent scans</h2><button className="text-xs text-fg-muted" onClick={loadDash}>Refresh</button></div>
          <ul className="mt-2 divide-y divide-line rounded-md border border-line">
            {dash.recent.length ? dash.recent.slice(0, 10).map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <span className={r.result === "GRANTED" ? "text-pitch" : "text-danger"}>{r.result === "GRANTED" ? "✓" : "✗"} {r.message}</span>
                <span className="shrink-0 text-fg-subtle">{r.ticketRef ?? "—"} · {new Date(r.scannedAt).toLocaleTimeString()}</span>
              </li>
            )) : <li className="px-3 py-3 text-xs text-fg-muted">No scans yet.</li>}
          </ul>
        </section>
      )}
      {decision && <Result d={decision} onClose={() => setDecision(null)} />}
    </main>
  );
}

function Result({ d, onClose }: { d: Decision; onClose: () => void }) {
  const ok = d.result === "GRANTED";
  useEffect(() => { const t = setTimeout(onClose, ok ? 3500 : 6000); return () => clearTimeout(t); }, [ok, onClose]);
  return (
    <button type="button" onClick={onClose} className={cn("fixed inset-0 z-50 flex flex-col items-center justify-center p-6 text-center", ok ? "bg-emerald-600" : "bg-red-700")} aria-live="assertive">
      {ok ? <CheckCircle2 className="size-24 text-white" /> : <XCircle className="size-24 text-white" />}
      <p className="font-display mt-4 text-4xl font-bold text-white">{ok ? "ACCESS GRANTED" : "ACCESS DENIED"}</p>
      {!ok && <p className="mt-3 text-xl font-semibold text-white">{d.message}</p>}
      {d.ticket && (
        <div className="mt-6 w-full max-w-sm rounded-xl bg-black/25 p-4 text-left text-white">
          <p className="text-sm opacity-80">{d.ticket.match}</p>
          <p className="mt-1 text-2xl font-semibold">{d.ticket.stand}</p>
          <p className="text-lg">Block {d.ticket.block} · Row {d.ticket.row} · Seat {d.ticket.seat}</p>
          <p className="mt-2 text-sm opacity-90">{d.ticket.category} · Ticket {d.ticket.reference}</p>
          {d.ticket.assignedGate && <p className="mt-1 text-sm font-semibold">Assigned gate: {d.ticket.assignedGate.code} — {d.ticket.assignedGate.name}</p>}
        </div>
      )}
      <p className="mt-8 text-sm text-white/80">Tap to scan the next ticket</p>
    </button>
  );
}

function CameraScan({ onToken, onCancel }: { onToken: (t: string) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [msg, setMsg] = useState("Starting camera…");
  useEffect(() => {
    let stream: MediaStream | null = null, raf = 0, done = false;
    const detector = "BarcodeDetector" in window ? new (window as unknown as { BarcodeDetector: new (o: object) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector({ formats: ["qr_code"] }) : null;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        const v = video.current!; v.srcObject = stream; await v.play(); setMsg("Point at the gate-entry QR");
        const loop = async () => {
          if (done) return;
          let text: string | null = null;
          if (v.readyState >= 2) {
            if (detector) { const r = await detector.detect(v).catch(() => []); text = r[0]?.rawValue ?? null; }
            else {
              const c = canvas.current!, w = (c.width = v.videoWidth), h = (c.height = v.videoHeight), ctx = c.getContext("2d", { willReadFrequently: true })!;
              ctx.drawImage(v, 0, 0, w, h); text = jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data ?? null;
            }
          }
          if (text) { done = true; onToken(text); return; }
          raf = requestAnimationFrame(() => void loop());
        };
        void loop();
      } catch { setMsg("Camera unavailable. Allow camera access, or enter the code manually."); }
    })();
    return () => { done = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [onToken]);
  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-xl border border-line bg-black">
        <video ref={video} className="aspect-square w-full object-cover" muted playsInline />
        <div className="pointer-events-none absolute inset-10 rounded-lg border-2 border-volt/80" aria-hidden />
        <canvas ref={canvas} className="hidden" />
      </div>
      <p className="text-center text-sm text-fg-muted" aria-live="polite"><Camera className="mr-1 inline size-4" />{msg}</p>
      <Button variant="secondary" className="w-full" onClick={onCancel}>Cancel</Button>
    </div>
  );
}

function ManualEntry({ onToken, onCancel, busy }: { onToken: (t: string) => void; onCancel: () => void; busy: boolean }) {
  const [v, setV] = useState("");
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (v.trim()) onToken(v.trim()); }}>
      <Field id="token" label="Gate code (starts with STG_)" hint="Same checks as scanning. Use only when the QR can't be read."><Input id="token" value={v} onChange={(e) => setV(e.target.value)} autoComplete="off" spellCheck={false} autoFocus /></Field>
      <div className="grid grid-cols-2 gap-2"><Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button><Button type="submit" disabled={busy || !v.trim()}>Verify</Button></div>
    </form>
  );
}

function SignIn({ onDone }: { onDone: (u: User) => void }) {
  const [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  return (
    <Centered>
      <ShieldCheck className="size-10 text-pitch" />
      <h1 className="font-display mt-3 text-2xl font-semibold">Gate staff sign-in</h1>
      <form className="mt-6 w-full max-w-sm space-y-3" onSubmit={async (e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); setErr(null);
        try { const r = await api<{ user: User }>("/auth/login", { body: { email: f.get("email"), password: f.get("password") } }); onDone(r.user); }
        catch (x) { setErr((x as Error).message); setBusy(false); }
      }}>
        <Field id="email" label="Email"><Input id="email" name="email" type="email" autoComplete="username" required /></Field>
        <Field id="password" label="Password"><Input id="password" name="password" type="password" autoComplete="current-password" required /></Field>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={busy}>Sign in</Button>
      </form>
    </Centered>
  );
}

function DeviceSetup({ onDone }: { onDone: (d: { code: string; secret: string }) => void }) {
  const [err, setErr] = useState<string | null>(null);
  return (
    <Centered>
      <Smartphone className="size-10 text-volt" />
      <h1 className="font-display mt-3 text-2xl font-semibold">Register this device</h1>
      <p className="mt-2 max-w-sm text-center text-sm text-fg-muted">Enter the device ID and secret issued by your gate manager. The device is bound to one gate.</p>
      <form className="mt-6 w-full max-w-sm space-y-3" onSubmit={async (e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget);
        const d = { code: String(f.get("code")).trim().toUpperCase(), secret: String(f.get("secret")) };
        try { await api("/gate/dashboard", { device: d }); onDone(d); } catch (x) { setErr((x as Error).message); }
      }}>
        <Field id="code" label="Device ID"><Input id="code" name="code" placeholder="DEV-N1-01" required autoCapitalize="characters" /></Field>
        <Field id="secret" label="Device secret"><Input id="secret" name="secret" type="password" required /></Field>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
        <Button type="submit" size="lg" className="w-full">Register device</Button>
      </form>
    </Centered>
  );
}

function SignOutBtn() {
  return <Button variant="ghost" size="sm" onClick={async () => { await api("/auth/logout", { method: "POST" }).catch(() => {}); location.reload(); }}><LogOut />Sign out</Button>;
}
function Centered({ children }: { children: React.ReactNode }) { return <main className="flex min-h-[calc(100dvh-28px)] flex-col items-center justify-center p-6">{children}</main>; }
function Stat({ label, value, tone }: { label: string; value: string; tone?: "ok" | "bad" | "warn" }) {
  return <div className="rounded-md border border-line bg-surface p-2"><p className="text-[10px] uppercase tracking-wider text-fg-subtle">{label}</p><p className={cn("font-display text-lg font-semibold", tone === "ok" && "text-pitch", tone === "bad" && "text-danger", tone === "warn" && "text-warn")}>{value}</p></div>;
}
