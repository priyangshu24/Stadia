/** Geodesy helpers. Local stadium frame: metres, +X = east, −Z = north, origin = centre spot. */
const R = 6_371_008.8;
const rad = (d: number) => (d * Math.PI) / 180;
export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function localToGps(origin: { lat: number; lng: number }, x: number, z: number) {
  const lat = origin.lat + (-z / R) * (180 / Math.PI);
  const lng = origin.lng + (x / (R * Math.cos(rad(origin.lat)))) * (180 / Math.PI);
  return { lat, lng };
}
/**
 * Geofence decision for a scanner fix. The device's reported accuracy widens the circle up to a cap
 * (`maxAccuracyM`), so a poor indoor fix isn't rejected outright, but a vague fix can't stretch the
 * fence indefinitely. GPS is one signal among several (registered device, staff session, server time).
 */
export function geofenceCheck(gate: { lat: number; lng: number; radiusM: number }, fix: { lat: number; lng: number; accuracyM?: number | null }, maxAccuracyM = 50) {
  const distanceM = haversineM(gate, fix);
  const tolerance = Math.min(Math.max(0, fix.accuracyM ?? 0), maxAccuracyM);
  return { distanceM, inside: distanceM <= gate.radiusM + tolerance, allowedM: gate.radiusM + tolerance };
}
