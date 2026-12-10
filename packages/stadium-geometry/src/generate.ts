import { arcAtBearing, bearing, bowlPath, distanceToField, offsetPath, pointAt, type Path } from "./paths";
import { sha256Hex } from "./sha256";
import {
  SEAT_FLAG, type GeneratedBlock, type GeneratedLayout, type GeneratedRow, type GeneratedSeat, type GeneratedSection, type LayoutParams,
} from "./types";

/** Tread height of row r (0-based) in a tier — constant rake or progressive risers. */
export function rowHeight(tier: { startHeight: number; rake: number; risers?: number[] }, r: number) {
  if (!tier.risers) return tier.startHeight + r * tier.rake;
  let y = tier.startHeight;
  for (let i = 0; i < r; i++) y += tier.risers[i] ?? tier.rake;
  return y;
}

/** Seated eye height above the tread (m). */
export const EYE_HEIGHT = 1.15;
/** Seat centre sits this far behind the front edge of its tread (m). */
const SEAT_SETBACK = 0.38;

const pad = (n: number, w: number) => String(n).padStart(w, "0");

export function tierName(tier: number) { return `Level ${tier}`; }

/**
 * Generate every section, block, row and seat for a layout. Pure and deterministic:
 * the same params always produce byte-identical output (and checksum).
 */
export function generateLayout(params: LayoutParams, opts: { checksum?: boolean } = {}): GeneratedLayout {
  validateParams(params);
  const base = bowlPath(params.bowl);
  const sections: GeneratedSection[] = params.sections.map((s, index) => ({ code: s.code, name: s.name, index }));
  const blocks: GeneratedBlock[] = [];
  const rows: GeneratedRow[] = [];
  const seats: GeneratedSeat[] = [];
  const { width: seatW, depth: rowD } = params.seat;
  const halfAisle = params.aisleWidth / 2;
  // Row curves depend only on tier + row, not on the block: build them once.
  const rowPaths = new Map<string, Path>();
  const rowPath = (tier: number, offset: number) => {
    const key = tier + ":" + offset.toFixed(4);
    let p = rowPaths.get(key);
    if (!p) { p = offsetPath(base, offset + SEAT_SETBACK); rowPaths.set(key, p); }
    return p;
  };

  for (const section of params.sections) {
    // Block boundaries: equal arc length along the bowl front within the section, expressed as bearings
    // so every row uses the same radial aisles.
    for (const tier of params.tiers) {
      const nBlocks = section.blocksPerTier[tier.tier] ?? 0;
      // A stand can have its own row count for a tier (0 = this stand has no such tier).
      const tierRows = section.tierRows?.[tier.tier] ?? tier.rows;
      if (nBlocks <= 0 || tierRows <= 0) continue;
      const s0 = arcAtBearing(base, section.from);
      let s1 = arcAtBearing(base, section.to);
      if (s1 <= s0) s1 += base.length;
      const bounds = Array.from({ length: nBlocks + 1 }, (_, i) => {
        const p = pointAt(base, s0 + ((s1 - s0) * i) / nBlocks);
        return bearing(p.x, p.z);
      });

      for (let b = 0; b < nBlocks; b++) {
        const blockNumber = b + 1;
        const code = `${section.code}${tier.tier}-B${pad(blockNumber, 2)}`;
        const block: GeneratedBlock = {
          index: blocks.length, code, label: `Block ${section.code}${tier.tier}-${pad(blockNumber, 2)}`,
          sectionCode: section.code, sectionName: section.name, tier: tier.tier, number: blockNumber,
          seatStart: seats.length, seatCount: 0, rowStart: rows.length, rowCount: 0, centroid: [0, 0, 0], facing: [0, 0],
        };
        blocks.push(block);
        let cx = 0, cy = 0, cz = 0, fx = 0, fz = 0;
        let prevEye: { d: number; h: number } | null = null;

        for (let r = 0; r < tierRows; r++) {
          const rowNumber = r + 1;
          const offset = tier.startOffset + r * rowD;
          const path: Path = rowPath(tier.tier, offset);
          const y = rowHeight(tier, r);
          let a0 = arcAtBearing(path, bounds[b]!) + halfAisle;
          let a1 = arcAtBearing(path, bounds[b + 1]!) - halfAisle;
          if (a1 <= a0) a1 += path.length;
          const count = Math.floor((a1 - a0) / seatW);

          // Sightline metrics at the block's centre for this row.
          const mid = pointAt(path, (a0 + a1) / 2);
          const eye = { d: distanceToField(params.ground, mid.x, mid.z), h: y + EYE_HEIGHT };
          let cValueMm: number | null = null;
          if (prevEye) {
            // Green Guide: C = D(N + R)/(D + T) − R, using the spectator in front (D, R), riser N, tread T.
            const D = prevEye.d, R = prevEye.h, N = y - (prevEye.h - EYE_HEIGHT), T = rowD;
            cValueMm = Math.round((D * (N + R) / (D + T) - R) * 1000);
          }
          prevEye = eye;
          const row: GeneratedRow = {
            index: rows.length, blockIndex: block.index, number: rowNumber, y,
            eyeHeight: round(eye.h), distanceToField: round(eye.d), cValueMm,
          };
          rows.push(row);
          block.rowCount++;
          if (count <= 0) continue;

          const start = a0 + ((a1 - a0) - count * seatW) / 2 + seatW / 2;
          // Traverse clockwise, number right-to-left so seat 1 is on the LEFT of a fan facing the field.
          for (let k = 0; k < count; k++) {
            const number = count - k;
            const ex = matchExclusion(params, section.code, tier.tier, blockNumber, rowNumber, number);
            if (ex === "REMOVE") continue;
            const p = pointAt(path, start + k * seatW);
            const flags = ex === "ACCESSIBLE" ? SEAT_FLAG.ACCESSIBLE : ex === "RESTRICTED" ? SEAT_FLAG.RESTRICTED : 0;
            const seat: GeneratedSeat = {
              index: seats.length,
              code: `${params.stadiumCode}-V${params.version}-${code}-R${pad(rowNumber, 2)}-S${pad(number, 3)}`,
              label: `${section.name} · ${tierName(tier.tier)} · ${block.label} · Row ${rowNumber} · Seat ${number}`,
              blockIndex: block.index, rowIndex: row.index, row: rowNumber, number,
              x: round(p.x), y: round(y), z: round(p.z), yaw: round(Math.atan2(-p.nx, -p.nz), 5), flags,
            };
            seats.push(seat);
            cx += seat.x; cy += seat.y; cz += seat.z; fx -= p.nx; fz -= p.nz;
          }
        }
        block.seatCount = seats.length - block.seatStart;
        if (block.seatCount) {
          const n = block.seatCount, fl = Math.hypot(fx, fz) || 1;
          block.centroid = [round(cx / n), round(cy / n), round(cz / n)];
          block.facing = [round(fx / fl, 5), round(fz / fl, 5)];
        }
      }
    }
  }

  const wantChecksum = opts.checksum ?? true;
  const canonical = !wantChecksum ? "" : seats.map((s) => `${s.code}|${s.x.toFixed(3)}|${s.y.toFixed(3)}|${s.z.toFixed(3)}|${s.yaw.toFixed(5)}|${s.flags}`).join("\n");
  return {
    algorithm: "bowl-v1", stadiumCode: params.stadiumCode, version: params.version,
    sections, blocks, rows, seats, seatCount: seats.length, checksum: wantChecksum ? sha256Hex(`${params.algorithm}\n${canonical}`) : "",
  };
}

function round(v: number, dp = 3) { const m = 10 ** dp; return Math.round(v * m) / m; }

function matchExclusion(p: LayoutParams, section: string, tier: number, block: number, row: number, seat: number) {
  for (const e of p.exclusions ?? []) {
    if (e.section !== section || e.tier !== tier || e.block !== block) continue;
    if (row < e.rows[0] || row > e.rows[1]) continue;
    if (e.seats && (seat < e.seats[0] || seat > e.seats[1])) continue;
    return e.kind;
  }
  return null;
}

export class LayoutError extends Error {}

export function validateParams(p: LayoutParams) {
  const err = (m: string) => { throw new LayoutError(m); };
  if (p.algorithm !== "bowl-v1") err(`Unsupported algorithm ${p.algorithm}`);
  if (!/^[A-Z]{2,5}$/.test(p.stadiumCode)) err("stadiumCode must be 2–5 capital letters");
  if (!Number.isInteger(p.version) || p.version < 1) err("version must be a positive integer");
  if (!(p.seat.width >= 0.42 && p.seat.width <= 0.7)) err("seat.width must be 0.42–0.70 m");
  if (!(p.seat.depth >= 0.7 && p.seat.depth <= 1.2)) err("seat.depth must be 0.70–1.20 m");
  if (!(p.aisleWidth >= 1.0)) err("aisleWidth must be at least 1.0 m");
  if (!p.tiers.length) err("At least one tier is required");
  const tierNos = new Set<number>();
  let prevBack = -Infinity, prevTop = -Infinity;
  for (const t of [...p.tiers].sort((a, b) => a.tier - b.tier)) {
    if (tierNos.has(t.tier)) err(`Duplicate tier ${t.tier}`);
    tierNos.add(t.tier);
    if (!(t.rows >= 1 && t.rows <= 80)) err(`Tier ${t.tier}: rows must be 1–80`);
    if (!(t.rake > 0.1 && t.rake < 0.8)) err(`Tier ${t.tier}: rake must be 0.10–0.80 m`);
    if (t.startOffset < prevBack - 16) err(`Tier ${t.tier}: overhangs the tier below by more than 16 m`);
    if (t.startHeight <= prevTop && t.startOffset < prevBack) err(`Tier ${t.tier}: collides with the tier below`);
    prevBack = t.startOffset + t.rows * p.seat.depth;
    prevTop = rowHeight(t, t.rows);
    if (t.risers && t.risers.some((n) => !(n >= 0.1 && n <= 0.8))) err(`Tier ${t.tier}: risers must be 0.10–0.80 m`);
  }
  const codes = new Set<string>();
  for (const s of p.sections) {
    if (!/^[A-Z]{1,3}$/.test(s.code)) err(`Section code "${s.code}" must be 1–3 capital letters`);
    if (codes.has(s.code)) err(`Duplicate section ${s.code}`);
    codes.add(s.code);
    const span = ((s.to - s.from) % 360 + 360) % 360;
    if (span <= 0) err(`Section ${s.code} has an empty angle range`);
    for (const [t, n] of Object.entries(s.tierRows ?? {})) if (!(n >= 0 && n <= 80)) err(`Section ${s.code}: tier ${t} rows must be 0–80`);
  }
  // Sections must not overlap (walk them by start angle).
  const spans = p.sections.map((s) => ({ c: s.code, a: ((s.from % 360) + 360) % 360, w: ((s.to - s.from) % 360 + 360) % 360 })).sort((x, y) => x.a - y.a);
  spans.forEach((s, i) => {
    const next = spans[(i + 1) % spans.length]!;
    const gap = ((next.a - s.a) % 360 + 360) % 360 || 360;
    if (spans.length > 1 && s.w > gap + 1e-9) err(`Sections ${s.c} and ${next.c} overlap`);
  });
}
