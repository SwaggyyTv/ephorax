-- T-10 ultimo admin e modifiche su sé stessi (04 guard_profile_update; 15 Accesso). TC-115 TC-286
-- La parte set-user-active di TC-115 è in supabase/functions/_tests/t10-users.test.ts.
begin;
\ir _tt.psql
select no_plan();

-- ---------- TC-286 [T-10] Massimiliano cambia ruolo a Luca; su sé stesso no ----------
select tt.login('Massimiliano', 'aal2');
select is(tt.try(format($$ update profiles set system_role = 'admin', works_shifts = true where id = %L $$, tt.uid('Luca Testa'))), 'ok:1', 'TC-286 [T-10] Luca diventa admin');
select is(tt.err(format($$ update profiles set active = false where id = %L $$, tt.uid('Massimiliano'))), 'LAST_ADMIN',
  'TC-286 [T-10] togliere active a sé stessi → LAST_ADMIN anche con altri admin');
select is(tt.err(format($$ update profiles set system_role = 'operator' where id = %L $$, tt.uid('Massimiliano'))), 'LAST_ADMIN',
  'TC-286 [T-10] togliersi il ruolo admin → LAST_ADMIN');
select is(tt.try(format($$ update profiles set system_role = 'operator' where id = %L $$, tt.uid('Luca Testa'))), 'ok:1', 'TC-286 [T-10] Luca torna operatore');
reset role;

-- ---------- TC-115 [T-10] Sara unica admin attiva: system_role = operator su di lei → LAST_ADMIN ----------
update profiles set active = false where legal_name = 'Massimiliano';
select tt.login('Sara Marini', 'aal2');
select is(tt.err(format($$ update profiles set system_role = 'operator' where id = %L $$, tt.uid('Sara Marini'))), 'LAST_ADMIN',
  'TC-115 [T-10] Sara unica admin: system_role = operator → LAST_ADMIN');
reset role;
-- anche da superuser (nessun percorso lascia zero admin attivi)
select is(tt.err(format($$ update profiles set system_role = 'operator' where id = %L $$, tt.uid('Sara Marini'))), 'LAST_ADMIN',
  'TC-286 [T-10] nessun cambio lascia zero admin attivi');

select * from finish();
rollback;
