// A-13 (09). T-07: solo intestazione; il contenuto arriva con il suo ticket.
import { t } from '@ephorax/shared';
import { PageHead } from '../../src/Shell';

export default function Page() {
  return <PageHead title={t('admin.nav.impostazioni')} />;
}
