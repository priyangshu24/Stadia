"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@stadia/ui/components/button";
import { formatINR } from "@stadia/shared";
import { api, ApiClientError } from "@/lib/api-client";

export function CancelBookingButton({ bookingId, refundPaise, deadline }: { bookingId: string; refundPaise: number; deadline: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  const cancel = async () => {
    if (!confirm(`Cancel this booking? Your tickets and QR codes stop working and ${formatINR(refundPaise)} is refunded (test mode).`)) return;
    setBusy(true);
    try { await api(`/bookings/${bookingId}/cancel`, { body: {} }); router.refresh(); }
    catch (e) { setMsg(e instanceof ApiClientError ? e.message : "Couldn't cancel"); setBusy(false); }
  };
  return (
    <div className="text-right">
      <Button variant="ghost" size="sm" onClick={cancel} disabled={busy}>{busy ? "Cancelling…" : "Cancel booking"}</Button>
      <p className="text-[11px] text-fg-subtle">Refund {formatINR(refundPaise)} until {deadline}</p>
      {msg && <p role="alert" className="text-xs text-danger">{msg}</p>}
    </div>
  );
}
