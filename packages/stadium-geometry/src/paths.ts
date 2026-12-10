import type { BowlShape, GroundSpec } from "./types";

/** A closed path sampled at (approximately) equal arc length, starting at North-centre, going clockwise. */
export interface PathSample { x: number; z: number; nx: number; nz: number; s: number }
export interface Path { samples: PathSample[]; length: number }

/** Angle (deg, clockwise from North seen from above) of a point, in [0, 360). */
export function bearing(x: number, z: number): number {
  const a = (Math.atan2(x, -z) * 180) / Math.PI;
  return (a + 360) % 360;
}

function finalize(raw: { x: number; z: number; nx: number; nz: number }[]): Path {
  let s = 0;
  const samples: PathSample[] = raw.map((p, i) => {
    if (i > 0) s += Math.hypot(p.x - raw[i - 1]!.x, p.z - raw[i - 1]!.z);
    return { ...p, s };
  });
  const last = raw[raw.length - 1]!, first = raw[0]!;
  return { samples, length: s + Math.hypot(first.x - last.x, first.z - last.z) };
}

function roundedRect(hx: number, hz: number, r: number, n: number) {
  const sx = hx - r, sz = hz - r, q = (Math.PI * r) / 2;
  const L = 4 * sx + 4 * sz + 4 * q;
  const at = (d0: number) => {
    let d = ((d0 % L) + L) % L;
    const corner = (cx: number, cz: number, a0: number, t: number) => {
      const a = a0 + (r > 0 ? t / r : 0);
      const nx = Math.cos(a), nz = Math.sin(a);
      return { x: cx + r * nx, z: cz + r * nz, nx, nz };
    };
    if (d < sx) return { x: d, z: -hz, nx: 0, nz: -1 }; d -= sx;
    if (d < q) return corner(sx, -sz, -Math.PI / 2, d); d -= q;
    if (d < 2 * sz) return { x: hx, z: -sz + d, nx: 1, nz: 0 }; d -= 2 * sz;
    if (d < q) return corner(sx, sz, 0, d); d -= q;
    if (d < 2 * sx) return { x: sx - d, z: hz, nx: 0, nz: 1 }; d -= 2 * sx;
    if (d < q) return corner(-sx, sz, Math.PI / 2, d); d -= q;
    if (d < 2 * sz) return { x: -hx, z: sz - d, nx: -1, nz: 0 }; d -= 2 * sz;
    if (d < q) return corner(-sx, -sz, Math.PI, d); d -= q;
    return { x: -sx + d, z: -hz, nx: 0, nz: -1 };
  };
  return Array.from({ length: n }, (_, i) => at((i / n) * L));
}

function ellipse(rx: number, rz: number, n: number) {
  // Dense parametric sampling, then resample to equal arc length.
  const M = n * 8;
  const pts = Array.from({ length: M + 1 }, (_, i) => {
    const t = -Math.PI / 2 + (i / M) * Math.PI * 2; // start at North (z = −rz)
    return { x: rx * Math.cos(t), z: rz * Math.sin(t) };
  });
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z));
  const L = cum[cum.length - 1]!;
  const out: { x: number; z: number; nx: number; nz: number }[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const target = (i / n) * L;
    while (cum[j + 1]! < target) j++;
    const f = (target - cum[j]!) / (cum[j + 1]! - cum[j]!);
    const x = pts[j]!.x + (pts[j + 1]!.x - pts[j]!.x) * f;
    const z = pts[j]!.z + (pts[j + 1]!.z - pts[j]!.z) * f;
    const gx = x / (rx * rx), gz = z / (rz * rz), g = Math.hypot(gx, gz);
    out.push({ x, z, nx: gx / g, nz: gz / g });
  }
  return out;
}

/** The bowl front line (row 1 front edge of tier offset 0). */
export function bowlPath(bowl: BowlShape, n = 2048): Path {
  return finalize(bowl.shape === "ROUNDED_RECT" ? roundedRect(bowl.hx, bowl.hz, bowl.corner, n) : ellipse(bowl.rx, bowl.rz, n));
}

/** Parallel curve: every sample pushed outward along its normal. Exact for these convex shapes. */
export function offsetPath(base: Path, offset: number): Path {
  return finalize(base.samples.map((p) => ({ x: p.x + p.nx * offset, z: p.z + p.nz * offset, nx: p.nx, nz: p.nz })));
}

/** Point + normal at arc length s (wrapping), linearly interpolated. */
export function pointAt(path: Path, s: number): { x: number; z: number; nx: number; nz: number } {
  const L = path.length, S = path.samples;
  const d = ((s % L) + L) % L;
  let lo = 0, hi = S.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (S[mid]!.s <= d) lo = mid; else hi = mid - 1; }
  const a = S[lo]!, b = S[(lo + 1) % S.length]!;
  const segLen = (lo + 1 < S.length ? b.s : L) - a.s;
  const f = segLen > 0 ? (d - a.s) / segLen : 0;
  const nx = a.nx + (b.nx - a.nx) * f, nz = a.nz + (b.nz - a.nz) * f, nl = Math.hypot(nx, nz) || 1;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, nx: nx / nl, nz: nz / nl };
}

/**
 * Arc length on `path` where the ray from the origin at `deg` crosses it.
 * Bearing increases monotonically along these convex paths, so binary search works.
 */
export function arcAtBearing(path: Path, deg: number): number {
  const target = ((deg % 360) + 360) % 360;
  const S = path.samples;
  const unwrapped = (i: number) => { const b = bearing(S[i]!.x, S[i]!.z); return i > S.length / 2 && b < 90 ? b + 360 : b; };
  let lo = 0, hi = S.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (unwrapped(mid) <= target) lo = mid; else hi = mid - 1; }
  const a = unwrapped(lo), nextI = (lo + 1) % S.length;
  const b = lo + 1 < S.length ? unwrapped(nextI) : 360;
  const sa = S[lo]!.s, sb = lo + 1 < S.length ? S[nextI]!.s : path.length;
  const f = b > a ? (target - a) / (b - a) : 0;
  return sa + (sb - sa) * Math.min(1, Math.max(0, f));
}

/** Horizontal distance from (x, z) to the edge of the playing area (≥ 0 outside it). */
export function distanceToField(ground: GroundSpec, x: number, z: number): number {
  if (ground.kind === "FOOTBALL") {
    const dx = Math.max(Math.abs(x) - ground.length / 2, 0), dz = Math.max(Math.abs(z) - ground.width / 2, 0);
    return Math.hypot(dx, dz);
  }
  // Radial approximation to the boundary ellipse (exact on the axes, < 1% error elsewhere for these sizes).
  const r = Math.hypot(x, z);
  if (r === 0) return 0;
  const c = x / r, s = z / r;
  const re = 1 / Math.sqrt((c * c) / (ground.rx * ground.rx) + (s * s) / (ground.rz * ground.rz));
  return Math.max(r - re, 0);
}
