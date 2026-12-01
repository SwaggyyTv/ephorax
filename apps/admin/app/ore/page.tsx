'use client';
// A-09 Ore (09). I filtri stanno nell'indirizzo: useSearchParams in un export statico vuole un confine Suspense. T-22.
import { Suspense } from 'react';
import { Ore } from '../../src/ore/Ore';

export default function Page() {
  return (
    <Suspense>
      <Ore />
    </Suspense>
  );
}
