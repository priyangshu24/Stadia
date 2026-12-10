export interface BookingSeatDto { id: string; code: string; stand: string; block: string; tier: string; row: number; seat: number; category: string; categoryLabel: string; pricePaise: number; taxPaise: number; ticket: { id: string; reference: string; status: string } | null }
export interface BookingDto {
  id: string; reference: string; status: string; createdAt: string; confirmedAt: string | null; cancelledAt: string | null; expiresAt: string;
  subtotalPaise: number; discountPaise: number; taxPaise: number; totalPaise: number; currency: string; discountCode: string | null;
  event: { id: string; code: string; title: string; startsAt: string; timezone: string; isDemo: boolean; gatesOpenAt: string; lastEntryAt: string; cancellationPolicy: { refundableUntilHours?: number; refundPercent?: number }; stadium: { name: string; city: string } };
  lock: { id: string; status: string; expiresAt: string } | null;
  seats: BookingSeatDto[];
  payments: { id: string; status: string; amountPaise: number; providerOrderId: string; providerPaymentId: string | null; method: string | null; failureReason: string | null; createdAt: string; testMode: boolean }[];
}
export interface TicketDto {
  id: string; reference: string; status: string; issuedAt: string; holderName: string;
  booking: { id: string; reference: string; status: string };
  event: { id: string; code: string; title: string; startsAt: string; timezone: string; isDemo: boolean; gatesOpenAt: string; lastEntryAt: string; stadium: { name: string; city: string } };
  seat: { code: string; stand: string; block: string; tier: string; row: number; seat: number; categoryLabel: string; accessible: boolean };
  pricePaise: number; taxPaise: number;
  bookingQr: { token: string; svg: string } | null;
}
export interface GatePassDto {
  status: "UNASSIGNED" | "ACTIVE" | "INACTIVE" | "USED";
  gate: { id: string; code: string; name: string; latitude: number; longitude: number; status: string; stepFree: boolean } | null;
  route: { distanceM: number; walkSeconds: number; walkMinutes: number; path: string[]; stepFree: boolean; assignedReason: string } | null;
  window: { opensAt: string; closesAt: string; timezone: string } | null;
  gateQr: { token: string; svg: string } | null;
}
export const STATUS_TONE: Record<string, "pitch" | "warn" | "danger" | "neutral"> = { CONFIRMED: "pitch", ISSUED: "pitch", USED: "neutral", PENDING_PAYMENT: "warn", NEEDS_REVIEW: "warn", CANCELLED: "danger", EXPIRED: "neutral", REFUNDED: "neutral", FAILED: "danger", REVOKED: "danger" };
export const STATUS_LABEL: Record<string, string> = { CONFIRMED: "Confirmed", ISSUED: "Valid", USED: "Used", PENDING_PAYMENT: "Awaiting payment", NEEDS_REVIEW: "Under review — refund issued", CANCELLED: "Cancelled", EXPIRED: "Expired", REFUNDED: "Refunded", FAILED: "Failed", REVOKED: "Revoked", PARTIALLY_REFUNDED: "Partly refunded" };
