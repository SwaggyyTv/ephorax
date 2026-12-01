// 11: sulla PWA, senza permesso per le notifiche, in Timbra un riquadro rosso fisso (senza Chiudi) con Attiva.
// Sull'APK non compare: il permesso si chiede all'accesso (push.native.ts). T-24, TC-373.
import { TID } from '@ephorax/shared';
import { radius } from '@ephorax/tokens';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { useTheme } from '../theme';
import { Button, T } from '../ui';
import { enablePush, pushPermission, type PushState } from './push';

export function PushOffBox() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const [state, setState] = useState<PushState>('granted');
  useEffect(() => setState(pushPermission()), []);
  if (Platform.OS !== 'web' || state === 'granted') return null;
  return (
    <View
      testID={TID.notificationsOffBox}
      {...({ dataSet: { tone: 'bad' } } as object)}
      style={{ backgroundColor: c['bad-soft'], borderRadius: radius.card, padding: 16, gap: 10 }}
    >
      <T color={c.bad}>{t('pushOff.text')}</T>
      {state === 'denied' ? (
        <T v="footnote" color={c.bad}>
          {t('pushOff.blocked')}
        </T>
      ) : null}
      <View style={{ alignSelf: 'flex-start' }}>
        <Button kind="secondary" label={t('pushOff.enable')} onPress={() => void enablePush().then(setState)} />
      </View>
    </View>
  );
}
