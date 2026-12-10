import type { GeneratedLayout, GroundSpec } from "@stadia/stadium-geometry";

/**
 * DEMO pricing. Real prices are set per event by the admin (Phase 4) and always recalculated on the
 * server at checkout. Category depends on where the block sits relative to the pitch, and its tier.
 */
export interface PriceCategory { key: "PREMIUM" | "GOLD" | "SILVER" | "GENERAL"; name: string; color: string; base: number }

export const CATEGORIES: PriceCategory[] = [
  { key: "PREMIUM", name: "Premium", color: "#3da9ff", base: 6500 },
  { key: "GOLD", name: "Gold", color: "#ffc53d", base: 4200 },
  { key: "SILVER", name: "Silver", color: "#c9d3df", base: 2600 },
  { key: "GENERAL", name: "General", color: "#2bf07f", base: 1400 },
];

/** GST on admission to sporting events (PRD §8, to be confirmed by a tax advisor): exempt ≤ ₹500, else 18%. */
export const GST_RATE = 0.18;
export const GST_THRESHOLD = 500;

export interface VenuePricing {
  /** Category index (into CATEGORIES) per block. */
  blockCategory: Uint8Array;
  /** Price per category for this venue, whole rupees. */
  prices: number[];
}

const roundPrice = (v: number) => Math.round(v / 50) * 50;

export function venuePricing(layout: GeneratedLayout, ground: GroundSpec, factor: number): VenuePricing {
  const maxTier = Math.max(...layout.blocks.map((b) => b.tier));
  const blockCategory = new Uint8Array(layout.blocks.length);
  layout.blocks.forEach((b, i) => {
    const [x, , z] = b.centroid;
    // Angle from the pitch's cross axis: 0° = level with halfway (football) / square of the wicket (cricket), 90° = end-on.
    const along = ground.kind === "FOOTBALL" ? Math.abs(x) : Math.abs(z);
    const across = ground.kind === "FOOTBALL" ? Math.abs(z) : Math.abs(x);
    const axis = (Math.atan2(along, across) * 180) / Math.PI;
    const top = b.tier === maxTier && maxTier > 1;
    let cat: number;
    if (axis < 30 && b.tier === 1) cat = 0;
    else if (axis < 30 && !top) cat = 1;
    else if (axis < 52 && b.tier === 1) cat = 1;
    else if (axis < 52 || (axis < 70 && !top)) cat = 2;
    else cat = 3;
    blockCategory[i] = cat;
  });
  return { blockCategory, prices: CATEGORIES.map((c) => roundPrice(c.base * factor)) };
}

export function seatPrice(p: VenuePricing, layout: GeneratedLayout, seat: number) {
  const cat = p.blockCategory[layout.seats[seat]!.blockIndex]!;
  return { category: CATEGORIES[cat]!, categoryIndex: cat, price: p.prices[cat]! };
}

export function gstOn(price: number) { return price > GST_THRESHOLD ? Math.round(price * GST_RATE) : 0; }

export const inr = (v: number) => `₹${v.toLocaleString("en-IN")}`;
