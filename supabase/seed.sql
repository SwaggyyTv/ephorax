-- T-04. Dati di esempio del mockup (docs/04 Dati di esempio; Ephorax Mockup.html, function seed()).
-- Settimana 23–29 novembre 2026, "adesso" = giovedì 26/11 07:40 Europe/Rome. Orari scritti in ora di Roma (+01).
-- Correzioni di docs/04 applicate: note di Sara e Giulia di ottobre, inviate il 31/10; note di novembre in bozza.
-- Le password non stanno qui: gli utenti nascono con una password inutilizzabile e `pnpm db:seed-passwords`
-- le imposta da SEED_PASSWORD (RISPOSTE secondo giro, 3). Email su example.com (dominio riservato, D: vedi DECISIONI).
-- Il registro (audit_log) parte vuoto: i test contano le righe scritte dalle RPC.
-- Scadenze delle certificazioni contate da lunedì 23/11 come nel mockup (RISPOSTE secondo giro, 5).

-- ---------- utenti Auth e profili ----------
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current,
  phone_change, phone_change_token, reauthentication_token)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email, '', '2026-11-01 09:00+01',
  '{"provider":"email","providers":["email"]}', '{}', '2026-11-01 09:00+01', '2026-11-01 09:00+01',
  '', '', '', '', '', '', '', ''
from (values
  ('00000000-0000-4000-a000-000000000001', 'massimiliano@example.com'),
  ('00000000-0000-4000-a000-000000000002', 'sara.marini@example.com'),
  ('00000000-0000-4000-a000-000000000003', 'giulia.bianchi@example.com'),
  ('00000000-0000-4000-a000-000000000004', 'luca.testa@example.com'),
  ('00000000-0000-4000-a000-000000000005', 'marco.polo@example.com'),
  ('00000000-0000-4000-a000-000000000006', 'davide.ricci@example.com')) u(id, email);

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), null, u.created_at, u.created_at
from auth.users u where u.id::text like '00000000-0000-4000-a000-00000000000_';

insert into profiles (id, full_name, email, phone, system_role, works_shifts) values
  ('00000000-0000-4000-a000-000000000001', 'Massimiliano',   'massimiliano@example.com',   '+39 347 555 0100', 'admin',    true),
  ('00000000-0000-4000-a000-000000000002', 'Sara Marini',    'sara.marini@example.com',    '+39 347 555 0104', 'admin',    true),
  ('00000000-0000-4000-a000-000000000003', 'Giulia Bianchi', 'giulia.bianchi@example.com', '+39 347 555 0102', 'operator', true),
  ('00000000-0000-4000-a000-000000000004', 'Luca Testa',     'luca.testa@example.com',     '+39 347 555 0103', 'operator', true),
  ('00000000-0000-4000-a000-000000000005', 'Marco Polo',     'marco.polo@example.com',     '+39 347 555 0101', 'operator', true),
  ('00000000-0000-4000-a000-000000000006', 'Davide Ricci',   'davide.ricci@example.com',   '+39 347 555 0105', 'operator', true);

-- ---------- certificazioni (giorni da lun 23/11; k9 senza scadenza, is_k9 lo imposta sync_is_k9) ----------
insert into operator_certifications (profile_id, cert_code, expires_on)
select p::uuid, c, case when d is null then null else date '2026-11-23' + d end
from (values
  ('00000000-0000-4000-a000-000000000001', 'gun_license', 500), ('00000000-0000-4000-a000-000000000001', 'driving_license', 800),
  ('00000000-0000-4000-a000-000000000002', 'gun_license', 300), ('00000000-0000-4000-a000-000000000002', 'defensive_driving', 120),
  ('00000000-0000-4000-a000-000000000003', 'gun_license', 22),  ('00000000-0000-4000-a000-000000000003', 'driving_license', 700),
  ('00000000-0000-4000-a000-000000000004', 'gun_license', 4),   ('00000000-0000-4000-a000-000000000004', 'driving_license', 500),
  ('00000000-0000-4000-a000-000000000005', 'gun_license', 400), ('00000000-0000-4000-a000-000000000005', 'driving_license', 900),
  ('00000000-0000-4000-a000-000000000005', 'k9', null),
  ('00000000-0000-4000-a000-000000000006', 'gun_license', 200), ('00000000-0000-4000-a000-000000000006', 'driving_license', 600),
  ('00000000-0000-4000-a000-000000000006', 'k9', null)) v(p, c, d);

-- ---------- cani e binomi ----------
insert into dogs (id, name, ownership, owner_id, olfactory, patrol, protection) values
  ('00000000-0000-4000-b000-000000000001', 'Max',   'personal', '00000000-0000-4000-a000-000000000005', 'antidroga', true,  true),
  ('00000000-0000-4000-b000-000000000002', 'Zeus',  'pool',     null, 'edd',       true,  false),
  ('00000000-0000-4000-b000-000000000003', 'Ila',   'pool',     null, 'antidroga', false, false),
  ('00000000-0000-4000-b000-000000000004', 'Bruno', 'pool',     null, 'antidroga', true,  true),
  ('00000000-0000-4000-b000-000000000005', 'Tess',  'pool',     null, 'edd',       false, false);
insert into dog_handlers (dog_id, profile_id, is_primary, valid_from) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000005', true, '2026-01-01'),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-000000000006', true, '2026-01-01');

-- ---------- progetti (il canale "{nome} · Team" lo crea t_project_channel) ----------
-- Coordinate di esempio nella zona di Milano: il mockup non le ha (DECISIONI, T-04).
insert into projects (id, code_name, project_type, color, location_name, lat, lng, radius_m) values
  ('00000000-0000-4000-c000-000000000001', 'VIP-A',             'escort',       'blue',   'Hotel Principe',      45.4810, 9.2040, 150),
  ('00000000-0000-4000-c000-000000000002', 'VIP-B',             'escort',       'purple', 'Residenza Via Verdi', 45.4700, 9.1880, 100),
  ('00000000-0000-4000-c000-000000000003', 'Evento Milano',     'event',        'pink',   'Fiera Rho',           45.5206, 9.0807, 300),
  ('00000000-0000-4000-c000-000000000004', 'Sorveglianza sede', 'surveillance', 'sand',   'Sede cliente',        45.4560, 9.1700, 200),
  ('00000000-0000-4000-c000-000000000005', 'Training K9',       'training',     'sage',   'Campo addestramento', 45.5800, 9.2700, 400);

-- ---------- turni (s6, s9, s1, s2, s3, s4, s5, s7 del mockup) ----------
insert into shifts (id, project_id, starts_at, ends_at, is_open_ended, requires_k9, kind, notes,
  service_status, service_opened_at, service_closed_at, service_closed_by, report_owner_id, created_by, created_at, updated_at) values
  ('00000000-0000-4000-d000-000000000006', '00000000-0000-4000-c000-000000000002', '2026-11-23 05:30+01', '2026-11-23 19:00+01', false, false, 'operational',
   'Spostamento in studio TV, uscita anticipata alle 05:30.',
   'closed', '2026-11-23 05:28+01', '2026-11-23 19:03+01', '00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000003',
   '00000000-0000-4000-a000-000000000001', '2026-11-19 10:00+01', '2026-11-19 10:00+01'),
  ('00000000-0000-4000-d000-000000000009', '00000000-0000-4000-c000-000000000005', '2026-11-23 09:00+01', '2026-11-23 13:00+01', false, true, 'training',
   null,
   'closed', '2026-11-23 09:00+01', '2026-11-23 13:05+01', '00000000-0000-4000-a000-000000000006', '00000000-0000-4000-a000-000000000006',
   '00000000-0000-4000-a000-000000000001', '2026-11-19 10:00+01', '2026-11-19 10:00+01'),
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-c000-000000000001', '2026-11-24 07:30+01', '2026-11-24 19:30+01', false, true, 'operational',
   null,
   'closed', '2026-11-24 07:25+01', '2026-11-24 19:45+01', '00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000003',
   '00000000-0000-4000-a000-000000000001', '2026-11-19 10:00+01', '2026-11-19 10:00+01'),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000001', '2026-11-25 07:30+01', '2026-11-25 19:30+01', false, true, 'operational',
   null,
   'closed', '2026-11-25 07:24+01', '2026-11-25 19:40+01', '00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000003',
   '00000000-0000-4000-a000-000000000001', '2026-11-19 10:00+01', '2026-11-19 10:00+01'),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-c000-000000000001', '2026-11-26 07:30+01', '2026-11-26 19:30+01', true, true, 'operational',
   'Briefing alle 07:15 all''ingresso dell''hotel. Percorso B per gli spostamenti. Punto di raccolta K9 sul lato nord.',
   'open', '2026-11-26 07:25+01', null, null, null,
   '00000000-0000-4000-a000-000000000001', '2026-11-19 10:00+01', '2026-11-24 18:30+01'),
  ('00000000-0000-4000-d000-000000000004', '00000000-0000-4000-c000-000000000001', '2026-11-27 07:30+01', '2026-11-27 19:30+01', false, true, 'operational',
   'Trasferta a Milano nel pomeriggio. Rientro previsto per le 19:30.',
   'not_open', null, null, null, null,
   '00000000-0000-4000-a000-000000000001', '2026-11-19 10:00+01', '2026-11-25 16:00+01'),
  ('00000000-0000-4000-d000-000000000005', '00000000-0000-4000-c000-000000000003', '2026-11-27 18:00+01', '2026-11-28 02:00+01', false, true, 'operational',
   'Controllo EDD prima dell''evento dalle 18:00. Accrediti al desk B.',
   'not_open', null, null, null, null,
   '00000000-0000-4000-a000-000000000001', '2026-11-19 10:00+01', '2026-11-25 09:15+01'),
  ('00000000-0000-4000-d000-000000000007', '00000000-0000-4000-c000-000000000004', '2026-11-28 22:00+01', '2026-11-29 06:00+01', false, false, 'operational',
   'Ronda ogni 2 ore, firma sul registro di sede.',
   'not_open', null, null, null, null,
   '00000000-0000-4000-a000-000000000001', '2026-11-19 10:00+01', '2026-11-19 10:00+01');

insert into shift_assignments (shift_id, profile_id, dog_id, is_team_leader) values
  ('00000000-0000-4000-d000-000000000006', '00000000-0000-4000-a000-000000000003', null, true),
  ('00000000-0000-4000-d000-000000000006', '00000000-0000-4000-a000-000000000004', null, false),
  ('00000000-0000-4000-d000-000000000009', '00000000-0000-4000-a000-000000000006', '00000000-0000-4000-b000-000000000002', true),
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-a000-000000000003', null, true),
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-a000-000000000005', '00000000-0000-4000-b000-000000000001', false),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-a000-000000000003', null, true),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-a000-000000000005', '00000000-0000-4000-b000-000000000001', false),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-a000-000000000004', null, false),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-a000-000000000003', null, true),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-a000-000000000005', '00000000-0000-4000-b000-000000000001', false),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-a000-000000000006', '00000000-0000-4000-b000-000000000002', false),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-a000-000000000004', null, false),
  ('00000000-0000-4000-d000-000000000004', '00000000-0000-4000-a000-000000000003', null, true),
  ('00000000-0000-4000-d000-000000000004', '00000000-0000-4000-a000-000000000005', '00000000-0000-4000-b000-000000000001', false),
  ('00000000-0000-4000-d000-000000000004', '00000000-0000-4000-a000-000000000004', null, false),
  ('00000000-0000-4000-d000-000000000005', '00000000-0000-4000-a000-000000000002', null, true),
  ('00000000-0000-4000-d000-000000000005', '00000000-0000-4000-a000-000000000006', '00000000-0000-4000-b000-000000000002', false),
  ('00000000-0000-4000-d000-000000000007', '00000000-0000-4000-a000-000000000001', null, true),
  ('00000000-0000-4000-d000-000000000007', '00000000-0000-4000-a000-000000000006', null, false),
  ('00000000-0000-4000-d000-000000000007', '00000000-0000-4000-a000-000000000002', null, false);

-- ---------- timbrature e pause ----------
insert into time_entries (id, client_op_id, shift_id, profile_id, clock_in_at, clock_out_at, clock_in_distance_m,
  out_of_zone, oz_resolution, closed_by, corrected) values
  ('00000000-0000-4000-e000-000000000001', gen_random_uuid(), '00000000-0000-4000-d000-000000000006', '00000000-0000-4000-a000-000000000003',
   '2026-11-23 05:28+01', '2026-11-23 19:03+01', 20, false, null, 'self', false),
  ('00000000-0000-4000-e000-000000000002', gen_random_uuid(), '00000000-0000-4000-d000-000000000006', '00000000-0000-4000-a000-000000000004',
   '2026-11-23 05:32+01', '2026-11-23 19:00+01', 380, true, 'arrival_corrected', 'team_leader', true),
  ('00000000-0000-4000-e000-000000000003', gen_random_uuid(), '00000000-0000-4000-d000-000000000009', '00000000-0000-4000-a000-000000000006',
   '2026-11-23 09:00+01', '2026-11-23 13:05+01', 30, false, null, 'self', false),
  ('00000000-0000-4000-e000-000000000004', gen_random_uuid(), '00000000-0000-4000-d000-000000000001', '00000000-0000-4000-a000-000000000003',
   '2026-11-24 07:25+01', '2026-11-24 19:45+01', 15, false, null, 'self', false),
  ('00000000-0000-4000-e000-000000000005', gen_random_uuid(), '00000000-0000-4000-d000-000000000001', '00000000-0000-4000-a000-000000000005',
   '2026-11-24 07:28+01', '2026-11-24 19:41+01', 25, false, null, 'team_leader', false),
  ('00000000-0000-4000-e000-000000000006', gen_random_uuid(), '00000000-0000-4000-d000-000000000002', '00000000-0000-4000-a000-000000000003',
   '2026-11-25 07:24+01', '2026-11-25 19:40+01', 12, false, null, 'self', false),
  ('00000000-0000-4000-e000-000000000007', gen_random_uuid(), '00000000-0000-4000-d000-000000000002', '00000000-0000-4000-a000-000000000005',
   '2026-11-25 07:29+01', '2026-11-25 19:35+01', 22, false, null, 'team_leader', false),
  ('00000000-0000-4000-e000-000000000008', gen_random_uuid(), '00000000-0000-4000-d000-000000000002', '00000000-0000-4000-a000-000000000004',
   '2026-11-25 07:31+01', '2026-11-25 19:35+01', 40, false, null, 'team_leader', false),
  ('00000000-0000-4000-e000-000000000009', gen_random_uuid(), '00000000-0000-4000-d000-000000000003', '00000000-0000-4000-a000-000000000003',
   '2026-11-26 07:25+01', null, 18, false, null, null, false),
  ('00000000-0000-4000-e000-000000000010', gen_random_uuid(), '00000000-0000-4000-d000-000000000003', '00000000-0000-4000-a000-000000000005',
   '2026-11-26 07:28+01', null, 27, false, null, null, false),
  ('00000000-0000-4000-e000-000000000011', gen_random_uuid(), '00000000-0000-4000-d000-000000000003', '00000000-0000-4000-a000-000000000004',
   '2026-11-26 07:31+01', null, 420, true, null, null, false);

insert into breaks (client_op_id, time_entry_id, started_at, ended_at) values
  (gen_random_uuid(), '00000000-0000-4000-e000-000000000001', '2026-11-23 13:00+01', '2026-11-23 13:30+01'),
  (gen_random_uuid(), '00000000-0000-4000-e000-000000000002', '2026-11-23 13:00+01', '2026-11-23 13:30+01'),
  (gen_random_uuid(), '00000000-0000-4000-e000-000000000004', '2026-11-24 13:00+01', '2026-11-24 13:30+01'),
  (gen_random_uuid(), '00000000-0000-4000-e000-000000000005', '2026-11-24 13:00+01', '2026-11-24 13:30+01');

-- ---------- ferie ----------
insert into leave_requests (profile_id, start_date, end_date, note, status, decided_by, decided_at, created_at) values
  ('00000000-0000-4000-a000-000000000006', '2026-11-25', '2026-11-25', 'Visita medica', 'approved',
   '00000000-0000-4000-a000-000000000001', '2026-11-20 11:00+01', '2026-11-18 09:00+01'),
  ('00000000-0000-4000-a000-000000000004', '2026-12-03', '2026-12-04', 'Impegno familiare', 'pending', null, null, '2026-11-24 20:10+01'),
  ('00000000-0000-4000-a000-000000000002', '2026-12-14', '2026-12-18', 'Ferie natalizie', 'pending', null, null, '2026-11-25 12:30+01');

-- ---------- note spese e spese ----------
insert into expense_reports (id, profile_id, period_month, status, sent_at) values
  ('00000000-0000-4000-f000-000000000001', '00000000-0000-4000-a000-000000000002', '2026-10-01', 'sent', '2026-10-31 18:10+01'),
  ('00000000-0000-4000-f000-000000000002', '00000000-0000-4000-a000-000000000003', '2026-10-01', 'sent', '2026-10-31 18:40+01'),
  ('00000000-0000-4000-f000-000000000003', '00000000-0000-4000-a000-000000000004', '2026-11-01', 'draft', null),
  ('00000000-0000-4000-f000-000000000004', '00000000-0000-4000-a000-000000000005', '2026-11-01', 'draft', null),
  ('00000000-0000-4000-f000-000000000005', '00000000-0000-4000-a000-000000000006', '2026-11-01', 'draft', null);

insert into expenses (id, report_id, profile_id, project_id, shift_id, category, amount_cents, spent_on, vip_advance,
  receipt_path, status, created_at)
select id::uuid, r::uuid, p::uuid, pr::uuid, sh::uuid, cat::expense_category, cents, d::date, vip,
  p || '/' || to_char(d::date, 'YYYY-MM') || '/' || id || '.jpg', st::expense_status, ca::timestamptz
from (values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-f000-000000000001', '00000000-0000-4000-a000-000000000002',
   '00000000-0000-4000-c000-000000000003', null, 'fuel', 6240, '2026-10-30', false, 'sent', '2026-10-30 20:00+01'),
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-f000-000000000002', '00000000-0000-4000-a000-000000000003',
   '00000000-0000-4000-c000-000000000001', null, 'meals', 3800, '2026-10-30', true, 'sent', '2026-10-30 21:00+01'),
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-f000-000000000002', '00000000-0000-4000-a000-000000000003',
   '00000000-0000-4000-c000-000000000001', null, 'taxi', 2400, '2026-10-29', false, 'sent', '2026-10-29 19:00+01'),
  ('00000000-0000-4000-8000-000000000004', '00000000-0000-4000-f000-000000000003', '00000000-0000-4000-a000-000000000004',
   '00000000-0000-4000-c000-000000000001', null, 'parking', 1200, '2026-11-25', false, 'draft', '2026-11-25 20:00+01'),
  ('00000000-0000-4000-8000-000000000005', '00000000-0000-4000-f000-000000000004', '00000000-0000-4000-a000-000000000005',
   '00000000-0000-4000-c000-000000000001', null, 'dog', 4500, '2026-11-25', false, 'draft', '2026-11-25 20:30+01'),
  ('00000000-0000-4000-8000-000000000006', '00000000-0000-4000-f000-000000000005', '00000000-0000-4000-a000-000000000006',
   '00000000-0000-4000-c000-000000000005', '00000000-0000-4000-d000-000000000009', 'taxi', 1850, '2026-11-23', false, 'draft',
   '2026-11-23 13:20+01')) v(id, r, p, pr, sh, cat, cents, d, vip, st, ca);

-- ---------- chat ----------
insert into chat_messages (channel_id, author_id, body, created_at)
select c.id, m.author::uuid, m.body, m.at::timestamptz
from (values
  ('project', 'VIP-A', '00000000-0000-4000-a000-000000000003', 'Briefing alle 07:15 all''ingresso. Percorso B confermato.', '2026-11-26 06:40+01'),
  ('project', 'VIP-A', '00000000-0000-4000-a000-000000000005', 'Ricevuto. Con Max sul punto 3.', '2026-11-26 06:52+01'),
  ('announcements', null, '00000000-0000-4000-a000-000000000001',
   'Da martedì prossimo training K9 al campo, mattina. I turni sono già in app.', '2026-11-25 18:00+01'),
  ('k9', null, '00000000-0000-4000-a000-000000000006', 'Zeus ha lavorato bene sul sopralluogo EDD.', '2026-11-25 16:10+01')
) m(kind, project, author, body, at)
join chat_channels c on c.kind::text = m.kind
left join projects p on p.id = c.project_id
where m.project is null or p.code_name = m.project;
