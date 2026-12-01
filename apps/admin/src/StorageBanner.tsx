'use client';
// R-79 banner ambra in cima al pannello: "Spazio scontrini: circa {n} giorni rimasti…" con Vai agli archivi e la X,
// oppure "Database quasi pieno…". Si vede a ogni apertura; la X lo chiude per la sessione (sessionStorage, mai sul
// server). Dati da storage_status (solo admin). T-31b, TC-400.
import { t, TID } from '@ephorax/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

const KEY = 'ephorax.storageBanner.closed';
const closed = () => {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

export function StorageBanner() {
  const [s, setS] = useState<{ days: number; database: boolean } | null>(null);
  useEffect(() => {
    if (closed()) return;
    void supabase()
      .rpc('storage_status')
      .then(({ data }) => {
        const d = (data as { data?: { warn?: boolean; database?: boolean; days_left?: number | null } } | null)?.data;
        if (d?.warn) setS({ days: Math.max(0, d.days_left ?? 0), database: !!d.database });
      });
  }, []);
  if (!s) return null;
  const close = () => {
    try {
      sessionStorage.setItem(KEY, '1');
    } catch {
      // senza sessionStorage la chiusura vale finché la pagina resta aperta
    }
    setS(null);
  };
  return (
    <div className="warn banner" data-testid={TID.storageBanner}>
      <span>{s.database ? t('storage.bannerDb') : t('storage.banner', { n: s.days })}</span>
      {s.database ? null : (
        <Link href="/spese/?tab=archivio">
          {t('storage.goArchive')}
        </Link>
      )}
      <button type="button" className="btn btn-link" aria-label={t('common.close')} onClick={close}>
        ✕
      </button>
    </div>
  );
}
