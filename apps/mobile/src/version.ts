// Confronto di versioni "x.y.z" (02 Rilascio; 08 Avvio: aggiornamento dell'APK sotto settings.min_android_version). T-36.
const parts = (v: string) => v.split('.').map((x) => Number.parseInt(x, 10) || 0);

/** true se `v` è più vecchia di `min`. */
export function isOlder(v: string, min: string): boolean {
  const a = parts(v);
  const b = parts(min);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d < 0;
  }
  return false;
}
