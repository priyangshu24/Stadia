"use client";
import dynamic from "next/dynamic";
import type { Stadia3DProps } from "./stadia3d-view";

/** Client-only (WebGL) 3D stadium view. */
export const Stadia3D = dynamic<Stadia3DProps>(() => import("./stadia3d-view"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 animate-pulse bg-bg" aria-hidden />,
});
export type { Stadia3DProps, Light } from "./stadia3d-view";
