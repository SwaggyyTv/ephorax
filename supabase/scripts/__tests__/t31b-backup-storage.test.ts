// TC-402 [T-31b] backup-storage.ts e restore-storage.ts (02 Rilascio; 15 Backup e Ripristino).
// Storage e R2 finti; ultimo backup riuscito ieri. Solo i file nuovi, cifrati con la chiave pubblica age, su R2;
// archive_backed_up_at solo sui PDF caricati; riga backup in job_runs; il restore decifra e ricarica negli stessi percorsi.
import { describe, expect, test } from 'vitest';
import { backupStorage, r2Key, restoreStorage, type StorageObject } from '../storage-backup-lib';

const RECIPIENT = 'age1testrecipient0000000000000000000000000000000000000000000';
const IDENTITY = 'AGE-SECRET-KEY-1TESTIDENTITY';
const YESTERDAY = '2026-11-25T02:00:00Z';
const NOW = '2026-11-26T02:00:00Z';

// cifratura finta ma verificabile: prefisso col destinatario + byte invertiti
const enc = new TextEncoder();
const fakeEncrypt = async (d: Uint8Array, r: string) => new Uint8Array([...enc.encode(`AGE:${r}:`), ...d.map((b) => 255 - b)]);
const fakeDecrypt = async (d: Uint8Array, id: string) => {
  expect(id).toBe(IDENTITY);
  const head = enc.encode(`AGE:${RECIPIENT}:`);
  expect([...d.slice(0, head.length)]).toEqual([...head]);
  return d.slice(head.length).map((b) => 255 - b);
};

function world() {
  const files: (StorageObject & { data: Uint8Array })[] = [
    { bucket: 'receipts', path: 'lt/2026-11/old.jpg', createdAt: '2026-11-24T10:00:00Z', data: enc.encode('vecchio') },
    { bucket: 'receipts', path: 'lt/2026-11/new.jpg', createdAt: '2026-11-25T10:00:00Z', data: enc.encode('nuovo scontrino') },
    { bucket: 'archives', path: '2026-10/gb.pdf', createdAt: '2026-11-25T11:00:00Z', data: enc.encode('%PDF-1.7 nota') },
  ];
  const r2 = new Map<string, Uint8Array>();
  const marked: string[] = [];
  const runs: string[] = [];
  let since: string | null = null;
  return {
    files,
    r2,
    marked,
    runs,
    get since() {
      return since;
    },
    deps: {
      listNew: async (s: string | null) => {
        since = s;
        return files.filter((f) => s == null || f.createdAt > s).map(({ bucket, path, createdAt }) => ({ bucket, path, createdAt }));
      },
      download: async (o: StorageObject) => files.find((f) => f.bucket === o.bucket && f.path === o.path)!.data,
      encrypt: fakeEncrypt,
      put: async (k: string, d: Uint8Array) => void r2.set(k, d),
      lastSuccess: async (): Promise<string | null> => YESTERDAY,
      markArchivesBackedUp: async (p: string[]) => void marked.push(...p),
      recordRun: async (at: string) => void runs.push(at),
      now: () => NOW,
    },
  };
}

describe('T-31b backup dei file', () => {
  test('TC-402 [T-31b] solo i file nuovi dall\'ultimo backup riuscito, cifrati, su R2', async () => {
    const w = world();
    const r = await backupStorage(w.deps, RECIPIENT);
    expect(w.since).toBe(YESTERDAY);
    expect(r.uploaded).toBe(2);
    expect([...w.r2.keys()].sort()).toEqual([r2Key({ bucket: 'archives', path: '2026-10/gb.pdf' }), r2Key({ bucket: 'receipts', path: 'lt/2026-11/new.jpg' })].sort());
    for (const v of w.r2.values()) {
      expect(new TextDecoder().decode(v.slice(0, 4))).toBe('AGE:');
      expect(new TextDecoder().decode(v)).not.toContain('scontrino');
    }
  });

  test('TC-402 [T-31b] archive_backed_up_at solo sui PDF caricati; riga backup in job_runs', async () => {
    const w = world();
    await backupStorage(w.deps, RECIPIENT);
    expect(w.marked).toEqual(['2026-10/gb.pdf']);
    expect(w.runs).toEqual([NOW]);
  });

  test('TC-402 [T-31b] se un upload fallisce non si segna niente e non si scrive job_runs', async () => {
    const w = world();
    await expect(
      backupStorage({ ...w.deps, put: async () => Promise.reject(new Error('R2 non raggiungibile')) }, RECIPIENT),
    ).rejects.toThrow();
    expect(w.marked).toEqual([]);
    expect(w.runs).toEqual([]);
  });

  test('TC-402 [T-31b] restore: decifra e ricarica negli stessi bucket e percorsi', async () => {
    const w = world();
    w.deps.lastSuccess = async () => null; // primo backup: tutti i file
    await backupStorage(w.deps, RECIPIENT);
    const restored: { bucket: string; path: string; data: string }[] = [];
    const r = await restoreStorage(
      {
        listR2: async () => [...w.r2.keys()],
        get: async (k) => w.r2.get(k)!,
        decrypt: fakeDecrypt,
        upload: async (bucket, path, data) => void restored.push({ bucket, path, data: new TextDecoder().decode(data) }),
      },
      IDENTITY,
    );
    expect(r.restored).toBe(3);
    expect(restored.sort((a, b) => a.path.localeCompare(b.path))).toEqual(
      w.files.map((f) => ({ bucket: f.bucket, path: f.path, data: new TextDecoder().decode(f.data) })).sort((a, b) => a.path.localeCompare(b.path)),
    );
  });
});
