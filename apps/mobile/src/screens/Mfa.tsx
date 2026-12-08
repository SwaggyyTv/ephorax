// M-01b Codice di verifica (admin): 6 caselle, parte da solo alla sesta cifra (D-31, D-80); Chiudi resta operatore,
// senza works_shifts solo Esci (D-31). Senza fattore configurato rimanda al pannello.
import { errorText } from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth';
import { useTheme } from '../theme';
import { TextInput, View } from 'react-native';
import { Button, Screen, T, typeStyle } from '../ui';

export function Mfa() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { profile, hasFactor, verifyMfa, dismissMfa, signOut } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);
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
          {/* un solo campo vero (incolla, completamento del codice) trasparente sopra 6 caselle disegnate */}
          <View>
            <View style={{ flexDirection: 'row', gap: 8 }} aria-hidden>
              {Array.from({ length: 6 }, (_, i) => (
                <View
                  key={i}
                  style={{
                    flex: 1,
                    height: 56,
                    borderRadius: radius.field,
                    backgroundColor: c['surface-2'],
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 2,
                    borderColor: error ? c.bad : focused && i === Math.min(code.length, 5) ? c.link : 'transparent',
                  }}
                >
                  <T v="title">{code[i] ?? ''}</T>
                </View>
              ))}
            </View>
            <TextInput
              aria-label={t('mfa.prompt')}
              value={code}
              onChangeText={onChange}
              keyboardType="number-pad"
              inputMode="numeric"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              editable={!busy}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSubmitEditing={() => void submit()}
              caretHidden
              autoFocus
              style={[typeStyle('body'), { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0 }]}
            />
          </View>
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
