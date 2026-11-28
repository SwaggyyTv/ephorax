// Scheda turni (08 Navigazione). Il contenuto arriva con il suo ticket (docs/14).
import { useTranslation } from 'react-i18next';
import { Screen } from '../src/ui';

export default function Tab() {
  const { t } = useTranslation();
  return <Screen title={t('screens.turni.title')} />;
}
