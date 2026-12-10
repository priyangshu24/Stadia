"use client";
/**
 * The 3D stadium, generated from layout parameters by @stadia/stadium-geometry (bowl-v1).
 * Hero mode: decorative, neutral seat paint, slow orbit. Explorer mode: every seat interactive and
 * coloured by inventory state.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { AdaptiveDpr, PerformanceMonitor, Sky, Stars } from "@react-three/drei";
import { getVenue } from "./venues";
import { Pitch } from "./scene/pitch";
import { Structure, useStructureMetrics } from "./scene/structure";
import { Features } from "./scene/features";
import { Seats, type SeatsProps } from "./scene/seats";
import { StadiumCamera, type CameraCommand } from "./scene/camera";
import { SeatPreview, type PreviewRect } from "./scene/seat-preview";
import { City } from "./environment/city";
import { ENVIRONMENTS } from "./environment/presets";
import type { EnvironmentSpec } from "./environment/types";

export type TimeOfDay = "day" | "night";

/** Sun position (unit-ish vector, local frame) from a compass bearing + elevation. */
function sunVector(env: EnvironmentSpec | undefined): [number, number, number] {
  const b = env?.sun?.bearing ?? 200, el = env?.sun?.elevation ?? 48, pb = env?.pitchBearing ?? 90;
  const w = ((b - pb + 90) * Math.PI) / 180, e = (el * Math.PI) / 180;
  return [Math.sin(w) * Math.cos(e), Math.sin(e), -Math.cos(w) * Math.cos(e)];
}

/** Background + fog for the time of day (and whether a city surrounds the stadium). */
function Atmosphere({ day, city, transparent }: { day: boolean; city: boolean; transparent?: boolean }) {
  const { scene, invalidate } = useThree();
  useEffect(() => {
    // Hero: no painted background, so the stadium sits directly on the page (fog still fades distant parts).
    if (transparent) { scene.background = null; scene.fog = new THREE.Fog("#07090c", 320, 760); }
    else if (day) { scene.background = null; scene.fog = new THREE.Fog("#c4d3e2", 1100, 6500); }
    else { scene.background = new THREE.Color("#07090c"); scene.fog = new THREE.Fog("#07090c", city ? 700 : 320, city ? 3600 : 760); }
    invalidate();
  }, [day, city, transparent, scene, invalidate]);
  return null;
}

function Lights({ hx, hz, top, day, sun }: { hx: number; hz: number; top: number; day: boolean; sun: [number, number, number] }) {
  const { scene } = useThree();
  const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const spots = useMemo(() => corners.map(([sx, sz]) => {
    const s = new THREE.SpotLight("#eaf4ff", 9000, 300, 0.78, 0.8, 2);
    s.position.set(sx * (hx + 20), top + 12, sz * (hz + 20));
    s.target.position.set(sx * -12, 0, sz * -8);
    return s;
  }), [hx, hz, top]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    spots.forEach((s) => scene.add(s.target));
    return () => { spots.forEach((s) => { scene.remove(s.target); s.dispose(); }); };
  }, [scene, spots]);
  if (day) {
    return (
      <>
        <ambientLight intensity={0.55} />
        <hemisphereLight args={["#d6ebff", "#6b6558", 0.85]} />
        <directionalLight position={[sun[0] * 800, sun[1] * 800, sun[2] * 800]} intensity={2.6} color="#fff4e2" />
      </>
    );
  }
  return (
    <>
      <ambientLight intensity={0.24} />
      <hemisphereLight args={["#9ec9ff", "#0b0f0c", 0.38]} />
      <directionalLight position={[60, 140, 40]} intensity={0.7} color="#cfe3ff" />
      {spots.map((s, i) => <primitive key={i} object={s} />)}
    </>
  );
}

export interface StadiumSceneProps extends Pick<SeatsProps, "paint" | "blockColors">, Pick<SeatsProps, "state" | "selected" | "hovered" | "focusedBlock" | "onHover" | "onSeatClick" | "onBlockClick"> {
  venue?: string;
  mode?: "hero" | "explorer";
  className?: string;
  /** Pixels covered by overlay panels; the stadium is centred between them on wide screens. */
  inset?: { left: number; right: number };
  command?: CameraCommand | null;
  /** Hover preview: seat to look from and where (CSS px in the canvas) to draw its view. */
  previewSeat?: number | null;
  previewRect?: PreviewRect | null;
  onMissed?: () => void;
  onPerformanceDrop?: () => void;
  /** Lighting; defaults to night for the hero and to day in the explorer when the venue has surroundings. */
  timeOfDay?: TimeOfDay;
  /** Show the surrounding city (explorer only). */
  surroundings?: boolean;
  /** Retractable roof closed (venues with RETRACTABLE_ROOF). */
  roofClosed?: boolean;
}

export default function StadiumScene({ venue = "aurora", mode = "hero", className, inset, command, previewSeat = null, previewRect = null, onMissed, onPerformanceDrop, timeOfDay, surroundings = true, roofClosed = false, ...seatProps }: StadiumSceneProps) {
  const v = getVenue(venue);
  const { params, layout } = v;
  const { top } = useStructureMetrics(params);
  const ext = params.bowl.shape === "ROUNDED_RECT" ? { hx: params.bowl.hx, hz: params.bowl.hz } : { hx: params.bowl.rx, hz: params.bowl.rz };
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [dpr, setDpr] = useState(1.5);
  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const el = wrap.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting), { threshold: 0.01 });
    io.observe(el); return () => io.disconnect();
  }, []);
  const hero = mode === "hero";
  const env = !hero && surroundings ? ENVIRONMENTS[v.key] : undefined;
  const day = (timeOfDay ?? (env ? "day" : "night")) === "day";
  const sun = useMemo(() => sunVector(env), [env]);

  return (
    <div ref={wrap} className={className} onPointerLeave={() => seatProps.onHover?.(null, 0, 0)}>
      <Canvas
        frameloop={!visible ? "never" : hero && !reduced ? "always" : "demand"}
        dpr={[1, dpr]}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance", logarithmicDepthBuffer: !hero }}
        camera={{ position: [0, 180, 240], fov: hero ? 32 : 40, near: hero ? 1 : 0.15, far: hero ? 1600 : 14000 }}
        onCreated={({ gl, scene }) => {
          // Development-only hook for performance checks (draw calls, triangles).
          if (process.env.NODE_ENV !== "production") Object.assign(window as object, { __stadiaGl: gl, __stadiaScene: scene });
          gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; scene.background = hero ? null : new THREE.Color("#07090c"); scene.fog = new THREE.Fog("#07090c", 320, 760); }}
        onPointerMissed={onMissed}
        aria-label={hero ? `Animated 3D model of ${v.name}` : `3D seat map of ${v.name}`}
      >
        <PerformanceMonitor onDecline={() => { setDpr(1); onPerformanceDrop?.(); }} />
        <AdaptiveDpr pixelated />
        <Atmosphere day={day} city={!!env} transparent={hero} />
        {day && <Sky distance={9000} sunPosition={sun} turbidity={6} rayleigh={1.4} mieCoefficient={0.004} mieDirectionalG={0.85} />}
        {!day && env && <Stars radius={5000} depth={800} count={2500} factor={60} fade />}
        <Lights hx={ext.hx} hz={ext.hz} top={top} day={day} sun={sun} />
        {env ? <City venueKey={v.key} spec={env} params={params} night={!day} />
          : <mesh rotation-x={-Math.PI / 2} position-y={-0.05}><planeGeometry args={[1200, 1200]} /><meshStandardMaterial color="#06080a" roughness={1} /></mesh>}
        <Pitch ground={params.ground} bowl={params.bowl} />
        <Structure params={params} day={day} roofSolid={hero || seatProps.paint === "neutral"} />
        <Features params={params} day={day} roofClosed={roofClosed} />
        <Seats layout={layout} mode={mode} palette={params.structure.seatPalette} paletteBy={params.structure.paletteBy} paintRules={params.structure} seatText={params.structure.seatText} sections={params.sections} {...seatProps} />
        {!hero && <SeatPreview layout={layout} seat={previewSeat} rect={previewRect} />}
        <StadiumCamera params={params} layout={layout} command={command} inset={inset} interactive={!hero} autoRotate={hero && !reduced} />
      </Canvas>
    </div>
  );
}
