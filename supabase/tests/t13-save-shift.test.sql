-- T-13 salvataggio dei turni (R-10…R-17; 07 save_shift). TC-39 TC-40 TC-98 TC-99 TC-298 TC-299 TC-300 TC-302
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 07:40');

-- ---------- TC-39 / TC-40 [T-13] avvisi senza e con forzatura ----------
-- Luca è già su s4 (ven 07:30-19:30): nuovo turno VIP-B ven 10:00-14:00 con Luca → overlap
select tt.set('d39', tt.draft('VIP-B', '2026-11-27 10:00', '2026-11-27 14:00', array['Luca Testa'])::text);
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(tt.get('d39')::jsonb)), 'CONFLICTS', 'TC-39 [T-13] save_shift con avvisi e p_force = false → CONFLICTS');
select ok(jsonb_array_length(tt.detail(tt.save_sql(tt.get('d39')::jsonb))->'warnings') >= 1, 'TC-39 [T-13] detail con l''elenco degli avvisi');
select tt.set('r40', tt.call(format('save_shift(p_draft => %L::jsonb, p_force => true)', tt.get('d39')))::text);
reset role;
select is(((tt.get('r40')::jsonb)->'data'->>'forced_count')::int, 1, 'TC-40 [T-13] salvato con forced_count = 1');
select is(tt.audits('shift.forced'), 1, 'TC-40 [T-13] shift.forced nel registro');
select is(tt.audits('shift.created'), 1, 'TC-302 [T-13] shift.created nel registro');

-- ---------- TC-302 [T-13] notifiche di pianificazione ----------
select is(tt.notifs('shift_assigned', 'Luca Testa'), 1, 'TC-302 [T-13] shift_assigned a Luca');
select is(tt.notifs('shift_assigned', 'Massimiliano'), 0, 'TC-302 [T-13] niente all''admin autore');

-- ---------- TC-98 [T-13] secondo salvataggio con updated_at vecchio → STALE ----------
select tt.set('old', tt.draft_of(tt.s('s4'))::text);
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(jsonb_set(tt.draft_of(tt.s('s4')), '{notes}', '"prima modifica"'))), 'ok', 'TC-98 [T-13] il primo admin salva s4');
reset role;
select tt.login('Sara Marini', 'aal2');
select is(tt.err(tt.save_sql(jsonb_set(tt.get('old')::jsonb, '{notes}', '"seconda"'))), 'STALE', 'TC-98 [T-13] il secondo con updated_at vecchio → STALE');
reset role;

-- ---------- TC-99 [T-13] togliere Luca da s3 → ASSIGNMENT_HAS_ENTRY ----------
select tt.set('d99', (select jsonb_set(d, '{assignments}', (select jsonb_agg(x) from jsonb_array_elements(d->'assignments') x
  where x->>'profile_id' <> tt.uid('Luca Testa')::text)) from (select tt.draft_of(tt.s('s3')) d) q)::text);
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(tt.get('d99')::jsonb, true)), 'ASSIGNMENT_HAS_ENTRY', 'TC-99 [T-13] togliere chi ha timbrato → ASSIGNMENT_HAS_ENTRY');
reset role;

-- ---------- TC-298 [T-13] validazioni ----------
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(tt.draft('VIP-B', '2026-12-02 08:00', '2026-12-02 12:00', array[]::text[]), true)), 'VALIDATION', 'TC-298 [T-13] nessun operatore → VALIDATION');
reset role;
update profiles set active = false where legal_name = 'Davide Ricci';
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(tt.draft('VIP-B', '2026-12-02 08:00', '2026-12-02 12:00', array['Davide Ricci']), true)), 'VALIDATION', 'TC-298 [T-13] profilo disattivato → VALIDATION');
reset role;
update profiles set active = true where legal_name = 'Davide Ricci';
-- admin senza works_shifts
update profiles set works_shifts = false where legal_name = 'Sara Marini';
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(tt.draft('VIP-B', '2026-12-02 08:00', '2026-12-02 12:00', array['Sara Marini']), true)), 'VALIDATION', 'TC-298 [T-13] senza works_shifts → VALIDATION');
reset role;
update profiles set works_shifts = true where legal_name = 'Sara Marini';
update dogs set active = false where name = 'Ila';
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(tt.draft('Training K9', '2026-12-02 08:00', '2026-12-02 12:00', array['Davide Ricci/Ila'], true), true)), 'VALIDATION', 'TC-298 [T-13] cane non attivo → VALIDATION');
reset role;
update projects set active = false where code_name = 'VIP-B';
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(tt.draft('VIP-B', '2026-12-02 08:00', '2026-12-02 12:00', array['Luca Testa']), true)), 'VALIDATION', 'TC-298 [T-13] progetto non attivo → VALIDATION');
reset role;
update projects set active = true where code_name = 'VIP-B';

-- ---------- TC-299 [T-13] team leader del turno (R-13) ----------
select tt.login('Massimiliano', 'aal2');
select tt.set('r299', tt.call(tt.save_sql(tt.draft('VIP-B', '2026-12-03 08:00', '2026-12-03 12:00', array['Luca Testa', 'Marco Polo'], p_tl => 'nessuno'), true)::text)::text);
reset role;
select is((select p.legal_name from shift_assignments a join profiles p on p.id = a.profile_id
  where a.shift_id = ((tt.get('r299')::jsonb)->'data'->>'shift_id')::uuid and a.is_team_leader), 'Luca Testa', 'TC-299 [T-13] senza TL il primo dell''elenco diventa TL');
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql((select jsonb_set(d, '{assignments}', (select jsonb_agg(jsonb_set(x, '{is_team_leader}',
  to_jsonb(x->>'profile_id' = tt.uid('Marco Polo')::text))) from jsonb_array_elements(d->'assignments') x)) from (select tt.draft_of(tt.s('s3')) d) q), true)),
  'ok', 'TC-299 [T-13] TL di s3 da Giulia a Marco');
reset role;
select is((select profile_id from shift_assignments where shift_id = tt.s('s3') and is_team_leader), tt.uid('Marco Polo'), 'TC-299 [T-13] Marco TL di s3');
select is(tt.notifs('tl_transferred', 'Marco Polo'), 1, 'TC-299 [T-13] tl_transferred a Marco');
select is(tt.audits('shift.tl_changed'), 1, 'TC-299 [T-13] shift.tl_changed nel registro');

-- ---------- TC-300 [T-13] training e turno aperto (R-14, R-15) ----------
select tt.login('Massimiliano', 'aal2');
select tt.set('r300', tt.call(tt.save_sql(tt.draft('Training K9', '2026-12-04 09:00', '2026-12-04 13:00', array['Davide Ricci/Zeus'], true, p_open => true), true)::text)::text);
reset role;
select is((select kind::text from shifts where id = ((tt.get('r300')::jsonb)->'data'->>'shift_id')::uuid), 'training', 'TC-300 [T-13] progetto Training → kind = training');
select is((select is_open_ended from shifts where id = ((tt.get('r300')::jsonb)->'data'->>'shift_id')::uuid), true, 'TC-300 [T-13] is_open_ended salvato');
select is((select ends_at from shifts where id = ((tt.get('r300')::jsonb)->'data'->>'shift_id')::uuid), tt.utc('2026-12-04 13:00'), 'TC-300 [T-13] fine presunta salvata');

-- ---------- TC-302 [T-13] modifica: shift_changed a prima e dopo ----------
-- s5: orario spostato e Sara sostituita da Luca
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(tt.draft('Evento Milano', '2026-11-27 19:00', '2026-11-28 03:00', array['Luca Testa', 'Davide Ricci/Zeus'], true, tt.s('s5')), true)), 'ok',
  'TC-302 [T-13] s5 spostato, Sara sostituita da Luca');
reset role;
select is(tt.notifs('shift_changed', 'Sara Marini'), 1, 'TC-302 [T-13] shift_changed a Sara (prima)');
select is(tt.notifs('shift_changed', 'Luca Testa'), 1, 'TC-302 [T-13] shift_changed a Luca (dopo)');
select is(tt.notifs('shift_changed', 'Davide Ricci'), 1, 'TC-302 [T-13] shift_changed a Davide (prima e dopo)');
select ok(tt.audits('shift.updated') >= 1, 'TC-302 [T-13] shift.updated nel registro');

-- operatore → FORBIDDEN (TC-22 è di T-03; qui la RPC vera)
select tt.login('Luca Testa');
select is(tt.err(tt.save_sql(tt.get('d39')::jsonb)), 'FORBIDDEN', 'TC-298 [T-13] operatore → FORBIDDEN');
reset role;

select * from finish();
rollback;
