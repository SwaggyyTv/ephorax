'use client';
// Accesso al pannello (09 A-01, Struttura comune; 15 Accesso): solo admin, sempre con MFA TOTP (aal2).
// Operatore → messaggio e logout. Admin senza fattore → configurazione con QR; con fattore ma aal1 → codice.
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { NO_AUTH_LINK, type AuthLink } from '@ephorax/shared';
import { authLink, supabase } from './supabase';

export interface Profile {
  id: string;
  full_name: string;
  system_role: 'admin' | 'operator';
}

export interface Enrollment {
  factorId: string;
  qr: string;
  secret: string;
  uri: string;
}

export type Phase =
  | { kind: 'loading' }
  | { kind: 'signedOut'; blocked?: boolean; badCredentials?: boolean }
  | { kind: 'enroll'; enrollment: Enrollment }
  | { kind: 'verify' }
  | { kind: 'ready'; profile: Profile };

interface AuthValue {
  phase: Phase;
  /** D-77: arrivati da un link di invito o di reset (scaduto o da cui scegliere la password). */
  passwordLink: AuthLink;
  /** D-77: password scelta, si prosegue con l'MFA. */
  passwordSet(): void;
  signIn(email: string, password: string): Promise<void>;
  /** Conferma il codice TOTP (configurazione o verifica). false se il codice non è valido. */
  submitCode(code: string): Promise<boolean>;
  /** Prima di un'azione che cambia dati (09 Struttura comune): true se la sessione è aal2, altrimenti chiede il codice. */
  requireAal2(): Promise<boolean>;
  signOut(): Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [passwordLink, setPasswordLink] = useState<AuthLink>(NO_AUTH_LINK);

  const enter = useCallback(async (s: Session) => {
    const sb = supabase();
    // errore temporaneo del server (503, rete): si riprova prima di trattare il profilo come mancante (T-15)
    let p: unknown = null;
    for (let i = 0; i < 6; i++) {
      const r = await sb.from('profiles').select('id, full_name, system_role').eq('id', s.user.id).maybeSingle();
      p = r.data;
      if (!r.error) break;
      await new Promise((ok) => setTimeout(ok, 400 * (i + 1)));
    }
    const prof = (p as Profile | null) ?? null;
    if (prof?.system_role !== 'admin') {
      // A-01: il pannello è solo per gli admin; la sessione non resta
      await sb.auth.signOut({ scope: 'local' });
      setPhase({ kind: 'signedOut', blocked: true });
      return;
    }
    const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel === 'aal2') return setPhase({ kind: 'ready', profile: prof });
    const { data: factors } = await sb.auth.mfa.listFactors();
    const totp = factors?.all.filter((f) => f.factor_type === 'totp') ?? [];
    if (totp.some((f) => f.status === 'verified')) return setPhase({ kind: 'verify' });
    // primo accesso: si tolgono le configurazioni lasciate a metà e se ne crea una nuova (QR code)
    for (const f of totp) await sb.auth.mfa.unenroll({ factorId: f.id });
    const { data: en, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Ephorax' });
    if (error || !en) {
      await sb.auth.signOut({ scope: 'local' });
      return setPhase({ kind: 'signedOut' });
    }
    setPhase({ kind: 'enroll', enrollment: { factorId: en.id, qr: en.totp.qr_code, secret: en.totp.secret, uri: en.totp.uri } });
  }, []);

  useEffect(() => {
    let alive = true;
    const sb = supabase();
    setPasswordLink(authLink());
    void sb.auth.getSession().then(({ data }) => {
      if (!alive) return;
      if (data.session) void enter(data.session);
      else setPhase({ kind: 'signedOut' });
    });
    const { data: sub } = sb.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && alive) setPhase((ph) => (ph.kind === 'signedOut' ? ph : { kind: 'signedOut' }));
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [enter]);

  const signIn = useCallback<AuthValue['signIn']>(
    async (email, password) => {
      const { data, error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
      if (error || !data.session) return setPhase({ kind: 'signedOut', badCredentials: true });
      await enter(data.session);
    },
    [enter],
  );

  const submitCode = useCallback<AuthValue['submitCode']>(
    async (code) => {
      const sb = supabase();
      let factorId: string | undefined;
      if (phase.kind === 'enroll') factorId = phase.enrollment.factorId;
      else {
        const { data } = await sb.auth.mfa.listFactors();
        factorId = data?.totp.find((f) => f.status === 'verified')?.id;
      }
      if (!factorId) return false;
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
      if (error) return false;
      const { data } = await sb.auth.getSession();
      if (data.session) await enter(data.session);
      return true;
    },
    [phase, enter],
  );

  const requireAal2 = useCallback(async () => {
    const { data } = await supabase().auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.currentLevel === 'aal2') return true;
    setPhase({ kind: 'verify' });
    return false;
  }, []);

  const signOut = useCallback(async () => {
    await supabase().auth.signOut({ scope: 'local' });
    setPhase({ kind: 'signedOut' });
  }, []);

  const passwordSet = useCallback(() => setPasswordLink(NO_AUTH_LINK), []);
  const value = useMemo<AuthValue>(
    () => ({ phase, passwordLink, passwordSet, signIn, submitCode, requireAal2, signOut }),
    [phase, passwordLink, passwordSet, signIn, submitCode, requireAal2, signOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fuori da AuthProvider');
  return v;
}
