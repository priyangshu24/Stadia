import { ticketTaxPaise } from "@stadia/shared";

export interface PriceLine { eventSeatId: string; category: string; pricePaise: number }
export interface Discount { kind: "PERCENT" | "FLAT"; value: number }

/**
 * Server-side price calculation (the only place totals are computed).
 * Discount is spread across seats in proportion to price (integer paise, remainder on the last seat),
 * and GST is charged on each seat's discounted price under the configurable rule.
 */
export function priceBooking(lines: PriceLine[], discount?: Discount | null) {
  const subtotal = lines.reduce((a, l) => a + l.pricePaise, 0);
  let discountTotal = !discount ? 0 : discount.kind === "PERCENT" ? Math.floor((subtotal * discount.value) / 100) : Math.min(discount.value, subtotal);
  const out = lines.map((l) => ({ ...l, discountPaise: 0, taxPaise: 0 }));
  let left = discountTotal;
  out.forEach((l, i) => {
    const share = i === out.length - 1 ? left : Math.floor((discountTotal * l.pricePaise) / Math.max(1, subtotal));
    l.discountPaise = Math.min(share, l.pricePaise); left -= l.discountPaise;
  });
  discountTotal -= left; // if rounding left anything unallocated, it isn't charged as a discount
  for (const l of out) l.taxPaise = ticketTaxPaise(l.pricePaise - l.discountPaise);
  const tax = out.reduce((a, l) => a + l.taxPaise, 0);
  return { lines: out, subtotalPaise: subtotal, discountPaise: discountTotal, taxPaise: tax, totalPaise: subtotal - discountTotal + tax };
}
