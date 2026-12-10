"use client";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as THREE from "three";
import { bowlPath, type LayoutParams } from "@stadia/stadium-geometry";
import { sweep, useStructureMetrics } from "./structure";

/** Signature architecture per venue (rendering only). Simplified, approximate shapes. */
export function Features({ params, day = false, roofClosed = false }: { params: LayoutParams; day?: boolean; roofClosed?: boolean }) {
  const feats = params.structure.features ?? [];
  const { back, top } = useStructureMetrics(params);
  const ext = params.bowl.shape === "ROUNDED_RECT" ? { hx: params.bowl.hx, hz: params.bowl.hz } : { hx: params.bowl.rx, hz: params.bowl.rz };
  const roofH = Math.max(params.structure.roofHeight, top + 6);
  const accent = params.structure.accent ?? "#ffffff";
  // Inner edge of the roof (offset from the bowl front), matching Structure's roof.
  const t2 = params.tiers.find((t) => t.tier > 1) ?? params.tiers[0]!;
  const roofFront = t2.startOffset - params.structure.roofOverhang;
  const roofed = params.structure.roof !== "NONE";
  return (
    <group>
      {feats.includes("ARCH") && <Arch hx={ext.hx + back} hz={ext.hz} roofH={roofH} color={accent} />}
      {feats.includes("TOWERS") && <Towers params={params} back={back} roofH={roofH} accent={accent} ext={ext} />}
      {feats.includes("GLOW_FACADE") && <Facade params={params} back={back} height={roofH + 3.5} kind="glow" accent={day ? "#f4f6f8" : accent} day={day} />}
      {feats.includes("STEEL_SKIN") && <Facade params={params} back={back} height={roofH + 3.5} kind="steel" accent={accent} day={day} />}
      {feats.includes("PYLONS") && <Pylons ext={ext} back={back} roofH={roofH} color={accent} />}
      {feats.includes("FLOODLIGHT_TOWERS") && <FloodlightTowers ext={ext} back={back} top={top} day={day} />}
      {feats.includes("WORKS") && <Works params={params} ext={ext} back={back} top={top} />}
      {feats.includes("RETRACTABLE_ROOF") && <RetractableRoof ext={ext} front={roofFront} roofH={roofH} closed={roofClosed} />}
      {feats.includes("LED_RING") && <LedRing params={params} front={roofFront} roofH={roofH} day={day} />}
      {roofed && !feats.includes("LED_RING") && <Scoreboards ext={ext} front={roofFront} roofH={roofH} day={day} />}
    </group>
  );
}

/** One giant arch over the north side, leaning outwards (Wembley: 133 m high, 315 m span, 7 m tube, 22° lean). */
function Arch({ hx, hz, roofH, color }: { hx: number; hz: number; roofH: number; color: string }) {
  const geo = useMemo(() => {
    const half = Math.max(157.5, hx + 10), peak = 133, lean = Math.tan((22 * Math.PI) / 180), pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const t = -1 + (2 * i) / 64;
      const y = peak * (1 - t * t);
      pts.push(new THREE.Vector3(t * half, y, -hz * 0.2 - y * lean));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 200, 3.5, 14, false);
  }, [hx, hz, roofH]);
  // Support cables fanning from the arch down to the north roof's leading edge and back edge.
  const cables = useMemo(() => {
    const half = Math.max(157.5, hx + 10), peak = 133, lean = Math.tan((22 * Math.PI) / 180), list: Bar[] = [];
    for (let i = 6; i <= 58; i += 3) {
      const t = -1 + (2 * i) / 64, y = peak * (1 - t * t), x = t * half, z = -hz * 0.2 - y * lean;
      if (y < roofH + 4) continue;
      list.push([x, y, z, x * 0.45, roofH, -hz - 6], [x, y, z, x * 0.55, roofH - 2, -hz - 40]);
    }
    return barsGeometry(list, 0.18);
  }, [hx, hz, roofH]);
  useEffect(() => () => { geo.dispose(); cables?.dispose(); }, [geo, cables]);
  return (
    <group>
      <mesh geometry={geo}><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} metalness={0.4} roughness={0.35} /></mesh>
      {cables && <mesh geometry={cables}><meshStandardMaterial color="#d9dde2" metalness={0.7} roughness={0.4} /></mesh>}
    </group>
  );
}

/** Cylindrical spiral-ramp towers around the outside + red roof girders (San Siro-style). */
function Towers({ params, back, roofH, accent, ext }: { params: LayoutParams; back: number; roofH: number; accent: string; ext: { hx: number; hz: number } }) {
  const towers = useMemo(() => {
    const ox = ext.hx + back + 9, oz = ext.hz + back + 9;
    void params;
    return [
      { x: -ox, z: -oz * 0.3 }, { x: -ox, z: oz * 0.3 },       // west short side
      { x: ox, z: -oz * 0.3 }, { x: ox, z: oz * 0.3 },         // east short side
      { x: -ox * 0.45, z: oz }, { x: 0, z: oz }, { x: ox * 0.45, z: oz }, // one long side
    ];
  }, [params, back, ext]);
  const helix = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 200; i++) { const a = i * 0.32; pts.push(new THREE.Vector3(Math.cos(a) * 7.4, (i / 200) * (roofH - 2), Math.sin(a) * 7.4)); }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 400, 0.45, 6, false);
  }, [roofH]);
  useEffect(() => () => helix.dispose(), [helix]);
  const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  const gx = ext.hx + back + 10, gz = ext.hz + back + 10;
  return (
    <group>
      {towers.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]}>
          <mesh position-y={roofH / 2}><cylinderGeometry args={[6.2, 6.2, roofH, 20, 1, true]} /><meshStandardMaterial color="#8d8a84" roughness={0.9} side={THREE.DoubleSide} /></mesh>
          <mesh geometry={helix}><meshStandardMaterial color="#b9b6b0" roughness={0.7} /></mesh>
        </group>
      ))}
      {corner.map(([sx, sz], i) => (
        <group key={`c${i}`} position={[sx * gx, 0, sz * gz]}>
          <mesh position-y={(roofH + 14) / 2}><cylinderGeometry args={[8, 8, roofH + 14, 24]} /><meshStandardMaterial color="#8d8a84" roughness={0.9} /></mesh>
          <mesh geometry={helix} scale={[1.12, (roofH + 12) / (roofH - 2), 1.12]}><meshStandardMaterial color="#b9b6b0" roughness={0.7} /></mesh>
        </group>
      ))}
      {/* Red girders across the roof */}
      {[-1, 1].map((sz) => <mesh key={`gx${sz}`} position={[0, roofH + 10, sz * gz]}><boxGeometry args={[2 * gx, 5, 3]} /><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.25} /></mesh>)}
      {[-1, 1].map((sx) => <mesh key={`gz${sx}`} position={[sx * gx, roofH + 10, 0]}><boxGeometry args={[3, 5, 2 * gz]} /><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.25} /></mesh>)}
    </group>
  );
}

function facadeTexture(kind: "glow" | "steel", accent: string) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const g = c.getContext("2d")!;
  if (kind === "glow") {
    // Rows of inflated diamond cushions.
    g.fillStyle = "#1a0306"; g.fillRect(0, 0, 512, 256);
    const w = 64, h = 64;
    for (let y = -1; y < 5; y++) for (let x = -1; x < 9; x++) {
      const cx = x * w + (y % 2 ? w / 2 : 0), cy = y * h + h / 2;
      const grd = g.createRadialGradient(cx, cy, 2, cx, cy, w * 0.55);
      grd.addColorStop(0, "#ffffff"); grd.addColorStop(0.35, accent); grd.addColorStop(1, "#3a0a10");
      g.fillStyle = grd;
      g.beginPath(); g.moveTo(cx, cy - h / 2 + 3); g.lineTo(cx + w / 2 - 3, cy); g.lineTo(cx, cy + h / 2 - 3); g.lineTo(cx - w / 2 + 3, cy); g.closePath(); g.fill();
    }
  } else {
    // Horizontal steel ribbons with light gaps.
    g.fillStyle = "#0c0f13"; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 16; i++) {
      const y = i * 16 + 3, grd = g.createLinearGradient(0, y, 0, y + 10);
      grd.addColorStop(0, "#f2f5f8"); grd.addColorStop(1, accent);
      g.fillStyle = grd; g.fillRect(0, y, 512, 10);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Full-height outer skin wrapped around the bowl. */
function Facade({ params, back, height, kind, accent, day }: { params: LayoutParams; back: number; height: number; kind: "glow" | "steel"; accent: string; day: boolean }) {
  const { geo, tex } = useMemo(() => {
    const geo = sweep(params, [[back + 2, 0], [back + 2, height * 0.55], [back - 1, height]], 360);
    // UVs: u around the bowl, v up the facade.
    const pos = geo.attributes.position!, uv = new Float32Array(pos.count * 2), P = 3;
    for (let i = 0; i < pos.count; i++) { uv[i * 2] = (Math.floor(i / P) / 360) * 48; uv[i * 2 + 1] = (i % P) / (P - 1) * 4; }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return { geo, tex: facadeTexture(kind, accent) };
  }, [params, back, height, kind, accent]);
  useEffect(() => () => { geo.dispose(); tex.dispose(); }, [geo, tex]);
  return kind === "glow"
    ? <mesh geometry={geo}><meshStandardMaterial map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={day ? 0.15 : 1.4} side={THREE.DoubleSide} /></mesh>
    : <mesh geometry={geo}><meshStandardMaterial map={tex} metalness={0.75} roughness={0.3} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.18} side={THREE.DoubleSide} /></mesh>;
}

/** Tall external pylons holding the roof (Dortmund-style). */
function Pylons({ ext, back, roofH, color }: { ext: { hx: number; hz: number }; back: number; roofH: number; color: string }) {
  // Signal Iduna Park: 8 pylons, 62 m high, two on each side.
  const spots: [number, number][] = [];
  for (const sz of [-1, 1]) for (const fx of [-0.4, 0.4]) spots.push([fx * (ext.hx + back), sz * (ext.hz + back + 8)]);
  for (const sx of [-1, 1]) for (const fz of [-0.4, 0.4]) spots.push([sx * (ext.hx + back + 8), fz * (ext.hz + back)]);
  const h = Math.max(62, roofH + 12);
  return (
    <group>
      {spots.map(([x, z], i) => (
        <group key={i}>
          <mesh position={[x, h / 2, z]}><boxGeometry args={[2.4, h, 2.4]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.3} /></mesh>
          {/* Boom reaching in over the roof edge */}
          <mesh position={[x * 0.9, h - 1, z * 0.9]} rotation-y={Math.atan2(x, z)}><boxGeometry args={[1.2, 1.2, Math.hypot(x, z) * 0.22]} /><meshStandardMaterial color={color} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** Four corner floodlight masts (for open-air bowls). */
function FloodlightTowers({ ext, back, top, day }: { ext: { hx: number; hz: number }; back: number; top: number; day: boolean }) {
  const h = top + 30;
  return (
    <group>
      {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz], i) => {
        const x = sx! * (ext.hx + back * 0.55), z = sz! * (ext.hz + back * 0.55);
        return (
          <group key={i}>
            <mesh position={[x, h / 2, z]}><cylinderGeometry args={[0.9, 1.6, h, 10]} /><meshStandardMaterial color="#2d333b" /></mesh>
            <mesh position={[x * 0.97, h, z * 0.97]} rotation-y={Math.atan2(x, z)}><boxGeometry args={[12, 7, 1]} /><meshStandardMaterial color="#ffffff" emissive="#eaf4ff" emissiveIntensity={day ? 0.1 : 2.4} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

type Bar = [number, number, number, number, number, number];
/** Merge thin square beams between point pairs into one geometry. */
function barsGeometry(list: Bar[], r: number) {
  if (!list.length) return null;
  const up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion();
  const parts = list.map(([x1, y1, z1, x2, y2, z2]) => {
    a.set(x1, y1, z1); b.set(x2, y2, z2);
    const len = a.distanceTo(b), g = new THREE.BoxGeometry(r * 2, len, r * 2);
    q.setFromUnitVectors(up, b.clone().sub(a).normalize());
    g.applyQuaternion(q); g.translate((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    return g;
  });
  const m = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return m;
}

/**
 * Construction works (stadium being rebuilt): four tower cranes outside the bowl, scaffolding on the
 * outer wall of the top tier, and the steel roof ring on its columns, still without a roof deck.
 */
function Works({ params, ext, back, top }: { params: LayoutParams; ext: { hx: number; hz: number }; back: number; top: number }) {
  const geos = useMemo(() => {
    const path = bowlPath(params.bowl, 160).samples;
    const scaffold: Bar[] = [], steel: Bar[] = [];
    const off = back + 3;
    path.forEach((p, i) => {
      const n = path[(i + 1) % path.length]!;
      const ax = p.x + p.nx * off, az = p.z + p.nz * off, bx = n.x + n.nx * off, bz = n.z + n.nz * off;
      if (i % 2 === 0) scaffold.push([ax, top - 14, az, ax, top + 4, az]);
      for (const y of [top - 12, top - 7, top - 2, top + 3]) scaffold.push([ax, y, az, bx, y, bz]);
      // Roof ring columns and the ring itself.
      const rx = p.x + p.nx * (back + 1.5), rz = p.z + p.nz * (back + 1.5), sx = n.x + n.nx * (back + 1.5), sz = n.z + n.nz * (back + 1.5);
      if (i % 5 === 0) steel.push([rx, 0, rz, rx, top + 10, rz]);
      steel.push([rx, top + 10, rz, sx, top + 10, sz]);
    });
    const cranes: Bar[] = [];
    const yellow: THREE.BufferGeometry[] = [];
    const R = Math.max(ext.hx, ext.hz) + back;
    [[-1.1, 0.5, 92], [0.9, -0.85, 98], [0.35, 1.05, 88], [-0.55, -1.0, 84]].forEach(([fx, fz, h]) => {
      const x = fx! * R, z = fz! * R * 0.85, jibDir = Math.atan2(-z, -x);
      const mast = new THREE.BoxGeometry(2.2, h!, 2.2); mast.translate(x, h! / 2, z); yellow.push(mast);
      const jib = new THREE.BoxGeometry(64, 1.8, 1.8); jib.translate(20, 0, 0); jib.rotateY(-jibDir); jib.translate(x, h!, z); yellow.push(jib);
      const tip = new THREE.Vector3(50, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), -jibDir);
      cranes.push([x, h! + 7, z, x + tip.x, h! + 0.9, z + tip.z], [x, h! + 7, z, x - tip.x * 0.22, h! + 0.9, z - tip.z * 0.22]);
      const hook = new THREE.Vector3(34, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), -jibDir);
      cranes.push([x + hook.x, h!, z + hook.z, x + hook.x, h! - 30, z + hook.z]);
    });
    const y = mergeGeometries(yellow)!; yellow.forEach((g) => g.dispose());
    return { scaffold: barsGeometry(scaffold, 0.12), steel: barsGeometry(steel, 0.45), cables: barsGeometry(cranes, 0.15), yellow: y };
  }, [params, ext, back, top]);
  useEffect(() => () => { Object.values(geos).forEach((g) => g?.dispose()); }, [geos]);
  return (
    <group>
      {geos.scaffold && <mesh geometry={geos.scaffold}><meshStandardMaterial color="#c98a2e" roughness={0.7} /></mesh>}
      {geos.steel && <mesh geometry={geos.steel}><meshStandardMaterial color="#8a8d92" metalness={0.6} roughness={0.5} /></mesh>}
      <mesh geometry={geos.yellow}><meshStandardMaterial color="#e2b021" roughness={0.6} /></mesh>
      {geos.cables && <mesh geometry={geos.cables}><meshStandardMaterial color="#1b1d21" /></mesh>}
    </group>
  );
}

/** Retractable roof: panels slide from stacks at both ends to close the opening over the pitch. */
function RetractableRoof({ ext, front, roofH, closed }: { ext: { hx: number; hz: number }; front: number; roofH: number; closed: boolean }) {
  const PANELS = 10;
  const spanX = 2 * (ext.hx + front) + 4, w = spanX / PANELS, depth = 2 * (ext.hz + front) + 6;
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const k = useRef(closed ? 1 : 0);
  const target = (i: number, t: number) => {
    const side = i < PANELS / 2 ? -1 : 1, j = i < PANELS / 2 ? i : PANELS - 1 - i;
    const shut = { x: -spanX / 2 + w * (i + 0.5), y: roofH + 1.2 };
    const open = { x: side * (spanX / 2 + w * 0.6), y: roofH + 1.6 + j * 1.3 };
    return { x: open.x + (shut.x - open.x) * t, y: open.y + (shut.y - open.y) * t };
  };
  useFrame((state, dt) => {
    const goal = closed ? 1 : 0;
    if (Math.abs(k.current - goal) < 1e-3) return;
    k.current += Math.sign(goal - k.current) * Math.min(Math.abs(goal - k.current), dt / 6); // ~6 s, like the real roof's slow travel (sped up)
    refs.current.forEach((m, i) => { if (m) { const p = target(i, k.current); m.position.set(p.x, p.y, 0); } });
    state.invalidate();
  });
  return (
    <group>
      {Array.from({ length: PANELS }, (_, i) => {
        const p = target(i, k.current);
        return (
          <mesh key={i} ref={(m) => { refs.current[i] = m; }} position={[p.x, p.y, 0]}>
            <boxGeometry args={[w - 0.3, 1.1, depth]} />
            <meshStandardMaterial color="#eef0f2" metalness={0.3} roughness={0.5} />
          </mesh>
        );
      })}
    </group>
  );
}

/** 360° video screen ring hung under the roof's inner edge. */
function LedRing({ params, front, roofH, day }: { params: LayoutParams; front: number; roofH: number; day: boolean }) {
  const geo = useMemo(() => sweep(params, [[front + 0.6, roofH - 5.5], [front + 0.6, roofH - 1.2]], 360), [params, front, roofH]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo}><meshStandardMaterial color="#0e1426" emissive="#2a56c8" emissiveIntensity={day ? 0.7 : 1.4} side={THREE.DoubleSide} /></mesh>;
}

/** Big screens hung under the roof at both ends, facing the pitch. */
function Scoreboards({ ext, front, roofH, day }: { ext: { hx: number; hz: number }; front: number; roofH: number; day: boolean }) {
  const tex = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 512; c.height = 192;
    const g = c.getContext("2d")!;
    g.fillStyle = "#070b18"; g.fillRect(0, 0, 512, 192);
    g.fillStyle = "#2bf07f"; g.font = "bold 64px Arial, sans-serif"; g.textAlign = "center"; g.fillText("STADIA", 256, 92);
    g.fillStyle = "#ffffff"; g.font = "28px Arial, sans-serif"; g.fillText("Welcome · find your seat", 256, 146);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  const x = ext.hx + Math.max(4, front + 2), y = roofH - 7;
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * x, y, 0]} rotation={[0, -s * Math.PI / 2, 0]}>
          <mesh position={[0, 0, -0.7]}><boxGeometry args={[24, 9, 1.2]} /><meshStandardMaterial color="#1b1d21" /></mesh>
          <mesh><planeGeometry args={[23, 8.2]} /><meshBasicMaterial map={tex} toneMapped={false} color={day ? "#d0d0d0" : "#ffffff"} /></mesh>
        </group>
      ))}
    </group>
  );
}
