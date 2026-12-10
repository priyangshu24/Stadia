"use client";
import { useState } from "react";
import { LocateFixed, Navigation } from "lucide-react";
import { Button } from "@stadia/ui/components/button";

const R = 6_371_008.8, rad = (d: number) => (d * Math.PI) / 180;
function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Optional customer location → distance to the assigned gate. Used only for navigation; it plays no part
 * in admission (gates verify the scanner's location, device and the QR on the server).
 * The position stays in the browser — it is never sent to STADIA.
 */
export function GateDirections({ gate }: { gate: { code: string; latitude: number; longitude: number } }) {
  const [msg, setMsg] = useState<string | null>(null);
  const locate = () => {
    if (!("geolocation" in navigator)) { setMsg("Location isn't available on this device."); return; }
    setMsg("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const d = haversine({ lat: p.coords.latitude, lng: p.coords.longitude }, { lat: gate.latitude, lng: gate.longitude });
        setMsg(d < 60 ? `You're at Gate ${gate.code}.` : `Gate ${gate.code} is about ${d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d)} m`} from you (straight line, ±${Math.round(p.coords.accuracy)} m).`);
      },
      () => setMsg("Couldn't get your location. You can still use the map link."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" onClick={locate}><LocateFixed />How far am I?</Button>
      <a className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong px-3 text-sm hover:bg-surface-2" target="_blank" rel="noopener noreferrer"
        href={`https://www.openstreetmap.org/directions?route=%3B${gate.latitude}%2C${gate.longitude}#map=18/${gate.latitude}/${gate.longitude}`}><Navigation className="size-4" aria-hidden />Open map</a>
      {msg && <p className="w-full text-xs text-fg-muted" aria-live="polite">{msg}</p>}
    </div>
  );
}
