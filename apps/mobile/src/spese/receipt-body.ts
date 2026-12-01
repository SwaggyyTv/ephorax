// Scontrino scelto nel foglio Nuova spesa (M-14) e il file da caricare nel bucket receipts (07 Caricare lo scontrino). T-30.
export interface Receipt {
  /** Anteprima (object URL o file locale). */
  uri: string;
  /** PWA: il JPEG compresso, salvato così com'è in IndexedDB se la rete manca (12). */
  blob?: Blob;
  /** Android: il JPEG compresso in base64, salvato nella coda SQLite (12). */
  base64?: string;
}

/** Il corpo dell'upload: i byte del JPEG della PWA o il base64 di Android decodificato. */
export function receiptBody(r: { bytes?: ArrayBuffer; base64?: string }): ArrayBuffer {
  if (r.bytes) return r.bytes;
  const bin = atob(r.base64 ?? '');
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
