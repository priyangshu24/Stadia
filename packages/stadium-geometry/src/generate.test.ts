import { describe, expect, it } from "vitest";
import { AURORA_ARENA, MARINA_OVAL } from "./demo-layouts";
import { FAMOUS_STADIUMS, outerFootprint } from "./famous-stadiums";
import { generateLayout, LayoutError, rowHeight } from "./generate";
import { seatViewMetrics } from "./metrics";
import { distanceToField } from "./paths";
import { sha256Hex } from "./sha256";
import { SEAT_FLAG, type GeneratedLayout, type LayoutParams } from "./types";

const aurora = generateLayout(AURORA_ARENA);
const marina = generateLayout(MARINA_OVAL);

describe("sha256", () => {
  it("matches known vectors", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256Hex("a".repeat(1000))).toBe("41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3");
  });
});

const VENUES = [
  ["Aurora Arena", AURORA_ARENA, aurora] as const,
  ["Marina Oval", MARINA_OVAL, marina] as const,
  ...FAMOUS_STADIUMS.map((f) => [f.name, f.params, generateLayout(f.params)] as const),
];

describe("famous stadium models", () => {
  it.each(FAMOUS_STADIUMS.map((f) => [f.name, f] as const))("%s outer footprint matches the researched size (±20%% measured, ±30%% estimated)", (_n, f) => {
    const o = outerFootprint(VENUES.find((v) => v[0] === f.name)![2]);
    const tol = f.refOuter.estimate ? 0.3 : 0.2;
    for (const r of [o.length / f.refOuter.length, o.width / f.refOuter.width]) { expect(r).toBeGreaterThan(1 - tol); expect(r).toBeLessThan(1 + tol); }
  });
  it.each(FAMOUS_STADIUMS.filter((f) => f.refHeight).map((f) => [f.name, f] as const))("%s height is within ±30%% of the researched height", (_n, f) => {
    let top = 0;
    for (const sec of f.params.sections) for (const t of f.params.tiers) { const rows = sec.tierRows?.[t.tier] ?? t.rows; if (rows > 0) top = Math.max(top, rowHeight(t, rows - 1)); }
    expect(top / f.refHeight!.metres).toBeGreaterThan(0.7);
    expect(top / f.refHeight!.metres).toBeLessThan(1.3);
  });
  it("per-stand tiers: stands without a tier have no seats in it", () => {
    const ot = FAMOUS_STADIUMS.find((f) => f.key === "old-trafford")!;
    const l = VENUES.find((v) => v[0] === ot.name)![2];
    expect(l.blocks.some((b) => b.sectionName === "Sir Bobby Charlton Stand" && b.tier > 1)).toBe(false);
    expect(l.blocks.some((b) => b.sectionName === "Sir Alex Ferguson Stand" && b.tier === 3)).toBe(true);
    const anf = VENUES.find((v) => v[0] === "Anfield")![2];
    expect(anf.blocks.filter((b) => b.sectionName === "The Kop").every((b) => b.tier === 1)).toBe(true);
  });
  it.each(FAMOUS_STADIUMS.map((f) => [f.name, f] as const))("%s capacity is within ±20%% of the real figure", (_n, f) => {
    const l = VENUES.find((v) => v[0] === f.name)![2];
    expect(l.seatCount / f.realCapacity).toBeGreaterThan(0.8);
    expect(l.seatCount / f.realCapacity).toBeLessThan(1.2);
  });
});

describe.each(VENUES)("%s", (_name, params, layout) => {
  it("is deterministic (same params → same checksum and seats)", () => {
    const again = generateLayout(structuredClone(params));
    expect(again.checksum).toBe(layout.checksum);
    expect(again.seats).toEqual(layout.seats);
    expect(layout.checksum).toMatch(/^[0-9a-f]{64}$/);
  });

  it("has a realistic capacity", () => {
    expect(layout.seatCount).toBeGreaterThan(20_000);
    expect(layout.seatCount).toBeLessThan(130_000);
  });

  it("gives every seat a unique code in the documented format", () => {
    const codes = new Set(layout.seats.map((s) => s.code));
    expect(codes.size).toBe(layout.seats.length);
    for (const s of layout.seats.slice(0, 500)) expect(s.code).toMatch(new RegExp(`^${params.stadiumCode}-V${params.version}-[A-Z]{1,3}\\d-B\\d{2}-R\\d{2}-S\\d{3}$`));
  });

  it("keeps render indexes, blocks and rows consistent", () => {
    layout.seats.forEach((s, i) => expect(s.index).toBe(i));
    for (const b of layout.blocks) {
      const inBlock = layout.seats.slice(b.seatStart, b.seatStart + b.seatCount);
      expect(inBlock.every((s) => s.blockIndex === b.index)).toBe(true);
      expect(layout.rows.slice(b.rowStart, b.rowStart + b.rowCount).every((r) => r.blockIndex === b.index)).toBe(true);
    }
    expect(layout.blocks.reduce((n, b) => n + b.seatCount, 0)).toBe(layout.seatCount);
  });

  it("never overlaps seats: neighbours in a row are at least one seat width apart", () => {
    const byRow = groupByRow(layout);
    for (const seats of byRow.values()) {
      const sorted = [...seats].sort((a, b) => a.number - b.number);
      for (let i = 1; i < sorted.length; i++) {
        const a = sorted[i - 1]!, b = sorted[i]!;
        if (b.number !== a.number + 1) continue; // gap from an exclusion
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(params.seat.width * 0.98);
      }
    }
  });

  it("faces every seat towards the field", () => {
    for (const s of layout.seats) {
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      const toCentre = Math.hypot(s.x, s.z);
      expect((fx * -s.x + fz * -s.z) / toCentre).toBeGreaterThan(0.5);
    }
  });

  it("numbers seats left-to-right from the fan's point of view", () => {
    const byRow = groupByRow(layout);
    let checked = 0;
    for (const seats of byRow.values()) {
      const sorted = [...seats].sort((a, b) => a.number - b.number);
      for (let i = 1; i < sorted.length && checked < 5000; i++, checked++) {
        const a = sorted[i - 1]!, b = sorted[i]!;
        // A fan facing f = (sin yaw, cos yaw) has their right hand at (−fz, fx) … (x right = −z, z right = x) in this frame.
        const rx = -Math.cos(a.yaw), rz = Math.sin(a.yaw);
        expect((b.x - a.x) * rx + (b.z - a.z) * rz).toBeGreaterThan(0);
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it("raises each row behind the one in front and keeps all seats outside the playing area", () => {
    for (const b of layout.blocks) {
      const rows = layout.rows.slice(b.rowStart, b.rowStart + b.rowCount);
      for (let i = 1; i < rows.length; i++) expect(rows[i]!.y).toBeGreaterThan(rows[i - 1]!.y);
    }
    for (const s of layout.seats) expect(distanceToField(params.ground, s.x, s.z)).toBeGreaterThan(3);
  });

  it("meets its sightline target (C ≥ 60 mm, or the documented per-stadium value) on every row", () => {
    const cs = layout.rows.map((r) => r.cValueMm).filter((c): c is number => c !== null);
    expect(cs.length).toBeGreaterThan(0);
    const target = FAMOUS_STADIUMS.find((f) => f.params === params)?.sightlineMm ?? 60;
    expect(Math.min(...cs)).toBeGreaterThanOrEqual(Math.min(60, target));
  });

  it("applies exclusions (removed seats and accessible flags)", () => {
    for (const ex of params.exclusions ?? []) {
      const block = layout.blocks.find((b) => b.sectionCode === ex.section && b.tier === ex.tier && b.number === ex.block)!;
      const seats = layout.seats.slice(block.seatStart, block.seatStart + block.seatCount)
        .filter((s) => s.row >= ex.rows[0] && s.row <= ex.rows[1] && (!ex.seats || (s.number >= ex.seats[0] && s.number <= ex.seats[1])));
      if (ex.kind === "REMOVE") expect(seats).toHaveLength(0);
      if (ex.kind === "ACCESSIBLE") { expect(seats.length).toBeGreaterThan(0); expect(seats.every((s) => s.flags & SEAT_FLAG.ACCESSIBLE)).toBe(true); }
    }
  });

  it("computes plausible seat-view metrics", () => {
    const front = layout.seats.find((s) => s.row === 1)!;
    const topTier = Math.max(...layout.blocks.map((b) => b.tier));
    const back = [...layout.seats].reverse().find((s) => s.blockIndex === layout.blocks.findLast((b) => b.tier === topTier)!.index)!;
    const mf = seatViewMetrics(layout, params.ground, front);
    const mb = seatViewMetrics(layout, params.ground, back);
    expect(mf.eyeHeight).toBeGreaterThan(1.5);
    expect(mb.eyeHeight).toBeGreaterThan(mf.eyeHeight + 10);
    expect(mb.distanceToNearEdge).toBeGreaterThan(mf.distanceToNearEdge);
    expect(mb.elevationDeg).toBeGreaterThan(mf.elevationDeg);
    expect(mf.positionLabel.length).toBeGreaterThan(3);
  });
});

describe("validation", () => {
  const bad = (patch: (p: LayoutParams) => void) => { const p = structuredClone(AURORA_ARENA); patch(p); return () => generateLayout(p); };
  it("rejects overlapping sections", () => expect(bad((p) => { p.sections[1]!.from = 40; })).toThrow(LayoutError));
  it("rejects duplicate tiers", () => expect(bad((p) => { p.tiers[1]!.tier = 1; })).toThrow(/Duplicate tier/));
  it("rejects narrow seats and aisles", () => {
    expect(bad((p) => { p.seat.width = 0.3; })).toThrow(/seat.width/);
    expect(bad((p) => { p.aisleWidth = 0.5; })).toThrow(/aisleWidth/);
  });
  it("rejects a bad stadium code", () => expect(bad((p) => { p.stadiumCode = "aurora"; })).toThrow(/stadiumCode/));
  it("changes the checksum when any seat moves", () => {
    const p = structuredClone(AURORA_ARENA); p.tiers[0]!.rake = 0.49;
    expect(generateLayout(p).checksum).not.toBe(aurora.checksum);
  });
});

function groupByRow(layout: GeneratedLayout) {
  const m = new Map<number, GeneratedLayout["seats"]>();
  for (const s of layout.seats) { const a = m.get(s.rowIndex) ?? []; a.push(s); m.set(s.rowIndex, a); }
  return m;
}

describe("stadium details", () => {
  it("seat lettering points at a real section and tier, within its rows", () => {
    for (const f of FAMOUS_STADIUMS) for (const t of f.params.structure.seatText ?? []) {
      const l = generateLayout(f.params, { checksum: false });
      const blocks = l.blocks.filter((b) => b.sectionCode === t.section && b.tier === t.tier);
      expect(blocks.length, `${f.key} ${t.text}`).toBeGreaterThan(0);
      const rows = Math.max(...blocks.map((b) => b.rowCount));
      if (t.rows) expect(t.rows[0] >= 1 && t.rows[1] <= rows && t.rows[0] < t.rows[1]).toBe(true);
    }
    expect(FAMOUS_STADIUMS.find((f) => f.key === "camp-nou")!.params.structure.seatText?.[0]?.text).toBe("MÉS QUE UN CLUB");
  });

  it("Old Trafford's north quadrants are seated and three-tier, joining the stands", () => {
    const ot = FAMOUS_STADIUMS.find((f) => f.key === "old-trafford")!;
    const l = generateLayout(ot.params, { checksum: false });
    for (const q of ["NE", "NW"]) {
      const tiers = new Set(l.blocks.filter((b) => b.sectionCode === q).map((b) => b.tier));
      expect([...tiers].sort()).toEqual([1, 2, 3]);
    }
    expect(l.blocks.some((b) => b.sectionCode === "SE" || b.sectionCode === "SW")).toBe(false);
  });
});
