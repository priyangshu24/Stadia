/**
 * Procedural surroundings for a stadium: street grid, buildings with lit windows, parks, trees,
 * water, car parks, high-rise clusters and distant hills. Deterministic per venue (seeded RNG).
 * Approximate and stylised — it suggests the real neighbourhood, it does not reproduce it.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { LayoutParams } from "@stadia/stadium-geometry";
import type { EnvironmentSpec } from "./types";

const AREA = 1150; // half-size of the generated city square (m)

/* ---------- helpers ---------- */

function rng(seedStr: string) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) { h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Compass bearing → angle in the stadium's local frame (local North = −Z, pitch long axis = X). */
const worldRad = (spec: EnvironmentSpec, compass: number) => ((compass - spec.pitchBearing + 90) * Math.PI) / 180;
const dirVec = (rad: number) => ({ x: Math.sin(rad), z: -Math.cos(rad) });
const at = (spec: EnvironmentSpec, bearing: number, distance: number) => { const d = dirVec(worldRad(spec, bearing)); return { x: d.x * distance, z: d.z * distance }; };

export interface Footprint { hx: number; hz: number }
export function stadiumFootprint(params: LayoutParams): Footprint {
  const last = params.tiers[params.tiers.length - 1]!;
  const back = last.startOffset + last.rows * params.seat.depth + 6;
  const e = params.bowl.shape === "ROUNDED_RECT" ? { hx: params.bowl.hx, hz: params.bowl.hz } : { hx: params.bowl.rx, hz: params.bowl.rz };
  return { hx: e.hx + back, hz: e.hz + back };
}

interface Blocked { inStadium: (x: number, z: number, pad: number) => boolean; inZone: (x: number, z: number, pad: number) => boolean }

function makeBlocked(spec: EnvironmentSpec, fp: Footprint): Blocked {
  const parks = (spec.parks ?? []).map((p) => ({ ...at(spec, p.bearing, p.distance), r: p.radius }));
  const rects = [...(spec.water ?? []), ...(spec.parking ?? [])].map((s) => {
    const c = at(spec, s.bearing, s.distance);
    const ang = worldRad(spec, s.angle ?? s.bearing + 90);
    return { ...c, ang, hw: s.width / 2, hl: s.length / 2 };
  });
  return {
    inStadium: (x, z, pad) => (x / (fp.hx + spec.plaza + pad)) ** 2 + (z / (fp.hz + spec.plaza + pad)) ** 2 < 1,
    inZone: (x, z, pad) => {
      for (const p of parks) if ((x - p.x) ** 2 + (z - p.z) ** 2 < (p.r + pad) ** 2) return true;
      for (const r of rects) {
        const dx = x - r.x, dz = z - r.z;
        const u = dx * Math.sin(r.ang) - dz * Math.cos(r.ang), v = dx * Math.cos(r.ang) + dz * Math.sin(r.ang);
        if (Math.abs(u) < r.hl + pad && Math.abs(v) < r.hw + pad) return true;
      }
      return false;
    },
  };
}

/* ---------- buildings ---------- */

interface Bldg { x: number; z: number; w: number; d: number; h: number; rot: number; color: string }

function generateBuildings(key: string, spec: EnvironmentSpec, fp: Footprint, blocked: Blocked): { list: Bldg[]; streets: { cx: number; cz: number; rot: number; pitch: number; street: number } } {
  const r = rng(key + ":bldg");
  const out: Bldg[] = [];
  const cfg = {
    "dense-urban": { block: 110, street: 20, lot: 22, fill: 0.95 },
    urban: { block: 95, street: 18, lot: 26, fill: 0.85 },
    suburban: { block: 70, street: 14, lot: 13, fill: 0.7 },
    "edge-of-city": { block: 150, street: 26, lot: 48, fill: 0.35 },
  }[spec.density];
  const pitch = cfg.block + cfg.street;
  const rot = worldRad(spec, spec.gridBearing ?? spec.pitchBearing) - Math.PI / 2;
  const c = Math.cos(rot), s = Math.sin(rot);
  const toWorld = (u: number, v: number) => ({ x: u * c - v * s, z: u * s + v * c });
  const n = Math.ceil(AREA / pitch) + 1;
  const pick = (a: string[]) => a[Math.floor(r() * a.length)]!;
  const storeys = () => spec.storeys[0] + Math.floor(r() * (spec.storeys[1] - spec.storeys[0] + 1));
  const organic = spec.street === "organic";

  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const bu = i * pitch, bv = j * pitch;
    const half = cfg.block / 2;
    if (spec.density === "dense-urban") {
      // Perimeter blocks with a courtyard (e.g. Barcelona's Eixample).
      const depth = 14 + r() * 6;
      const sides = [
        { u: bu, v: bv - half + depth / 2, w: cfg.block, d: depth },
        { u: bu, v: bv + half - depth / 2, w: cfg.block, d: depth },
        { u: bu - half + depth / 2, v: bv, w: depth, d: cfg.block - 2 * depth },
        { u: bu + half - depth / 2, v: bv, w: depth, d: cfg.block - 2 * depth },
      ];
      for (const sd of sides) {
        // Split long sides into separate buildings of varying height.
        const along = sd.w > sd.d ? sd.w : sd.d, parts = Math.max(1, Math.round(along / cfg.lot));
        for (let k = 0; k < parts; k++) {
          const t = (k + 0.5) / parts - 0.5;
          const u = sd.w > sd.d ? sd.u + t * sd.w : sd.u, v = sd.w > sd.d ? sd.v : sd.v + t * sd.d;
          const p = toWorld(u, v);
          if (Math.abs(p.x) > AREA || Math.abs(p.z) > AREA || blocked.inStadium(p.x, p.z, 10) || blocked.inZone(p.x, p.z, 6) || r() > cfg.fill) continue;
          out.push({ x: p.x, z: p.z, w: sd.w > sd.d ? along / parts - 1 : sd.w, d: sd.w > sd.d ? sd.d : along / parts - 1, h: storeys() * 3.2, rot, color: pick(spec.buildingColors) });
        }
      }
      continue;
    }
    const lots = Math.max(1, Math.floor(cfg.block / cfg.lot));
    for (let a = 0; a < lots; a++) for (let b = 0; b < lots; b++) {
      if (r() > cfg.fill) continue;
      const jitter = organic ? (r() - 0.5) * 8 : 0;
      const u = bu - half + (a + 0.5) * (cfg.block / lots) + jitter, v = bv - half + (b + 0.5) * (cfg.block / lots) + jitter;
      const p = toWorld(u, v);
      if (Math.abs(p.x) > AREA || Math.abs(p.z) > AREA || blocked.inStadium(p.x, p.z, 12) || blocked.inZone(p.x, p.z, 8)) continue;
      const size = (cfg.block / lots) * (0.62 + r() * 0.28);
      let h = storeys() * 3.2;
      if (r() < 0.06) h *= 1.6; // the occasional taller block
      out.push({ x: p.x, z: p.z, w: size, d: size * (0.7 + r() * 0.5), h, rot: rot + (organic ? (r() - 0.5) * 0.5 : 0), color: pick(spec.buildingColors) });
    }
  }
  // High-rise clusters.
  for (const t of spec.towers ?? []) {
    for (let k = 0; k < t.count; k++) {
      const b = t.bearing + (r() - 0.5) * 2 * (t.spread ?? 12);
      const dist = t.distance[0] + r() * (t.distance[1] - t.distance[0]);
      const p = at(spec, b, dist);
      if (blocked.inStadium(p.x, p.z, 30)) continue;
      const w = t.width ? t.width[0] + r() * (t.width[1] - t.width[0]) : 26 + r() * 18;
      out.push({ x: p.x, z: p.z, w, d: w * (0.8 + r() * 0.5), h: t.height[0] + r() * (t.height[1] - t.height[0]), rot: r() * Math.PI, color: t.color ?? "#9fb3c8" });
    }
  }
  return { list: out, streets: { cx: 0, cz: 0, rot, pitch, street: cfg.street } };
}

/** World-space windows: consistent size on every building; lit at night. */
function buildingMaterial(night: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = night;
    sh.vertexShader = "varying vec3 vWPos;\nvarying vec3 vWNor;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
  mat4 cityM = modelMatrix;
  #ifdef USE_INSTANCING
    cityM = modelMatrix * instanceMatrix;
  #endif
  vWPos = (cityM * vec4(transformed, 1.0)).xyz;
  vWNor = normalize(mat3(cityM) * objectNormal);`);
    sh.fragmentShader = "uniform float uNight;\nvarying vec3 vWPos;\nvarying vec3 vWNor;\nfloat hsh(vec2 p){return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453);}\n" + sh.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
  float vert = step(abs(vWNor.y), 0.5);
  vec2 g = vec2((abs(vWNor.x) > 0.5 ? vWPos.z : vWPos.x) / 3.6, vWPos.y / 3.2);
  vec2 f = fract(g);
  float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.28, f.y) * step(f.y, 0.78) * vert * step(3.4, vWPos.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.36, 0.45, 0.55), vec3(0.03, 0.035, 0.05), uNight), win * 0.7);
  if (vWNor.y > 0.5) diffuseColor.rgb *= 0.78;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  float lit = step(0.52, hsh(floor(g) + floor(vWPos.xz * 0.013)));
  totalEmissiveRadiance += win * lit * vec3(1.0, 0.76, 0.42) * 1.25 * uNight;`);
  };
  m.customProgramCacheKey = () => "city-bldg-v2";
  return m;
}

/* ---------- ground texture ---------- */

function groundTexture(key: string, spec: EnvironmentSpec, fp: Footprint, streets: { rot: number; pitch: number; street: number }) {
  const W = 2048, ppm = W / (2 * AREA);
  const c = document.createElement("canvas"); c.width = W; c.height = W;
  const g = c.getContext("2d")!;
  const X = (x: number) => (x + AREA) * ppm, Z = (z: number) => (z + AREA) * ppm;
  g.fillStyle = spec.groundColor ?? "#8c877c"; g.fillRect(0, 0, W, W);
  // Streets: asphalt bands along the grid.
  g.save(); g.translate(X(0), Z(0)); g.rotate(streets.rot);
  g.fillStyle = "#3b3e43";
  const n = Math.ceil((AREA * 1.5) / streets.pitch);
  for (let i = -n; i <= n; i++) {
    const o = (i + 0.5) * streets.pitch * ppm;
    g.fillRect(o - (streets.street * ppm) / 2, -W, streets.street * ppm, 2 * W);
    g.fillRect(-W, o - (streets.street * ppm) / 2, 2 * W, streets.street * ppm);
  }
  g.restore();
  // Plaza around the stadium.
  g.fillStyle = "#b8b3a8";
  g.beginPath(); g.ellipse(X(0), Z(0), (fp.hx + spec.plaza) * ppm, (fp.hz + spec.plaza) * ppm, 0, 0, Math.PI * 2); g.fill();
  // Parks.
  for (const p of spec.parks ?? []) {
    const q = at(spec, p.bearing, p.distance);
    g.fillStyle = "#4f7a3c"; g.beginPath(); g.arc(X(q.x), Z(q.z), p.radius * ppm, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#c9bf9f"; g.lineWidth = 3 * ppm; g.beginPath(); g.arc(X(q.x), Z(q.z), p.radius * 0.55 * ppm, 0, Math.PI * 1.6); g.stroke();
  }
  // Car parks.
  for (const s of spec.parking ?? []) {
    const q = at(spec, s.bearing, s.distance), ang = worldRad(spec, s.angle ?? s.bearing + 90) - Math.PI / 2;
    g.save(); g.translate(X(q.x), Z(q.z)); g.rotate(ang);
    g.fillStyle = "#4a4d52"; g.fillRect((-s.length / 2) * ppm, (-s.width / 2) * ppm, s.length * ppm, s.width * ppm);
    g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 0.4 * ppm;
    for (let x = -s.length / 2; x < s.length / 2; x += 2.6) { g.beginPath(); g.moveTo(x * ppm, (-s.width / 2) * ppm); g.lineTo(x * ppm, (-s.width / 2 + 5) * ppm); g.stroke(); }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  void key;
  return t;
}

/* ---------- trees, water, hills ---------- */

function treeGeometry() {
  const trunk = new THREE.CylinderGeometry(0.25, 0.35, 3, 5); trunk.translate(0, 1.5, 0);
  const crown = new THREE.IcosahedronGeometry(2.6, 0); crown.translate(0, 4.6, 0);
  const tc = new Float32Array(trunk.attributes.position!.count * 3).fill(0); for (let i = 0; i < tc.length; i += 3) { tc[i] = 0.36; tc[i + 1] = 0.26; tc[i + 2] = 0.18; }
  const cc = new Float32Array(crown.attributes.position!.count * 3); for (let i = 0; i < cc.length; i += 3) { cc[i] = 0.24; cc[i + 1] = 0.42; cc[i + 2] = 0.2; }
  trunk.setAttribute("color", new THREE.BufferAttribute(tc, 3)); crown.setAttribute("color", new THREE.BufferAttribute(cc, 3));
  const g = mergeGeometries([trunk.index ? trunk.toNonIndexed() : trunk, crown.index ? crown.toNonIndexed() : crown])!;
  trunk.dispose(); crown.dispose();
  return g;
}

function hillGeometry(width: number, height: number, seed: () => number) {
  const g = new THREE.PlaneGeometry(width, width * 0.5, 48, 18);
  const p = g.attributes.position!;
  const phase = seed() * 10;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (width / 2), y = p.getY(i) / (width * 0.25);
    const ridge = Math.exp(-x * x * 2.2) * (1 - Math.abs(y)) ;
    const bumps = 0.18 * Math.sin(x * 9 + phase) + 0.1 * Math.sin(x * 23 + phase * 2);
    p.setZ(i, Math.max(0, height * ridge * (1 + bumps)));
  }
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

/* ---------- imperative builder (used by the STADIA engine and the <City> component) ---------- */

export interface BuiltCity {
  group: THREE.Group;
  /** 0 = day, 1 = night (lit windows). */
  setNight: (v: number) => void;
  dispose: () => void;
}

/**
 * Builds the surroundings as a plain THREE.Group centred on the stadium (local frame: pitch long
 * axis = X, local North = −Z). `fp` is the stadium's outer half-size; the city leaves it clear.
 */
export function buildCity(venueKey: string, spec: EnvironmentSpec, fp: Footprint): BuiltCity {
  const nightU = { value: 0 };
  const blocked = makeBlocked(spec, fp);
  const { list, streets } = generateBuildings(venueKey, spec, fp, blocked);
  const group = new THREE.Group(); group.name = "city";
  const geos: THREE.BufferGeometry[] = [], mats: THREE.Material[] = [], texs: THREE.Texture[] = [];
  const own = <T extends THREE.BufferGeometry>(g: T) => (geos.push(g), g);
  const mat = <T extends THREE.Material>(m: T) => (mats.push(m), m);

  // Buildings: one instanced mesh.
  const box = own(new THREE.BoxGeometry(1, 1, 1)); box.translate(0, 0.5, 0);
  const bMesh = new THREE.InstancedMesh(box, mat(buildingMaterial(nightU)), Math.max(1, list.length));
  const o = new THREE.Object3D(), col = new THREE.Color();
  list.forEach((b, i) => {
    o.position.set(b.x, 0, b.z); o.rotation.set(0, -b.rot, 0); o.scale.set(b.w, b.h, b.d); o.updateMatrix();
    bMesh.setMatrixAt(i, o.matrix); bMesh.setColorAt(i, col.set(b.color));
  });
  bMesh.count = list.length; bMesh.computeBoundingSphere();

  // Trees: parks + street edges (not in dense centres) + a ring on the plaza.
  const r = rng(venueKey + ":trees");
  const trees: { x: number; z: number; s: number }[] = [];
  for (const p of spec.parks ?? []) {
    const c = at(spec, p.bearing, p.distance), n = Math.min(900, Math.round((Math.PI * p.radius * p.radius) / 180));
    for (let k = 0; k < n; k++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * p.radius * 0.95; trees.push({ x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, s: 0.8 + r() * 0.7 }); }
  }
  if (spec.density !== "dense-urban") {
    for (let k = 0; k < 1400; k++) {
      const x = (r() - 0.5) * 2 * AREA, z = (r() - 0.5) * 2 * AREA;
      if (blocked.inStadium(x, z, 4) || blocked.inZone(x, z, 2)) continue;
      trees.push({ x, z, s: 0.7 + r() * 0.6 });
    }
  }
  const fpR = { hx: fp.hx + spec.plaza * 0.6, hz: fp.hz + spec.plaza * 0.6 };
  for (let k = 0; k < 90; k++) { const a = (k / 90) * Math.PI * 2; trees.push({ x: Math.cos(a) * fpR.hx, z: Math.sin(a) * fpR.hz, s: 0.9 }); }
  const tMesh = new THREE.InstancedMesh(own(treeGeometry()), mat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true })), Math.max(1, trees.length));
  trees.forEach((t, i) => { o.position.set(t.x, 0, t.z); o.rotation.set(0, i, 0); o.scale.setScalar(t.s); o.updateMatrix(); tMesh.setMatrixAt(i, o.matrix); });
  tMesh.count = trees.length; tMesh.computeBoundingSphere();

  // Ground: textured city square + plain land beyond it.
  const gTex = groundTexture(venueKey, spec, fp, streets); texs.push(gTex);
  const ground = new THREE.Mesh(own(new THREE.PlaneGeometry(2 * AREA, 2 * AREA)), mat(new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.95 })));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.08; ground.receiveShadow = true;
  const land = new THREE.Mesh(own(new THREE.PlaneGeometry(16000, 16000)), mat(new THREE.MeshStandardMaterial({ color: spec.groundColor ?? "#7d786e", roughness: 1 })));
  land.rotation.x = -Math.PI / 2; land.position.y = -0.6;
  group.add(ground, land, bMesh, tMesh);

  // Water strips.
  const wMat = mat(new THREE.MeshStandardMaterial({ color: "#2f5f7a", metalness: 0.35, roughness: 0.15 }));
  for (const s of spec.water ?? []) {
    const p = at(spec, s.bearing, s.distance), ang = worldRad(spec, s.angle ?? s.bearing + 90);
    const w = new THREE.Mesh(own(new THREE.PlaneGeometry(s.length, s.width)), wMat);
    w.position.set(p.x, 0.05, p.z); w.rotation.set(-Math.PI / 2, 0, -(ang - Math.PI / 2)); group.add(w);
  }

  // Hills on the horizon.
  const hr = rng(venueKey + ":hills");
  for (const h of spec.hills ?? []) {
    const p = at(spec, h.bearing, h.distance);
    const m = new THREE.Mesh(own(hillGeometry(h.width, h.height, hr)), mat(new THREE.MeshStandardMaterial({ color: h.color ?? "#55704a", roughness: 1, flatShading: true })));
    m.position.set(p.x, 0, p.z); m.rotation.y = Math.atan2(p.x, p.z); group.add(m);
  }

  return {
    group,
    setNight: (v) => { nightU.value = v; },
    dispose: () => { bMesh.dispose(); tMesh.dispose(); geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); texs.forEach((t) => t.dispose()); group.removeFromParent(); },
  };
}
