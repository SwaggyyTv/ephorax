// TC-421 [T-36] configurazione Expo ed EAS (02 Rilascio; 12 Posizione): profili staging e production con APK,
// googleServicesFile, solo ACCESS_FINE_LOCATION (niente background), testo del permesso di 12.
import { describe, expect, test } from 'vitest';
import { read } from './_util';

const PERM = 'Ephorax usa la posizione quando timbri e, durante un tuo SOS, per far vedere dove sei a chi ti aiuta. Non ti segue durante il turno.';

type AppJson = {
  expo: {
    android?: { package?: string; googleServicesFile?: string; permissions?: string[]; blockedPermissions?: string[] };
    ios?: { infoPlist?: Record<string, string> };
    plugins?: (string | [string, Record<string, unknown>])[];
  };
};

const app = () => JSON.parse(read('apps/mobile/app.json')) as AppJson;
const eas = () => JSON.parse(read('apps/mobile/eas.json')) as { build: Record<string, { android?: { buildType?: string }; env?: Record<string, string> }> };

describe('T-36 Expo ed EAS', () => {
  for (const profile of ['staging', 'production']) {
    test(`TC-421 [T-36] eas.json: profilo ${profile} con buildType apk`, () => {
      expect(eas().build[profile]?.android?.buildType).toBe('apk');
    });
  }

  test('TC-421 [T-36] googleServicesFile per FCM', () => {
    expect(app().expo.android?.googleServicesFile).toBeTruthy();
  });

  test('TC-421 [T-36] solo ACCESS_FINE_LOCATION, niente posizione in background', () => {
    const a = app().expo.android!;
    const perms = a.permissions ?? [];
    expect(perms.map((p) => p.replace('android.permission.', ''))).toContain('ACCESS_FINE_LOCATION');
    expect(perms.some((p) => /BACKGROUND_LOCATION/.test(p))).toBe(false);
    expect((a.blockedPermissions ?? []).some((p) => /ACCESS_BACKGROUND_LOCATION/.test(p))).toBe(true);
    const loc = app().expo.plugins?.find((p) => Array.isArray(p) && p[0] === 'expo-location') as [string, Record<string, unknown>] | undefined;
    if (loc) {
      expect(loc[1].isAndroidBackgroundLocationEnabled ?? false).toBe(false);
      expect(loc[1].isIosBackgroundLocationEnabled ?? false).toBe(false);
    }
  });

  test('TC-421 [T-36] testo del permesso di posizione come in 12', () => {
    const a = app().expo;
    const loc = a.plugins?.find((p) => Array.isArray(p) && p[0] === 'expo-location') as [string, Record<string, unknown>] | undefined;
    const text = loc?.[1].locationWhenInUsePermission ?? a.ios?.infoPlist?.NSLocationWhenInUseUsageDescription;
    expect(text).toBe(PERM);
    expect(a.ios?.infoPlist?.NSLocationAlwaysAndWhenInUseUsageDescription).toBeUndefined();
  });
});
