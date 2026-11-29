'use client';
// A-13 Impostazioni (09): schede Progetti, Tipi di progetto e requisiti, Certificazioni, Parametri, Utenti.
// La scheda viene dall'indirizzo (?tab=utenti). T-10: Utenti; T-12: Progetti, Tipi, Certificazioni, Parametri.
import { t } from '@ephorax/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Certificazioni } from '../../src/impostazioni/Certificazioni';
import { Parametri } from '../../src/impostazioni/Parametri';
import { Progetti } from '../../src/impostazioni/Progetti';
import { Tipi } from '../../src/impostazioni/Tipi';
import { Utenti } from '../../src/impostazioni/Utenti';
import { PageHead } from '../../src/Shell';

const TABS = ['progetti', 'tipi', 'certificazioni', 'parametri', 'utenti'] as const;

function Impostazioni() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS as readonly string[]).includes(params.get('tab') ?? '') ? params.get('tab')! : 'progetti';
  return (
    <>
      <PageHead title={t('admin.nav.impostazioni')} />
      <div className="tabs" role="tablist">
        {TABS.map((k) => (
          <button key={k} type="button" role="tab" className="tab" aria-selected={tab === k} onClick={() => router.replace(`/impostazioni/?tab=${k}`)}>
            {t(`admin.impostazioni.tabs.${k}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'progetti' ? <Progetti /> : null}
        {tab === 'tipi' ? <Tipi /> : null}
        {tab === 'certificazioni' ? <Certificazioni /> : null}
        {tab === 'parametri' ? <Parametri /> : null}
        {tab === 'utenti' ? <Utenti /> : null}
      </div>
    </>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Impostazioni />
    </Suspense>
  );
}
