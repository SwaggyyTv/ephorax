// 08 M-03, D-25: link "Apri in Mappe".
import { notImplemented } from './notimpl';

export function mapsUrl(_place: { lat: number; lng: number; label?: string }, _os: 'android' | 'ios' | 'web'): string {
  return notImplemented('mapsUrl');
}
