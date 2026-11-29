'use client';
// Caricamento comune di operatori, cani e tipi di certificazione (A-05, A-13 Utenti). T-10.
import { useCallback, useEffect, useState } from 'react';
import { loadCertTypes, loadDogs, loadOperators, todayRome, type CertType, type Dog, type Operator } from './data';

export function useOperators() {
  const [ops, setOps] = useState<Operator[] | null>(null);
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [types, setTypes] = useState<CertType[]>([]);
  const [error, setError] = useState(false);
  const reload = useCallback(async () => {
    try {
      const [o, d, c] = await Promise.all([loadOperators(), loadDogs(), loadCertTypes()]);
      setOps(o);
      setDogs(d);
      setTypes(c);
      setError(false);
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { ops, dogs, types, error, reload, today: todayRome() };
}
