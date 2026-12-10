"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { arcAtBearing, bowlPath, pointAt, rowHeight, type LayoutParams, type Path } from "@stadia/stadium-geometry";

type Profile = [number, number][];

/** Sweep a 2D profile [offset from bowl front, height] around the whole bowl as a closed ring. */
export function sweep(params: LayoutParams, profile: Profile, samples = 360) {
  const path = bowlPath(params.bowl, samples).samples;
  return sweepPoints(path, profile, true);
}

function sweepPoints(path: { x: number; z: number; nx: number; nz: number }[], profile: Profile, closed: boolean, uvRepeat?: number) {
  const pos: number[] = [], idx: number[] = [], uv: number[] = [];
  const P = profile.length;
  path.forEach((p, i) => profile.forEach(([off, y], j) => {
    pos.push(p.x + p.nx * off, y, p.z + p.nz * off);
    if (uvRepeat) uv.push((i / Math.max(1, path.length - 1)) * uvRepeat, j / Math.max(1, P - 1));
  }));
  const n = closed ? path.length : path.length - 1;
  for (let i = 0; i < n; i++) {
    const a = i * P, b = ((i + 1) % path.length) * P;
    for (let j = 0; j < P - 1; j++) idx.push(a + j, b + j, a + j + 1, b + j, b + j + 1, a + j + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (uvRepeat) g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Points along the bowl front between two bearings (one stand), ~1 sample per 1.5 m. */
function rangeSamples(base: Path, from: number, to: number) {
  const s0 = arcAtBearing(base, from);
  let s1 = arcAtBearing(base, to);
  if (s1 <= s0) s1 += base.length;
  const n = Math.max(12, Math.ceil((s1 - s0) / 1.5));
  return { pts: Array.from({ length: n + 1 }, (_, i) => pointAt(base, s0 + ((s1 - s0) * i) / n)), length: s1 - s0 };
}

/**
 * Roof deck cross-section from the leading edge (front) to the back wall. CURVED: rises towards the back
 * with a gentle convex camber, like most cantilever roofs; FLAT: straight slope.
 */
function roofProfile(front: number, back: number, h: number, shape: "CURVED" | "FLAT" = "CURVED"): Profile {
  if (shape === "FLAT") return [[front, h], [back, h + 3.5]];
  const n = 10, rise = 3.5, camber = Math.min(2.4, (back - front) * 0.05);
  return Array.from({ length: n + 1 }, (_, i) => { const k = i / n; return [front + (back - front) * k, h + rise * k + camber * Math.sin(Math.PI * k)] as [number, number]; });
}

/** Stepped tread/riser profile under a tier's seats. */
function tierProfile(params: LayoutParams, t: LayoutParams["tiers"][number], rows: number): Profile {
  const d = params.seat.depth;
  const out: Profile = [[t.startOffset - 0.4, t.tier === 1 ? 0 : t.startHeight - 3.2], [t.startOffset - 0.4, t.startHeight]];
  for (let r = 0; r < rows; r++) {
    const off = t.startOffset + r * d, y = rowHeight(t, r);
    out.push([off, y], [off + d, y]);
    if (r < rows - 1) out.push([off + d, rowHeight(t, r + 1)]);
  }
  const last = out[out.length - 1]!;
  out.push([last[0] + 1.6, last[1]], [last[0] + 1.6, t.tier === 1 ? 0 : last[1] - 3]);
  return out;
}

/** Each stand's tiers (with its own row counts), depth and height. */
export function standShapes(params: LayoutParams) {
  return params.sections.map((sec) => {
    const tiers = params.tiers.map((t) => ({ t, rows: sec.tierRows?.[t.tier] ?? t.rows })).filter((x) => x.rows > 0);
    let back = 0, top = 0;
    for (const { t, rows } of tiers) { back = Math.max(back, t.startOffset + rows * params.seat.depth + 1.6); top = Math.max(top, rowHeight(t, rows)); }
    return { sec, tiers, back, top };
  });
}

export function useStructureMetrics(params: LayoutParams) {
  return useMemo(() => {
    const stands = standShapes(params);
    return { back: Math.max(...stands.map((s) => s.back)), top: Math.max(...stands.map((s) => s.top)) };
  }, [params]);
}

/** Solid cross-section (ground → tiers → top of the outer wall) used to close a stand's open ends. */
function standSilhouette(params: LayoutParams, stand: ReturnType<typeof standShapes>[number]): Profile {
  const pts: Profile = [[-0.4, 0], [-0.4, params.tiers[0]!.startHeight]];
  for (const { t, rows } of stand.tiers) {
    pts.push([t.startOffset, t.startHeight], [t.startOffset + rows * params.seat.depth, rowHeight(t, rows)]);
  }
  pts.push([stand.back + 0.4, stand.top + 2.5], [stand.back + 0.4, 0]);
  return pts;
}

function capGeometry(profile: Profile, at: { x: number; z: number; nx: number; nz: number }) {
  const shape = new THREE.Shape(profile.map(([o, y]) => new THREE.Vector2(o, y)));
  const g = new THREE.ShapeGeometry(shape);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) { const o = p.getX(i), y = p.getY(i); p.setXYZ(i, at.x + at.nx * o, y, at.z + at.nz * o); }
  g.computeVertexNormals();
  return g;
}

/**
 * Outer-wall texture: horizontal concourse bands with openings at each tier level, pilasters between.
 * v runs 0 (ground) → 1 (top of wall); u repeats around the bowl.
 */
function facadeTexture(params: LayoutParams, height: number, base: string) {
  const W = 256, H = 512;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  const y = (m: number) => H - (m / height) * H;
  const levels = [3.5, ...params.tiers.slice(1).map((t) => t.startHeight - 2)];
  for (const lv of levels) {
    const top = y(lv + 2.6), bottom = y(lv);
    g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(0, top, W, bottom - top);
    g.fillStyle = base; for (let x = 0; x < W; x += 32) g.fillRect(x, top, 6, bottom - top);
    g.fillStyle = "rgba(255,255,255,0.12)"; g.fillRect(0, top - 3, W, 3);
  }
  g.strokeStyle = "rgba(0,0,0,0.12)"; g.lineWidth = 1;
  for (let x = 0; x < W; x += 32) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

const merge = (list: THREE.BufferGeometry[]) => {
  if (!list.length) return null;
  const nonIdx = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const m = mergeGeometries(nonIdx)!;
  list.forEach((g) => g.dispose()); nonIdx.forEach((g) => g.dispose());
  m.computeVertexNormals();
  return m;
};

export function Structure({ params, day = false, roofSolid = false }: { params: LayoutParams; day?: boolean; roofSolid?: boolean }) {
  // Day: real materials (light concrete, venue facade/roof colours). Night: dark silhouettes under floodlights.
  const concrete = day ? params.structure.concreteColor ?? "#9b978e" : "#1a1f27";
  const roofCol = day ? params.structure.roofColor ?? "#dfe3e8" : "#1b2430";
  const { top } = useStructureMetrics(params);

  const geos = useMemo(() => {
    const base = bowlPath(params.bowl, 2048);
    const stands = standShapes(params);
    const varied = params.sections.some((s) => s.tierRows);
    const hasRoof = params.structure.roof !== "NONE";
    const topMax = Math.max(...stands.map((s) => s.top));
    const concreteParts: THREE.BufferGeometry[] = [], facadeParts: THREE.BufferGeometry[] = [], roofParts: THREE.BufferGeometry[] = [];
    const trussParts: THREE.BufferGeometry[] = [];
    const edgeParts: THREE.BufferGeometry[] = [], rimParts: THREE.BufferGeometry[] = [], fasciaParts: THREE.BufferGeometry[] = [];
    const columns: { x: number; z: number; h: number }[] = [];

    for (const st of stands) {
      const { pts, length } = rangeSamples(base, st.sec.from, st.sec.to);
      // Stepped concrete under each tier of this stand.
      for (const { t, rows } of st.tiers) concreteParts.push(sweepPoints(pts, tierProfile(params, t, rows), false));
      // LED fascia under each upper tier.
      for (const { t } of st.tiers.filter((x) => x.t.tier > 1)) fasciaParts.push(sweepPoints(pts, [[t.startOffset - 0.45, t.startHeight - 2.6], [t.startOffset - 0.45, t.startHeight - 0.2]], false));
      // Outer wall at this stand's own depth and height.
      const perimeter = length + 2 * Math.PI * (st.back + 0.4) * (length / base.length);
      facadeParts.push(sweepPoints(pts, [[st.back + 0.4, 0], [st.back + 0.4, st.top + 2.5]], false, perimeter / 8));
      // Close the stand's ends where neighbouring stands differ (separate-stand grounds).
      if (varied) { const sil = standSilhouette(params, st); facadeParts.push(capGeometry(sil, pts[0]!), capGeometry(sil, pts[pts.length - 1]!)); }
      if (hasRoof) {
        // Each stand's roof sits just above its own top (lower stands get lower roofs).
        const roofH = varied ? st.top + 6 + Math.max(0, params.structure.roofHeight - topMax - 6) * (st.top / topMax) : Math.max(params.structure.roofHeight, topMax + 6);
        const front = (st.tiers.find((x) => x.t.tier > 1) ?? st.tiers[0]!).t.startOffset - params.structure.roofOverhang;
        roofParts.push(sweepPoints(pts, roofProfile(front, st.back + 3, roofH, params.structure.roofShape), false));
        edgeParts.push(sweepPoints(pts, [[front - 0.3, roofH - 0.25], [front, roofH + 0.15]], false));
        // Leading-edge truss: a deep triangular girder carrying the cantilever's front edge.
        trussParts.push(sweepPoints(pts, [[front + 0.6, roofH - 0.05], [front + 2.2, roofH - 2.4], [front + 3.8, roofH + 0.1], [front + 0.6, roofH - 0.05]], false));
        // Rear back-span girder over the outer wall.
        trussParts.push(sweepPoints(pts, [[st.back - 1, roofH + 3.2], [st.back + 0.6, roofH + 1.2], [st.back + 2.2, roofH + 3.4], [st.back - 1, roofH + 3.2]], false));
        const n = Math.max(2, Math.round(length / params.structure.columnSpacing));
        for (let i = 0; i <= n; i++) { const p = pts[Math.round((i / n) * (pts.length - 1))]!; columns.push({ x: p.x + p.nx * (st.back + 1.6), z: p.z + p.nz * (st.back + 1.6), h: roofH + 3 }); }
      } else {
        rimParts.push(sweepPoints(pts, [[st.back - 0.2, st.top + 2.3], [st.back + 0.6, st.top + 2.6]], false));
      }
    }
    const pitchSkirt = sweep(params, [[-0.4, 0.01], [-0.4, params.tiers[0]!.startHeight]], 240);
    return {
      truss: merge(trussParts), concrete: merge(concreteParts), facade: merge(facadeParts), roof: merge(roofParts), roofEdge: merge(edgeParts),
      rim: merge(rimParts), fascia: merge(fasciaParts), pitchSkirt, columns,
    };
  }, [params]);
  useEffect(() => () => { [geos.truss, geos.concrete, geos.facade, geos.roof, geos.roofEdge, geos.rim, geos.fascia, geos.pitchSkirt].forEach((g) => g?.dispose()); }, [geos]);

  const facadeTex = useMemo(() => facadeTexture(params, top + 2.5, params.structure.facadeColor ?? "#a8a49b"), [params, top]);
  useEffect(() => () => facadeTex.dispose(), [facadeTex]);

  const colMesh = useMemo(() => {
    const g = new THREE.BoxGeometry(0.8, 1, 0.8); g.translate(0, 0.5, 0);
    const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: day ? "#7b8087" : "#0e1217", metalness: 0.5, roughness: 0.5 }), Math.max(1, geos.columns.length));
    const o = new THREE.Object3D();
    geos.columns.forEach((c, i) => { o.position.set(c.x, 0, c.z); o.scale.set(1, c.h, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.count = geos.columns.length;
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    return m;
  }, [geos, day]);
  useEffect(() => () => { colMesh.geometry.dispose(); (colMesh.material as THREE.Material).dispose(); }, [colMesh]);

  return (
    <group>
      {geos.concrete && <mesh geometry={geos.concrete}><meshStandardMaterial color={concrete} roughness={0.88} flatShading side={THREE.DoubleSide} /></mesh>}
      <mesh geometry={geos.pitchSkirt}><meshStandardMaterial color="#0c2a19" emissive="#2bf07f" emissiveIntensity={0.18} side={THREE.DoubleSide} /></mesh>
      {geos.fascia && <mesh geometry={geos.fascia}><meshStandardMaterial color="#0b2a1a" emissive="#2bf07f" emissiveIntensity={0.55} side={THREE.DoubleSide} /></mesh>}
      {geos.facade && (
        <mesh geometry={geos.facade}>
          {day ? <meshStandardMaterial key="facade-day" map={facadeTex} roughness={0.9} side={THREE.DoubleSide} />
            : <meshStandardMaterial key="facade-night" map={facadeTex} color="#3a4048" roughness={0.9} side={THREE.DoubleSide} />}
        </mesh>
      )}
      {geos.roof && <mesh geometry={geos.roof} renderOrder={2}>{roofSolid
          ? <meshStandardMaterial key="roof-solid" color={roofCol} metalness={0.35} roughness={0.5} side={THREE.DoubleSide} />
          : <meshStandardMaterial key="roof-glass" color={day ? "#3b4652" : roofCol} metalness={0.4} roughness={0.4} transparent opacity={day ? 0.2 : 0.3} depthWrite={false} side={THREE.DoubleSide} />}</mesh>}
      {geos.truss && <mesh geometry={geos.truss}><meshStandardMaterial color={day ? "#c9ced4" : "#1d2530"} metalness={0.6} roughness={0.45} side={THREE.DoubleSide} /></mesh>}
      {geos.roofEdge && <mesh geometry={geos.roofEdge}><meshStandardMaterial color="#dff3ff" emissive="#bfe6ff" emissiveIntensity={day ? 0.6 : 2.2} side={THREE.DoubleSide} /></mesh>}
      {geos.rim && <mesh geometry={geos.rim}><meshStandardMaterial color="#dff3ff" emissive="#bfe6ff" emissiveIntensity={day ? 0.4 : 1.6} side={THREE.DoubleSide} /></mesh>}
      <primitive object={colMesh} />
    </group>
  );
}
