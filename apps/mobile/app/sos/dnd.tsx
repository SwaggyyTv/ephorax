// S-4 (D-69, Andrea 04/12/2026): schermata guidata per l'accesso a Non disturbare. Il canale "sos" ha bypassDnd
// (src/notifiche/push.native.ts), ma Android lo rispetta solo se l'utente dà a Ephorax l'accesso a Non disturbare:
// qui si spiega e si apre la pagina giusta delle impostazioni (Linking.sendIntent, nessuna libreria). Solo APK.
import { TID } from '@ephorax/shared';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import { Button, Card, Screen, T } from '../../src/ui';

export default function SosDnd() {
  const { t } = useTranslation();
  async function open() {
    try {
      await Linking.sendIntent('android.settings.NOTIFICATION_POLICY_ACCESS_SETTINGS');
    } catch {
      await Linking.openSettings();
    }
  }
  return (
    <Screen title={t('sos.dnd.title')}>
      <Card>
        <T>{t('sos.dnd.why')}</T>
        <T>{t('sos.dnd.step1')}</T>
        <T>{t('sos.dnd.step2')}</T>
        <T>{t('sos.dnd.step3')}</T>
      </Card>
      <View style={{ alignSelf: 'flex-start' }}>
        <Button testID={TID.sosDndOpen} label={t('sos.dnd.open')} onPress={() => void open()} />
      </View>
    </Screen>
  );
}
