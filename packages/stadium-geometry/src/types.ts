/**
 * bowl-v1 layout parameters and generated output.
 * World: metres, Y up, origin = centre of the playing surface at grass level, North = −Z, East = +X.
 * Angles: degrees clockwise from North as seen from above (0 = N, 90 = E, 180 = S, 270 = W).
 */

export type GroundSpec =
  | { kind: "FOOTBALL"; length: number; width: number } // playing area (touchline to touchline)
  | { kind: "CRICKET"; rx: number; rz: number }; // boundary ellipse semi-axes

export type BowlShape =
  | { shape: "ROUNDED_RECT"; hx: number; hz: number; corner: number } // front line of row 1 (half extents)
  | { shape: "ELLIPSE"; rx: number; rz: number };

export interface TierSpec {
  tier: number; // 1-based
  startOffset: number; // horizontal distance from the bowl front line to row 1's front edge (m)
  startHeight: number; // tread level of row 1 above the pitch (m)
  rows: number;
  rake: number; // riser height per row (m); average when `risers` is given
  /**
   * Progressive rake: riser before each row (risers[r] lifts row r+1 above row r). When present it
   * overrides the constant `rake` — this is how real stands are designed (shallow front, steeper back).
   */
  risers?: number[];
}

export interface SectionSpec {
  code: string; // "N" | "E" | ...
  name: string; // "North Stand"
  from: number; // angle (deg), may be negative to wrap through North
  to: number;
  blocksPerTier: Record<number, number>; // tier → number of blocks
  /** Per-stand row counts per tier, overriding TierSpec.rows (0 = this stand has no such tier). */
  tierRows?: Record<number, number>;
}

export type ExclusionKind = "REMOVE" | "ACCESSIBLE" | "RESTRICTED";
export interface ExclusionSpec {
  kind: ExclusionKind;
  section: string;
  tier: number;
  block: number; // 1-based block number within section+tier
  rows: [number, number]; // inclusive, 1-based
  seats?: [number, number]; // inclusive, 1-based; omitted = whole row
  reason?: string;
}

export interface LayoutParams {
  algorithm: "bowl-v1";
  stadiumCode: string; // e.g. "AUR"
  version: number; // layout version, part of every seat code
  ground: GroundSpec;
  bowl: BowlShape;
  seat: { width: number; depth: number }; // seat pitch along the row, row depth (tread)
  aisleWidth: number;
  tiers: TierSpec[];
  sections: SectionSpec[];
  exclusions?: ExclusionSpec[];
  structure: StructureSpec;
}

/** Rendering-only details (not part of seat geometry or the checksum). */
export type StadiumFeature =
  | "ARCH" // single giant arch over one stand
  | "TOWERS" // cylindrical access towers around the outside
  | "GLOW_FACADE" // illuminated cushion facade
  | "STEEL_SKIN" // metallic ribbon facade
  | "PYLONS" // tall external roof-support pylons
  | "FLOODLIGHT_TOWERS" // four corner light towers
  | "WORKS" // construction works: tower cranes + scaffolding (stadium being rebuilt)
  | "RETRACTABLE_ROOF" // sliding roof panels over the pitch (open/close)
  | "LED_RING"; // 360° video screen ring under the roof edge

export interface StructureSpec {
  roofHeight: number;
  roofOverhang: number;
  columnSpacing: number;
  roof?: "FULL" | "NONE";
  features?: StadiumFeature[];
  /** Seat paint colours (hex). Blocks cycle through them. */
  seatPalette?: string[];
  /** How the palette is applied: cycle per block (default) or one colour per tier. */
  paletteBy?: "block" | "tier" | "section" | "scatter";
  /** paletteBy "section": colour per section code (e.g. San Siro's sector colours). */
  sectionColors?: Record<string, string>;
  /** paletteBy "scatter": random mix of colours (seeded per seat); rowBias shifts the weight towards back rows. */
  scatter?: { color: string; weight: number; rowBias?: number }[];
  /** Top rows of every tier painted in another colour (fraction of the tier's rows). */
  topBand?: { fraction: number; color: string };
  /** Facade/feature accent colour (hex). */
  accent?: string;
  /** Daylight material colours (hex). */
  concreteColor?: string;
  facadeColor?: string;
  roofColor?: string;
  /** Lettering picked out in seat colours (e.g. Camp Nou's "MÉS QUE UN CLUB"). Rendering-only. */
  seatText?: SeatText[];
  /** Roof cross-section: gently curved deck (default) or flat. */
  roofShape?: "CURVED" | "FLAT";
}

export interface SeatText {
  text: string;
  /** Section code the lettering sits in. */
  section: string;
  tier: number;
  color: string;
  /** Row range within the tier (1-based, inclusive). Default: whole tier. */
  rows?: [number, number];
  /** Fraction of the stand's length used, centred. Default 0.84. */
  span?: number;
}

export const SEAT_FLAG = { ACCESSIBLE: 1, RESTRICTED: 2 } as const;

export interface GeneratedSection { code: string; name: string; index: number }

export interface GeneratedBlock {
  index: number;
  code: string; // "N1-B03"
  label: string; // "Block N1-03"
  sectionCode: string;
  sectionName: string;
  tier: number;
  number: number; // 1-based within section+tier
  seatStart: number; // index of first seat in `seats`
  seatCount: number;
  rowStart: number;
  rowCount: number;
  centroid: [number, number, number];
  facing: [number, number]; // unit vector (x, z) pointing from the block towards the field
}

export interface GeneratedRow {
  index: number;
  blockIndex: number;
  number: number; // 1 = nearest the field
  y: number; // tread level
  eyeHeight: number; // seated eye height above pitch at block centre
  distanceToField: number; // horizontal distance eye → nearest playing-area edge (m), at block centre
  cValueMm: number | null; // sightline clearance over the row in front (null for row 1)
}

export interface GeneratedSeat {
  index: number; // render index
  code: string; // "AUR-V1-N1-B03-R12-S018"
  label: string; // "North Stand · Level 1 · Block N1-03 · Row 12 · Seat 18"
  blockIndex: number;
  rowIndex: number;
  row: number;
  number: number;
  x: number; y: number; z: number; // seat centre at tread level
  yaw: number; // radians about +Y; seat front (local +Z) faces the field
  flags: number;
}

export interface GeneratedLayout {
  algorithm: "bowl-v1";
  stadiumCode: string;
  version: number;
  sections: GeneratedSection[];
  blocks: GeneratedBlock[];
  rows: GeneratedRow[];
  seats: GeneratedSeat[];
  seatCount: number;
  checksum: string; // sha-256 of the canonical seat list ("" when generated with { checksum: false })
}
