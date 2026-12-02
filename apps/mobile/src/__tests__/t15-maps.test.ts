// T-15: link "Apri in Mappe" (docs/13 TC-311; 08 M-03; D-25). Apple Mappe sulla PWA iPhone, Google Maps su Android.
import { describe, expect, test } from 'vitest';
import { mapsUrl } from '../maps';

const VILLA = { lat: 45.4642, lng: 9.19, label: 'Villa Reale' };

describe('T-15 mapsUrl', () => {
  test('TC-311 [T-15] PWA (web, iPhone) → Apple Mappe con le coordinate', () => {
    const u = new URL(mapsUrl(VILLA, 'web'));
    expect(u.hostname).toBe('maps.apple.com');
    expect(u.searchParams.get('ll') ?? u.searchParams.get('q') ?? u.searchParams.get('daddr')).toContain(
      '45.4642,9.19',
    );
  });

  test('TC-311 [T-15] iOS → Apple Mappe', () => {
    expect(new URL(mapsUrl(VILLA, 'ios')).hostname).toBe('maps.apple.com');
  });

  test('TC-311 [T-15] Android → Google Maps con le coordinate', () => {
    const u = mapsUrl(VILLA, 'android');
    expect(u.startsWith('geo:') || /google\.[a-z.]+\/maps/.test(u)).toBe(true);
    expect(u).toContain('45.4642,9.19');
  });
});
