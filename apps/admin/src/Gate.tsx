'use client';
// Porta del pannello: A-01 Login, configurazione e verifica MFA, poi la struttura con barra laterale (09).
import { authRedirect, passwordProblem, t, TID, type AuthLinkKind } from '@ephorax/shared';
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
  const { signIn, passwordLink } = useAuth();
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
  // D-78: dal link scaduto si chiede da soli un link nuovo; la risposta è sempre la stessa
  const [linkSent, setLinkSent] = useState(false);
  const newLink = async () => {
    if (busy || !email.trim()) return;
    setBusy(true);
    await supabase().functions.invoke('request-link', { body: { email: email.trim() } }).catch(() => undefined);
    setBusy(false);
    setLinkSent(true);
  };
  const forgot = async () => {
    if (email.trim())
      await supabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: authRedirect(window.location.origin, 'recovery') });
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
        {passwordLink.expired ? (
          <p className="error" role="alert">
            {t('login.setPassword.expired')}
          </p>
        ) : null}
        <label className="field">
          {t('login.email')}
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        {passwordLink.expired ? (
          <>
            <button className="btn btn-secondary" type="button" onClick={newLink} disabled={busy}>
              {t('login.setPassword.newLink')}
            </button>
            {linkSent ? <p className="notice">{t('login.setPassword.newLinkSent')}</p> : null}
          </>
        ) : null}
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

/** D-77: "Scegli la password" dal link di invito o di reset; minimo 10 caratteri (docs/15). Poi l'MFA. */
function SetPassword({ kind }: { kind: AuthLinkKind }) {
  const { passwordSet } = useAuth();
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const problem = passwordProblem(pw, again);
    if (problem) return setError(t(`login.setPassword.${problem}`));
    setBusy(true);
    setError(null);
    const { error: err } = await supabase().auth.updateUser({ password: pw });
    setBusy(false);
    if (err) return setError(t(err.code === 'same_password' ? 'login.setPassword.same' : 'common.loadError'));
    passwordSet();
  };
  return (
    <main className="auth">
      <form className="auth-card" onSubmit={submit}>
        <Logo />
        <h1 className="auth-title">{t(kind === 'invite' ? 'login.setPassword.titleInvite' : 'login.setPassword.titleRecovery')}</h1>
        <label className="field">
          {t('login.setPassword.new')}
          <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required autoFocus />
        </label>
        <label className="field">
          {t('login.setPassword.again')}
          <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required />
        </label>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {t('login.setPassword.submit')}
        </button>
      </form>
    </main>
  );
}

function Door({ children }: { children: ReactNode }) {
  const { phase, passwordLink } = useAuth();
  if (phase.kind === 'loading') return <main className="auth" aria-busy="true" />;
  // D-77: con la verifica in due passaggi già attiva Supabase cambia la password solo dopo il codice (aal2): prima il
  // codice, poi "Scegli la nuova password". Al primo invito (nessun fattore) la password viene prima dell'attivazione.
  if (phase.kind === 'verify') return <Mfa />;
  if (passwordLink.kind && !passwordLink.expired && phase.kind !== 'signedOut') return <SetPassword kind={passwordLink.kind} />;
  if (phase.kind === 'signedOut') return <Login blocked={phase.blocked} badCredentials={phase.badCredentials} />;
  if (phase.kind === 'enroll') return <Mfa enrollment={phase.enrollment} />;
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
