// A-06 Scheda operatore (09): l'id arriva dall'indirizzo (/operatori/scheda?id=…), niente rotte dinamiche (D-26).
// T-07: solo intestazione; il contenuto arriva con T-10.
import { t } from '@ephorax/shared';
import { PageHead } from '../../../src/Shell';

export default function Page() {
  return <PageHead title={t('admin.nav.operatori')} />;
}
