// R-22 zona. Il server ricalcola e decide.
import { notImplemented } from './notimpl';

export interface LatLng { lat: number; lng: number }
export interface Fix extends LatLng { accuracy: number; mocked?: boolean }

/** Distanza in metri interi. */
export function haversine(_a: LatLng, _b: LatLng): number {
  return notImplemented('haversine (T-05)');
}
/** distance <= radius + min(accuracy, 50). */
export function inZoneByDistance(_distance: number, _radius: number, _accuracy: number): boolean {
  return notImplemented('inZoneByDistance (T-05)');
}
/** Posizione assente o simulata = fuori zona. */
export function inZone(_fix: Fix | null, _place: LatLng, _radius: number): { inZone: boolean; distance: number | null } {
  return notImplemented('inZone (T-05)');
}
