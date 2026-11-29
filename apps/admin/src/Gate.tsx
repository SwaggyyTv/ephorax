'use client';
// Porta del pannello: A-01 Login, configurazione e verifica MFA, poi la struttura con barra laterale (09).
import { t, TID } from '@ephorax/shared';
import { useState, type FormEvent, type ReactNode } from 'react';
import { AuthProvider, useAuth, type Enrollment } from './auth';
import { Shell } from './Shell';
import { supabase } from './supabase';

function Logo() {
  return (
    <div className="auth-logo">
      <div className="logo-mark" aria-hidden="true">
        E
      </div>
      <div className="app-name">{t('common.appName')}</div>
    </div>
  );
}

function Login({ blocked, badCredentials }: { blocked?: boolean; badCredentials?: boolean }) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    await signIn(email, password);
    setBusy(false);
  };
  const forgot = async () => {
    if (email.trim()) await supabase().auth.resetPasswordForEmail(email.trim());
  };
  return (
    <main className="auth">
      <form className="auth-card" onSubmit={submit}>
        <Logo />
        {blocked ? (
          <p className="notice" role="alert">
            {t('admin.operatorBlocked')}
          </p>
        ) : null}
        <label className="field">
          {t('login.email')}
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="field">
          {t('login.password')}
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {badCredentials ? <p className="error">{t('login.badCredentials')}</p> : null}
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {t('login.submit')}
        </button>
        <button className="btn btn-link" type="button" onClick={forgot}>
          {t('login.forgot')}
        </button>
      </form>
    </main>
  );
}

/** Configurazione (con QR) o verifica del codice TOTP. Si conferma con Invio (D-31). */
function Mfa({ enrollment }: { enrollment?: Enrollment }) {
  const { submitCode, signOut } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || code.trim().length !== 6) return;
    setBusy(true);
    const ok = await submitCode(code);
    setBusy(false);
    if (!ok) {
      setWrong(true);
      setCode('');
    }
  };
  return (
    <main className="auth">
      <form className="auth-card" onSubmit={submit}>
        <Logo />
        {enrollment ? (
          <>
            {/* data-otpauth / data-secret: lo stesso segreto del QR, per chi lo inserisce a mano */}
            <img className="qr" src={enrollment.qr} alt={t('admin.qrAlt')} data-otpauth={enrollment.uri} data-secret={enrollment.secret} />
            <p className="secret">{enrollment.secret}</p>
          </>
        ) : null}
        <label className="field code">
          {t('mfa.prompt')}
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            aria-invalid={wrong || undefined}
            onChange={(e) => {
              setWrong(false);
              setCode(e.target.value.replace(/\D/g, ''));
            }}
            autoFocus
          />
        </label>
        {enrollment ? null : <p className="notice">{t('mfa.lost')}</p>}
        <button className="btn btn-secondary" type="button" onClick={() => void signOut()}>
          {t('common.logout')}
        </button>
      </form>
    </main>
  );
}

function Door({ children }: { children: ReactNode }) {
  const { phase } = useAuth();
  if (phase.kind === 'loading') return <main className="auth" aria-busy="true" />;
  if (phase.kind === 'signedOut') return <Login blocked={phase.blocked} badCredentials={phase.badCredentials} />;
  if (phase.kind === 'enroll') return <Mfa enrollment={phase.enrollment} />;
  if (phase.kind === 'verify') return <Mfa />;
  return (
    <Shell profile={phase.profile} testId={TID.sidebar}>
      {children}
    </Shell>
  );
}

export function Gate({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <Door>{children}</Door>
    </AuthProvider>
  );
}
