// M-01 Login (08): Email, Password, Accedi, Password dimenticata?
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useAuth } from '../auth';
import { recoveryRedirect, supabase } from '../supabase';
import { useTheme } from '../theme';
import { Button, Field, Screen, T } from '../ui';

const RETRY_S = 60;

export function Login() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { signIn, notice, passwordLink, passwordSet } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await signIn(email, password);
    setBusy(false);
    if (r.error === 'badCredentials') setError(t('login.badCredentials'));
    else if (r.error) setError(t('common.loadError'));
  };
  // D-78: link nuovo (dal link scaduto) o Password dimenticata?: sempre lo stesso riscontro, poi 60 s di attesa
  // (Supabase Auth manda un'email di link ogni 60 s per utente)
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const left = sentAt ? Math.max(0, RETRY_S - Math.floor((now - sentAt) / 1000)) : 0;
  useEffect(() => {
    if (!left) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [left > 0]);
  const askLink = async (how: 'new' | 'forgot') => {
    const to = email.trim();
    setError(to ? null : t('login.emailMissing'));
    if (!to || busy || left) return;
    setBusy(true);
    if (how === 'new') await supabase.functions.invoke('request-link', { body: { email: to } }).catch(() => undefined);
    else await supabase.auth.resetPasswordForEmail(to, { redirectTo: recoveryRedirect() });
    setBusy(false);
    setSentAt(Date.now());
    setNow(Date.now());
  };
  const expired = passwordLink.expired;
  const sent = sentAt ? (
    <T muted>
      {t('login.setPassword.newLinkSent')} {left ? t('login.setPassword.retryIn', { s: left }) : ''}
    </T>
  ) : null;

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 12, paddingVertical: 32 }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 16,
            backgroundColor: c.ink,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <T v="title" color={c['on-ink']}>
            E
          </T>
        </View>
        <T v="title">{t('common.appName')}</T>
      </View>
      {notice ? <T muted>{t('login.inactive', { days: notice.days })}</T> : null}
      {expired ? <T color={c.bad}>{t('login.setPassword.expired')}</T> : null}
      <Field
        label={t('login.email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
      />
      {expired ? (
        <>
          {error ? <T color={c.bad}>{error}</T> : null}
          <Button
            label={t('login.setPassword.newLink')}
            onPress={() => void askLink('new')}
            disabled={busy || left > 0}
          />
          {sent}
          <Button kind="link" label={t('login.backToLogin')} onPress={passwordSet} />
        </>
      ) : (
        <>
          <Field
            label={t('login.password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            onSubmitEditing={submit}
          />
          {error ? <T color={c.bad}>{error}</T> : null}
          <Button label={t('login.submit')} onPress={submit} disabled={busy} />
          <Button
            kind="link"
            label={t('login.forgot')}
            onPress={() => void askLink('forgot')}
            disabled={busy || left > 0}
          />
          {sent}
        </>
      )}
    </Screen>
  );
}
