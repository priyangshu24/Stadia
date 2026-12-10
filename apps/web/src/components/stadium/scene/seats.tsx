"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { bearing, type GeneratedLayout, type LayoutParams, type SeatText, type StructureSpec } from "@stadia/stadium-geometry";

/**
 * Rasterise each lettering spec and return, per seat, the lettering colour (or nothing). Seats map onto
 * the text by bearing across their section (left → right as seen from the pitch) and row within the tier
 * (front row = bottom of the letters).
 */
function letteringColors(layout: GeneratedLayout, sections: LayoutParams["sections"], texts: SeatText[]) {
  const out = new Map<number, THREE.Color>();
  if (typeof document === "undefined") return out;
  for (const t of texts) {
    const sec = sections.find((x) => x.code === t.section);
    if (!sec) continue;
    const blocks = layout.blocks.filter((b) => b.sectionCode === t.section && b.tier === t.tier);
    if (!blocks.length) continue;
    const rowsInTier = Math.max(...blocks.map((b) => b.rowCount));
    const [r0, r1] = t.rows ?? [1, rowsInTier];
    // Canvas sized to the seat grid so one pixel ≈ one seat.
    const span = ((sec.to - sec.from) % 360 + 360) % 360;
    const seatsAcross = blocks.reduce((n, b) => n + b.seatCount, 0) / Math.max(1, blocks[0]!.rowCount);
    const W = Math.max(64, Math.round(seatsAcross)), H = r1 - r0 + 1;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d")!;
    const useW = W * (t.span ?? 0.84);
    let size = H;
    g.font = `900 ${size}px Arial, sans-serif`;
    const w0 = g.measureText(t.text).width;
    // Stretch horizontally to the requested width (seat lettering is wide and squat).
    g.setTransform(useW / w0, 0, 0, 1, (W - useW) / 2, 0);
    g.textBaseline = "alphabetic";
    g.fillStyle = "#fff";
    g.fillText(t.text, 0, H * 0.92);
    const px = g.getImageData(0, 0, W, H).data;
    const col = new THREE.Color(t.color);
    for (const b of blocks) {
      for (let i = 0; i < b.seatCount; i++) {
        const st = layout.seats[b.seatStart + i]!;
        if (st.row < r0 || st.row > r1) continue;
        const u = ((bearing(st.x, st.z) - sec.from) % 360 + 360) % 360 / span;
        const x = Math.min(W - 1, Math.max(0, Math.floor(u * W))), y = H - 1 - (st.row - r0);
        if (px[(y * W + x) * 4 + 3]! > 110) out.set(st.index, col);
      }
    }
  }
  return out;
}

/** Inventory state per seat (render index). Matches the API's compact seat-state encoding. */
export const SEAT = { AVAILABLE: 0, LOCKED: 1, BOOKED: 2, UNAVAILABLE: 3 } as const;

export const SEAT_COLORS = {
  available: new THREE.Color("#22d36b"),
  selected: new THREE.Color("#3da9ff"),
  locked: new THREE.Color("#ffc53d"),
  booked: new THREE.Color("#4a5260"),
  unavailable: new THREE.Color("#232a33"),
};
const WHITE = new THREE.Color("#ffffff");

/** Seeded pick from a weighted colour mix; rowBias tilts weights towards the front (−) or back (+) rows. */
const scatterCache = new Map<string, THREE.Color>();
function scatterColor(mix: { color: string; weight: number; rowBias?: number }[], seed: number, rowFrac: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453, r = x - Math.floor(x);
  const w = mix.map((m) => Math.max(0, m.weight * (1 + (m.rowBias ?? 0) * (rowFrac - 0.5) * 2)));
  let acc = r * w.reduce((a, b) => a + b, 0), i = 0;
  while (i < mix.length - 1 && acc > w[i]!) { acc -= w[i]!; i++; }
  const hex = mix[i]!.color;
  let col = scatterCache.get(hex);
  if (!col) { col = new THREE.Color(hex); scatterCache.set(hex, col); }
  return col;
}

/** Low-poly stadium seat: pan + back, front facing local +Z, origin at the tread under the seat centre. */
function chairGeometry() {
  const pan = new THREE.BoxGeometry(0.44, 0.07, 0.4); pan.translate(0, 0.42, 0.02);
  const back = new THREE.BoxGeometry(0.44, 0.42, 0.06); back.translate(0, 0.66, -0.2);
  const stem = new THREE.BoxGeometry(0.1, 0.38, 0.1); stem.translate(0, 0.19, -0.04);
  const g = mergeGeometries([pan, back, stem])!;
  [pan, back, stem].forEach((x) => x.dispose());
  return g;
}

/**
 * Shader switch: when 1, seats render in neutral stadium paint regardless of their instance colour.
 * Flipped by the hover preview just for its small render pass (no per-seat colour rewrite needed).
 */
export const seatNeutralPaint = { value: 0 };

/** Far LOD: a single slanted block (12 triangles) with the same footprint, used for distant blocks. */
function farGeometry() {
  const g = new THREE.BoxGeometry(0.44, 0.5, 0.36); g.translate(0, 0.5, -0.06);
  return g;
}

/** Blocks whose centre is nearer than this (m) to the camera use the detailed chair. */
const NEAR_LOD_DISTANCE = 75;

export interface SeatsProps {
  layout: GeneratedLayout;
  mode: "hero" | "explorer";
  /** "state" = availability colours; "neutral" = the stadium's real seat paint; "price" = colour by price category. */
  paint?: "state" | "neutral" | "price";
  /** Venue seat paint (hex). Blocks cycle through it. */
  palette?: string[];
  paletteBy?: StructureSpec["paletteBy"];
  /** Extra paint rules from the venue (section colours, scatter mix, top band). */
  paintRules?: Pick<StructureSpec, "sectionColors" | "scatter" | "topBand">;
  /** Lettering spelled out in seat colours, plus the sections it maps onto. */
  seatText?: SeatText[];
  sections?: LayoutParams["sections"];
  /** Price-category colour per block (used when paint = "price"). */
  blockColors?: string[];
  state?: Uint8Array;
  selected?: ReadonlySet<number>;
  hovered?: number | null;
  focusedBlock?: number | null;
  onHover?: (seat: number | null, clientX: number, clientY: number) => void;
  onSeatClick?: (seat: number) => void;
  onBlockClick?: (block: number) => void;
}

export function Seats({ layout, mode, paint = "state", palette, paletteBy, paintRules, seatText, sections, blockColors, state, selected, hovered = null, focusedBlock = null, onHover, onSeatClick, onBlockClick }: SeatsProps) {
  const invalidate = useThree((st) => st.invalidate);
  const geometry = useMemo(chairGeometry, []);
  const far = useMemo(farGeometry, []);
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uNeutral = seatNeutralPaint;
      // Per-instance real seat paint, used when the neutral switch is on (hover preview pass).
      shader.vertexShader = "attribute vec3 aPaint;\nvarying vec3 vPaint;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vPaint = aPaint;");
      shader.fragmentShader = "uniform float uNeutral;\nvarying vec3 vPaint;\n" + shader.fragmentShader.replace(
        "#include <color_fragment>",
        "#include <color_fragment>\n  if (uNeutral > 0.5) diffuseColor.rgb = vPaint;",
      );
    };
    m.customProgramCacheKey = () => "seat-neutral-v2";
    return m;
  }, []);

  // Real seat paint per seat: venue palette cycled by block, alternate rows slightly darker.
  const paintColors = useMemo(() => {
    const pal = (palette?.length ? palette : ["#2b3546", "#252e3c", "#1b4f86"]).map((h) => new THREE.Color(h));
    const out = new Float32Array(layout.seatCount * 3);
    const c = new THREE.Color();
    const letters = seatText?.length && sections ? letteringColors(layout, sections, seatText) : new Map<number, THREE.Color>();
    for (const s of layout.seats) {
      const b = layout.blocks[s.blockIndex]!;
      const lc = letters.get(s.index);
      if (lc) c.copy(lc);
      else {
        const topBand = paintRules?.topBand && s.row > b.rowCount * (1 - paintRules.topBand.fraction);
        if (topBand) c.set(paintRules!.topBand!.color);
        else if (paletteBy === "section" && paintRules?.sectionColors?.[b.sectionCode]) c.set(paintRules.sectionColors[b.sectionCode]!);
        else if (paletteBy === "scatter" && paintRules?.scatter?.length) c.copy(scatterColor(paintRules.scatter, s.index, s.row / Math.max(1, b.rowCount)));
        else c.copy(pal[(paletteBy === "tier" ? b.tier - 1 : b.number + b.tier) % pal.length]!);
        c.multiplyScalar(s.row % 2 ? 0.88 : 1);
      }
      out[s.index * 3] = c.r; out[s.index * 3 + 1] = c.g; out[s.index * 3 + 2] = c.b;
    }
    return out;
  }, [layout, palette, paletteBy, paintRules, seatText, sections]);

  // One InstancedMesh per block → per-block frustum culling and cheap raycasts.
  const meshes = useMemo(() => {
    const o = new THREE.Object3D();
    return layout.blocks.map((b) => {
      // Per-block geometry clones carry the per-instance paint attribute (shared by both LOD levels).
      const nearG = geometry.clone(), farG = far.clone();
      const attr = new THREE.InstancedBufferAttribute(paintColors.slice(b.seatStart * 3, (b.seatStart + Math.max(1, b.seatCount)) * 3), 3);
      nearG.setAttribute("aPaint", attr); farG.setAttribute("aPaint", attr);
      const m = new THREE.InstancedMesh<THREE.BufferGeometry>(farG, material, Math.max(1, b.seatCount));
      m.userData.near = nearG; m.userData.far = farG;
      m.count = b.seatCount;
      m.userData.blockIndex = b.index;
      for (let i = 0; i < b.seatCount; i++) {
        const s = layout.seats[b.seatStart + i]!;
        o.position.set(s.x, s.y, s.z); o.rotation.set(0, s.yaw, 0); o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        m.setColorAt(i, WHITE);
      }
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
      m.computeBoundingBox();
      m.userData.centre = new THREE.Vector3(...b.centroid);
      return m;
    });
  }, [layout, geometry, far, material, paintColors]);
  useEffect(() => () => { meshes.forEach((m) => { (m.userData.near as THREE.BufferGeometry).dispose(); (m.userData.far as THREE.BufferGeometry).dispose(); m.dispose(); }); }, [meshes]);
  useEffect(() => () => { geometry.dispose(); far.dispose(); material.dispose(); }, [geometry, far, material]);

  // Level of detail: swap each block between the detailed chair and the far block as the camera moves.
  useFrame(({ camera }) => {
    for (const m of meshes) {
      const near = camera.position.distanceTo(m.userData.centre as THREE.Vector3) < NEAR_LOD_DISTANCE;
      const g = (near ? m.userData.near : m.userData.far) as THREE.BufferGeometry;
      if (m.geometry !== g) m.geometry = g;
    }
  });

  // Colours: state → base colour; selection overrides; hover lightens; unfocused blocks dim.
  useEffect(() => {
    const c = new THREE.Color();
    for (const m of meshes) {
      const b = layout.blocks[m.userData.blockIndex as number]!;
      const dim = focusedBlock !== null && focusedBlock !== b.index ? 0.42 : 1;
      for (let i = 0; i < b.seatCount; i++) {
        const idx = b.seatStart + i;
        if (mode === "hero" || paint === "neutral") {
          c.setRGB(paintColors[idx * 3]!, paintColors[idx * 3 + 1]!, paintColors[idx * 3 + 2]!);
          // Inside the seat view: your selected seats stay blue and the hovered seat glows, so you can pick the next one.
          if (paint === "neutral" && selected?.has(idx)) c.copy(SEAT_COLORS.selected);
          if (paint === "neutral" && idx === hovered) c.copy(SEAT_COLORS.selected).lerp(WHITE, 0.45);
        } else if (paint === "price" && blockColors) {
          c.set(blockColors[b.index] ?? "#888888");
          if (selected?.has(idx)) c.copy(SEAT_COLORS.selected).lerp(WHITE, 0.2);
          if (idx === hovered) c.lerp(WHITE, 0.55); else c.multiplyScalar(dim);
        } else {
          const st = state?.[idx] ?? SEAT.AVAILABLE;
          c.copy(selected?.has(idx) ? SEAT_COLORS.selected
            : st === SEAT.LOCKED ? SEAT_COLORS.locked : st === SEAT.BOOKED ? SEAT_COLORS.booked : st === SEAT.UNAVAILABLE ? SEAT_COLORS.unavailable : SEAT_COLORS.available);
          if (idx === hovered) c.lerp(WHITE, 0.55);
          else c.multiplyScalar(dim);
        }
        m.setColorAt(i, c);
      }
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    invalidate();
  }, [meshes, layout, mode, paint, paintColors, blockColors, state, selected, hovered, focusedBlock, invalidate]);

  const interactive = mode === "explorer";
  const seatOf = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    const m = e.object as THREE.InstancedMesh;
    const b = layout.blocks[m.userData.blockIndex as number]!;
    return e.instanceId === undefined ? null : b.seatStart + e.instanceId;
  };

  return (
    <group>
      {meshes.map((m) => (
        <primitive
          key={m.uuid}
          object={m}
          onPointerMove={interactive ? (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); onHover?.(seatOf(e), e.nativeEvent.clientX, e.nativeEvent.clientY); } : undefined}
          onPointerOut={interactive ? () => onHover?.(null, 0, 0) : undefined}
          onClick={interactive ? (e: ThreeEvent<MouseEvent>) => {
            e.stopPropagation();
            if (e.delta > 6) return; // it was a drag, not a click
            const blockIndex = m.userData.blockIndex as number;
            const seat = seatOf(e);
            if (seat !== null && onSeatClick) onSeatClick(seat);
            else onBlockClick?.(blockIndex);
          } : undefined}
        />
      ))}
    </group>
  );
}
