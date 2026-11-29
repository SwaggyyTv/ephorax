// A-02 Calendario (09). T-14.
import { Suspense } from 'react';
import { Calendar } from '../../src/calendar/Calendar';

export default function Page() {
  return (
    <Suspense>
      <Calendar />
    </Suspense>
  );
}
