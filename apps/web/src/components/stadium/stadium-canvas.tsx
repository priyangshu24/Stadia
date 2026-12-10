"use client";
import dynamic from "next/dynamic";
import type { StadiumSceneProps } from "./stadium-scene";

/** Client-only, lazy-loaded 3D stadium (keeps three.js out of the initial JS bundle). */
export const StadiumCanvas = dynamic<StadiumSceneProps>(() => import("./stadium-scene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center" aria-busy="true">
      <span className="sr-only">Loading 3D stadium…</span>
      <div className="h-40 w-64 animate-pulse rounded-[50%] border border-white/10 bg-white/[0.02]" />
    </div>
  ),
});

export type { StadiumSceneProps };
export type { CameraCommand, CameraPreset } from "./scene/camera";
export type { PreviewRect } from "./scene/seat-preview";
