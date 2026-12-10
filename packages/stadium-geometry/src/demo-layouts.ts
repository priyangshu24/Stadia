import type { LayoutParams } from "./types";

/**
 * DEMO layouts — original, fictional venues (not modelled on any real stadium).
 * Clearly labelled as demo wherever they are shown.
 */

/** Aurora Arena: two-tier football bowl, rounded-rectangle, ~35k seats. */
export const AURORA_ARENA: LayoutParams = {
  algorithm: "bowl-v1",
  stadiumCode: "AUR",
  version: 1,
  ground: { kind: "FOOTBALL", length: 105, width: 68 },
  bowl: { shape: "ROUNDED_RECT", hx: 52.5 + 8, hz: 34 + 8, corner: 10 },
  seat: { width: 0.5, depth: 0.85 },
  aisleWidth: 1.2,
  tiers: [
    { tier: 1, startOffset: 0, startHeight: 0.9, rows: 22, rake: 0.48 },
    { tier: 2, startOffset: 22, startHeight: 13.5, rows: 18, rake: 0.56 },
  ],
  sections: [
    { code: "N", name: "North Stand", from: -54, to: 54, blocksPerTier: { 1: 8, 2: 8 } },
    { code: "E", name: "East Stand", from: 54, to: 126, blocksPerTier: { 1: 5, 2: 5 } },
    { code: "S", name: "South Stand", from: 126, to: 234, blocksPerTier: { 1: 8, 2: 8 } },
    { code: "W", name: "West Stand", from: 234, to: 306, blocksPerTier: { 1: 5, 2: 5 } },
  ],
  exclusions: [
    // Broadcast camera platform on the halfway line, front rows of the North Stand (blocks 4–5 meet at halfway).
    { kind: "REMOVE", section: "N", tier: 1, block: 4, rows: [1, 3], seats: [10, 30], reason: "CAMERA" },
    { kind: "REMOVE", section: "N", tier: 1, block: 5, rows: [1, 3], seats: [10, 30], reason: "CAMERA" },
    // Wheelchair positions on the back row of the lower tier behind each goal.
    { kind: "ACCESSIBLE", section: "E", tier: 1, block: 3, rows: [22, 22] },
    { kind: "ACCESSIBLE", section: "W", tier: 1, block: 3, rows: [22, 22] },
  ],
  structure: { roofHeight: 37, roofOverhang: 7, columnSpacing: 14 },
};

/** Marina Oval: cricket ground, elliptical bowl with a deep lower tier, ~30k seats. */
export const MARINA_OVAL: LayoutParams = {
  algorithm: "bowl-v1",
  stadiumCode: "MAR",
  version: 1,
  ground: { kind: "CRICKET", rx: 70, rz: 65 },
  bowl: { shape: "ELLIPSE", rx: 78, rz: 73 },
  seat: { width: 0.5, depth: 0.85 },
  aisleWidth: 1.2,
  tiers: [
    { tier: 1, startOffset: 0, startHeight: 1.2, rows: 24, rake: 0.48 },
    { tier: 2, startOffset: 23, startHeight: 14, rows: 12, rake: 0.5 },
  ],
  sections: [
    { code: "N", name: "Pavilion End", from: -45, to: 45, blocksPerTier: { 1: 7, 2: 6 } },
    { code: "E", name: "East Stand", from: 45, to: 135, blocksPerTier: { 1: 7, 2: 6 } },
    { code: "S", name: "Sea End", from: 135, to: 225, blocksPerTier: { 1: 7, 2: 6 } },
    { code: "W", name: "West Stand", from: 225, to: 315, blocksPerTier: { 1: 7, 2: 6 } },
  ],
  exclusions: [
    // Sight screens behind the bowler's arm at both ends: no seats in the centre blocks of the lower tier.
    { kind: "REMOVE", section: "N", tier: 1, block: 4, rows: [1, 24], reason: "SIGHT_SCREEN" },
    { kind: "REMOVE", section: "S", tier: 1, block: 4, rows: [1, 24], reason: "SIGHT_SCREEN" },
    { kind: "ACCESSIBLE", section: "E", tier: 1, block: 4, rows: [24, 24] },
    { kind: "ACCESSIBLE", section: "W", tier: 1, block: 4, rows: [24, 24] },
  ],
  structure: { roofHeight: 30, roofOverhang: 6, columnSpacing: 16 },
};

export const DEMO_LAYOUTS = {
  aurora: { params: AURORA_ARENA, name: "Aurora Arena", city: "Demo city", sport: "FOOTBALL" as const },
  marina: { params: MARINA_OVAL, name: "Marina Oval", city: "Demo city", sport: "CRICKET" as const },
};
export type DemoVenueKey = keyof typeof DEMO_LAYOUTS;
