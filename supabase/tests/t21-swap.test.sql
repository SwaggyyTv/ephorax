-- T-21 cambio turno (R-60…R-65; 06 Cambio; 07 swap_candidates, request_swap, respond_swap, cancel_swap, job_swap_expiry).
-- TC-41 TC-42 TC-43 TC-100 TC-101 TC-123 TC-352 TC-353 TC-354 TC-355
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 07:40');
create function tt.cand(p_shift text, p_name text) returns jsonb language sql as $$
  select c from jsonb_array_elements((tt.call(format('swap_candidates(p_shift_id => %L)', tt.s(p_shift))))->'data') c
  where c->>'profile_id' = tt.uid(p_name)::text $$;
create function tt.rq(p_shift text, p_to text) returns text language sql stable as
  $$ select format('select request_swap(p_shift_id => %L, p_to_profile => %L)', tt.s(p_shift), tt.uid(p_to)) $$;
grant execute on function tt.cand(text, text), tt.rq(text, text) to authenticated;

-- ---------- TC-123 [T-21] s3 già iniziato → SHIFT_STARTED ----------
select tt.login('Marco Polo');
select is(tt.err(tt.rq('s3', 'Davide Ricci')), 'SHIFT_STARTED', 'TC-123 [T-21] request_swap su s3 iniziato → SHIFT_STARTED');
-- ---------- TC-41 [T-21] Marco con Max (personale) su s4 → SWAP_BLOCKED ----------
select is(tt.err(tt.rq('s4', 'Davide Ricci')), 'SWAP_BLOCKED', 'TC-41 [T-21] cane personale → SWAP_BLOCKED');
reset role;

-- ---------- TC-42 / TC-352 [T-21] swap_candidates ----------
select tt.login('Davide Ricci');
select ok((tt.cand('s5', 'Luca Testa'))->'blocked' ? 'Non ha la certificazione K9', 'TC-42 [T-21] Luca non K9 bloccato con Zeus del pool');
select is(tt.err(format('select swap_candidates(p_shift_id => %L)', tt.s('s4'))), 'FORBIDDEN', 'TC-352 [T-21] Davide non assegnato a s4 → FORBIDDEN');
reset role;
select tt.login('Luca Testa');
select tt.set('c', (tt.call(format('swap_candidates(p_shift_id => %L)', tt.s('s4'))))::text);
reset role;
select is((select count(*)::int from jsonb_array_elements((tt.get('c')::jsonb)->'data') c where c->>'profile_id' in
  (tt.uid('Luca Testa')::text, tt.uid('Giulia Bianchi')::text, tt.uid('Marco Polo')::text)), 0, 'TC-352 [T-21] niente chi è già sul turno né chi chiede');
select is((select count(*)::int from jsonb_array_elements((tt.get('c')::jsonb)->'data') c), 3, 'TC-352 [T-21] candidati: Sara, Davide, Massimiliano');
select is((select count(*)::int from jsonb_array_elements((tt.get('c')::jsonb)->'data') c where c ?| array['phone','email']), 0, 'TC-352 [T-21] niente telefono né email');
select ok(exists(select 1 from jsonb_array_elements((tt.get('c')::jsonb)->'data') c
  where c->>'profile_id' = tt.uid('Sara Marini')::text and jsonb_array_length(c->'warnings') >= 1), 'TC-352 [T-21] Sara con avviso ambra (sovrapposta a s5)');
-- certificazione mancante → bloccato
delete from operator_certifications where profile_id = tt.uid('Massimiliano') and cert_code = 'gun_license';
select tt.login('Luca Testa');
select ok(jsonb_array_length((tt.cand('s4', 'Massimiliano'))->'blocked') >= 1, 'TC-352 [T-21] certificazione mancante → bloccato');
reset role;

-- ---------- TC-353 [T-21] request_swap ----------
select tt.login('Davide Ricci');
select is(tt.err(tt.rq('s4', 'Sara Marini')), 'FORBIDDEN', 'TC-353 [T-21] Davide non assegnato → FORBIDDEN');
reset role;
select tt.login('Luca Testa');
select is(tt.err(tt.rq('s4', 'Giulia Bianchi')), 'VALIDATION', 'TC-353 [T-21] verso un non candidato → VALIDATION');
select is(tt.err(tt.rq('s4', 'Sara Marini')), 'ok', 'TC-353 [T-21] Luca chiede a Sara');
select is(tt.err(tt.rq('s4', 'Davide Ricci')), 'INVALID_STATE', 'TC-353 [T-21] seconda richiesta in attesa → INVALID_STATE');
reset role;
select is((select status::text from shift_swaps where shift_id = tt.s('s4')), 'pending', 'TC-353 [T-21] pending');
select is(tt.notifs('swap_requested', 'Sara Marini'), 1, 'TC-353 [T-21] swap_requested a Sara');
select is(tt.audits('swap.requested'), 1, 'TC-353 [T-21] swap.requested nel registro');
select tt.set('sw', (select id from shift_swaps where shift_id = tt.s('s4'))::text);

-- ---------- TC-354 / TC-355 [T-21] respond_swap e cancel_swap ----------
select tt.login('Davide Ricci');
select is(tt.err(format('select respond_swap(p_swap_id => %L, p_accept => true)', tt.get('sw'))), 'FORBIDDEN', 'TC-354 [T-21] un altro risponde → FORBIDDEN');
reset role;
select tt.login('Sara Marini');
select is(tt.err(format('select cancel_swap(p_swap_id => %L)', tt.get('sw'))), 'FORBIDDEN', 'TC-355 [T-21] il destinatario annulla → FORBIDDEN');
select is(tt.err(format('select respond_swap(p_swap_id => %L, p_accept => false)', tt.get('sw'))), 'ok', 'TC-354 [T-21] Sara rifiuta');
select is(tt.err(format('select respond_swap(p_swap_id => %L, p_accept => true)', tt.get('sw'))), 'INVALID_STATE', 'TC-354 [T-21] risposta su non pending → INVALID_STATE');
reset role;
select is((select status::text from shift_swaps where id = tt.get('sw')::uuid), 'declined', 'TC-354 [T-21] declined');
select is(tt.notifs('swap_declined', 'Luca Testa'), 1, 'TC-354 [T-21] swap_declined a Luca');

-- bloccato al momento dell'accettazione: Sara perde il porto d'armi
select tt.login('Luca Testa');
select is(tt.err(tt.rq('s4', 'Sara Marini')), 'ok', 'TC-354 [T-21] nuova richiesta a Sara');
reset role;
select tt.set('sw', (select id from shift_swaps where shift_id = tt.s('s4') and status = 'pending')::text);
savepoint sc;
delete from operator_certifications where profile_id = tt.uid('Sara Marini') and cert_code = 'gun_license';
select tt.login('Sara Marini');
select is(tt.err(format('select respond_swap(p_swap_id => %L, p_accept => true)', tt.get('sw'))), 'ok', 'TC-354 [T-21] Sara accetta ma è bloccata');
reset role;
select is((select status::text from shift_swaps where id = tt.get('sw')::uuid), 'blocked', 'TC-354 [T-21] blocked');
select ok((select cardinality(block_reasons) from shift_swaps where id = tt.get('sw')::uuid) >= 1, 'TC-354 [T-21] con i motivi');
select is(tt.notifs('swap_blocked', 'Luca Testa'), 1, 'TC-354 [T-21] swap_blocked a Luca');
select ok(exists(select 1 from shift_assignments where shift_id = tt.s('s4') and profile_id = tt.uid('Luca Testa')), 'TC-354 [T-21] nessun cambio applicato');
rollback to savepoint sc;
select tt.login('Luca Testa');
select is(tt.err(format('select cancel_swap(p_swap_id => %L)', tt.get('sw'))), 'ok', 'TC-355 [T-21] il richiedente annulla');
reset role;
select is((select status::text from shift_swaps where id = tt.get('sw')::uuid), 'cancelled', 'TC-355 [T-21] cancelled');

-- ---------- TC-43 / TC-101 [T-21] cambio accettato, Zeus resta ----------
-- Davide (K9) chiede s5 a Marco (K9)
select tt.login('Davide Ricci');
select is(tt.err(tt.rq('s5', 'Marco Polo')), 'ok', 'TC-43 [T-21] Davide chiede s5 a Marco');
reset role;
select tt.set('sw5', (select id from shift_swaps where shift_id = tt.s('s5') and status = 'pending')::text);
savepoint sc;
select tt.login('Marco Polo');
select is((select count(*)::int from chat_channels where project_id = (select project_id from shifts where id = tt.s('s5'))), 0, 'TC-101 [T-21] prima del cambio Marco non vede Evento Milano · Team');
select is(tt.err(format('select respond_swap(p_swap_id => %L, p_accept => true)', tt.get('sw5'))), 'ok', 'TC-43 [T-21] Marco accetta');
reset role;
select is((select profile_id from shift_assignments where shift_id = tt.s('s5') and dog_id = tt.dog('Zeus')), tt.uid('Marco Polo'),
  'TC-43 [T-21] assegnazione passata a Marco, Zeus resta sul turno');
select ok(not exists(select 1 from shift_assignments where shift_id = tt.s('s5') and profile_id = tt.uid('Davide Ricci')), 'TC-43 [T-21] Davide non è più su s5');
select is(tt.notifs('swap_applied', 'Sara Marini'), 1, 'TC-43 [T-21] notifica al TL (Sara)');
select is(tt.notifs('swap_applied', 'Massimiliano'), 1, 'TC-43 [T-21] notifica agli admin');
select is(tt.audits('swap.applied'), 1, 'TC-43 [T-21] swap.applied nel registro');
select tt.login('Marco Polo');
select is(tt.try(format($$ select * from chat_messages where channel_id = (select id from chat_channels where project_id = (select project_id from shifts where id = %L)) $$, tt.s('s5'))),
  'ok:0', 'TC-101 [T-21] Marco legge il canale del progetto del turno (membership calcolata)');
select ok((select count(*) from chat_channels where project_id = (select project_id from shifts where id = tt.s('s5'))) = 1, 'TC-101 [T-21] Marco vede il canale Evento Milano · Team');
reset role;
rollback to savepoint sc;

-- ---------- TC-100 [T-21] save_shift sposta s5 → cambio cancelled ----------
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.save_sql(tt.draft('Evento Milano', '2026-11-27 19:00', '2026-11-28 03:00', array['Sara Marini', 'Davide Ricci/Zeus'], true, tt.s('s5')), true)), 'ok',
  'TC-100 [T-21] s5 spostato di un''ora');
reset role;
select is((select status::text from shift_swaps where id = tt.get('sw5')::uuid), 'cancelled', 'TC-100 [T-21] cambio cancelled');
select is(tt.notifs('swap_cancelled', 'Marco Polo'), 1, 'TC-100 [T-21] swap_cancelled a Marco');
select is(tt.notifs('swap_cancelled', 'Davide Ricci'), 1, 'TC-100 [T-21] swap_cancelled a Davide');

-- ---------- TC-355 [T-21] job_swap_expiry su un turno iniziato ----------
insert into shift_swaps (shift_id, from_profile, to_profile) values (tt.s('s4'), tt.uid('Giulia Bianchi'), tt.uid('Sara Marini'));
select tt.at('2026-11-27 08:00');
select job_swap_expiry();
select is((select status::text from shift_swaps where shift_id = tt.s('s4') and from_profile = tt.uid('Giulia Bianchi')), 'cancelled', 'TC-355 [T-21] job_swap_expiry: cancelled');
select is(tt.notifs('swap_cancelled', 'Giulia Bianchi'), 1, 'TC-355 [T-21] swap_cancelled al richiedente');
select is(tt.notifs('swap_cancelled', 'Sara Marini'), 1, 'TC-355 [T-21] swap_cancelled al destinatario');

select * from finish();
rollback;
