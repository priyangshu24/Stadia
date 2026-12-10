/**
 * Stadium access graph + shortest routes. Nodes are gates, concourse points (two levels), stairs, lifts
 * and one vomitory (entrance) per block. Edges are walkable links with metres and a step-free flag.
 * Routes come from Dijkstra over this graph — never straight-line distance — so walls, barriers and
 * level changes are respected.
 */
export type NodeKind = "GATE" | "CONCOURSE" | "STAIR" | "LIFT" | "RAMP" | "VOMITORY";
export interface GNode { code: string; kind: NodeKind; label: string; x: number; z: number; level: number; gateCode?: string; blockCode?: string }
export interface GEdge { from: string; to: string; distanceM: number; stepFree: boolean }
export interface Graph { nodes: GNode[]; edges: GEdge[] }

export const WALK_SPEED_MPS = 1.2;
const STAIR_SECONDS_PER_LEVEL = 45;

export interface Route { distanceM: number; walkSeconds: number; stepFree: boolean; path: string[]; nodes: string[] }

/** Dijkstra from one source to every node. `stepFreeOnly` skips edges with steps. */
export function shortestRoutes(g: Graph, source: string, stepFreeOnly = false) {
  const adj = new Map<string, GEdge[]>();
  for (const e of g.edges) {
    if (stepFreeOnly && !e.stepFree) continue;
    (adj.get(e.from) ?? adj.set(e.from, []).get(e.from)!).push(e);
    (adj.get(e.to) ?? adj.set(e.to, []).get(e.to)!).push({ from: e.to, to: e.from, distanceM: e.distanceM, stepFree: e.stepFree });
  }
  const dist = new Map<string, number>([[source, 0]]), prev = new Map<string, string>(), done = new Set<string>();
  const q: [number, string][] = [[0, source]];
  while (q.length) {
    q.sort((a, b) => a[0] - b[0]);
    const [d, u] = q.shift()!;
    if (done.has(u)) continue; done.add(u);
    for (const e of adj.get(u) ?? []) {
      const nd = d + e.distanceM;
      if (nd < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, nd); prev.set(e.to, u); q.push([nd, e.to]); }
    }
  }
  return { dist, prev };
}

export function routeTo(g: Graph, r: ReturnType<typeof shortestRoutes>, target: string): Route | null {
  const d = r.dist.get(target);
  if (d === undefined) return null;
  const byCode = new Map(g.nodes.map((n) => [n.code, n]));
  const nodes: string[] = [];
  for (let c: string | undefined = target; c; c = r.prev.get(c)) nodes.unshift(c);
  const levels = nodes.reduce((acc, c, i) => (i ? acc + Math.abs(byCode.get(c)!.level - byCode.get(nodes[i - 1]!)!.level) : 0), 0);
  // Collapse consecutive identical labels ("East Concourse" × 3 → once) for display.
  const path: string[] = [];
  for (const c of nodes) { const l = byCode.get(c)!.label; if (path.at(-1) !== l) path.push(l); }
  const edgeSet = new Map<string, GEdge>(); for (const e of g.edges) { edgeSet.set(`${e.from}>${e.to}`, e); edgeSet.set(`${e.to}>${e.from}`, e); }
  const stepFree = nodes.every((c, i) => !i || edgeSet.get(`${nodes[i - 1]}>${c}`)?.stepFree !== false);
  return { distanceM: Math.round(d), walkSeconds: Math.round(d / WALK_SPEED_MPS + levels * STAIR_SECONDS_PER_LEVEL), stepFree, path, nodes };
}

/* ---------------- STADIA Arena graph generator ---------------- */

export interface GateSpec { code: string; name: string; x: number; z: number; stepFree: boolean }
export interface BlockSpec { code: string; label: string; sectionCode: string; sectionName: string; tier: number; centroid: [number, number, number] }

const STAND_OF_ANGLE = (deg: number) => ["E", "SE", "S", "SW", "W", "NW", "N", "NE"][Math.round(((deg % 360) + 360) % 360 / 45) % 8]!;
const NAME: Record<string, string> = { N: "North", S: "South", E: "East", W: "West", NE: "North-East", NW: "North-West", SE: "South-East", SW: "South-West" };
const angleOf = (x: number, z: number) => (Math.atan2(z, x) * 180) / Math.PI; // 0° = east, 90° = south (z+), −90° = north

/**
 * Builds the access graph for one layout: two concourse rings (lower level 0 behind the lower tier,
 * upper level 1 behind the upper tiers) of 24 points each, linked by stairs at 8 points and lifts at
 * 4 (step-free). The lower ring has a barrier at north halfway (team/broadcast zone) so routes there
 * must go round. Each block's vomitory joins the nearest point of its level's ring.
 */
export function buildArenaGraph(blocks: BlockSpec[], gates: GateSpec[], ring: { rx: number; rz: number }): Graph {
  const nodes: GNode[] = [], edges: GEdge[] = [];
  const N = 24, d = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  const ringNode = (lvl: number, i: number) => `C${lvl}-${i}`;
  for (const lvl of [0, 1]) {
    const k = lvl ? 1.0 : 0.86;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, x = Math.cos(a) * ring.rx * k, z = Math.sin(a) * ring.rz * k;
      nodes.push({ code: ringNode(lvl, i), kind: "CONCOURSE", label: `${NAME[STAND_OF_ANGLE(angleOf(x, z))]} Concourse${lvl ? " (Upper)" : ""}`, x, z, level: lvl });
    }
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      // Barrier on the lower concourse at north halfway (between points 17 and 18, around −90°).
      if (lvl === 0 && i === 17) continue;
      const A = nodes.find((n) => n.code === ringNode(lvl, i))!, B = nodes.find((n) => n.code === ringNode(lvl, j))!;
      edges.push({ from: A.code, to: B.code, distanceM: d(A, B), stepFree: true });
    }
  }
  for (let i = 0; i < N; i += 3) { // stairs
    const A = nodes.find((n) => n.code === ringNode(0, i))!, B = nodes.find((n) => n.code === ringNode(1, i))!;
    const s = { code: `ST-${i}`, kind: "STAIR" as const, label: "Stairs", x: (A.x + B.x) / 2, z: (A.z + B.z) / 2, level: 0 };
    nodes.push(s); edges.push({ from: A.code, to: s.code, distanceM: d(A, s), stepFree: false }, { from: s.code, to: B.code, distanceM: d(s, B) + 18, stepFree: false });
  }
  for (const i of [0, 6, 12, 18]) { // lifts at the four compass points of each ring
    const A = nodes.find((n) => n.code === ringNode(0, i))!, B = nodes.find((n) => n.code === ringNode(1, i))!;
    const l = { code: `LF-${i}`, kind: "LIFT" as const, label: "Lift", x: (A.x + B.x) / 2, z: (A.z + B.z) / 2, level: 0 };
    nodes.push(l); edges.push({ from: A.code, to: l.code, distanceM: d(A, l) + 10, stepFree: true }, { from: l.code, to: B.code, distanceM: d(l, B) + 10, stepFree: true });
  }
  const nearestRing = (lvl: number, p: { x: number; z: number }) => nodes.filter((n) => n.kind === "CONCOURSE" && n.level === lvl).sort((a, b) => d(a, p) - d(b, p))[0]!;
  for (const g of gates) {
    const n: GNode = { code: `G-${g.code}`, kind: "GATE", label: `Gate ${g.code}`, x: g.x, z: g.z, level: 0, gateCode: g.code };
    nodes.push(n);
    const c = nearestRing(0, n);
    edges.push({ from: n.code, to: c.code, distanceM: d(n, c), stepFree: g.stepFree });
  }
  for (const b of blocks) {
    const lvl = b.tier > 1 ? 1 : 0, p = { x: b.centroid[0], z: b.centroid[2] };
    const v: GNode = { code: `V-${b.code}`, kind: "VOMITORY", label: `Block ${b.code}`, x: p.x, z: p.z, level: lvl, blockCode: b.code };
    nodes.push(v);
    const c = nearestRing(lvl, p);
    edges.push({ from: v.code, to: c.code, distanceM: d(v, c), stepFree: true });
  }
  return { nodes, edges };
}
