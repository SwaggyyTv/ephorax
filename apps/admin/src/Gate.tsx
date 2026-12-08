'use client';
// Porta del pannello: A-01 Login, configurazione e verifica MFA, poi la struttura con barra laterale (09).
import { authRedirect, passwordProblem, t, TID, type AuthLinkKind } from '@ephorax/shared';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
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

const RETRY_S = 60; // Supabase Auth: un'email di link ogni 60 s per utente (smtp_max_frequency)

function Login({ blocked, badCredentials }: { blocked?: boolean; badCredentials?: boolean }) {
  const { signIn, passwordLink, passwordSet } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  // D-78: link nuovo (dal link scaduto) o Password dimenticata?: sempre lo stesso riscontro, poi 60 s di attesa
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const left = sentAt ? Math.max(0, RETRY_S - Math.floor((now - sentAt) / 1000)) : 0;
  useEffect(() => {
    if (!left) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [left > 0]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    await signIn(email, password);
    setBusy(false);
  };
  const askLink = async (how: 'new' | 'forgot') => {
    const to = email.trim();
    setMissing(!to);
    if (!to || busy || left) return;
    setBusy(true);
    if (how === 'new')
      await supabase()
        .functions.invoke('request-link', { body: { email: to } })
        .catch(() => undefined);
    else
      await supabase().auth.resetPasswordForEmail(to, { redirectTo: authRedirect(window.location.origin, 'recovery') });
    setBusy(false);
    setSentAt(Date.now());
    setNow(Date.now());
  };
  const expired = passwordLink.expired;
  const sent = sentAt ? (
    <p className="notice" role="status">
      {t('login.setPassword.newLinkSent')} {left ? t('login.setPassword.retryIn', { s: left }) : null}
    </p>
  ) : null;
  return (
    <main className="auth">
      <form
        className="auth-card"
        noValidate={expired}
        onSubmit={expired ? (e) => (e.preventDefault(), void askLink('new')) : submit}
      >
        <Logo />
        {blocked ? (
          <p className="notice" role="alert">
            {t('admin.operatorBlocked')}
          </p>
        ) : null}
        {expired ? (
          <p className="error" role="alert">
            {t('login.setPassword.expired')}
          </p>
        ) : null}
        <label className="field">
          {t('login.email')}
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoFocus={expired}
          />
        </label>
        {missing ? <p className="error">{t('login.emailMissing')}</p> : null}
        {expired ? (
          <>
            <button className="btn btn-primary" type="submit" disabled={busy || left > 0}>
              {t('login.setPassword.newLink')}
            </button>
            {sent}
            <button className="btn btn-link" type="button" onClick={passwordSet}>
              {t('login.backToLogin')}
            </button>
          </>
        ) : (
          <>
            <label className="field">
              {t('login.password')}
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            {badCredentials ? <p className="error">{t('login.badCredentials')}</p> : null}
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {t('login.submit')}
            </button>
            <button
              className="btn btn-link"
              type="button"
              onClick={() => void askLink('forgot')}
              disabled={busy || left > 0}
            >
              {t('login.forgot')}
            </button>
            {sent}
          </>
        )}
      </form>
    </main>
  );
}

/** Configurazione (con QR) o verifica del codice TOTP: 6 caselle, parte da solo alla sesta cifra (D-31, D-80). */
function Mfa({ enrollment }: { enrollment?: Enrollment }) {
  const { submitCode, signOut } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [focused, setFocused] = useState(false);
  const send = async (value: string) => {
    if (busy || value.length !== 6) return;
    setBusy(true);
    const ok = await submitCode(value);
    setBusy(false);
    if (!ok) {
      setWrong(true);
      setCode('');
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(code);
  };
  return (
    <main className="auth">
      <form className="auth-card" onSubmit={submit}>
        <Logo />
        {enrollment ? (
          <>
            {/* data-otpauth / data-secret: lo stesso segreto del QR, per chi lo inserisce a mano */}
            <img
              className="qr"
              src={enrollment.qr}
              alt={t('admin.qrAlt')}
              data-otpauth={enrollment.uri}
              data-secret={enrollment.secret}
            />
            <p className="secret">{enrollment.secret}</p>
          </>
        ) : null}
        <label className="field code">
          {t('mfa.prompt')}
          {/* un solo campo vero (incolla, completamento del codice, lettori di schermo) sopra 6 caselle disegnate */}
          <span className="otp">
            <input
              className="otp-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              disabled={busy}
              aria-invalid={wrong || undefined}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                setWrong(false);
                setCode(digits);
                if (digits.length === 6) void send(digits);
              }}
              autoFocus
            />
            <span className="otp-slots" aria-hidden="true" data-invalid={wrong || undefined}>
              {Array.from({ length: 6 }, (_, i) => (
                <span
                  key={i}
                  className="otp-slot"
                  data-active={(focused && i === Math.min(code.length, 5)) || undefined}
                >
                  {code[i] ?? ''}
                </span>
              ))}
            </span>
          </span>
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
        <h1 className="auth-title">
          {t(kind === 'invite' ? 'login.setPassword.titleInvite' : 'login.setPassword.titleRecovery')}
        </h1>
        <label className="field">
          {t('login.setPassword.new')}
          <input
            type="password"
            autoComplete="new-password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            required
            autoFocus
          />
        </label>
        <label className="field">
          {t('login.setPassword.again')}
          <input
            type="password"
            autoComplete="new-password"
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            required
          />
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
  if (passwordLink.kind && !passwordLink.expired && phase.kind !== 'signedOut')
    return <SetPassword kind={passwordLink.kind} />;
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
