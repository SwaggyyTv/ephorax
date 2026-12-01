'use client';
// A-10 Note spese (09). Il mese sta nell'indirizzo (?month=): useSearchParams in un export statico vuole un confine
// Suspense. T-31.
import { Suspense } from 'react';
import { Spese } from '../../src/spese/Spese';

export default function Page() {
  return (
    <Suspense>
      <Spese />
    </Suspense>
  );
}
