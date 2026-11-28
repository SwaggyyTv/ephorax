-- TC-212 [T-02] vincoli e indici unici di docs/04.
-- Ogni insert viola un solo vincolo e deve fallire con il codice giusto:
-- 23514 check, 23505 unique, 23503 foreign key. Dati propri del test, tutto in rollback.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- ---------- dati ----------
insert into auth.users (id, email) values
  ('f0f00000-0000-4000-a000-000000000012', 't02c.lt@test.invalid'),
  ('f0f00000-0000-4000-a000-000000000013', 't02c.mp@test.invalid'),
  ('f0f00000-0000-4000-a000-000000000014', 't02c.dr@test.invalid'),
  ('f0f00000-0000-4000-a000-000000000015', 't02c.op@test.invalid');
insert into profiles (id, full_name, email) values
  ('f0f00000-0000-4000-a000-000000000012', 'Luca Testa', 't02c.lt@test.invalid'),
  ('f0f00000-0000-4000-a000-000000000013', 'Marco Polo', 't02c.mp@test.invalid'),
  ('f0f00000-0000-4000-a000-000000000014', 'Davide Ricci', 't02c.dr@test.invalid');
insert into operator_certifications (profile_id, cert_code, expires_on) values
  ('f0f00000-0000-4000-a000-000000000013', 'k9', null),
  ('f0f00000-0000-4000-a000-000000000014', 'k9', null);
insert into dogs (id, name, ownership, owner_id) values
  ('f0f00000-0000-4000-b000-000000000011', 'Max', 'personal', 'f0f00000-0000-4000-a000-000000000013'),
  ('f0f00000-0000-4000-b000-000000000012', 'Zeus', 'pool', null);
insert into dog_handlers (dog_id, profile_id, is_primary) values
  ('f0f00000-0000-4000-b000-000000000012', 'f0f00000-0000-4000-a000-000000000014', true);
insert into projects (id, code_name, project_type, color, location_name, lat, lng) values
  ('f0f00000-0000-4000-c000-000000000011', 'T02C-VIP-A', 'escort', 'blue', 'Hotel Principe', 45.4642, 9.19);
insert into shifts (id, project_id, starts_at, ends_at) values
  ('f0f00000-0000-4000-d000-000000000013', 'f0f00000-0000-4000-c000-000000000011', '2026-11-26 06:30+00', '2026-11-26 18:30+00'),
  ('f0f00000-0000-4000-d000-000000000014', 'f0f00000-0000-4000-c000-000000000011', '2026-11-27 06:30+00', '2026-11-27 18:30+00');
insert into shift_assignments (shift_id, profile_id, is_team_leader) values
  ('f0f00000-0000-4000-d000-000000000013', 'f0f00000-0000-4000-a000-000000000012', true),
  ('f0f00000-0000-4000-d000-000000000013', 'f0f00000-0000-4000-a000-000000000013', false);
insert into time_entries (id, client_op_id, shift_id, profile_id, clock_in_at) values
  ('f0f00000-0000-4000-e000-000000000011', gen_random_uuid(), 'f0f00000-0000-4000-d000-000000000013',
   'f0f00000-0000-4000-a000-000000000013', '2026-11-26 06:28+00');
insert into breaks (client_op_id, time_entry_id, started_at) values
  (gen_random_uuid(), 'f0f00000-0000-4000-e000-000000000011', '2026-11-26 09:00+00');
insert into expense_reports (id, profile_id, period_month) values
  ('f0f00000-0000-4000-f000-000000000011', 'f0f00000-0000-4000-a000-000000000013', '2026-11-01');
insert into shift_swaps (shift_id, from_profile, to_profile) values
  ('f0f00000-0000-4000-d000-000000000013', 'f0f00000-0000-4000-a000-000000000012', 'f0f00000-0000-4000-a000-000000000014');

-- ---------- persone e cani ----------
select throws_ok(
  $$ insert into profiles (id, full_name, email, system_role, works_shifts)
     values ('f0f00000-0000-4000-a000-000000000015', 'Operatore', 't02c.op@test.invalid', 'operator', false) $$,
  '23514', null, 'TC-212 [T-02] operator_works: un operatore lavora sempre a turni');
select throws_ok(
  $$ insert into dogs (name, ownership, owner_id) values ('Secondo', 'personal', 'f0f00000-0000-4000-a000-000000000013') $$,
  '23505', null, 'TC-212 [T-02] one_personal_dog_per_owner');
select throws_ok(
  $$ insert into dog_handlers (dog_id, profile_id, is_primary, valid_from)
     values ('f0f00000-0000-4000-b000-000000000012', 'f0f00000-0000-4000-a000-000000000013', true, '2026-02-01') $$,
  '23505', null, 'TC-212 [T-02] one_primary_handler');

-- ---------- turni ----------
select throws_ok(
  $$ insert into shift_assignments (shift_id, profile_id, is_team_leader)
     values ('f0f00000-0000-4000-d000-000000000013', 'f0f00000-0000-4000-a000-000000000014', true) $$,
  '23505', null, 'TC-212 [T-02] one_tl_per_shift');
select throws_ok(
  $$ insert into shifts (project_id, starts_at, ends_at, override_lat)
     values ('f0f00000-0000-4000-c000-000000000011', '2026-11-28 06:30+00', '2026-11-28 18:30+00', 45.0) $$,
  '23514', null, 'TC-212 [T-02] override_all_or_none');
select throws_ok(
  $$ insert into shifts (project_id, starts_at, ends_at, override_location_name, override_lat, override_lng, override_radius_m)
     values ('f0f00000-0000-4000-c000-000000000011', '2026-11-28 06:30+00', '2026-11-28 18:30+00', 'Altrove', 45.0, 9.0, 10) $$,
  '23514', null, 'TC-212 [T-02] override_radius fuori 25…2000');

-- ---------- spese ----------
select throws_ok(
  $$ insert into expenses (report_id, profile_id, project_id, category, amount_cents, spent_on, receipt_path)
     values ('f0f00000-0000-4000-f000-000000000011', 'f0f00000-0000-4000-a000-000000000013', 'f0f00000-0000-4000-c000-000000000011',
             'fuel', 1000, '2026-11-26', 'f0f00000-0000-4000-a000-000000000012/r.jpg') $$,
  '23514', null, 'TC-212 [T-02] receipt_path_owner: la ricevuta sta nella cartella della persona');
select throws_ok(
  $$ insert into expenses (report_id, profile_id, project_id, category, amount_cents, spent_on, receipt_path)
     values ('f0f00000-0000-4000-f000-000000000011', 'f0f00000-0000-4000-a000-000000000012', 'f0f00000-0000-4000-c000-000000000011',
             'fuel', 1000, '2026-11-26', 'f0f00000-0000-4000-a000-000000000012/r.jpg') $$,
  '23503', null, 'TC-212 [T-02] FK composta: la spesa appartiene alla nota della stessa persona');
select throws_ok(
  $$ insert into expenses (report_id, profile_id, project_id, category, amount_cents, spent_on, receipt_path)
     values ('f0f00000-0000-4000-f000-000000000011', 'f0f00000-0000-4000-a000-000000000013', 'f0f00000-0000-4000-c000-000000000011',
             'fuel', 0, '2026-11-26', 'f0f00000-0000-4000-a000-000000000013/r.jpg') $$,
  '23514', null, 'TC-212 [T-02] importo 0 rifiutato');
select throws_ok(
  $$ insert into expenses (report_id, profile_id, project_id, category, amount_cents, spent_on, receipt_path)
     values ('f0f00000-0000-4000-f000-000000000011', 'f0f00000-0000-4000-a000-000000000013', 'f0f00000-0000-4000-c000-000000000011',
             'fuel', 500001, '2026-11-26', 'f0f00000-0000-4000-a000-000000000013/r.jpg') $$,
  '23514', null, 'TC-212 [T-02] importo oltre 500000 centesimi rifiutato');
select lives_ok(
  $$ insert into expenses (report_id, profile_id, project_id, category, amount_cents, spent_on, receipt_path)
     values ('f0f00000-0000-4000-f000-000000000011', 'f0f00000-0000-4000-a000-000000000013', 'f0f00000-0000-4000-c000-000000000011',
             'fuel', 500000, '2026-11-26', 'f0f00000-0000-4000-a000-000000000013/r.jpg') $$,
  'TC-212 [T-02] importo 500000 accettato (limite incluso)');

-- ---------- cambi ----------
select throws_ok(
  $$ insert into shift_swaps (shift_id, from_profile, to_profile)
     values ('f0f00000-0000-4000-d000-000000000013', 'f0f00000-0000-4000-a000-000000000013', 'f0f00000-0000-4000-a000-000000000013') $$,
  '23514', null, 'TC-212 [T-02] swap_different');
select throws_ok(
  $$ insert into shift_swaps (shift_id, from_profile, to_profile)
     values ('f0f00000-0000-4000-d000-000000000013', 'f0f00000-0000-4000-a000-000000000012', 'f0f00000-0000-4000-a000-000000000013') $$,
  '23505', null, 'TC-212 [T-02] one_pending_swap');

-- ---------- timbrature e pause ----------
select throws_ok(
  $$ insert into breaks (client_op_id, time_entry_id, started_at)
     values (gen_random_uuid(), 'f0f00000-0000-4000-e000-000000000011', '2026-11-26 10:00+00') $$,
  '23505', null, 'TC-212 [T-02] one_open_break');
select throws_ok(
  $$ insert into time_entries (client_op_id, shift_id, profile_id, clock_in_at)
     values (gen_random_uuid(), 'f0f00000-0000-4000-d000-000000000014', 'f0f00000-0000-4000-a000-000000000013', '2026-11-27 06:28+00') $$,
  '23505', null, 'TC-212 [T-02] one_open_entry_per_person');
select throws_ok(
  $$ insert into time_entries (client_op_id, shift_id, profile_id, clock_in_at, clock_out_at)
     values (gen_random_uuid(), 'f0f00000-0000-4000-d000-000000000013', 'f0f00000-0000-4000-a000-000000000013',
             '2026-11-26 05:00+00', '2026-11-26 05:30+00') $$,
  '23505', null, 'TC-212 [T-02] una timbratura per persona e turno');

select * from finish();
rollback;
