-- T-13 rimozione e vincoli sulle modifiche (R-16, R-41; 07 delete_shift). TC-301
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 07:40');

select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select delete_shift(p_shift_id => %L)', tt.s('s3'))), 'SHIFT_HAS_ENTRIES', 'TC-301 [T-13] s3 con timbrature → SHIFT_HAS_ENTRIES');
reset role;

-- cambio in attesa su s4 (Luca → Sara), poi rimozione di s4
insert into shift_swaps (shift_id, from_profile, to_profile) values (tt.s('s4'), tt.uid('Luca Testa'), tt.uid('Sara Marini'));
select tt.login('Luca Testa');
select is(tt.err(format('select delete_shift(p_shift_id => %L)', tt.s('s4'))), 'FORBIDDEN', 'TC-301 [T-13] operatore → FORBIDDEN');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select delete_shift(p_shift_id => %L)', tt.s('s4'))), 'ok', 'TC-301 [T-13] admin rimuove s4');
reset role;
select isnt((select deleted_at from shifts where id = tt.shift('VIP-A', '2026-11-27')), null, 'TC-301 [T-13] soft delete: deleted_at valorizzato');
select is(tt.notifs('shift_deleted', 'Luca Testa'), 1, 'TC-301 [T-13] shift_deleted agli assegnati');
select is((select status::text from shift_swaps where to_profile = tt.uid('Sara Marini')), 'cancelled', 'TC-301 [T-13] cambio pending → cancelled');
select is(tt.audits('shift.deleted'), 1, 'TC-301 [T-13] shift.deleted nel registro');

-- cambio progetto di un turno con timbrature → VALIDATION
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(jsonb_set(tt.draft_of(tt.s('s3')), '{project_id}', to_jsonb((select id from projects where code_name = 'VIP-B'))), true)),
  'VALIDATION', 'TC-301 [T-13] cambio progetto di s3 con timbrature → VALIDATION');
reset role;

-- ottobre chiuso con un turno: modifica e rimozione → MONTH_CLOSED
insert into shifts (project_id, starts_at, ends_at) values ((select id from projects where code_name = 'VIP-B'), tt.utc('2026-10-15 08:00'), tt.utc('2026-10-15 12:00'));
insert into shift_assignments (shift_id, profile_id, is_team_leader) values (tt.shift('VIP-B', '2026-10-15'), tt.uid('Luca Testa'), true);
insert into month_closures (month, closed_by) values ('2026-10-01', tt.uid('Massimiliano'));
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(jsonb_set(tt.draft_of(tt.shift('VIP-B', '2026-10-15')), '{notes}', '"x"'), true)), 'MONTH_CLOSED', 'TC-301 [T-13] modifica in ottobre chiuso → MONTH_CLOSED');
select is(tt.err(format('select delete_shift(p_shift_id => %L)', tt.shift('VIP-B', '2026-10-15'))), 'MONTH_CLOSED', 'TC-301 [T-13] rimozione in ottobre chiuso → MONTH_CLOSED');
reset role;

select * from finish();
rollback;
