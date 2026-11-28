-- T-13 check_conflicts (R-11; 07 check_conflicts). TC-297
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 07:40');

-- Luca su un escort sabato 28 08:00-12:00: porto d'armi scaduto il 27 → cert_expired; con s4 (fino alle 19:30 di ven) → rest
-- e domenica 29 con s7? Luca non è su s7. Bozza con cert_expiring + overlap: Giulia (porto d'armi scade il 15/12) su VIP-B ven 10-14
select tt.login('Massimiliano', 'aal2');
select tt.set('r', tt.call(format('check_conflicts(p_draft => %L::jsonb)', tt.draft('VIP-B', '2026-11-27 10:00', '2026-11-27 14:00', array['Giulia Bianchi'])))::text);
reset role;
select ok(exists(select 1 from jsonb_array_elements((tt.get('r')::jsonb)->'data'->'warnings') w where w->>'code' = 'overlap'), 'TC-297 [T-13] overlap presente');
select ok(exists(select 1 from jsonb_array_elements((tt.get('r')::jsonb)->'data'->'warnings') w where w->>'code' = 'cert_expiring' and w->>'level' = 'info'),
  'TC-297 [T-13] cert_expiring come info');
select is(((tt.get('r')::jsonb)->'data'->>'count')::int,
  (select count(*)::int from jsonb_array_elements((tt.get('r')::jsonb)->'data'->'warnings') w where w->>'level' = 'warning'), 'TC-297 [T-13] count esclude le info');
select is((select w->>'text' from jsonb_array_elements((tt.get('r')::jsonb)->'data'->'warnings') w where w->>'code' = 'overlap'),
  'Già assegnato su VIP-A, Ven 27 07:30-19:30', 'TC-297 [T-13] testo dell''overlap come R-11');

-- turno K9 senza cani: k9_without_dog con profile_id null
select tt.login('Massimiliano', 'aal2');
select tt.set('k', tt.call(format('check_conflicts(p_draft => %L::jsonb)', tt.draft('Training K9', '2026-12-02 09:00', '2026-12-02 13:00', array['Davide Ricci'], true)))::text);
reset role;
select ok(exists(select 1 from jsonb_array_elements((tt.get('k')::jsonb)->'data'->'warnings') w where w->>'code' = 'k9_without_dog' and w->'profile_id' = 'null'::jsonb),
  'TC-297 [T-13] k9_without_dog con profile_id null');

select tt.login('Luca Testa');
select is(tt.err(format('select check_conflicts(p_draft => %L::jsonb)', tt.draft('VIP-B', '2026-12-02 09:00', '2026-12-02 13:00', array['Luca Testa']))), 'FORBIDDEN',
  'TC-297 [T-13] operatore → FORBIDDEN');
reset role;

select * from finish();
rollback;
