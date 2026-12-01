// TC-420 (08 Avvio; 02 Rilascio): sull'APK Android, se la versione è sotto settings.min_android_version, foglio
// "C'è una nuova versione di Ephorax" con Scarica (link dell'APK, EXPO_PUBLIC_APK_URL); non si chiude. T-36.
import { useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { Linking, Platform } from 'react-native';
import { supabase } from './supabase';
import { Button, Sheet } from './ui';
import { isOlder } from './version';

const APK_URL = process.env.EXPO_PUBLIC_APK_URL ?? '';

export function UpdateGate() {
  const { t } = useTranslation();
  const android = Platform.OS === 'android';
  const q = useQuery({
    queryKey: ['settings', 'min_android_version'],
    enabled: android,
    queryFn: async () => {
      const { data } = await supabase.from('settings').select('value').eq('key', 'min_android_version').maybeSingle();
      return (data as { value: string } | null)?.value ?? null;
    },
  });
  const min = q.data;
  if (!android || !min || !isOlder(Constants.expoConfig?.version ?? '0.0.0', min)) return null;
  return (
    <Sheet visible title={t('update.title')} onClose={() => undefined}>
      <Button label={t('update.download')} onPress={() => APK_URL && void Linking.openURL(APK_URL)} />
    </Sheet>
  );
}
