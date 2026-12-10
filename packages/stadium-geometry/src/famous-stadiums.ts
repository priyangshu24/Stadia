import { bowlPath, distanceToField } from "./paths";
import type { BowlShape, ExclusionSpec, LayoutParams, StructureSpec } from "./types";

/**
 * APPROXIMATE models of well-known football stadiums, built from public facts only (capacity,
 * bowl shape, number of tiers, roof, signature features). They are NOT official seat maps:
 * block numbering, row counts and seat positions are generated, not the venue's real ones.
 * Selling real tickets for these venues needs the venue's licence and official seating plan.
 */

export interface FamousStadium {
  key: string;
  name: string;
  city: string;
  country: string;
  opened: number;
  /** Publicly reported capacity (approximate; may include standing areas). */
  realCapacity: number;
  /** One-line description of what makes it recognisable. */
  note: string;
  /** Researched outer footprint (m): OpenStreetMap outline or published figure — see docs/10-stadium-research.md. */
  refOuter: { length: number; width: number; source: string; estimate?: boolean };
  /** Researched overall height (m) and source. */
  refHeight?: { metres: number; source: string };
  /**
   * Sightline clearance the model is designed to (mm). Default 61 (modern Green Guide minimum 60). Lower
   * only where matching the real stadium's published height is impossible at 60 mm (older steep bowls).
   */
  sightlineMm?: number;
  params: LayoutParams;
}

type Side = "N" | "E" | "S" | "W";
/** Per-stand overrides: real stand name and its own row count per tier (0 = no such tier in that stand). */
type Stands = Partial<Record<Side, { name: string; rows?: Record<number, number> }>>;
type Corner = "NE" | "SE" | "SW" | "NW";
/**
 * Seated corner quadrants joining two stands (e.g. Old Trafford's NE/NW quadrants). Each is carved
 * out of the neighbouring stands, `span` degrees either side of the corner diagonal (default 10).
 */
type Corners = Partial<Record<Corner, { name: string; rows: Record<number, number>; span?: number }>>;

/**
 * Outer footprint of a generated layout: true extent from the furthest seat on one side to the
 * furthest on the other (stadiums can be asymmetric), plus ~6 m of rear concourse/facade each side.
 */
export function outerFootprint(layout: { seats: { x: number; z: number }[] }) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const s of layout.seats) { if (s.x < x0) x0 = s.x; if (s.x > x1) x1 = s.x; if (s.z < z0) z0 = s.z; if (s.z > z1) z1 = s.z; }
  return { length: x1 - x0 + 12, width: z1 - z0 + 12 };
}

interface TierIn { rows: number; rake: number; overhang?: number; lift?: number }

const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Progressive rake, the way real stands are designed: each row's riser is the smallest that gives the
 * spectator behind a C-value of cMin over the head in front (Green Guide: N = (C + R)(D + T) / D − R,
 * with D, R the front spectator's distance to the touchline and eye height, T the row depth).
 * Front rows rise gently, back rows steeply. Risers are clamped to 0.16–0.78 m; returns null if a
 * row would need more than 0.78 m (the tier must move back).
 */
function progressiveRisers(frontDistance: number, startHeight: number, rows: number, depth: number, cMin: number): number[] | null {
  const risers: number[] = [];
  let y = startHeight;
  for (let r = 1; r < rows; r++) {
    const D = frontDistance + 0.38 + (r - 1) * depth, R = y + 1.15;
    const need = ((cMin + R) * (D + depth)) / D - R;
    const n = Math.max(0.16, Math.ceil(need * 1000) / 1000);
    if (n > 0.78) return null;
    risers.push(n);
    y += n;
  }
  return risers;
}

/** Build bowl-v1 params from a few real-world-ish dimensions. */
function build(o: {
  code: string;
  bowl: BowlShape;
  tiers: TierIn[];
  blockWidth?: number; // target block width along the front of the stand (m)
  structure: StructureSpec;
  exclusions?: ExclusionSpec[];
  stands?: Stands;
  corners?: Corners;
  /** Seat pitch and row depth (m). Older stands are tighter than modern 0.5 × 0.8. */
  seat?: { width: number; depth: number };
  sightlineMm?: number;
}): LayoutParams {
  const depth = o.seat?.depth ?? 0.8;
  const hx = o.bowl.shape === "ROUNDED_RECT" ? o.bowl.hx : o.bowl.rx;
  const hz = o.bowl.shape === "ROUNDED_RECT" ? o.bowl.hz : o.bowl.rz;
  const ground = { kind: "FOOTBALL" as const, length: 105, width: 68 };
  // Closest gap between the bowl front and the pitch (worst case for sightlines).
  const front = bowlPath(o.bowl, 720).samples;
  const gap = Math.min(...front.map((p) => distanceToField(ground, p.x, p.z)));

  const tiers: LayoutParams["tiers"] = [];
  let back = 0, top = 0;
  o.tiers.forEach((t, i) => {
    let startOffset = i === 0 ? 0 : back - (t.overhang ?? 6);
    const startHeight = i === 0 ? 1.1 : top + (t.lift ?? 4.2);
    // Progressive risers giving every row ≥ 61 mm sightline clearance (Green Guide minimum 60 mm);
    // if impossible this close to the pitch, push the tier back.
    const deepest = Math.max(t.rows, ...[...Object.values(o.stands ?? {}), ...Object.values(o.corners ?? {})].map((st) => st?.rows?.[i + 1] ?? 0));
    let risers: number[] | null = null;
    for (let tries = 0; tries < 60 && !risers; tries++) {
      risers = progressiveRisers(gap + startOffset, startHeight, deepest, depth, (o.sightlineMm ?? 61) / 1000);
      if (!risers) startOffset += 1.5;
    }
    if (!risers) throw new Error(`${o.code} tier ${i + 1}: cannot meet sightlines`);
    const rake = risers.length ? risers.reduce((a, b) => a + b, 0) / risers.length : t.rake;
    tiers.push({ tier: i + 1, startOffset: round2(startOffset), startHeight: round2(startHeight), rows: t.rows, rake: round2(rake), risers });
    back = startOffset + t.rows * depth;
    top = startHeight + risers.slice(0, t.rows - 1).reduce((a, b) => a + b, 0);
  });
  const a = (Math.atan2(hx, hz) * 180) / Math.PI; // bearing of the corner diagonal
  const bw = o.blockWidth ?? 24;
  const per = (len: number) => Object.fromEntries(tiers.map((t) => [t.tier, Math.max(2, Math.round((len + t.startOffset * 1.4) / bw))]));
  return {
    algorithm: "bowl-v1",
    stadiumCode: o.code,
    version: 1,
    ground: { kind: "FOOTBALL", length: 105, width: 68 },
    bowl: o.bowl,
    seat: { width: o.seat?.width ?? 0.5, depth },
    aisleWidth: 1.2,
    tiers,
    sections: sectionsWithCorners(a, hx, hz, per, o.stands, o.corners),
    exclusions: o.exclusions ?? [],
    structure: o.structure,
  };
}

/** The four stands split at the corner diagonals, with optional seated corner quadrants carved out. */
function sectionsWithCorners(a: number, hx: number, hz: number, per: (len: number) => Record<number, number>, stands?: Stands, corners?: Corners): LayoutParams["sections"] {
  const cut = (c: Corner) => (corners?.[c] ? corners[c]!.span ?? 10 : 0);
  const sides = [
    { code: "N" as const, name: "North Stand", full: 2 * a, from: -a + cut("NW"), to: a - cut("NE"), len: 2 * hx },
    { code: "E" as const, name: "East Stand", full: 180 - 2 * a, from: a + cut("NE"), to: 180 - a - cut("SE"), len: 2 * hz },
    { code: "S" as const, name: "South Stand", full: 2 * a, from: 180 - a + cut("SE"), to: 180 + a - cut("SW"), len: 2 * hx },
    { code: "W" as const, name: "West Stand", full: 180 - 2 * a, from: 180 + a + cut("SW"), to: 360 - a - cut("NW"), len: 2 * hz },
  ];
  const out: LayoutParams["sections"] = [];
  const at: Record<Corner, number> = { NE: a, SE: 180 - a, SW: 180 + a, NW: 360 - a };
  for (const sd of sides) {
    const st = stands?.[sd.code];
    out.push({ code: sd.code, name: st?.name ?? sd.name, from: sd.from, to: sd.to, blocksPerTier: per(sd.len * ((sd.to - sd.from) / sd.full)), ...(st?.rows ? { tierRows: st.rows } : {}) });
  }
  for (const c of ["NE", "SE", "SW", "NW"] as Corner[]) {
    const q = corners?.[c];
    if (!q) continue;
    const w = cut(c);
    const blocks = Object.fromEntries(Object.keys(q.rows).map((t) => [Number(t), Math.max(1, Math.round(w / 6))]));
    out.push({ code: c, name: q.name, from: at[c] - w, to: at[c] + w, blocksPerTier: blocks, tierRows: q.rows });
  }
  return out;
}

export const FAMOUS_STADIUMS: FamousStadium[] = [
  // Local N/E/S/W stands map to real compass sides via the pitch bearing (local N = bearing − 90°).
  {
    key: "camp-nou", name: "Camp Nou", city: "Barcelona", country: "Spain", opened: 1957, realCapacity: 99354,
    note: "Europe's largest stadium, under reconstruction: lower tiers reopened, third tier and roof ring still being built (~105,000 by 2028).",
    refOuter: { length: 250, width: 220, source: "FC Barcelona official: 250 × 220 m, max height 48 m" },
    refHeight: { metres: 48, source: "FC Barcelona official (pre-rebuild)" },
    sightlineMm: 30,
    params: build({
      sightlineMm: 30, // 1957 bowl: matching its 48 m height needs steeper, older-standard sightlines
      code: "CNU", bowl: { shape: "ELLIPSE", rx: 74, rz: 53 },
      tiers: [{ rows: 28, rake: 0.42 }, { rows: 18, rake: 0.58, overhang: 14 }, { rows: 30, rake: 0.7, overhang: 14 }],
      blockWidth: 26,
      seat: { width: 0.46, depth: 0.75 },
      stands: { N: { name: "Lateral (East)" }, S: { name: "Tribuna (Main, West)" }, E: { name: "Gol Sud" }, W: { name: "Gol Nord" } },
      structure: { roof: "NONE", roofHeight: 0, roofOverhang: 0, columnSpacing: 18, seatPalette: ["#7a1f3d", "#1b3a7a", "#7a1f3d"], paletteBy: "tier", features: ["FLOODLIGHT_TOWERS", "WORKS"],
        // Yellow on the blue middle tier of the East (Lateral) stand — football ground guides / StadiumDB.
        seatText: [{ text: "MÉS QUE UN CLUB", section: "N", tier: 2, color: "#f4c430", rows: [3, 16] }], concreteColor: "#c9c4b8", facadeColor: "#d9d6cf" },
    }),
  },
  {
    key: "wembley", name: "Wembley Stadium", city: "London", country: "England", opened: 2007, realCapacity: 90000,
    note: "A three-tier bowl under a sliding roof, crowned by the 133 m arch.",
    refOuter: { length: 310, width: 270, source: "estimate from the ~1 km circumference (includes podium)", estimate: true },
    refHeight: { metres: 52, source: "roof height (Wikipedia/Populous); arch 133 m" },
    params: build({
      code: "WEM", bowl: { shape: "ROUNDED_RECT", hx: 67, hz: 49, corner: 24 },
      tiers: [{ rows: 32, rake: 0.44 }, { rows: 18, rake: 0.56, overhang: 9 }, { rows: 32, rake: 0.68, overhang: 9 }],
      structure: { roof: "FULL", roofHeight: 52, roofOverhang: 14, columnSpacing: 16, seatPalette: ["#c8102e", "#b00e28"], features: ["ARCH"], accent: "#f2f4f7", facadeColor: "#b9bec4", roofColor: "#e8ecef", concreteColor: "#a7a49c" },
    }),
  },
  {
    key: "bernabeu", name: "Santiago Bernabéu", city: "Madrid", country: "Spain", opened: 1947, realCapacity: 83186,
    note: "Four steep tiers wrapped in a stainless-steel louvre skin, under a retractable roof (2024 renovation).",
    refOuter: { length: 242, width: 219, source: "OSM block outline (may include forecourt)" },
    refHeight: { metres: 60, source: "2016 plan figure" },
    params: build({
      code: "BER", bowl: { shape: "ROUNDED_RECT", hx: 59, hz: 40, corner: 7 },
      tiers: [{ rows: 24, rake: 0.46 }, { rows: 18, rake: 0.62, overhang: 11 }, { rows: 16, rake: 0.7, overhang: 11 }, { rows: 18, rake: 0.76, overhang: 11 }],
      stands: { N: { name: "Lateral Oeste (Castellana)" }, S: { name: "Lateral Este" }, E: { name: "Fondo Norte" }, W: { name: "Fondo Sur" } },
      structure: { roof: "FULL", roofHeight: 60, roofOverhang: 10, columnSpacing: 14, seatPalette: ["#1c4fa0", "#1c4fa0", "#1c4fa0", "#12295a"], features: ["STEEL_SKIN", "RETRACTABLE_ROOF", "LED_RING"],
        seatText: [{ text: "REAL MADRID", section: "S", tier: 3, color: "#f2f2ef", rows: [2, 15] }], accent: "#cfd6df", roofColor: "#f1f2f0", concreteColor: "#a9a6a0" },
    }),
  },
  {
    key: "old-trafford", name: "Old Trafford", city: "Manchester", country: "England", opened: 1910, realCapacity: 74158,
    note: "Four separate stands close to the pitch: three-tier Sir Alex Ferguson Stand, single-tier Sir Bobby Charlton Stand.",
    refOuter: { length: 250, width: 196, source: "OSM stadium outline" },
    refHeight: { metres: 42, source: "estimate" },
    params: build({
      code: "OTR", bowl: { shape: "ROUNDED_RECT", hx: 61, hz: 42, corner: 5 },
      tiers: [{ rows: 34, rake: 0.44 }, { rows: 30, rake: 0.62, overhang: 14 }, { rows: 16, rake: 0.7, overhang: 14 }],
      stands: {
        N: { name: "Sir Alex Ferguson Stand", rows: { 1: 34, 2: 30, 3: 16 } },
        S: { name: "Sir Bobby Charlton Stand", rows: { 1: 42, 2: 0, 3: 0 } },
        W: { name: "Stretford End", rows: { 1: 34, 2: 38, 3: 0 } },
        E: { name: "East Stand", rows: { 1: 34, 2: 38, 3: 0 } },
      },
      // The 1990s–2000s quadrants that wrap the Sir Alex Ferguson Stand round into the East and West stands.
      corners: {
        NE: { name: "North-East Quadrant", rows: { 1: 34, 2: 30, 3: 16 }, span: 9 },
        NW: { name: "North-West Quadrant", rows: { 1: 34, 2: 30, 3: 16 }, span: 9 },
      },
      structure: { roof: "FULL", roofHeight: 46, roofOverhang: 9, columnSpacing: 15, seatPalette: ["#da291c", "#c2241a"],
        seatText: [
          { text: "MANCHESTER UNITED", section: "N", tier: 3, color: "#f2f2ef", rows: [2, 15] },
          { text: "STRETFORD END", section: "W", tier: 2, color: "#f2f2ef", rows: [8, 34], span: 0.8 },
        ],
        facadeColor: "#9fa5ab", roofColor: "#e4e6e8", concreteColor: "#9c9890" },
    }),
  },
  {
    key: "anfield", name: "Anfield", city: "Liverpool", country: "England", opened: 1884, realCapacity: 61276,
    note: "Tight rectangular ground: three-tier Main Stand, the single-tier Kop behind one goal.",
    refOuter: { length: 226, width: 179, source: "OSM stadium outline" },
    params: build({
      code: "ANF", bowl: { shape: "ROUNDED_RECT", hx: 57, hz: 38.5, corner: 4 },
      tiers: [{ rows: 30, rake: 0.46 }, { rows: 22, rake: 0.6, overhang: 11 }, { rows: 14, rake: 0.7, overhang: 11 }],
      stands: {
        N: { name: "Main Stand", rows: { 1: 30, 2: 22, 3: 14 } },
        S: { name: "Kenny Dalglish Stand", rows: { 1: 30, 2: 22, 3: 0 } },
        W: { name: "The Kop", rows: { 1: 50, 2: 0, 3: 0 } },
        E: { name: "Anfield Road Stand", rows: { 1: 30, 2: 22, 3: 0 } },
      },
      structure: { roof: "FULL", roofHeight: 42, roofOverhang: 8, columnSpacing: 15, seatPalette: ["#c8102e", "#b30d27"],
        seatText: [{ text: "L.F.C.", section: "W", tier: 1, color: "#f2f2ef", rows: [10, 44], span: 0.55 }],
        facadeColor: "#8f969d", roofColor: "#d9dde1", concreteColor: "#9a968e" },
    }),
  },
  {
    key: "allianz-arena", name: "Allianz Arena", city: "Munich", country: "Germany", opened: 2005, realCapacity: 75024,
    note: "A steep three-tier oval inside a facade of inflated cushions: white by day, lit red at night.",
    refOuter: { length: 258, width: 227, source: "OSM stadium outline" },
    refHeight: { metres: 50, source: "Wikipedia / Herzog & de Meuron" },
    params: build({
      code: "ALZ", bowl: { shape: "ELLIPSE", rx: 75, rz: 56 },
      tiers: [{ rows: 22, rake: 0.5 }, { rows: 18, rake: 0.64, overhang: 10 }, { rows: 24, rake: 0.76, overhang: 10 }],
      stands: { N: { name: "Osttribüne" }, S: { name: "Westtribüne" }, E: { name: "Südkurve" }, W: { name: "Nordkurve" } },
      structure: { roof: "FULL", roofHeight: 50, roofOverhang: 12, columnSpacing: 16, seatPalette: ["#dc052d", "#c40428", "#dc052d"], features: ["GLOW_FACADE"],
        seatText: [
          { text: "MIA SAN MIA", section: "N", tier: 3, color: "#f2f2ef", rows: [3, 22], span: 0.7 },
          { text: "FC BAYERN MÜNCHEN", section: "S", tier: 3, color: "#f2f2ef", rows: [3, 22] },
        ], accent: "#ff2d3c", roofColor: "#f4f6f8" },
    }),
  },
  {
    key: "signal-iduna-park", name: "Signal Iduna Park", city: "Dortmund", country: "Germany", opened: 1974, realCapacity: 81365,
    note: "Steep rectangular stands and yellow pylons; the single-tier Südtribüne is Europe's biggest terrace.",
    refOuter: { length: 238, width: 194, source: "OSM stadium outline" },
    params: build({
      code: "SIP", bowl: { shape: "ROUNDED_RECT", hx: 58, hz: 39, corner: 3 },
      tiers: [{ rows: 40, rake: 0.5 }, { rows: 30, rake: 0.66, overhang: 11 }],
      stands: {
        N: { name: "Osttribüne" }, S: { name: "Westtribüne (Main)" },
        E: { name: "Südtribüne", rows: { 1: 66, 2: 0 } }, W: { name: "Nordtribüne" },
      },
      structure: { roof: "FULL", roofHeight: 40, roofOverhang: 10, columnSpacing: 16, seatPalette: ["#fde100", "#f4d800"], features: ["PYLONS"],
        seatText: [
          { text: "BORUSSIA DORTMUND", section: "N", tier: 2, color: "#141414", rows: [4, 27] },
          { text: "BVB 09", section: "S", tier: 2, color: "#141414", rows: [4, 27], span: 0.5 },
        ], accent: "#fde100", facadeColor: "#6b7077", roofColor: "#e4e6e8" },
    }),
  },
  {
    key: "san-siro", name: "San Siro", city: "Milan", country: "Italy", opened: 1926, realCapacity: 75817,
    note: "Three tiers ringed by spiral-ramp towers carrying red roof girders.",
    refOuter: { length: 259, width: 190, source: "OSM outline length; width 190 m per Structurae" },
    params: build({
      code: "SSI", bowl: { shape: "ROUNDED_RECT", hx: 62, hz: 40, corner: 22 },
      tiers: [{ rows: 28, rake: 0.44 }, { rows: 20, rake: 0.56, overhang: 11 }, { rows: 24, rake: 0.66, overhang: 11 }],
      // The third ring covers both curves and the west grandstand only (not the east stand by the racecourse).
      stands: { N: { name: "Tribuna Rossa (West)" }, S: { name: "Tribuna Arancio (East)", rows: { 1: 28, 2: 20, 3: 0 } }, E: { name: "Curva Nord" }, W: { name: "Curva Sud" } },
      structure: { roof: "FULL", roofHeight: 52, roofOverhang: 12, columnSpacing: 18, seatPalette: ["#d52b1e", "#1f4fa3", "#f28c28", "#3a9a4a"], paletteBy: "section",
        sectionColors: { N: "#d52b1e", S: "#f07d1a", E: "#23924a", W: "#1f5fbf" }, features: ["TOWERS"], accent: "#c0272d", facadeColor: "#9e9a92", roofColor: "#e6ecef", concreteColor: "#a19d95" },
    }),
  },
  {
    key: "maracana", name: "Maracanã", city: "Rio de Janeiro", country: "Brazil", opened: 1950, realCapacity: 73139,
    note: "A single-tier oval (rebuilt 2013) under a white membrane ring roof, seats in Brazil's colours.",
    refOuter: { length: 295, width: 258, source: "roof engineer (sbp) figure" },
    params: build({
      code: "MRC", bowl: { shape: "ELLIPSE", rx: 82, rz: 63 },
      tiers: [{ rows: 66, rake: 0.42 }],
      stands: { N: { name: "Setor Oeste" }, S: { name: "Setor Leste" }, E: { name: "Setor Norte" }, W: { name: "Setor Sul" } },
      structure: { roof: "FULL", roofHeight: 32, roofOverhang: 18, columnSpacing: 18, seatPalette: ["#ffdf00", "#3f8fd6", "#f4f4f4"], paletteBy: "scatter",
        scatter: [{ color: "#fdd000", weight: 0.8, rowBias: -0.6 }, { color: "#3f8fd6", weight: 0.2, rowBias: 0.6 }, { color: "#f2f2ef", weight: 0.12 }],
        facadeColor: "#d6d6d2", roofColor: "#f7f7f5", concreteColor: "#bdb9b0" },
    }),
  },
  {
    key: "azteca", name: "Estadio Azteca", city: "Mexico City", country: "Mexico", opened: 1966, realCapacity: 87523,
    note: "A giant concrete bowl with a cantilevered roof ring; renovated for the 2026 World Cup (now Estadio Banorte).",
    refOuter: { length: 261, width: 228, source: "OSM stadium outline" },
    params: build({
      code: "AZT", bowl: { shape: "ROUNDED_RECT", hx: 64, hz: 46, corner: 26 },
      tiers: [{ rows: 34, rake: 0.42 }, { rows: 16, rake: 0.56, overhang: 8 }, { rows: 28, rake: 0.66, overhang: 8 }],
      stands: { N: { name: "Tribuna Poniente" }, S: { name: "Tribuna Oriente" }, E: { name: "Cabecera Norte" }, W: { name: "Cabecera Sur" } },
      structure: { roof: "FULL", roofHeight: 44, roofOverhang: 16, columnSpacing: 18, seatPalette: ["#e30613", "#e30613", "#e30613", "#e30613", "#e30613", "#f2f2ef"],
        topBand: { fraction: 0.22, color: "#f2f2ef" }, facadeColor: "#a8a49c", roofColor: "#d4d8dc", concreteColor: "#a39f97" },
    }),
  },
];
