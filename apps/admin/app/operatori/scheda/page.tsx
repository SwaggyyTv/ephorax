'use client';
// A-06 Scheda operatore (09): l'id arriva dall'indirizzo (/operatori/scheda?id=…), niente rotte dinamiche (D-26).
// useSearchParams in un export statico vuole un confine Suspense. T-10.
import { Suspense } from 'react';
import { Scheda } from '../../../src/operatori/Scheda';

export default function Page() {
  return (
    <Suspense>
      <Scheda />
    </Suspense>
  );
}
