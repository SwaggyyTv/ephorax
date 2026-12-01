// TC-416 [T-35] la copia usata dai test pgTAP (supabase/tests/_export_person.psql) è identica allo script vero
// (supabase/scripts/export_person.sql, 15 Dati): il container di `supabase test db` monta solo supabase/tests.
import { expect, test } from 'vitest';
import { read } from './_util';

test('TC-416 [T-35] _export_person.psql uguale a export_person.sql', () => {
  expect(read('supabase/tests/_export_person.psql')).toBe(read('supabase/scripts/export_person.sql'));
});
