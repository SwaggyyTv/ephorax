// Sessione, profilo, MFA e sezione (08 Avvio, M-01, M-01b, Navigazione; 15 Accesso).
import NetInfo from '@react-native-community/netinfo';
import { kv } from './offline/db';
import { offlineStore } from './offline/shared';
import { unregisterPush } from './notifiche/push';
import { logout } from './offline/sync';
import { NO_AUTH_LINK, STORAGE_KEYS, type AuthLink } from '@ephorax/shared';
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import type { Section } from './nav';
import { authLink, supabase } from './supabase';
import { timbraKey, timbraQuery } from './timbra/data';

export interface Profile {
  id: string;
  full_name: string;
  system_role: 'admin' | 'operator';
  works_shifts: boolean;
  is_k9: boolean;
}

type Phase = 'loading' | 'signedOut' | 'signedIn';

interface AuthValue {
  phase: Phase;
  session: Session | null;
  profile: Profile | null;
  /** Avviso sulla schermata di login (uscita dopo i giorni di inattività, 15). */
  notice: { days: number } | null;
  /** aal2: l'admin ha inserito il codice (03, M-01b). */
  mfaVerified: boolean;
  /** L'admin ha un fattore TOTP verificato. */
  hasFactor: boolean;
  /** M-01b da mostrare. */
  mfaPrompt: boolean;
  section: Section;
  /** D-77: arrivati da un link di invito o di reset (scaduto o da cui scegliere la password). */
  passwordLink: AuthLink;
  /** D-77: password scelta, si prosegue come dopo l'accesso. */
  passwordSet(): void;
  signIn(email: string, password: string): Promise<{ error: 'badCredentials' | 'network' | null }>;
  verifyMfa(code: string): Promise<boolean>;
  dismissMfa(): void;
  chooseSection(s: Section): void;
  signOut(): Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);
const DAY = 86_400_000;
const isWeb = Platform.OS === 'web';

const readLastOpen = (): string | null => {
  try {
    return isWeb ? localStorage.getItem(STORAGE_KEYS.lastOpenAt) : null;
  } catch {
    return null;
  }
};
const writeLastOpen = () => {
  try {
    if (isWeb) localStorage.setItem(STORAGE_KEYS.lastOpenAt, new Date().toISOString());
  } catch {
    /* storage non disponibile: il controllo dei 30 giorni salta */
  }
};

async function inactivityDays(): Promise<number> {
  const { data } = await supabase.from('settings').select('value').eq('key', 'pwa_inactivity_days').maybeSingle();
  const n = Number(data?.value);
  return Number.isFinite(n) && n > 0 ? n : 30;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [notice, setNotice] = useState<{ days: number } | null>(null);
  const [mfaVerified, setMfaVerified] = useState(false);
  const [hasFactor, setHasFactor] = useState(false);
  const [mfaPrompt, setMfaPrompt] = useState(false);
  const [section, setSection] = useState<Section>('operator');
  const [passwordLink, setPasswordLink] = useState<AuthLink>(authLink);
  const qc = useQueryClient();

  /** Carica profilo e stato MFA della sessione e sceglie sezione e M-01b. */
  const enter = useCallback(
    async (s: Session) => {
      // errore temporaneo del server (503 mentre PostgREST si ricollega, rete assente): si riprova qualche volta
      // prima di trattare il profilo come mancante (T-15, TC-263)
      // senza rete vale il profilo dell'ultima apertura (12: l'app si apre offline, T-17)
      let p: unknown = null;
      let loaded = false;
      const offline = (await NetInfo.fetch().catch(() => null))?.isConnected === false;
      for (let i = 0; i < (offline ? 0 : 6); i++) {
        const r = await supabase
          .from('profiles')
          .select('id, full_name, system_role, works_shifts, is_k9')
          .eq('id', s.user.id)
          .maybeSingle();
        p = r.data;
        if (!r.error) {
          loaded = true;
          break;
        }
        await new Promise((ok) => setTimeout(ok, 400 * (i + 1)));
      }
      const cacheKey = `profile:${s.user.id}`;
      if (loaded && p) void kv.set(cacheKey, JSON.stringify(p));
      if (!loaded) p = JSON.parse((await kv.get(cacheKey)) ?? 'null');
      const prof = (p as Profile | null) ?? null;
      // 12: Timbra (turno corrente e luogo) si legge già adesso e va in cache, per timbrare anche se la rete cade subito
      if (prof?.works_shifts && loaded) {
        await Promise.race([
          qc.prefetchQuery({ queryKey: timbraKey(prof.id), queryFn: () => timbraQuery(prof.id) }),
          new Promise((ok) => setTimeout(ok, 3000)),
        ]);
      }
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const verified = aal?.currentLevel === 'aal2';
      const factor = (factors?.totp ?? []).some((f) => f.status === 'verified');
      setSession(s);
      setProfile(prof);
      setMfaVerified(verified);
      setHasFactor(factor);
      const admin = prof?.system_role === 'admin';
      setSection(admin && verified ? 'admin' : 'operator');
      setMfaPrompt(admin && !verified);
      setPhase('signedIn');
      writeLastOpen();
    },
    [qc],
  );

  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      const s = data.session;
      if (!s) return alive && setPhase('signedOut');
      // 15 Accesso: PWA non aperta da pwa_inactivity_days → esce da sola
      const last = readLastOpen();
      if (isWeb && last) {
        const days = await inactivityDays();
        if (Date.now() - Date.parse(last) > days * DAY) {
          await supabase.auth.signOut({ scope: 'local' });
          if (!alive) return;
          setNotice({ days });
          setPhase('signedOut');
          return;
        }
      }
      if (alive) await enter(s);
    })();
    return () => {
      alive = false;
    };
  }, [enter]);

  const signIn = useCallback<AuthValue['signIn']>(
    async (email, password) => {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error || !data.session) return { error: error && error.status === 0 ? 'network' : 'badCredentials' };
      setNotice(null);
      await enter(data.session);
      return { error: null };
    },
    [enter],
  );

  const verifyMfa = useCallback<AuthValue['verifyMfa']>(async (code) => {
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const f = (factors?.totp ?? []).find((x) => x.status === 'verified');
    if (!f) return false;
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: f.id, code });
    if (error) return false;
    setMfaVerified(true);
    setMfaPrompt(false);
    setSection('admin');
    return true;
  }, []);

  const chooseSection = useCallback<AuthValue['chooseSection']>(
    (s) => {
      if (s === 'admin' && !mfaVerified) return setMfaPrompt(true);
      setSection(s);
    },
    [mfaVerified],
  );

  const signOut = useCallback(async () => {
    // 12 regole 7 e 8, M-01: prima il token push (con la sessione ancora valida), poi coda, cache e foto, poi l'uscita
    await logout({
      store: offlineStore(),
      clearCache: () => kv.clear(),
      deletePhotos: async () => undefined, // le foto in coda arrivano con le spese (T-20)
      unregisterPushToken: () => unregisterPush(),
      signOut: async () => {
        await supabase.auth.signOut({ scope: 'local' });
      },
    });
    setSession(null);
    setProfile(null);
    setMfaVerified(false);
    setMfaPrompt(false);
    setSection('operator');
    setPhase('signedOut');
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      phase,
      session,
      profile,
      notice,
      mfaVerified,
      hasFactor,
      mfaPrompt,
      section,
      passwordLink,
      passwordSet: () => setPasswordLink(NO_AUTH_LINK),
      signIn,
      verifyMfa,
      dismissMfa: () => setMfaPrompt(false),
      chooseSection,
      signOut,
    }),
    [
      phase,
      session,
      profile,
      notice,
      mfaVerified,
      hasFactor,
      mfaPrompt,
      section,
      passwordLink,
      signIn,
      verifyMfa,
      chooseSection,
      signOut,
    ],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fuori da AuthProvider');
  return v;
}
