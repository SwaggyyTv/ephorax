// D-79 (S-2b): messaggi di soli dati della funzione push per lo squillo dell'SOS. Il task in background di
// expo-notifications li consegna in forme diverse secondo la versione e lo stato dell'app (oggetto `data`, campo
// `body` o `dataString` con il JSON): si cerca l'oggetto che ha `kind`.
export type RingMessage =
  | { kind: 'ring'; sosId: string; title: string; body: string; url: string | null }
  | { kind: 'stop'; sosId: string };

/** Durata dello squillo (D-79): 60 s, poi resta la notifica normale con Accetta/Rifiuta. */
export const RING_MS = 60_000;

function find(x: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 5 || x == null) return null;
  if (typeof x === 'string') {
    if (!x.startsWith('{')) return null;
    try {
      return find(JSON.parse(x), depth + 1);
    } catch {
      return null;
    }
  }
  if (typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (typeof o.kind === 'string' && typeof o.sos_id === 'string') return o;
  for (const k of ['data', 'body', 'dataString', 'notification', 'request', 'content', 'payload']) {
    const hit = find(o[k], depth + 1);
    if (hit) return hit;
  }
  return null;
}

export function ringMessage(raw: unknown): RingMessage | null {
  const o = find(raw);
  if (!o) return null;
  const sosId = String(o.sos_id);
  if (o.kind === 'sos_stop') return { kind: 'stop', sosId };
  if (o.kind === 'sos' && (o.ring === true || o.ring === 'true'))
    return { kind: 'ring', sosId, title: String(o.title ?? ''), body: String(o.body ?? ''), url: o.url ? String(o.url) : null };
  return null;
}

/** id delle due notifiche: quella che squilla e quella che resta dopo i 60 s. */
export const ringIds = (sosId: string) => ({ ring: `sos-${sosId}`, after: `sos-${sosId}-after` });

/** Percorso nell'app da ephorax://sos/{id}. */
export const ringPath = (m: { url: string | null; sosId: string }) => `/${(m.url ?? `ephorax://sos/${m.sosId}`).replace(/^ephorax:\/\//, '')}`;
