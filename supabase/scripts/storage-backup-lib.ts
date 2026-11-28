// T-31b: logica di backup-storage.ts e restore-storage.ts (02 Rilascio, Backup dei file; 15 Backup e Ripristino).
// Le dipendenze esterne (Storage con service role, R2 via wrangler, cifratura age, database) arrivano da fuori:
// gli script veri le collegano, i test le sostituiscono con versioni finte. Stub della Parte B.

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
export function r2Key(_o: { bucket: string; path: string }): string {
  throw new Error('non implementato: r2Key');
}

export function backupStorage(_deps: BackupDeps, _recipient: string): Promise<{ uploaded: number }> {
  throw new Error('non implementato: backupStorage');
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

export function restoreStorage(_deps: RestoreDeps, _identity: string): Promise<{ restored: number }> {
  throw new Error('non implementato: restoreStorage');
}
