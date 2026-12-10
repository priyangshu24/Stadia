"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { BowlShape, GroundSpec } from "@stadia/stadium-geometry";

/** Extent (half sizes) of the grass plane: everything inside the bowl front line. */
function grassExtent(bowl: BowlShape) {
  return bowl.shape === "ROUNDED_RECT" ? { hx: bowl.hx, hz: bowl.hz } : { hx: bowl.rx, hz: bowl.rz };
}

function footballTexture(ground: Extract<GroundSpec, { kind: "FOOTBALL" }>, hx: number, hz: number) {
  const W = 2048, ppm = W / (2 * hx), H = Math.round(2 * hz * ppm);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1b6e31"; g.fillRect(0, 0, W, H);
  const L = ground.length, Wd = ground.width;
  const X = (m: number) => (m + hx) * ppm, Y = (m: number) => (m + hz) * ppm;
  const stripes = 18;
  for (let i = 0; i < stripes; i++) { g.fillStyle = i % 2 ? "#1d7a36" : "#228a3e"; g.fillRect(X(-L / 2) + (i * L * ppm) / stripes, Y(-Wd / 2) - 4 * ppm, (L * ppm) / stripes + 1, (Wd + 8) * ppm); }
  g.strokeStyle = "rgba(255,255,255,0.92)"; g.fillStyle = "rgba(255,255,255,0.92)"; g.lineWidth = 0.12 * ppm;
  g.strokeRect(X(-L / 2), Y(-Wd / 2), L * ppm, Wd * ppm);
  g.beginPath(); g.moveTo(X(0), Y(-Wd / 2)); g.lineTo(X(0), Y(Wd / 2)); g.stroke();
  g.beginPath(); g.arc(X(0), Y(0), 9.15 * ppm, 0, Math.PI * 2); g.stroke();
  const spot = (x: number, y: number) => { g.beginPath(); g.arc(X(x), Y(y), 0.22 * ppm, 0, Math.PI * 2); g.fill(); };
  spot(0, 0);
  for (const s of [-1, 1]) {
    const gx = (s * L) / 2;
    g.strokeRect(Math.min(X(gx), X(gx - s * 16.5)), Y(-20.16), 16.5 * ppm, 40.32 * ppm);
    g.strokeRect(Math.min(X(gx), X(gx - s * 5.5)), Y(-9.16), 5.5 * ppm, 18.32 * ppm);
    spot(gx - s * 11, 0);
    const a = Math.acos(5.5 / 9.15);
    g.beginPath();
    if (s < 0) g.arc(X(gx + 11), Y(0), 9.15 * ppm, -a, a); else g.arc(X(gx - 11), Y(0), 9.15 * ppm, Math.PI - a, Math.PI + a);
    g.stroke();
    for (const cy of [-Wd / 2, Wd / 2]) {
      const start = s < 0 ? (cy < 0 ? 0 : -Math.PI / 2) : (cy < 0 ? Math.PI / 2 : Math.PI);
      g.beginPath(); g.arc(X(gx), Y(cy), 1 * ppm, start, start + Math.PI / 2); g.stroke();
    }
    g.strokeRect(Math.min(X(gx), X(gx + s * 2)), Y(-3.66), 2 * ppm, 7.32 * ppm);
  }
  return c;
}

function cricketTexture(ground: Extract<GroundSpec, { kind: "CRICKET" }>, hx: number, hz: number) {
  const W = 2048, ppm = W / (2 * hx), H = Math.round(2 * hz * ppm);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const X = (m: number) => (m + hx) * ppm, Y = (m: number) => (m + hz) * ppm;
  g.fillStyle = "#1a6a30"; g.fillRect(0, 0, W, H);
  // Concentric mowing rings inside the boundary.
  for (let i = 14; i > 0; i--) {
    g.fillStyle = i % 2 ? "#1f7b37" : "#238a3f";
    g.beginPath(); g.ellipse(X(0), Y(0), (ground.rx * i / 14) * ppm, (ground.rz * i / 14) * ppm, 0, 0, Math.PI * 2); g.fill();
  }
  // Boundary rope (3 m inside the boundary edge).
  g.strokeStyle = "rgba(255,255,255,0.9)"; g.lineWidth = 0.25 * ppm;
  g.beginPath(); g.ellipse(X(0), Y(0), (ground.rx - 3) * ppm, (ground.rz - 3) * ppm, 0, 0, Math.PI * 2); g.stroke();
  // 30-yard (27.43 m) inner circle: two semicircles centred on each wicket, joined.
  g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = 0.1 * ppm; g.setLineDash([0.6 * ppm, 0.6 * ppm]);
  const r30 = 27.43, half = 10.06;
  g.beginPath();
  g.arc(X(0), Y(-half), r30 * ppm, Math.PI, 0);
  g.lineTo(X(r30), Y(half));
  g.arc(X(0), Y(half), r30 * ppm, 0, Math.PI);
  g.closePath(); g.stroke(); g.setLineDash([]);
  // Pitch strip 20.12 × 3.05 m running North–South, with creases.
  g.fillStyle = "#b9a271"; g.fillRect(X(-1.525), Y(-half - 1.22), 3.05 * ppm, (2 * half + 2.44) * ppm);
  g.strokeStyle = "rgba(255,255,255,0.95)"; g.lineWidth = 0.05 * ppm;
  for (const s of [-1, 1]) {
    const bowl = s * half, pop = s * (half - 1.22);
    g.beginPath(); g.moveTo(X(-1.32), Y(bowl)); g.lineTo(X(1.32), Y(bowl)); g.stroke();
    g.beginPath(); g.moveTo(X(-1.83), Y(pop)); g.lineTo(X(1.83), Y(pop)); g.stroke();
    g.fillStyle = "#f2efe6"; g.fillRect(X(-0.12), Y(bowl) - 0.06 * ppm, 0.24 * ppm, 0.12 * ppm);
  }
  return c;
}

export function Pitch({ ground, bowl }: { ground: GroundSpec; bowl: BowlShape }) {
  const { hx, hz } = grassExtent(bowl);
  const tex = useMemo(() => {
    const canvas = ground.kind === "FOOTBALL" ? footballTexture(ground, hx, hz) : cricketTexture(ground, hx, hz);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }, [ground, hx, hz]);
  useEffect(() => () => tex.dispose(), [tex]);
  // The grass fills the bowl front line; for an ellipse, an ellipse-shaped mesh avoids grass under the stands.
  const geom = useMemo(() => {
    if (bowl.shape === "ELLIPSE") {
      const shape = new THREE.Shape(); shape.absellipse(0, 0, bowl.rx, bowl.rz, 0, Math.PI * 2, false, 0);
      const g = new THREE.ShapeGeometry(shape, 96);
      // ShapeGeometry UVs are in world units; remap to 0..1 over the texture's extent.
      const uv = g.attributes.uv!, pos = g.attributes.position!;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + hx) / (2 * hx), (pos.getY(i) + hz) / (2 * hz));
      return g;
    }
    return new THREE.PlaneGeometry(2 * hx, 2 * hz);
  }, [bowl, hx, hz]);
  useEffect(() => () => geom.dispose(), [geom]);
  return (
    <mesh geometry={geom} rotation-x={-Math.PI / 2} receiveShadow>
      <meshStandardMaterial map={tex} roughness={0.92} />
    </mesh>
  );
}
