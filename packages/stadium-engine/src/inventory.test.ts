import { describe, expect, it } from "vitest";
import { ARENA_CONFIG, arenaLayout, layoutHash, seatCategory, type SeatCategory } from "./index";

describe.each(Object.entries(ARENA_CONFIG))("STADIA Arena %s configuration", (sport, key) => {
  const l = arenaLayout(key);
  it("has unique, stable seat codes with the configuration prefix", () => {
    const codes = new Set(l.seats.map((s) => s.code));
    expect(codes.size).toBe(l.seats.length);
    expect(l.seats[0]!.code.startsWith(sport === "FOOTBALL" ? "ARF-" : "ARC-")).toBe(true);
    console.log(sport, "seats", l.seats.length, "blocks", l.blocks.length);
  });
  it("produces the same layout hash every time", () => {
    expect(layoutHash(arenaLayout(key))).toBe(layoutHash(l));
    expect(layoutHash(l)).toMatch(/^[0-9a-f]{64}$/);
  });
  it("assigns every seat a ticket category, covering the price ladder", () => {
    const counts: Partial<Record<SeatCategory, number>> = {};
    for (const s of l.seats) { const c = seatCategory(s, l.blocks[s.blockIndex]!); counts[c] = (counts[c] ?? 0) + 1; }
    console.log(sport, JSON.stringify(counts));
    for (const c of ["GENERAL", "UPPER", "LOWER", "PREMIUM", "VIP"] as const) expect(counts[c], c).toBeGreaterThan(0);
    if (sport === "FOOTBALL") expect(counts.HOSPITALITY).toBeGreaterThan(0);
  });
});
