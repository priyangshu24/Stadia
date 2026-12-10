"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { CameraControls, CameraControlsImpl } from "@react-three/drei";
import { seatEye, type GeneratedLayout, type LayoutParams } from "@stadia/stadium-geometry";

const { ACTION } = CameraControlsImpl;
const EXPLORER_FOV = 40;
/** Natural seated field of view for the seat-view camera (vertical, degrees). */
export const SEAT_VIEW_FOV = 55;

export type CameraPreset = "overview" | "city" | "N" | "E" | "S" | "W" | "broadcast";
export type CameraCommand =
  | { kind: "preset"; preset: CameraPreset; n: number }
  | { kind: "block"; block: number; n: number }
  | { kind: "seat"; seat: number; n: number };

type V3 = [number, number, number];

function bowlExtent(params: LayoutParams) {
  return params.bowl.shape === "ROUNDED_RECT" ? { hx: params.bowl.hx, hz: params.bowl.hz } : { hx: params.bowl.rx, hz: params.bowl.rz };
}

/** Camera position + target for a preset, derived from the venue's size. */
/** Horizontal depth and height of the whole bowl beyond its front line. */
function outerSize(params: LayoutParams) {
  const last = params.tiers[params.tiers.length - 1]!;
  const back = last.startOffset + last.rows * params.seat.depth + 4;
  const top = Math.max(last.startHeight + last.rows * last.rake, params.structure.roof === "NONE" ? 0 : params.structure.roofHeight);
  return { back, top };
}

export function presetPose(params: LayoutParams, preset: CameraPreset, portrait: boolean): { pos: V3; target: V3 } {
  const { hx, hz } = bowlExtent(params);
  const { back, top } = outerSize(params);
  // Frame the whole stadium (outer walls, roof, towers), not just the pitch.
  const R = Math.max(hx, hz) + back;
  switch (preset) {
    case "overview": {
      // Portrait screens look along the long axis so the pitch fills the height.
      return portrait
        ? { pos: [(hx + back) * 3.6, R * 2.6 + top, 0], target: [0, 4, 0] }
        : { pos: [0, R * 1.5 + top * 0.6, R * 2.05 + 30], target: [0, 2, 0] };
    }
    // Aerial view from the south-west at a low angle: the stadium in its neighbourhood, skyline on the horizon.
    case "city": return { pos: [-R * 2.1, R * 0.95 + top * 0.5, R * 2.4], target: [0, top * 0.3, 0] };
    case "broadcast": return { pos: [0, Math.max(24, top * 0.45), -(hz + Math.min(26, back * 0.5))], target: [0, 0, 6] }; // main camera gantry, North side at halfway
    default: {
      const dir: Record<"N" | "E" | "S" | "W", [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
      const [dx, dz] = dir[preset];
      const ext = dx !== 0 ? hx : hz;
      // Stand from the opposite side, high over the pitch.
      return { pos: [-dx * (ext * 0.55), 34, -dz * (ext * 0.55)], target: [dx * (ext + 14), 9, dz * (ext + 14)] };
    }
  }
}

/** Pose looking at a block from over the pitch in front of it. */
export function blockPose(layout: GeneratedLayout, block: number): { pos: V3; target: V3 } {
  const b = layout.blocks[block]!;
  const [cx, cy, cz] = b.centroid;
  const [fx, fz] = b.facing;
  const dist = 30 + b.tier * 6;
  return { pos: [cx + fx * dist, cy + 11, cz + fz * dist], target: [cx, cy + 1, cz] };
}

export function StadiumCamera({ params, layout, command, inset, interactive, autoRotate }: {
  params: LayoutParams; layout: GeneratedLayout; command?: CameraCommand | null;
  inset?: { left: number; right: number }; interactive: boolean; autoRotate?: boolean;
}) {
  const ref = useRef<CameraControls>(null);
  const { camera, size, invalidate } = useThree();
  const shape = useRef<"portrait" | "landscape" | null>(null);

  // Default orbit limits (set imperatively so the seat view can change them).
  useEffect(() => {
    const cc = ref.current; if (!cc) return;
    cc.minDistance = 6; cc.maxDistance = 720; cc.minPolarAngle = 0.12; cc.maxPolarAngle = Math.PI / 2 - 0.06;
  }, []);

  // Initial / shape-change framing.
  useEffect(() => {
    const cc = ref.current;
    if (!cc || size.width < 2 || size.height < 2) return;
    const portrait = interactive && size.width / size.height < 1;
    const now = portrait ? "portrait" : "landscape";
    if (shape.current !== now) {
      const { pos, target } = interactive ? presetPose(params, "overview", portrait) : { pos: [bowlExtent(params).hx * 2.5, 165, bowlExtent(params).hz * 3.7] as V3, target: [0, 0, 0] as V3 };
      void cc.setLookAt(...pos, ...target, false);
      shape.current = now;
    }
    // Centre the stadium between overlay panels on wide screens by shifting the projection.
    const cam = camera as THREE.PerspectiveCamera;
    const shift = inset && size.width >= 1024 ? (inset.right - inset.left) / 2 : 0;
    if (shift) cam.setViewOffset(size.width, size.height, shift, 0, size.width, size.height); else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    invalidate();
  }, [camera, size.width, size.height, inset, interactive, params, invalidate]);

  // Commands from the UI: presets, fly-to-block, and the seat view (camera at the seat's eye).
  useEffect(() => {
    const cc = ref.current;
    if (!cc || !command) return;
    const cam = camera as THREE.PerspectiveCamera;
    let cancelled = false;
    if (command.kind === "seat") {
      const seat = layout.seats[command.seat]!;
      const eye = seatEye(seat);
      // Look at the centre spot; target 1 m in front of the eye so orbiting = turning your head.
      const dir = new THREE.Vector3(-eye[0], -eye[1], -eye[2]).normalize();
      const target: V3 = [eye[0] + dir.x, eye[1] + dir.y, eye[2] + dir.z];
      cc.minDistance = 0.5; cc.maxDistance = 720; cc.minPolarAngle = 0.05; cc.maxPolarAngle = Math.PI - 0.05;
      cc.minAzimuthAngle = -Infinity; cc.maxAzimuthAngle = Infinity;
      cc.mouseButtons.wheel = ACTION.ZOOM; cc.mouseButtons.right = ACTION.NONE; cc.mouseButtons.middle = ACTION.NONE;
      cc.touches.two = ACTION.TOUCH_ZOOM; cc.touches.three = ACTION.NONE;
      cc.dollyToCursor = false;
      cc.minZoom = 1; cc.maxZoom = 4;
      cam.fov = SEAT_VIEW_FOV; cam.updateProjectionMatrix();
      void cc.setLookAt(...eye, ...target, true).then(() => {
        if (cancelled) return;
        // Pin the eye: no moving away from the seat, look ±75° left/right and up/down within reason.
        cc.minDistance = 0.99; cc.maxDistance = 1.01;
        const az = cc.azimuthAngle;
        cc.minAzimuthAngle = az - 1.3; cc.maxAzimuthAngle = az + 1.3;
        cc.minPolarAngle = 0.55; cc.maxPolarAngle = 2.1;
      });
    } else {
      // Leaving seat view (or normal navigation): restore orbit behaviour.
      cc.minDistance = 6; cc.maxDistance = 720; cc.minPolarAngle = 0.12; cc.maxPolarAngle = Math.PI / 2 - 0.06;
      cc.minAzimuthAngle = -Infinity; cc.maxAzimuthAngle = Infinity;
      cc.mouseButtons.wheel = ACTION.DOLLY; cc.mouseButtons.right = ACTION.TRUCK; cc.mouseButtons.middle = ACTION.DOLLY;
      cc.touches.two = ACTION.TOUCH_DOLLY_TRUCK; cc.touches.three = ACTION.TOUCH_TRUCK;
      cc.dollyToCursor = true;
      void cc.zoomTo(1, true);
      if (cam.fov !== EXPLORER_FOV) { cam.fov = EXPLORER_FOV; cam.updateProjectionMatrix(); }
      const portrait = size.width / size.height < 1;
      const pose = command.kind === "preset" ? presetPose(params, command.preset, portrait) : blockPose(layout, command.block);
      void cc.setLookAt(...pose.pos, ...pose.target, true);
    }
    invalidate();
    return () => { cancelled = true; };
    // command.n makes repeated identical commands re-trigger
  }, [command, params, layout, camera, invalidate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hero: slow orbit.
  useEffect(() => {
    if (!autoRotate) return;
    let raf = 0, last = performance.now();
    const tick = (t: number) => { const dt = (t - last) / 1000; last = t; ref.current?.rotate(dt * 0.06, 0, false); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoRotate]);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      enabled={interactive}
      smoothTime={0.45}
      draggingSmoothTime={0.12}
      dollyToCursor
    />
  );
}
