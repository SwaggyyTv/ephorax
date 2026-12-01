// T-31b: logica di backup-storage.ts e restore-storage.ts (02 Rilascio, Backup dei file; 15 Backup e Ripristino).
// Le dipendenze esterne (Storage con service role, R2 via wrangler, cifratura age, database) arrivano da fuori:
// gli script veri le collegano, i test le sostituiscono con versioni finte. T-31b, TC-402.

export interface StorageObject {
  bucket: 'receipts' | 'archives';
  path: string; // percorso dentro il bucket
  createdAt: string; // ISO
}

export interface BackupDeps {
  /** Oggetti dei due bucket creati dopo `since` (service role). */
  listNew(since: string | null): Promise<StorageObject[]>;
  download(o: StorageObject): Promise<Uint8Array>;
  /** Cifra con la chiave pubblica age (AGE_RECIPIENT). */
  encrypt(data: Uint8Array, recipient: string): Promise<Uint8Array>;
  /** Carica su R2 (wrangler r2 object put). */
  put(key: string, data: Uint8Array): Promise<void>;
  /** Ultimo backup riuscito (riga job = 'backup' in job_runs), o null. */
  lastSuccess(): Promise<string | null>;
  /** Segna archive_backed_up_at sulle note il cui PDF (archive_path) è su R2. */
  markArchivesBackedUp(archivePaths: string[]): Promise<void>;
  /** Scrive la riga job = 'backup' in job_runs. */
  recordRun(at: string): Promise<void>;
  now(): string;
}

/** Chiave su R2 di un file: `files/{bucket}/{path}.age`. */
export function r2Key(o: { bucket: string; path: string }): string {
  return `files/${o.bucket}/${o.path}.age`;
}

/** Inverso di r2Key: `files/{bucket}/{path}.age` → bucket e percorso; null per le chiavi che non sono file. */
export function fromR2Key(key: string): { bucket: string; path: string } | null {
  const m = /^files\/([^/]+)\/(.+)\.age$/.exec(key);
  return m ? { bucket: m[1]!, path: m[2]! } : null;
}

/**
 * Backup incrementale: i file creati dopo l'ultimo backup riuscito, cifrati con age, su R2. Solo se tutti gli upload
 * riescono si segnano i PDF (archive_backed_up_at) e la riga `backup` in job_runs: un errore lascia tutto com'era e il
 * prossimo giro riprova dagli stessi file (R-78: niente purge senza copia su R2).
 */
export async function backupStorage(deps: BackupDeps, recipient: string): Promise<{ uploaded: number }> {
  const at = deps.now();
  const since = await deps.lastSuccess();
  const list = await deps.listNew(since);
  const pdfs: string[] = [];
  for (const o of list) {
    const data = await deps.download(o);
    await deps.put(r2Key(o), await deps.encrypt(data, recipient));
    if (o.bucket === 'archives') pdfs.push(o.path);
  }
  if (pdfs.length) await deps.markArchivesBackedUp(pdfs);
  await deps.recordRun(at);
  return { uploaded: list.length };
}

export interface RestoreDeps {
  /** Chiavi presenti su R2 sotto files/. */
  listR2(): Promise<string[]>;
  get(key: string): Promise<Uint8Array>;
  /** Decifra con l'identità age (chiave privata stampata, 15). */
  decrypt(data: Uint8Array, identity: string): Promise<Uint8Array>;
  /** Carica nel bucket del nuovo progetto, stesso percorso. */
  upload(bucket: string, path: string, data: Uint8Array): Promise<void>;
}

/** Ripristino (15): decifra ogni file di R2 e lo ricarica nello stesso bucket e percorso. */
export async function restoreStorage(deps: RestoreDeps, identity: string): Promise<{ restored: number }> {
  let restored = 0;
  for (const key of await deps.listR2()) {
    const o = fromR2Key(key);
    if (!o) continue;
    await deps.upload(o.bucket, o.path, await deps.decrypt(await deps.get(key), identity));
    restored += 1;
  }
  return { restored };
}
