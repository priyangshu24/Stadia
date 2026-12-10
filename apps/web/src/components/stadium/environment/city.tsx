"use client";
/** React wrapper around buildCity() for the R3F scene (StadiumScene). */
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import type { LayoutParams } from "@stadia/stadium-geometry";
import type { EnvironmentSpec } from "./types";
import { buildCity, stadiumFootprint } from "./build-city";

export function City({ venueKey, spec, params, night }: { venueKey: string; spec: EnvironmentSpec; params: LayoutParams; night: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const built = useMemo(() => buildCity(venueKey, spec, stadiumFootprint(params)), [venueKey, spec, params]);
  useEffect(() => { built.setNight(night ? 1 : 0); invalidate(); }, [built, night, invalidate]);
  useEffect(() => () => built.dispose(), [built]);
  return <primitive object={built.group} />;
}
