/**
 * Pure, Node + browser safe helpers that tie the 3D engine's generated seats to database inventory.
 * The DB is seeded from exactly this output; the browser regenerates it and checks `layoutHash`.
 */
// @ts-ignore — engine is plain JS-style TS (// @ts-nocheck)
import { buildLayout } from "./engine";
import { sha256Hex } from "./sha256";

export type SeatCategory = "GENERAL" | "UPPER" | "LOWER" | "PREMIUM" | "VIP" | "HOSPITALITY";
export interface EngineSeat { index: number; code: string; blockIndex: number; row: number; number: number; x: number; y: number; z: number; yaw: number; flags: number; cat: number; tierCode: string }
export interface EngineBlock { index: number; code: string; label: string; sectionCode: string; sectionName: string; tier: number; tierCode: string; seatStart: number; seatCount: number; centroid: [number, number, number] }
export interface EngineLayout { stadiumCode: string; sections: { code: string; name: string; index: number }[]; blocks: EngineBlock[]; seats: EngineSeat[]; seatCount: number }

/** Configuration key per sport for the bookable venue. */
export const ARENA_CONFIG = { FOOTBALL: "stadia-arena-football", CRICKET: "stadia-arena-cricket" } as const;
export const TIER_NAME: Record<string, string> = { L: "Lower", M: "Middle", U: "Upper", T: "Top", H: "Hospitality" };
const ENDS = new Set(["E", "W", "NE", "NW", "SE", "SW"]);

/**
 * Ticket category of a seat (deterministic):
 * hospitality tier → HOSPITALITY; lower tier at halfway (engine cat 2) → VIP; second tier near halfway
 * (cat 1), or lower-tier side-stand seats within 30 m of halfway → PREMIUM; other lower-tier seats
 * (incl. wheelchair spaces) → LOWER; upper tier behind the goals and corners → GENERAL; other upper → UPPER.
 */
export function seatCategory(seat: EngineSeat, block: EngineBlock): SeatCategory {
  if (seat.tierCode === "H") return "HOSPITALITY";
  if (seat.cat === 2) return "VIP";
  if (seat.cat === 1) return "PREMIUM";
  if (seat.tierCode === "L" && (block.sectionCode === "N" || block.sectionCode === "S") && Math.abs(seat.x) <= 30 && seat.flags === 0) return "PREMIUM";
  if (seat.tierCode === "L") return "LOWER";
  return ENDS.has(block.sectionCode) ? "GENERAL" : "UPPER";
}

export function arenaLayout(configKey: string): EngineLayout { return buildLayout(configKey) as EngineLayout; }

/** Fingerprint of seat identity + category, in engine order. Same value in Node and the browser. */
export function layoutHash(l: EngineLayout) {
  const parts: string[] = [];
  for (const s of l.seats) parts.push(`${s.code}:${seatCategory(s, l.blocks[s.blockIndex]!)}`);
  return sha256Hex(parts.join("|"));
}

/** Inventory status codes used on the wire (one byte per seat, engine order). */
export const STATUS_CODE = { AVAILABLE: 0, LOCKED: 1, BOOKED: 2, UNAVAILABLE: 3, BLOCKED: 3 } as const;
