// M-00 Installazione su iPhone (solo PWA, D-02); da Android (D-03, D-81): il sito prova subito ad aprire l'APK
// (intent con il pacchetto); se l'app non c'è Chrome passa al link dell'APK e parte il download. Restano i tasti
// Apri l'app e Scarica per Android, e Continua nel browser.
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import { Button, Card, Screen, T } from '../ui';

const APK_URL = process.env.EXPO_PUBLIC_APK_URL ?? '';
const PACKAGE = 'it.k9pro.ephorax';
const SCHEME = 'ephorax';
const TRIED = 'ephorax.androidOpenTried';

export function isAndroidBrowser(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
}

/** Aperta dall'icona della Home (navigator.standalone su iOS, display-mode standalone). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

/** D-81: intent di Chrome per Android; stesso percorso della pagina (ephorax://percorso), APK come ripiego. */
export function androidIntent(path: string, apkUrl: string): string {
  const p = path.replace(/^\/+/, '');
  const fallback = apkUrl ? `package=${PACKAGE};S.browser_fallback_url=${encodeURIComponent(apkUrl)};` : '';
  return `intent://${p}#Intent;scheme=${SCHEME};${fallback}end`;
}

function openAndroid() {
  if (typeof window === 'undefined') return;
  window.location.href = androidIntent(window.location.pathname + window.location.search, APK_URL);
}

export function Install({ onContinue }: { onContinue(): void }) {
  const { t } = useTranslation();
  const android = isAndroidBrowser();
  // una volta per sessione del browser, mai nei test automatici (il browser dei test non conosce intent://)
  useEffect(() => {
    if (!android || typeof sessionStorage === 'undefined' || navigator.webdriver) return;
    if (sessionStorage.getItem(TRIED)) return;
    sessionStorage.setItem(TRIED, '1');
    openAndroid();
  }, [android]);
  return (
    <Screen title={t('install.title')}>
      <T muted>{t('install.why')}</T>
      {android ? (
        <>
          <T muted>{t('install.androidHint')}</T>
          <Button label={t('install.openApp')} onPress={openAndroid} />
          <View role="link" aria-label={t('install.android')}>
            <Button
              kind="secondary"
              label={t('install.android')}
              onPress={() => APK_URL && void Linking.openURL(APK_URL)}
            />
          </View>
        </>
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
