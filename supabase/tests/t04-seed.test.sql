-- T-04 dati di esempio (docs/04 Dati di esempio e correzioni; mockup seed(); 14 T-04).
-- TC-237 numeri del seed · TC-238 correzioni su note e spese · TC-239 turni e timbrature come nel mockup.
-- Orari del mockup in Europe/Rome; a novembre e a fine ottobre (dopo il 25/10) Roma è UTC+1.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

create schema tt;
create function tt.uid(p text) returns uuid language sql stable as $$ select id from public.profiles where legal_name = p $$;
create function tt.shift(p_project text, p_day date) returns uuid language sql stable as
  $$ select s.id from public.shifts s join public.projects p on p.id = s.project_id
     where p.code_name = p_project and (s.starts_at at time zone 'Europe/Rome')::date = p_day $$;
create function tt.rome(p timestamptz) returns text language sql stable as
  $$ select to_char(p at time zone 'Europe/Rome', 'YYYY-MM-DD HH24:MI') $$;

-- ---------- TC-237 [T-04] numeri del seed ----------
select is((select count(*)::int from profiles), 6, 'TC-237 [T-04] 6 profili');
select is((select count(*)::int from profiles where system_role = 'admin'), 2, 'TC-237 [T-04] 2 admin');
select is((select count(*)::int from dogs), 5, 'TC-237 [T-04] 5 cani');
select is((select count(*)::int from dogs where ownership = 'personal'), 1, 'TC-237 [T-04] 1 cane personale');
select is((select count(*)::int from projects), 5, 'TC-237 [T-04] 5 progetti');
select is((select count(*)::int from chat_channels where kind = 'project'), 5, 'TC-237 [T-04] 5 canali di progetto');
select is((select count(*)::int from shifts where deleted_at is null), 8, 'TC-237 [T-04] 8 turni');
select is((select count(*)::int from time_entries), 11, 'TC-237 [T-04] 11 timbrature');
select is((select count(*)::int from time_entries where clock_out_at is null and shift_id = tt.shift('VIP-A', '2026-11-26')), 3,
  'TC-237 [T-04] 3 timbrature aperte su s3');
select is((select count(*)::int from time_entries where clock_out_at is null), 3, 'TC-237 [T-04] nessun''altra timbratura aperta');
select is((select count(*)::int from breaks), 4, 'TC-237 [T-04] 4 pause');
select is((select count(*)::int from leave_requests), 3, 'TC-237 [T-04] 3 ferie');
select is((select count(*)::int from expenses), 6, 'TC-237 [T-04] 6 spese');
select is((select count(*)::int from expense_reports), 5, 'TC-237 [T-04] 5 note spese');
select is((select count(*)::int from chat_messages), 4, 'TC-237 [T-04] 4 messaggi');

-- ---------- TC-238 [T-04] correzioni del seed su note e spese ----------
select results_eq(
  $$ select p.legal_name, r.period_month, r.status::text, tt.rome(r.sent_at)
     from expense_reports r join profiles p on p.id = r.profile_id where r.period_month = '2026-10-01' order by p.legal_name $$,
  $$ values ('Giulia Bianchi'::text, '2026-10-01'::date, 'sent'::text, '2026-10-31 18:40'::text),
            ('Sara Marini', '2026-10-01', 'sent', '2026-10-31 18:10') $$,
  'TC-238 [T-04] note di ottobre di Sara (31/10 18:10) e Giulia (31/10 18:40) inviate');
select results_eq(
  $$ select e.category::text, e.amount_cents, e.spent_on, pr.code_name, e.vip_advance, e.shift_id is null, e.status::text
     from expenses e join projects pr on pr.id = e.project_id where e.profile_id = tt.uid('Sara Marini') $$,
  $$ values ('fuel'::text, 6240, '2026-10-30'::date, 'Evento Milano'::text, false, true, 'sent'::text) $$,
  'TC-238 [T-04] Carburante di Sara 62,40 € del 30/10 su Evento Milano');
select results_eq(
  $$ select e.category::text, e.amount_cents, e.spent_on, pr.code_name, e.vip_advance, e.shift_id is null, e.status::text
     from expenses e join projects pr on pr.id = e.project_id where e.profile_id = tt.uid('Giulia Bianchi') order by e.spent_on $$,
  $$ values ('taxi'::text, 2400, '2026-10-29'::date, 'VIP-A'::text, false, true, 'sent'::text),
            ('meals', 3800, '2026-10-30', 'VIP-A', true, true, 'sent') $$,
  'TC-238 [T-04] Taxi di Giulia 24 € del 29/10; Pasti 38 € del 30/10 anticipata per il VIP, senza turno');
select set_eq(
  $$ select p.legal_name, r.status::text from expense_reports r join profiles p on p.id = r.profile_id where r.period_month = '2026-11-01' $$,
  $$ values ('Luca Testa'::text, 'draft'::text), ('Marco Polo', 'draft'), ('Davide Ricci', 'draft') $$,
  'TC-238 [T-04] note di novembre in bozza solo per Luca, Marco, Davide');
select results_eq(
  $$ select e.category::text, e.amount_cents, e.shift_id from expenses e where e.profile_id = tt.uid('Davide Ricci') $$,
  $$ values ('taxi'::text, 1850, tt.shift('Training K9', '2026-11-23')) $$,
  'TC-238 [T-04] Taxi di Davide 18,50 € collegata a s9');
select is_empty($$ select 1 from expenses e join expense_reports r on r.id = e.report_id
                   where date_trunc('month', e.spent_on)::date <> r.period_month $$,
  'TC-238 [T-04] ogni spesa sta nella nota del suo mese');

-- ---------- TC-239 [T-04] turni e timbrature come nel mockup ----------
select results_eq(
  $$ select tt.rome(starts_at) as inizio, tt.rome(ends_at) as fine from shifts where id = tt.shift('Evento Milano', '2026-11-27') $$,
  $$ values ('2026-11-27 18:00'::text, '2026-11-28 02:00'::text) $$,
  'TC-239 [T-04] s5 ven 27 18:00 → sab 28 02:00');
select results_eq(
  $$ select is_open_ended, service_status::text from shifts where id = tt.shift('VIP-A', '2026-11-26') $$,
  $$ values (true, 'open'::text) $$,
  'TC-239 [T-04] s3 aperto (is_open_ended) e servizio open');
select set_eq(
  $$ select pr.code_name, tt.rome(s.starts_at) as inizio, tt.rome(s.ends_at) as fine, s.requires_k9, s.kind::text
     from shifts s join projects pr on pr.id = s.project_id where s.deleted_at is null $$,
  $$ values ('VIP-B'::text, '2026-11-23 05:30'::text, '2026-11-23 19:00'::text, false, 'operational'::text),
            ('Training K9', '2026-11-23 09:00', '2026-11-23 13:00', true, 'training'),
            ('VIP-A', '2026-11-24 07:30', '2026-11-24 19:30', true, 'operational'),
            ('VIP-A', '2026-11-25 07:30', '2026-11-25 19:30', true, 'operational'),
            ('VIP-A', '2026-11-26 07:30', '2026-11-26 19:30', true, 'operational'),
            ('VIP-A', '2026-11-27 07:30', '2026-11-27 19:30', true, 'operational'),
            ('Evento Milano', '2026-11-27 18:00', '2026-11-28 02:00', true, 'operational'),
            ('Sorveglianza sede', '2026-11-28 22:00', '2026-11-29 06:00', false, 'operational') $$,
  'TC-239 [T-04] gli 8 turni del mockup, orari mostrati in Europe/Rome');
select set_eq(
  $$ select pr.code_name, (s.starts_at at time zone 'Europe/Rome')::date, p.legal_name, a.is_team_leader, d.name
     from shift_assignments a join shifts s on s.id = a.shift_id join projects pr on pr.id = s.project_id
     join profiles p on p.id = a.profile_id left join dogs d on d.id = a.dog_id $$,
  $$ values ('VIP-B'::text, '2026-11-23'::date, 'Giulia Bianchi'::text, true, null::text), ('VIP-B', '2026-11-23', 'Luca Testa', false, null),
            ('Training K9', '2026-11-23', 'Davide Ricci', true, 'Zeus'),
            ('VIP-A', '2026-11-24', 'Giulia Bianchi', true, null), ('VIP-A', '2026-11-24', 'Marco Polo', false, 'Max'),
            ('VIP-A', '2026-11-25', 'Giulia Bianchi', true, null), ('VIP-A', '2026-11-25', 'Marco Polo', false, 'Max'),
            ('VIP-A', '2026-11-25', 'Luca Testa', false, null),
            ('VIP-A', '2026-11-26', 'Giulia Bianchi', true, null), ('VIP-A', '2026-11-26', 'Marco Polo', false, 'Max'),
            ('VIP-A', '2026-11-26', 'Davide Ricci', false, 'Zeus'), ('VIP-A', '2026-11-26', 'Luca Testa', false, null),
            ('VIP-A', '2026-11-27', 'Giulia Bianchi', true, null), ('VIP-A', '2026-11-27', 'Marco Polo', false, 'Max'),
            ('VIP-A', '2026-11-27', 'Luca Testa', false, null),
            ('Evento Milano', '2026-11-27', 'Sara Marini', true, null), ('Evento Milano', '2026-11-27', 'Davide Ricci', false, 'Zeus'),
            ('Sorveglianza sede', '2026-11-28', 'Massimiliano', true, null), ('Sorveglianza sede', '2026-11-28', 'Davide Ricci', false, null),
            ('Sorveglianza sede', '2026-11-28', 'Sara Marini', false, null) $$,
  'TC-239 [T-04] assegnazioni, TL e cani come nel mockup');
select set_eq(
  $$ select pr.code_name, p.legal_name, tt.rome(e.clock_in_at) as entrata, tt.rome(e.clock_out_at) as uscita, e.out_of_zone
     from time_entries e join shifts s on s.id = e.shift_id join projects pr on pr.id = s.project_id join profiles p on p.id = e.profile_id $$,
  $$ values ('VIP-B'::text, 'Giulia Bianchi'::text, '2026-11-23 05:28'::text, '2026-11-23 19:03'::text, false),
            ('VIP-B', 'Luca Testa', '2026-11-23 05:32', '2026-11-23 19:00', true),
            ('Training K9', 'Davide Ricci', '2026-11-23 09:00', '2026-11-23 13:05', false),
            ('VIP-A', 'Giulia Bianchi', '2026-11-24 07:25', '2026-11-24 19:45', false),
            ('VIP-A', 'Marco Polo', '2026-11-24 07:28', '2026-11-24 19:41', false),
            ('VIP-A', 'Giulia Bianchi', '2026-11-25 07:24', '2026-11-25 19:40', false),
            ('VIP-A', 'Marco Polo', '2026-11-25 07:29', '2026-11-25 19:35', false),
            ('VIP-A', 'Luca Testa', '2026-11-25 07:31', '2026-11-25 19:35', false),
            ('VIP-A', 'Giulia Bianchi', '2026-11-26 07:25', null, false),
            ('VIP-A', 'Marco Polo', '2026-11-26 07:28', null, false),
            ('VIP-A', 'Luca Testa', '2026-11-26 07:31', null, true) $$,
  'TC-239 [T-04] le 11 timbrature del mockup; Luca fuori zona su s3');
select results_eq(
  $$ select e.oz_resolution is not null, e.corrected from time_entries e
     where e.profile_id = tt.uid('Luca Testa') and e.shift_id = tt.shift('VIP-B', '2026-11-23') $$,
  $$ values (true, true) $$,
  'TC-239 [T-04] fuori zona di Luca su s6 risolto e corretto (mockup: ack, fixed)');
select is((select oz_resolution from time_entries where profile_id = tt.uid('Luca Testa') and shift_id = tt.shift('VIP-A', '2026-11-26')),
  null, 'TC-239 [T-04] fuori zona di Luca su s3 ancora da risolvere');
select set_eq(
  $$ select pr.code_name, (s.starts_at at time zone 'Europe/Rome')::date, p.legal_name, tt.rome(b.started_at) as inizio, tt.rome(b.ended_at) as fine
     from breaks b join shifts s on s.id = b.shift_id join projects pr on pr.id = s.project_id join profiles p on p.id = b.profile_id $$,
  $$ values ('VIP-B'::text, '2026-11-23'::date, 'Giulia Bianchi'::text, '2026-11-23 13:00'::text, '2026-11-23 13:30'::text),
            ('VIP-B', '2026-11-23', 'Luca Testa', '2026-11-23 13:00', '2026-11-23 13:30'),
            ('VIP-A', '2026-11-24', 'Giulia Bianchi', '2026-11-24 13:00', '2026-11-24 13:30'),
            ('VIP-A', '2026-11-24', 'Marco Polo', '2026-11-24 13:00', '2026-11-24 13:30') $$,
  'TC-239 [T-04] le 4 pause del mockup');
select set_eq(
  $$ select p.legal_name, l.start_date, l.end_date, l.status::text, l.note from leave_requests l join profiles p on p.id = l.profile_id $$,
  $$ values ('Davide Ricci'::text, '2026-11-25'::date, '2026-11-25'::date, 'approved'::text, 'Visita medica'::text),
            ('Luca Testa', '2026-12-03', '2026-12-04', 'pending', 'Impegno familiare'),
            ('Sara Marini', '2026-12-14', '2026-12-18', 'pending', 'Ferie natalizie') $$,
  'TC-239 [T-04] le 3 ferie del mockup');
select results_eq(
  $$ select d.name, d.ownership::text, p.legal_name, d.olfactory::text, d.patrol, d.protection
     from dogs d left join profiles p on p.id = d.owner_id order by d.name $$,
  $$ values ('Bruno'::text, 'pool'::text, null::text, 'antidroga'::text, true, true),
            ('Ila', 'pool', null, 'antidroga', false, false),
            ('Max', 'personal', 'Marco Polo', 'antidroga', true, true),
            ('Tess', 'pool', null, 'edd', false, false),
            ('Zeus', 'pool', null, 'edd', true, false) $$,
  'TC-239 [T-04] i 5 cani del mockup');
select set_eq(
  $$ select legal_name, system_role::text, works_shifts, is_k9 from profiles $$,
  $$ values ('Massimiliano'::text, 'admin'::text, true, false), ('Sara Marini', 'admin', true, false),
            ('Giulia Bianchi', 'operator', true, false), ('Luca Testa', 'operator', true, false),
            ('Marco Polo', 'operator', true, true), ('Davide Ricci', 'operator', true, true) $$,
  'TC-239 [T-04] persone, ruoli e K9 come in docs/04');
-- RISPOSTE secondo giro 5: scadenze contate da lunedì 23/11 (exp:4 = ven 27/11)
select set_eq(
  $$ select c.cert_code, c.expires_on from operator_certifications c where c.profile_id = tt.uid('Luca Testa') $$,
  $$ values ('gun_license'::text, '2026-11-27'::date), ('driving_license', '2028-04-06') $$,
  'TC-239 [T-04] certificazioni di Luca: porto d''armi scade ven 27/11 (+4 g), patente +500 g');
select results_eq(
  $$ select pr.code_name, pr.project_type, pr.color::text, pr.location_name, pr.radius_m from projects pr order by pr.code_name $$,
  $$ values ('Evento Milano'::text, 'event'::text, 'pink'::text, 'Fiera Rho'::text, 300),
            ('Sorveglianza sede', 'surveillance', 'sand', 'Sede cliente', 200),
            ('Training K9', 'training', 'sage', 'Campo addestramento', 400),
            ('VIP-A', 'escort', 'blue', 'Hotel Principe', 150),
            ('VIP-B', 'escort', 'purple', 'Residenza Via Verdi', 100) $$,
  'TC-239 [T-04] i 5 progetti di docs/04');
select is((select count(*)::int from dog_handlers d join dogs g on g.id = d.dog_id
           where g.ownership = 'personal' and d.profile_id <> g.owner_id and d.valid_to is null), 0,
  'TC-239 [T-04] il cane personale ha come conduttore solo il proprietario (D-07)');
select is((select count(*)::int from chat_messages m join chat_channels c on c.id = m.channel_id where c.kind = 'project'), 2,
  'TC-239 [T-04] 2 messaggi in VIP-A · Team');
select is((select count(*)::int from chat_messages m join chat_channels c on c.id = m.channel_id where c.kind in ('announcements','k9')), 2,
  'TC-239 [T-04] 1 messaggio negli Annunci e 1 nel Canale K9');
-- RISPOSTE secondo giro 3: le password non stanno nel seed, le imposta db:seed-passwords (TC-240).
select ok((select count(*) from auth.users u join profiles p on p.id = u.id) = 6, 'TC-239 [T-04] ogni profilo ha il suo utente Auth');

select * from finish();
rollback;
