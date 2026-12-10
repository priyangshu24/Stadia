import { EYE_HEIGHT } from "./generate";
import { distanceToField } from "./paths";
import type { GeneratedLayout, GeneratedSeat, GroundSpec } from "./types";

export interface SeatViewMetrics {
  eye: [number, number, number];
  distanceToCentre: number; // m, 3D eye → centre spot
  distanceToNearEdge: number; // m, horizontal → nearest touchline / boundary
  eyeHeight: number; // m above the pitch
  elevationDeg: number; // angle looking down at the near edge
  bearingDeg: number; // where the seat is around the ground (0 = North)
  axisAngleDeg: number; // 0 = level with the halfway line (football) / square of the pitch (cricket), 90 = end-on
  positionLabel: string; // human description
  cValueMm: number | null;
}

/** Eye position for a seat: tread + seated eye height, 10 cm back from the seat centre. */
export function seatEye(seat: GeneratedSeat): [number, number, number] {
  const fx = Math.sin(seat.yaw), fz = Math.cos(seat.yaw); // facing direction
  return [seat.x - fx * 0.1, seat.y + EYE_HEIGHT, seat.z - fz * 0.1];
}

export function seatViewMetrics(layout: GeneratedLayout, ground: GroundSpec, seat: GeneratedSeat): SeatViewMetrics {
  const eye = seatEye(seat);
  const [x, y, z] = eye;
  const near = distanceToField(ground, x, z);
  const bearingDeg = ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360;
  // Football pitch runs along X (ends East/West); cricket pitch strip runs North–South.
  const along = ground.kind === "FOOTBALL" ? Math.abs(x) : Math.abs(z);
  const across = ground.kind === "FOOTBALL" ? Math.abs(z) : Math.abs(x);
  const axisAngleDeg = (Math.atan2(along, across) * 180) / Math.PI;
  const positionLabel = ground.kind === "FOOTBALL"
    ? axisAngleDeg < 20 ? "Halfway line" : axisAngleDeg < 50 ? "Between halfway and the box" : axisAngleDeg < 70 ? "Corner view" : "Behind the goal"
    : axisAngleDeg < 30 ? "Square of the wicket" : axisAngleDeg < 60 ? "Diagonal to the pitch" : "Straight behind the bowler";
  const row = layout.rows[seat.rowIndex];
  return {
    eye,
    distanceToCentre: Math.hypot(x, y, z),
    distanceToNearEdge: near,
    eyeHeight: y,
    elevationDeg: (Math.atan2(y, Math.max(near, 0.5)) * 180) / Math.PI,
    bearingDeg,
    axisAngleDeg,
    positionLabel,
    cValueMm: row?.cValueMm ?? null,
  };
}
