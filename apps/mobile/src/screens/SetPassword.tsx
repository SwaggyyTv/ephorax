// D-77: "Scegli la password" dal link di invito o di reset. Minimo 10 caratteri (docs/15), ripetuta uguale; poi si entra.
import { passwordProblem, type AuthLinkKind } from '@ephorax/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth';
import { supabase } from '../supabase';
import { useTheme } from '../theme';
import { Button, Field, Screen, T } from '../ui';

export function SetPassword({ kind }: { kind: AuthLinkKind }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { passwordSet } = useAuth();
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    const problem = passwordProblem(pw, again);
    if (problem) return setError(t(`login.setPassword.${problem}`));
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (e) return setError(t(e.code === 'same_password' ? 'login.setPassword.same' : 'common.loadError'));
    passwordSet();
  };

  return (
    <Screen>
      <T v="title">{t(kind === 'invite' ? 'login.setPassword.titleInvite' : 'login.setPassword.titleRecovery')}</T>
      <Field
        label={t('login.setPassword.new')}
        value={pw}
        onChangeText={setPw}
        secureTextEntry
        autoComplete="new-password"
        testID="new-password"
      />
      <Field
        label={t('login.setPassword.again')}
        value={again}
        onChangeText={setAgain}
        secureTextEntry
        autoComplete="new-password"
        onSubmitEditing={submit}
        testID="new-password-again"
      />
      {error ? <T color={c.bad}>{error}</T> : null}
      <Button label={t('login.setPassword.submit')} onPress={submit} disabled={busy} />
    </Screen>
  );
}
