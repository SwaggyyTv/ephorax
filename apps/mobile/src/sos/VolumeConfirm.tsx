// D-69, D-74 (Andrea 08/12/2026): 4 pressioni dei tasti del volume a schermo acceso aprono questa schermata; l'SOS
// parte solo con Invia SOS, così non si manda per sbaglio. A schermo spento l'SOS parte subito (src/sos/volume.ts).
import { TID } from '@ephorax/shared';
import { useTranslation } from 'react-i18next';
import { Modal, View } from 'react-native';
import { Button, T } from '../ui';
import { useTheme } from '../theme';
import type { VolumeSos } from './volume';

export function VolumeConfirm({ v }: { v: VolumeSos }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  if (!v.confirming) return null;
  return (
    <Modal {...({ 'aria-label': t('sos.volumeTitle') } as object)} visible transparent={false} animationType="fade" onRequestClose={v.cancel}>
      <View
        testID={TID.sosVolumeConfirm}
        role="alertdialog"
        aria-label={t('sos.volumeTitle')}
        style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: 24, gap: 16 }}
      >
        <T v="title" color={c.bad}>
          {t('sos.volumeTitle')}
        </T>
        <Button kind="danger" label={t('sos.volumeSend')} onPress={v.confirm} />
        <Button kind="secondary" label={t('common.cancel')} onPress={v.cancel} />
      </View>
    </Modal>
  );
}
