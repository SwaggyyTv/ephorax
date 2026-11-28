-- T-19 report del servizio e personale (R-34, R-35; 07 save_service_report, service_summary, my_shift_report). TC-341
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 19:30');
-- Giulia chiude per tutti: diventa autrice del report
select tt.login('Giulia Bianchi');
select is(tt.err(format('select close_service(p_shift_id => %L, p_time_entry_ids => array[%L, %L]::uuid[])', tt.s('s3'),
  tt.entry(tt.s('s3'), 'Marco Polo'), tt.entry(tt.s('s3'), 'Luca Testa'))), 'ok', 'preparazione: Giulia chiude per tutti');
reset role;

select tt.login('Marco Polo');
select is(tt.err(format('select save_service_report(p_shift_id => %L, p_notes => %L)', tt.s('s3'), 'x')), 'FORBIDDEN', 'TC-341 [T-19] Marco → FORBIDDEN');
reset role;
select tt.login('Giulia Bianchi');
select is(tt.err(format('select save_service_report(p_shift_id => %L, p_notes => %L)', tt.s('s3'), repeat('a', 2001))), 'VALIDATION',
  'TC-341 [T-19] note di 2001 caratteri → VALIDATION');
select is(tt.err(format('select save_service_report(p_shift_id => %L, p_notes => %L)', tt.s('s3'), 'Servizio regolare')), 'ok', 'TC-341 [T-19] Giulia salva');
reset role;
select is(tt.audits('service.report_saved'), 1, 'TC-341 [T-19] service.report_saved nel registro');

select tt.login('Luca Testa');
select is(tt.err(format('select service_summary(p_shift_id => %L)', tt.s('s3'))), 'FORBIDDEN', 'TC-341 [T-19] Luca service_summary → FORBIDDEN');
select is(tt.err(format('select my_shift_report(p_shift_id => %L)', tt.s('s3'))), 'ok', 'TC-341 [T-19] Luca my_shift_report');
select ok((tt.call(format('my_shift_report(p_shift_id => %L)', tt.s('s3'))))->'data' ?& array['worked_min','break_min','expenses','expenses_cents'],
  'TC-341 [T-19] my_shift_report con worked_min, break_min, expenses, expenses_cents');
reset role;

select tt.login('Giulia Bianchi');
select tt.set('sum', (tt.call(format('service_summary(p_shift_id => %L)', tt.s('s3'))))::text);
reset role;
select ok((tt.get('sum')::jsonb)->'data' ?& array['first_in','last_out','people','team_worked_min','expenses_cents','notes'],
  'TC-341 [T-19] service_summary con i campi di 07');
select is(jsonb_array_length((tt.get('sum')::jsonb)->'data'->'people'), 3, 'TC-341 [T-19] tre persone');
select is(((tt.get('sum')::jsonb)->'data'->>'expenses_cents')::int, 0, 'TC-341 [T-19] nessuna spesa collegata a s3 nel seed (04 Correzioni: i Pasti di Giulia sono di ottobre, senza turno)');
select tt.login('Massimiliano', 'aal2');
select is(tt.err(format('select service_summary(p_shift_id => %L)', tt.s('s3'))), 'ok', 'TC-341 [T-19] admin legge il report');
reset role;

select * from finish();
rollback;
