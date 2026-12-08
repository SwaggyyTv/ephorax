// D-69 tasti del volume: modulo nativo locale SosVolume (solo APK Android). Sulla PWA e su iPhone non c'è: null.
import { requireOptionalNativeModule } from 'expo';

export interface SosVolumeModule {
  /** foreground: Ephorax è davanti (AppState 'active') */
  start(foreground: boolean): void;
  stop(): void;
  addListener(event: 'onPress', cb: (p: { direction: number; screenOn: boolean }) => void): { remove(): void };
}

export const SosVolume = requireOptionalNativeModule<SosVolumeModule>('SosVolume');
