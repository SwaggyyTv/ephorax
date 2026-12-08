// D-69 S-9 (D-75): riquadro della diretta in M-22b, uguale su APK e PWA (il video lo passa ogni piattaforma).
import { TID } from '@ephorax/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { radius } from '@ephorax/tokens';
import { useTheme } from '../theme';
import { Button, Card, T } from '../ui';
import type { ViewerState } from './liveViewer';

export function LivePanel(p: { state: ViewerState; video: ReactNode; start: () => void; stop: () => void }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  return (
    <Card tone="bad">
      <T v="headline">{t('sos.liveTitle')}</T>
      <T v="footnote">{t('sos.liveNote')}</T>
      {p.state === 'idle' || p.state === 'error' ? (
        <>
          {p.state === 'error' ? <T color={c.bad}>{t('sos.liveError')}</T> : null}
          <Button testID={TID.sosLiveWatch} label={t('sos.liveWatch')} onPress={p.start} />
        </>
      ) : (
        <>
          {p.state === 'connecting' ? <T muted>{t('sos.liveConnecting')}</T> : null}
          <View
            style={{
              width: '100%',
              aspectRatio: 16 / 9,
              backgroundColor: c.ink,
              borderRadius: radius.field,
              overflow: 'hidden',
            }}
          >
            {p.video}
          </View>
          <Button testID={TID.sosLiveStop} kind="secondary" label={t('sos.liveStop')} onPress={p.stop} />
        </>
      )}
    </Card>
  );
}
