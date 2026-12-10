"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { seatEye, type GeneratedLayout } from "@stadia/stadium-geometry";
import { SEAT_VIEW_FOV } from "./camera";
import { seatNeutralPaint } from "./seats";

export interface PreviewRect { x: number; y: number; w: number; h: number } // CSS px, relative to the canvas

/**
 * Renders the main view, then a second small view from the hovered seat's eye into `rect`
 * (scissored viewport in the same WebGL context — no extra canvas). Mounted only in explorer mode.
 */
export function SeatPreview({ layout, seat, rect }: { layout: GeneratedLayout; seat: number | null; rect: PreviewRect | null }) {
  const cam = useMemo(() => new THREE.PerspectiveCamera(SEAT_VIEW_FOV, 16 / 9, 0.15, 1600), []);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => { invalidate(); }, [seat, rect, invalidate]);

  useEffect(() => {
    if (seat === null) return;
    const eye = seatEye(layout.seats[seat]!);
    cam.position.set(...eye);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
  }, [cam, layout, seat]);

  // Priority 1: we take over rendering for this canvas.
  useFrame(({ gl, scene, camera, size }) => {
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    gl.render(scene, camera);
    if (seat === null || !rect || rect.w < 10) return;
    // Clamp to the canvas; WebGL's origin is bottom-left.
    const x = Math.max(0, Math.min(size.width - rect.w, rect.x));
    const y = Math.max(0, Math.min(size.height - rect.h, size.height - rect.y - rect.h));
    cam.aspect = rect.w / rect.h;
    cam.updateProjectionMatrix();
    gl.setViewport(x, y, rect.w, rect.h);
    gl.setScissor(x, y, rect.w, rect.h);
    gl.setScissorTest(true);
    seatNeutralPaint.value = 1; // real seat paint inside the preview
    gl.render(scene, cam);
    seatNeutralPaint.value = 0;
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
  }, 1);

  return null;
}
