// D-77: link delle email di invito e di reset. Supabase Auth torna all'indirizzo di redirect con, nel frammento,
// la sessione e il tipo (#access_token=…&type=invite|recovery) oppure l'errore (#error_code=otp_expired…).
// Il tipo arriva anche da ?link=invite|recovery, che mettiamo noi nel redirect: serve quando il link è scaduto,
// perché allora Supabase non dice di che tipo era.
export type AuthLinkKind = 'invite' | 'recovery';
export interface AuthLink {
  kind: AuthLinkKind | null;
  /** Il link era scaduto o già usato. */
  expired: boolean;
}

export const NO_AUTH_LINK: AuthLink = { kind: null, expired: false };

const asKind = (v: string | null): AuthLinkKind | null => (v === 'invite' || v === 'recovery' ? v : null);

export function parseAuthLink(hash: string, search: string): AuthLink {
  const h = new URLSearchParams(hash.replace(/^#/, ''));
  const q = new URLSearchParams(search.replace(/^\?/, ''));
  const expired = !!(h.get('error_code') ?? h.get('error') ?? q.get('error_code') ?? q.get('error'));
  // il tipo del frammento vale di più: un reinvio a chi ha già confermato l'account parte come recovery
  const kind = asKind(h.get('type')) ?? asKind(q.get('link'));
  if (!expired && !h.get('access_token')) return NO_AUTH_LINK;
  return { kind, expired };
}

/** Indirizzo di ritorno dei link: la pagina di partenza con ?link=… (D-77). */
export function authRedirect(base: string, kind: AuthLinkKind): string {
  return `${base.replace(/\/+$/, '')}/?link=${kind}`;
}

/** D-77, docs/15: password di almeno 10 caratteri, ripetuta uguale. */
export function passwordProblem(pw: string, again: string): 'short' | 'mismatch' | null {
  if (pw.length < 10) return 'short';
  if (pw !== again) return 'mismatch';
  return null;
}
