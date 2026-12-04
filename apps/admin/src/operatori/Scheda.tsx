'use client';
// A-06 Scheda operatore (09): "‹ Operatori" (o "‹ Report"), titolo, chip Attivo/Non attivo e K9, schede.
// Scheda: Dati e Certificazioni, salvataggio al cambio campo ("Salvato"); Attivo → set-user-active. Sulla propria
// scheda Attivo e Ruolo di sistema non si cambiano (15). Le altre schede si riempiono con i loro ticket. T-10.
import { errorText, t } from '@ephorax/shared';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth';
import { LoadError } from '../ui/LoadError';
import { SchedaDati } from './SchedaDati';
import { SchedaOre } from './SchedaOre';
import { loadCertTypes, loadDogs, loadOperator, type CertType, type Dog, type Operator } from './data';

const TABS = ['scheda', 'turni', 'ore', 'spese', 'ferie'] as const;
type Tab = (typeof TABS)[number];

export function Scheda() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const fromReport = params.get('from') === 'report';
  const { phase } = useAuth();
  const me = phase.kind === 'ready' ? phase.profile.id : '';
  const [op, setOp] = useState<Operator | null>(null);
  const [types, setTypes] = useState<CertType[]>([]);
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [error, setError] = useState<string | null>(null);
  // ?tab=ore dal Report (A-11, T-23)
  const [tab, setTab] = useState<Tab>(() =>
    (TABS as readonly string[]).includes(params.get('tab') ?? '') ? (params.get('tab') as Tab) : 'scheda',
  );

  const reload = useCallback(async () => {
    try {
      const [o, c, d] = await Promise.all([loadOperator(id), loadCertTypes(), loadDogs()]);
      setOp(o);
      setTypes(c);
      setDogs(d);
      setError(o ? null : errorText('NOT_FOUND'));
    } catch {
      setError(t('common.loadError'));
    }
  }, [id]);
  useEffect(() => {
    void reload();
  }, [reload]);
  // 09 A-06: l'indirizzo è /operatori/scheda?id=…; l'export statico (trailingSlash, T-07) lo serve come /scheda/?id=…
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    if (pathname.endsWith('/scheda/'))
      window.history.replaceState(window.history.state, '', `${pathname.slice(0, -1)}${search}${hash}`);
  }, []);

  return (
    <>
      <Link className="back-link" href={fromReport ? '/report/' : '/operatori/'}>
        {t(fromReport ? 'admin.operatori.backReport' : 'admin.operatori.back')}
      </Link>
      {error && !op ? <LoadError onRetry={() => void reload()} /> : null}
      {op ? (
        <>
          <header className="page-head">
            <div className="page-head-text">
              <h1 className="page-title">{op.legal_name}</h1>
              <div className="chips">
                <span className={op.active ? 'chip chip-ok' : 'chip chip-muted'}>
                  {t(op.active ? 'admin.operatori.active' : 'admin.operatori.inactive')}
                </span>
                {op.is_k9 ? <span className="chip">{t('admin.operatori.k9')}</span> : null}
              </div>
            </div>
          </header>
          <div className="tabs" role="tablist">
            {TABS.map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                className="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
              >
                {t(`admin.operatori.tabs.${k}`)}
              </button>
            ))}
          </div>
          <div role="tabpanel">
            {tab === 'ore' ? <SchedaOre profileId={op.id} /> : null}
            {tab === 'scheda' ? (
              <SchedaDati op={op} types={types} dogs={dogs} self={op.id === me} onChanged={() => void reload()} />
            ) : null}
          </div>
        </>
      ) : null}
    </>
  );
}
