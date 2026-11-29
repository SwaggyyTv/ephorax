// 08 M-03, D-25: link "Apri in Mappe". Apple Mappe sulla PWA (iPhone) e su iOS, Google Maps su Android,
// sempre con le coordinate del luogo. T-15, TC-311.
export function mapsUrl(place: { lat: number; lng: number; label?: string }, os: 'android' | 'ios' | 'web'): string {
  const ll = `${place.lat},${place.lng}`;
  if (os === 'android') return `https://www.google.com/maps/search/?api=1&query=${ll}`;
  const q = place.label ? `&q=${encodeURIComponent(place.label)}` : '';
  return `https://maps.apple.com/?ll=${ll}${q}`;
}
