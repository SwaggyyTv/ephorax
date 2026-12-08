// 12 (T-17): l'app si apre anche senza rete. Dati letti dal server con una copia sul telefono: con la rete si legge e
// si aggiorna la copia, senza vale l'ultima copia; senza copia l'errore resta (TC-331).
export interface CopyStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

export async function withOfflineCopy<T>(key: string, load: () => Promise<T>, store: CopyStore): Promise<T> {
  try {
    const v = await load();
    void store.set(key, JSON.stringify(v)).catch(() => undefined);
    return v;
  } catch (e) {
    const cached = await store.get(key).catch(() => null);
    if (cached) return JSON.parse(cached) as T;
    throw e;
  }
}
