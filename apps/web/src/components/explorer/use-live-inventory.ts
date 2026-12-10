"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { layoutHash, type EngineLayout } from "@stadia/stadium-engine";
import type { GeneratedLayout } from "@stadia/stadium-geometry";
import { api } from "@/lib/api-client";
import type { BookingContext } from "./booking-context";

interface Availability { eventId: string; layout: { hash: string; seatCount: number }; statuses: string; mine: number[]; myLock: { id: string; expiresAt: string } | null }
const WS_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/**
 * Live seat availability for a booking-enabled event:
 * 1. checks the browser-generated layout against the server's fingerprint (refuses to sell on mismatch);
 * 2. loads one status byte per seat;
 * 3. applies Socket.IO changes as other fans hold/book/release seats.
 * The server stays the authority — this state is display only; holds are re-validated server-side.
 */
export function useLiveInventory(booking: BookingContext | undefined, layout: GeneratedLayout | null) {
  const [state, setState] = useState<Uint8Array | null>(null);
  const [myLock, setMyLock] = useState<Availability["myLock"]>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [lastChange, setLastChange] = useState<[number, number][] | null>(null);
  const stateRef = useRef<Uint8Array | null>(null);

  const hashOk = useMemo(() => {
    if (!booking || !layout) return null;
    return layoutHash(layout as unknown as EngineLayout) === booking.layoutHash;
  }, [booking, layout]);

  const reload = useMemo(() => async () => {
    if (!booking) return;
    try {
      const a = await api<Availability>(`/events/${booking.eventId}/seats`);
      const buf = Uint8Array.from(atob(a.statuses), (c) => c.charCodeAt(0));
      stateRef.current = buf; setState(buf); setMyLock(a.myLock); setError(null);
    } catch (e) { setError((e as Error).message); }
  }, [booking]);

  useEffect(() => {
    if (!booking || !layout || hashOk === false) { if (hashOk === false) setError("This stadium map is out of date. Refresh the page to book."); return; }
    void reload();
    const s = io(WS_URL, { path: "/socket.io", transports: ["websocket", "polling"] });
    s.on("connect", () => { setLive(true); s.emit("subscribe", { eventId: booking.eventId }); });
    s.on("disconnect", () => setLive(false));
    s.on("inventory:updated", (e: { eventId: string; changes: [number, number][] }) => {
      if (e.eventId !== booking.eventId || !stateRef.current) return;
      const next = stateRef.current.slice();
      for (const [ord, code] of e.changes) next[ord] = code;
      stateRef.current = next; setState(next); setLastChange(e.changes);
    });
    // Resync periodically in case a message was missed while disconnected.
    const t = setInterval(() => void reload(), 60_000);
    return () => { clearInterval(t); s.disconnect(); };
  }, [booking, layout, hashOk, reload]);

  return { state, myLock, error, live, lastChange, reload, hashOk };
}
