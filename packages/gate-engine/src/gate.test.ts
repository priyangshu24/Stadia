import { describe, expect, it } from "vitest";
import { buildArenaGraph, chooseGate, geofenceCheck, haversineM, localToGps, routeTo, shortestRoutes } from "./index";

const blocks = [
  { code: "N10-L", label: "Block N10 · Lower", sectionCode: "N", sectionName: "North Stand", tier: 1, centroid: [-8, 6, -60] as [number, number, number] },
  { code: "E03-U", label: "Block E03 · Upper", sectionCode: "E", sectionName: "East Stand", tier: 3, centroid: [95, 20, 0] as [number, number, number] },
];
const gates = [
  { code: "N1", name: "North Gate 1", x: 30, z: -150, stepFree: true },
  { code: "N2", name: "North Gate 2", x: -30, z: -150, stepFree: true },
  { code: "E1", name: "East Gate 1", x: 160, z: 0, stepFree: false },
];
const g = buildArenaGraph(blocks, gates, { rx: 130, rz: 115 });

describe("access graph routes", () => {
  it("finds a route from every gate to every block", () => {
    for (const gt of gates) { const r = shortestRoutes(g, `G-${gt.code}`); for (const b of blocks) expect(routeTo(g, r, `V-${b.code}`), `${gt.code}→${b.code}`).not.toBeNull(); }
  });
  it("respects the north barrier: walking distance exceeds straight-line distance", () => {
    const r = routeTo(g, shortestRoutes(g, "G-N1"), "V-N10-L")!;
    const straight = Math.hypot(30 - -8, -150 - -60);
    expect(r.distanceM).toBeGreaterThan(straight);
    expect(r.path[0]).toBe("Gate N1"); expect(r.path.at(-1)).toBe("Block N10-L");
    expect(r.walkSeconds).toBeGreaterThan(r.distanceM / 1.3);
  });
  it("step-free routing avoids stairs (upper tier via a lift) and the step gate", () => {
    const sf = routeTo(g, shortestRoutes(g, "G-N2", true), "V-E03-U")!;
    expect(sf.stepFree).toBe(true); expect(sf.path).toContain("Lift");
    expect(routeTo(g, shortestRoutes(g, "G-E1", true), "V-E03-U")).toBeNull(); // E1 has steps
  });
});

describe("chooseGate", () => {
  const route = (m: number, stepFree = true) => ({ distanceM: m, walkSeconds: m, stepFree, path: [], nodes: [] });
  it("picks the shortest route among open gates that serve the seat", () => {
    const c = chooseGate([
      { id: "1", code: "A", status: "OPEN", servesSeat: true, route: route(300), stepFreeRoute: route(300) },
      { id: "2", code: "B", status: "OPEN", servesSeat: true, route: route(120), stepFreeRoute: null },
      { id: "3", code: "C", status: "CLOSED", servesSeat: true, route: route(50), stepFreeRoute: route(50) },
      { id: "4", code: "D", status: "OPEN", servesSeat: false, route: route(10), stepFreeRoute: route(10) },
    ], false);
    expect(c?.gate.code).toBe("B");
  });
  it("requires a step-free route for accessible seats, and returns null if none", () => {
    expect(chooseGate([{ id: "2", code: "B", status: "OPEN", servesSeat: true, route: route(120), stepFreeRoute: null }, { id: "1", code: "A", status: "OPEN", servesSeat: true, route: route(300), stepFreeRoute: route(310) }], true)?.gate.code).toBe("A");
    expect(chooseGate([{ id: "2", code: "B", status: "OPEN", servesSeat: true, route: route(120), stepFreeRoute: null }], true)).toBeNull();
  });
});

describe("geo", () => {
  const origin = { lat: 20.2867, lng: 85.8187 };
  it("local metres → GPS → distance round-trips", () => {
    const p = localToGps(origin, 120, -50);
    expect(haversineM(origin, p)).toBeCloseTo(Math.hypot(120, 50), 0);
  });
  it("geofence: inside, outside, and capped accuracy tolerance", () => {
    const gate = { ...localToGps(origin, 0, -150), radiusM: 40 };
    expect(geofenceCheck(gate, localToGps(origin, 10, -150)).inside).toBe(true);
    expect(geofenceCheck(gate, localToGps(origin, 0, -80)).inside).toBe(false); // 70 m away
    expect(geofenceCheck(gate, { ...localToGps(origin, 0, -100), accuracyM: 30 }).inside).toBe(true); // 50 m, 40+30 tolerance
    expect(geofenceCheck(gate, { ...localToGps(origin, 0, -20), accuracyM: 5000 }).inside).toBe(false); // 130 m; tolerance capped at 50
  });
});
