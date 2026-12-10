/**
 * Surroundings spec for a venue (rendering only). Directions are real compass bearings (degrees,
 * 0 = North, clockwise); the generator converts them into the stadium's local frame using
 * `pitchBearing` (compass bearing of the pitch's long axis).
 */
export interface Zone { bearing: number; distance: number; radius: number; name?: string }
export interface Strip { bearing: number; distance: number; width: number; length: number; angle?: number; name?: string }

export interface EnvironmentSpec {
  pitchBearing: number;
  density: "dense-urban" | "urban" | "suburban" | "edge-of-city";
  storeys: [number, number];
  buildingColors: string[];
  roofColors?: string[];
  street: "grid" | "organic" | "motorway";
  /** Street grid rotation relative to true North (deg). */
  gridBearing?: number;
  /** Open space (plaza/concourse) around the stadium, metres beyond its outer wall. */
  plaza: number;
  towers?: { bearing: number; distance: [number, number]; count: number; height: [number, number]; width?: [number, number]; spread?: number; color?: string; name?: string }[];
  parks?: Zone[];
  water?: Strip[];
  parking?: Strip[];
  hills?: { bearing: number; distance: number; height: number; width: number; color?: string }[];
  groundColor?: string;
  /** Daylight sun direction: compass bearing and elevation (deg). */
  sun?: { bearing: number; elevation: number };
  caption?: string; // short human description shown in the UI
}
