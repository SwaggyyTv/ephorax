// M-00 Installazione su iPhone (solo PWA, D-02); da Android: Scarica per Android (D-03).
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import { Button, Card, Screen, T } from '../ui';

const APK_URL = process.env.EXPO_PUBLIC_APK_URL ?? '';

export function isAndroidBrowser(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
}

/** Aperta dall'icona della Home (navigator.standalone su iOS, display-mode standalone). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

export function Install({ onContinue }: { onContinue(): void }) {
  const { t } = useTranslation();
  const android = isAndroidBrowser();
  return (
    <Screen title={t('install.title')}>
      <T muted>{t('install.why')}</T>
      {android ? (
        <View role="link" aria-label={t('install.android')}>
          <Button label={t('install.android')} onPress={() => APK_URL && void Linking.openURL(APK_URL)} />
        </View>
      ) : (
        <Card>
          <T>{`1. ${t('install.step_share')}`}</T>
          <T>{`2. ${t('install.step_add')}`}</T>
          <T>{`3. ${t('install.step_open')}`}</T>
        </Card>
      )}
      <Button kind="link" label={t('install.continue')} onPress={onContinue} />
    </Screen>
  );
}
