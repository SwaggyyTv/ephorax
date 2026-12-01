// M-01b Codice di verifica (admin): conferma con Invio o con le 6 cifre; Chiudi resta operatore,
// senza works_shifts solo Esci (D-31). Senza fattore configurato rimanda al pannello.
import { errorText } from '@ephorax/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth';
import { useTheme } from '../theme';
import { Button, Field, Screen, T } from '../ui';

export function Mfa() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { profile, hasFactor, verifyMfa, dismissMfa, signOut } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const works = profile?.works_shifts ?? false;

  const submit = async (value = code) => {
    if (busy || value.length !== 6) return;
    setBusy(true);
    const ok = await verifyMfa(value);
    setBusy(false);
    if (!ok) {
      setError(errorText('VALIDATION'));
      setCode('');
    }
  };
  const onChange = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    setError(null);
    if (digits.length === 6) void submit(digits);
  };

  return (
    <Screen>
      {hasFactor ? (
        <>
          <T v="headline">{t('mfa.prompt')}</T>
          <Field
            label={t('mfa.prompt')}
            value={code}
            onChangeText={onChange}
            keyboardType="number-pad"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            onSubmitEditing={() => void submit()}
            autoFocus
          />
          {error ? <T color={c.bad}>{error}</T> : null}
          <T v="footnote" muted>
            {t('mfa.lost')}
          </T>
        </>
      ) : (
        <T v="headline">{t('mfa.setupFirst')}</T>
      )}
      {works ? (
        <Button kind="secondary" label={t('common.close')} onPress={dismissMfa} />
      ) : (
        <Button kind="secondary" label={t('common.logout')} onPress={() => void signOut()} />
      )}
    </Screen>
  );
}
