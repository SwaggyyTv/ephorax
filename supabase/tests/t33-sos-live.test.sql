-- T-33 SOS, S-9 diretta audio/video (D-69, D-75; 07 sos-live; 0031_sos_live.sql). TC-448
-- Solo chi ha mandato l'SOS pubblica, solo chi vede l'SOS guarda, solo a SOS aperto; le sessioni SFU non si leggono
-- dai client; alla chiusura dell'SOS la diretta finisce per tutti.
begin;
\ir _tt.psql
select no_plan();
select tt.at('2026-11-26 10:00');
create function tt.sos_of(p_name text) returns uuid language sql stable security definer set search_path = public as
  $$ select id from sos_events where profile_id = tt.uid(p_name) order by created_at desc limit 1 $$;
grant execute on function tt.sos_of(text) to authenticated;
create function tt.live_q(p_sql text) returns text language sql as $$ select format(p_sql, tt.sos_of('Luca Testa')) $$;

-- Luca (su s3) manda un SOS: lo ricevono Giulia (TL), Marco (in servizio) e gli admin; Davide no.
-- Preparazione: nessun SOS di prima (su un database già usato dagli e2e tt.sos_of prenderebbe un SOS vecchio)
delete from sos_events;
select tt.login('Luca Testa');
select tt.err('select ' || tt.sos_sql('2026-11-26 10:00')) as _setup \gset
reset role;

-- ---------- TC-448 [T-33] publish: solo chi l'ha mandato ----------
select tt.login('Marco Polo');
select is(tt.err(tt.live_q('select sos_live_publish_check(%L)')), 'FORBIDDEN', 'TC-448 [T-33] S-9 Marco non può mandare la diretta di Luca → FORBIDDEN');
select is(tt.err(tt.live_q('select sos_live_started(%L, ''finta'', ''[{"mid":"0","trackName":"audio"}]'')')), 'FORBIDDEN', 'TC-448 [T-33] S-9 Marco non registra una diretta → FORBIDDEN');
reset role;
select tt.login('Luca Testa');
select is(tt.err(tt.live_q('select sos_live_publish_check(%L)')), 'ok', 'TC-448 [T-33] S-9 Luca può mandare la diretta del suo SOS aperto');
select is(tt.err(tt.live_q('select sos_live_started(%L, '''', ''[]'')')), 'VALIDATION', 'TC-448 [T-33] S-9 sessione o tracce mancanti → VALIDATION');
-- nessuna diretta ancora: chi guarda riceve INVALID_STATE
reset role;
select tt.login('Marco Polo');
select is(tt.err(tt.live_q('select sos_live_view_check(%L)')), 'INVALID_STATE', 'TC-448 [T-33] S-9 nessuna diretta → INVALID_STATE');
reset role;
select tt.login('Luca Testa');
select is(tt.err(tt.live_q('select sos_live_started(%L, ''pub-1'', ''[{"mid":"0","trackName":"audio"},{"mid":"1","trackName":"video"}]'')')), 'ok', 'TC-448 [T-33] S-9 Luca registra la diretta');
reset role;
select is((select live_at from sos_events where id = tt.sos_of('Luca Testa')), app_now(), 'TC-448 [T-33] S-9 live_at = app_now()');

-- ---------- TC-448 [T-33] view: admin, TL del turno, chi l'ha ricevuto; non chi non lo vede né chi l'ha mandato ----------
select tt.login('Marco Polo');
select is((select (sos_live_view_check(tt.sos_of('Luca Testa'))->'data'->>'session_id')), 'pub-1', 'TC-448 [T-33] S-9 Marco (destinatario) può guardare: sessione di Luca');
select is(tt.err(tt.live_q('select sos_live_viewer_started(%L, ''v-marco'', ''[{"mid":"0","trackName":"audio"}]'')')), 'ok', 'TC-448 [T-33] S-9 Marco registra la sua sessione');
select is(tt.err('select sos_live_session(''v-marco'')'), 'ok', 'TC-448 [T-33] S-9 Marco usa la propria sessione');
reset role;
select tt.login('Giulia Bianchi');
select is(tt.err(tt.live_q('select sos_live_view_check(%L)')), 'ok', 'TC-448 [T-33] S-9 Giulia (TL di s3) può guardare');
select is(tt.err('select sos_live_session(''v-marco'')'), 'FORBIDDEN', 'TC-448 [T-33] S-9 Giulia non usa la sessione di Marco → FORBIDDEN');
select is(tt.err('select sos_live_viewer_ended(''v-marco'')'), 'FORBIDDEN', 'TC-448 [T-33] S-9 Giulia non chiude la sessione di Marco → FORBIDDEN');
reset role;
select tt.login('Massimiliano', 'aal2');
select is(tt.err(tt.live_q('select sos_live_view_check(%L)')), 'ok', 'TC-448 [T-33] S-9 admin (aal2) può guardare');
reset role;
select tt.login('Massimiliano');
select is(tt.err(tt.live_q('select sos_live_view_check(%L)')), 'ok', 'TC-448 [T-33] S-9 admin senza MFA (aal1) guarda comunque come destinatario (sos_alerts), come sos_select');
reset role;
select tt.login('Davide Ricci');
select is(tt.err(tt.live_q('select sos_live_view_check(%L)')), 'FORBIDDEN', 'TC-448 [T-33] S-9 Davide (non destinatario) → FORBIDDEN');
select is(tt.err(tt.live_q('select sos_live_viewer_started(%L, ''v-davide'', ''[]'')')), 'FORBIDDEN', 'TC-448 [T-33] S-9 Davide non registra una sessione → FORBIDDEN');
reset role;
select tt.login('Luca Testa');
select is(tt.err(tt.live_q('select sos_live_view_check(%L)')), 'FORBIDDEN', 'TC-448 [T-33] S-9 Luca non guarda sé stesso → FORBIDDEN');
reset role;

-- ---------- TC-448 [T-33] le sessioni SFU non si leggono né si scrivono dai client ----------
select tt.login('Massimiliano', 'aal2');
select is(tt.try('select 1 from sos_live_sessions'), 'err:42501', 'TC-448 [T-33] S-9 sos_live_sessions non leggibile (nemmeno da un admin)');
select is(tt.try('insert into sos_live_sessions default values'), 'err:42501', 'TC-448 [T-33] S-9 sos_live_sessions non scrivibile');
reset role;
select tt.as_anon();
select is(tt.err(tt.live_q('select sos_live_view_check(%L)')), 'permission denied for function sos_live_view_check', 'TC-448 [T-33] S-9 anon non chiama le RPC della diretta');
reset role;

-- ---------- TC-448 [T-33] nuova diretta (ritorno in primo piano): la vecchia e chi la guardava si chiudono ----------
select tt.login('Luca Testa');
select is((select jsonb_array_length(sos_live_started(tt.sos_of('Luca Testa'), 'pub-2', '[{"mid":"0","trackName":"audio"}]')->'data'->'close')), 2,
  'TC-448 [T-33] S-9 nuova diretta: da chiudere la vecchia e la sessione di Marco');
reset role;
select is((select count(*)::int from sos_live_sessions where sos_id = tt.sos_of('Luca Testa') and ended_at is null), 1, 'TC-448 [T-33] S-9 resta aperta solo la nuova');
-- stop: chi l'ha mandato ferma la diretta (app in secondo piano)
select tt.login('Marco Polo');
select is(tt.err(tt.live_q('select sos_live_stop(%L)')), 'FORBIDDEN', 'TC-448 [T-33] S-9 Marco non ferma la diretta di Luca → FORBIDDEN');
reset role;
select tt.login('Luca Testa');
select is(tt.err(tt.live_q('select sos_live_stop(%L)')), 'ok', 'TC-448 [T-33] S-9 Luca ferma la diretta');
reset role;
select is((select live_at from sos_events where id = tt.sos_of('Luca Testa')), null, 'TC-448 [T-33] S-9 dopo lo stop live_at = null');
select is((select count(*)::int from sos_live_sessions where sos_id = tt.sos_of('Luca Testa') and ended_at is null), 0, 'TC-448 [T-33] S-9 nessuna sessione aperta');

-- ---------- TC-448 [T-33] SOS chiuso: la diretta finisce per tutti e non riparte ----------
select tt.login('Luca Testa');
select tt.err(tt.live_q('select sos_live_started(%L, ''pub-3'', ''[{"mid":"0","trackName":"audio"}]'')')) as _setup \gset
reset role;
select tt.login('Marco Polo');
select tt.err(tt.live_q('select sos_live_viewer_started(%L, ''v-marco-2'', ''[{"mid":"0","trackName":"audio"}]'')')) as _setup \gset
reset role;
select tt.login('Luca Testa');
select is(tt.err(tt.live_q('select resolve_sos(%L)')), 'ok', 'TC-448 [T-33] S-9 Luca chiude il suo SOS');
reset role;
select is((select live_at from sos_events where id = tt.sos_of('Luca Testa')), null, 'TC-448 [T-33] S-9 SOS chiuso: live_at = null');
select is((select count(*)::int from sos_live_sessions where sos_id = tt.sos_of('Luca Testa') and ended_at is null), 0, 'TC-448 [T-33] S-9 SOS chiuso: tutte le sessioni chiuse');
select is((select count(*)::int from net.http_request_queue where url like '%/functions/v1/sos-live' and convert_from(body, 'utf8')::jsonb->>'action' = 'close'
  and jsonb_array_length(convert_from(body, 'utf8')::jsonb->'sessions') = 2), 1, 'TC-448 [T-33] S-9 SOS chiuso: richiesta a sos-live di chiudere le 2 sessioni sull''SFU');
select tt.login('Luca Testa');
select is(tt.err(tt.live_q('select sos_live_publish_check(%L)')), 'INVALID_STATE', 'TC-448 [T-33] S-9 SOS chiuso: niente nuova diretta → INVALID_STATE');
reset role;
select tt.login('Marco Polo');
select is(tt.err(tt.live_q('select sos_live_view_check(%L)')), 'INVALID_STATE', 'TC-448 [T-33] S-9 SOS chiuso: niente da guardare → INVALID_STATE');
select is(tt.err('select sos_live_session(''v-marco-2'')'), 'INVALID_STATE', 'TC-448 [T-33] S-9 SOS chiuso: la sessione di Marco non si usa più → INVALID_STATE');
reset role;

select * from finish();
rollback;
