// D-79 (S-2b): lo squillo ad app chiusa c'è solo sull'APK (ring.native.ts). Sulla PWA l'SOS resta la Web Push (D-71).
import type { Event } from '@notifee/react-native';

export async function stopRing(_sosId: string): Promise<void> {}
export function listenRing(_open: (path: string) => void): () => void {
  return () => undefined;
}
export async function handleRingEvent(_e: Event): Promise<string | null> {
  return null;
}
