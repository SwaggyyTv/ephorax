-- T-30 spese (R-70…R-74; 07 add_expense, delete_expense; regola 8b). TC-44 TC-45 TC-97 TC-122 TC-383 TC-384 TC-385
-- Seed: note di ottobre di Sara e Giulia inviate; note di novembre in bozza di Luca, Marco, Davide.
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 10:00');

-- ---------- TC-44 [T-30] Marco con timbratura aperta su s3: spesa collegata al turno attivo ----------
select tt.set('x44', gen_random_uuid()::text);
select tt.set('s44', tt.expense_sql('Marco Polo', '2026-11-26 10:00', p_project => 'VIP-B', p_id => tt.get('x44')::uuid));
select tt.login('Marco Polo');
select is((tt.call(tt.get('s44')))->'data'->>'linked_shift_id', tt.s('s3')::text, 'TC-44 [T-30] linked_shift_id = s3');
reset role;
select is((select shift_id from expenses where id = tt.get('x44')::uuid), tt.s('s3'), 'TC-44 [T-30] spesa collegata a s3');
select is((select p.code_name from expenses e join projects p on p.id = e.project_id where e.id = tt.get('x44')::uuid), 'VIP-A',
  'TC-44 [T-30] progetto del turno attivo, non quello passato (VIP-B)');

-- ---------- TC-45 / TC-384 [T-30] nota inviata ----------
select tt.set('s45', tt.expense_sql('Giulia Bianchi', '2026-10-30 12:00', p_now => '2026-11-26 10:00'));
select tt.login('Giulia Bianchi');
select is(tt.err('select ' || tt.get('s45')), 'REPORT_LOCKED', 'TC-45 [T-30] nota di ottobre inviata → REPORT_LOCKED');
reset role;
select tt.set('op384', gen_random_uuid()::text);
select tt.set('s384', tt.expense_sql('Giulia Bianchi', '2026-10-30 12:00', p_now => '2026-11-26 10:00', p_offline => true, p_op => tt.get('op384')::uuid));
select tt.login('Giulia Bianchi');
select is((tt.call(tt.get('s384')))->>'error', 'REPORT_LOCKED', 'TC-384 [T-30] dalla coda: { ok: false, REPORT_LOCKED }');
reset role;
select is((select count(*)::int from notifications where kind::text like 'expense%' or (kind = 'punch_rejected' and payload->>'rpc' = 'add_expense')), 0, 'TC-384 [T-30] D-68 nessuna notifica agli admin');
select is((select count(*)::int from client_ops where client_op_id = tt.get('op384')::uuid), 1, 'TC-384 [T-30] riga in client_ops');

-- ---------- TC-122 [T-30] file non caricato → RECEIPT_REQUIRED ----------
select tt.set('s122', tt.expense_sql('Luca Testa', '2026-11-26 10:00', p_upload => false));
select tt.login('Luca Testa');
select is(tt.err('select ' || tt.get('s122')), 'RECEIPT_REQUIRED', 'TC-122 [T-30] scontrino non caricato → RECEIPT_REQUIRED');
reset role;

-- ---------- TC-383 [T-30] add_expense ----------
select tt.close_open_s3();
select tt.set('pm', tt.expense_sql('Luca Testa', '2026-11-26 10:00', p_path => tt.uid('Marco Polo') || '/2026-11/' || gen_random_uuid() || '.jpg'));
select tt.set('c0', tt.expense_sql('Luca Testa', '2026-11-26 10:00', p_cents => 0));
select tt.set('c5', tt.expense_sql('Luca Testa', '2026-11-26 10:00', p_cents => 500001));
select tt.set('pn', tt.expense_sql('Luca Testa', '2026-11-26 10:00', p_project => 'Training K9'));
select tt.set('ok', tt.expense_sql('Luca Testa', '2026-11-26 10:00', p_project => 'VIP-A'));
select tt.set('fut', tt.expense_sql('Luca Testa', '2026-11-26 10:05', p_now => '2026-11-26 10:00'));
select tt.login('Luca Testa');
select is(tt.err('select ' || tt.get('pm')), 'VALIDATION', 'TC-383 [T-30] percorso di un altro → VALIDATION');
select is(tt.err('select ' || tt.get('c0')), 'VALIDATION', 'TC-383 [T-30] importo 0 → VALIDATION');
select is(tt.err('select ' || tt.get('c5')), 'VALIDATION', 'TC-383 [T-30] importo 500001 → VALIDATION');
select is(tt.err('select ' || tt.get('pn')), 'VALIDATION', 'TC-383 [T-30] progetto non suo (Training K9) → VALIDATION');
select is(tt.err('select ' || tt.get('ok')), 'ok', 'TC-383 [T-30] VIP-A senza turno attivo: accettata');
select is(tt.err('select ' || tt.get('fut')), 'FUTURE_TIME', 'TC-383 [T-30] device_at futuro → FUTURE_TIME');
reset role;
-- R-70: spesa del 30/11 alle 23:30 inviata l'1/12 → nella nota di novembre, e la nota di Sara si crea se manca
select tt.at('2026-12-01 00:10');
select tt.set('late', tt.expense_sql('Sara Marini', '2026-11-30 23:30', p_project => 'Evento Milano', p_offline => true, p_now => '2026-12-01 00:10'));
select tt.login('Sara Marini');
select is((tt.call(tt.get('late')))->>'ok', 'true', 'TC-383 [T-30] spesa del 30/11 23:30 arrivata l''1/12');
reset role;
select isnt(tt.report('Sara Marini', '2026-11-01'), null, 'TC-383 [T-30] nota di novembre di Sara creata');
select is((select spent_on from expenses where report_id = tt.report('Sara Marini', '2026-11-01')), '2026-11-30'::date, 'TC-383 [T-30] spent_on = 30/11 (data locale di device_at)');

-- ---------- TC-385 [T-30] delete_expense ----------
select tt.at('2026-11-26 10:00');
select tt.login('Marco Polo');
select is(tt.err(format('select delete_expense(p_expense_id => %L)', tt.exp('Luca Testa', 'parking'))), 'FORBIDDEN', 'TC-385 [T-30] Marco cancella quella di Luca → FORBIDDEN');
reset role;
select tt.login('Giulia Bianchi');
select is(tt.err(format('select delete_expense(p_expense_id => %L)', tt.exp('Giulia Bianchi', 'taxi'))), 'REPORT_LOCKED', 'TC-385 [T-30] Giulia sulla nota inviata → REPORT_LOCKED');
reset role;
select tt.set('del', tt.exp('Luca Testa', 'parking')::text);
select tt.login('Luca Testa');
select is(tt.err(format('select delete_expense(p_expense_id => %L)', tt.get('del'))), 'ok', 'TC-385 [T-30] Luca cancella la sua in bozza');
reset role;
select is((select count(*)::int from expenses where id = tt.get('del')::uuid), 0, 'TC-385 [T-30] riga cancellata');

select * from finish();
rollback;
