// M-01 Login (08): Email, Password, Accedi, Password dimenticata?
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useAuth } from '../auth';
import { recoveryRedirect, supabase } from '../supabase';
import { useTheme } from '../theme';
import { Button, Field, Screen, T } from '../ui';

export function Login() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { signIn, notice, passwordLink } = useAuth();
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
  const forgot = async () => {
    if (email.trim()) await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: recoveryRedirect() });
  };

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
      {passwordLink.expired ? (
        <T color={c.bad}>
          {t(passwordLink.kind === 'recovery' ? 'login.setPassword.expiredRecovery' : 'login.setPassword.expiredInvite')}
        </T>
      ) : null}
      <Field
        label={t('login.email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
      />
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
      <Button kind="link" label={t('login.forgot')} onPress={forgot} />
    </Screen>
  );
}
