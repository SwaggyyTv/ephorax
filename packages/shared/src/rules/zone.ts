// R-22 zona. Il server ricalcola e decide.

export interface LatLng { lat: number; lng: number }
export interface Fix extends LatLng { accuracy: number; mocked?: boolean }

const R = 6_371_000; // raggio medio della Terra in metri
const rad = (x: number) => (x * Math.PI) / 180;

/** Distanza in metri interi (R-22). */
export function haversine(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

/** R-22: distance <= radius + min(accuracy, 50). */
export function inZoneByDistance(distance: number, radius: number, accuracy: number): boolean {
  return distance <= radius + Math.min(Math.max(0, accuracy), 50);
}

/** R-22: posizione assente o simulata = fuori zona. */
export function inZone(fix: Fix | null, place: LatLng, radius: number): { inZone: boolean; distance: number | null } {
  if (!fix) return { inZone: false, distance: null };
  const distance = haversine(fix, place);
  if (fix.mocked) return { inZone: false, distance };
  return { inZone: inZoneByDistance(distance, radius, fix.accuracy), distance };
}
