-- T-02 trigger di integrità (docs/04, Trigger di integrità; 05 R-81; D-07).
-- TC-208 check_cert_expiry · TC-209 sync_is_k9 + R-81 · TC-210 fill_break_refs · TC-105 e TC-211 personal_dog_handler
-- · TC-213 touch_updated_at.
-- Dati propri del test (non il seed di T-04), con id ed email che non si scontrano col seed. Tutto in rollback.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- ---------- dati ----------
insert into auth.users (id, email) values
  ('f0f00000-0000-4000-a000-000000000001', 't02.mx@test.invalid'),
  ('f0f00000-0000-4000-a000-000000000002', 't02.lt@test.invalid'),
  ('f0f00000-0000-4000-a000-000000000003', 't02.mp@test.invalid'),
  ('f0f00000-0000-4000-a000-000000000004', 't02.dr@test.invalid');
insert into profiles (id, full_name, email, system_role, updated_at) values
  ('f0f00000-0000-4000-a000-000000000001', 'Massimiliano', 't02.mx@test.invalid', 'admin', '2026-01-01'),
  ('f0f00000-0000-4000-a000-000000000002', 'Luca Testa', 't02.lt@test.invalid', 'operator', '2026-01-01'),
  ('f0f00000-0000-4000-a000-000000000003', 'Marco Polo', 't02.mp@test.invalid', 'operator', '2026-01-01'),
  ('f0f00000-0000-4000-a000-000000000004', 'Davide Ricci', 't02.dr@test.invalid', 'operator', '2026-01-01');
insert into operator_certifications (profile_id, cert_code, expires_on) values
  ('f0f00000-0000-4000-a000-000000000003', 'k9', null),
  ('f0f00000-0000-4000-a000-000000000004', 'k9', null);
insert into dogs (id, name, ownership, owner_id, olfactory, patrol, protection) values
  ('f0f00000-0000-4000-b000-000000000001', 'Max', 'personal', 'f0f00000-0000-4000-a000-000000000003', 'antidroga', true, true),
  ('f0f00000-0000-4000-b000-000000000002', 'Zeus', 'pool', null, 'edd', true, false);
insert into dog_handlers (dog_id, profile_id, is_primary, valid_from) values
  ('f0f00000-0000-4000-b000-000000000001', 'f0f00000-0000-4000-a000-000000000003', true, '2026-01-01'),
  ('f0f00000-0000-4000-b000-000000000002', 'f0f00000-0000-4000-a000-000000000004', true, '2026-01-01'),
  ('f0f00000-0000-4000-b000-000000000002', 'f0f00000-0000-4000-a000-000000000003', false, '2026-01-01');
insert into projects (id, code_name, project_type, color, location_name, lat, lng, radius_m) values
  ('f0f00000-0000-4000-c000-000000000001', 'T02-VIP-A', 'escort', 'blue', 'Hotel Principe', 45.4642, 9.19, 150);
insert into shifts (id, project_id, starts_at, ends_at, requires_k9, updated_at) values
  ('f0f00000-0000-4000-d000-000000000003', 'f0f00000-0000-4000-c000-000000000001', '2026-11-26 06:30+00', '2026-11-26 18:30+00', true, '2026-01-01'),
  ('f0f00000-0000-4000-d000-000000000004', 'f0f00000-0000-4000-c000-000000000001', '2026-11-27 06:30+00', '2026-11-27 18:30+00', true, '2026-01-01');
insert into time_entries (id, client_op_id, shift_id, profile_id, clock_in_at) values
  ('f0f00000-0000-4000-e000-000000000001', gen_random_uuid(), 'f0f00000-0000-4000-d000-000000000003',
   'f0f00000-0000-4000-a000-000000000003', '2026-11-26 06:28+00');

-- ---------- TC-208 [T-02] check_cert_expiry ----------
select throws_ok(
  $$ insert into operator_certifications (profile_id, cert_code, expires_on) values ('f0f00000-0000-4000-a000-000000000002', 'gun_license', null) $$,
  null, null, 'TC-208 [T-02] porto d''armi senza data rifiutato');
select throws_ok(
  $$ insert into operator_certifications (profile_id, cert_code, expires_on) values ('f0f00000-0000-4000-a000-000000000002', 'k9', '2027-01-01') $$,
  null, null, 'TC-208 [T-02] K9 con data rifiutato');
select lives_ok(
  $$ insert into operator_certifications (profile_id, cert_code, expires_on) values ('f0f00000-0000-4000-a000-000000000002', 'gun_license', '2026-11-30') $$,
  'TC-208 [T-02] porto d''armi con data accettato');

-- ---------- TC-209 [T-02] sync_is_k9 e cane personale al pool (R-81) ----------
select is((select is_k9 from profiles where id = 'f0f00000-0000-4000-a000-000000000003'), true,
  'TC-209 [T-02] Marco con certificazione k9 ha is_k9 = true');
delete from operator_certifications where profile_id = 'f0f00000-0000-4000-a000-000000000003' and cert_code = 'k9';
select is((select is_k9 from profiles where id = 'f0f00000-0000-4000-a000-000000000003'), false,
  'TC-209 [T-02] tolta la k9, Marco is_k9 = false');
select results_eq(
  $$ select ownership::text, owner_id from dogs where id = 'f0f00000-0000-4000-b000-000000000001' $$,
  $$ values ('pool'::text, null::uuid) $$,
  'TC-209 [T-02] R-81: Max passa al pool senza proprietario');
-- TC-208 ultimo caso: K9 senza data accettato (è anche il secondo passo di TC-209)
select lives_ok(
  $$ insert into operator_certifications (profile_id, cert_code, expires_on) values ('f0f00000-0000-4000-a000-000000000002', 'k9', null) $$,
  'TC-208 [T-02] K9 senza data accettato');
select is((select is_k9 from profiles where id = 'f0f00000-0000-4000-a000-000000000002'), true,
  'TC-209 [T-02] data la k9 a Luca, is_k9 = true');

-- ---------- TC-210 [T-02] fill_break_refs ----------
insert into breaks (client_op_id, time_entry_id, started_at)
  values (gen_random_uuid(), 'f0f00000-0000-4000-e000-000000000001', '2026-11-26 09:00+00');
select results_eq(
  $$ select shift_id, profile_id from breaks where time_entry_id = 'f0f00000-0000-4000-e000-000000000001' $$,
  $$ values ('f0f00000-0000-4000-d000-000000000003'::uuid, 'f0f00000-0000-4000-a000-000000000003'::uuid) $$,
  'TC-210 [T-02] la pausa prende turno s3 e persona Marco dalla timbratura');

-- ---------- TC-105 [T-02] dog_handlers di un cane personale con un altro conduttore rifiutato (D-07) ----------
-- Max è tornato al pool in TC-209: si usa un nuovo cane personale di Davide.
insert into dogs (id, name, ownership, owner_id) values
  ('f0f00000-0000-4000-b000-000000000003', 'Bruno', 'personal', 'f0f00000-0000-4000-a000-000000000004');
select throws_ok(
  $$ insert into dog_handlers (dog_id, profile_id) values ('f0f00000-0000-4000-b000-000000000003', 'f0f00000-0000-4000-a000-000000000002') $$,
  null, null, 'TC-105 [T-02] conduttore diverso dal proprietario su cane personale rifiutato');
select lives_ok(
  $$ insert into dog_handlers (dog_id, profile_id, is_primary) values ('f0f00000-0000-4000-b000-000000000003', 'f0f00000-0000-4000-a000-000000000004', true) $$,
  'TC-105 [T-02] il proprietario è conduttore del suo cane personale');

-- ---------- TC-211 [T-02] cane che diventa personale chiude i binomi con altri ----------
-- Davide ha già Bruno personale: lo si disattiva (one_personal_dog_per_owner vale sui cani attivi).
update dogs set active = false where id = 'f0f00000-0000-4000-b000-000000000003';
update dogs set ownership = 'personal', owner_id = 'f0f00000-0000-4000-a000-000000000004'
  where id = 'f0f00000-0000-4000-b000-000000000002';
select results_eq(
  $$ select profile_id from dog_handlers where dog_id = 'f0f00000-0000-4000-b000-000000000002' and valid_to is null $$,
  $$ values ('f0f00000-0000-4000-a000-000000000004'::uuid) $$,
  'TC-211 [T-02] Zeus personale di Davide: resta aperto solo il binomio di Davide');

-- ---------- TC-213 [T-02] updated_at si aggiorna ----------
update shifts set notes = 'cambio' where id = 'f0f00000-0000-4000-d000-000000000004';
select ok((select updated_at > '2026-01-01' from shifts where id = 'f0f00000-0000-4000-d000-000000000004'),
  'TC-213 [T-02] updated_at di s4 cambiato');
update profiles set phone = '+39 000' where id = 'f0f00000-0000-4000-a000-000000000002';
select ok((select updated_at > '2026-01-01' from profiles where id = 'f0f00000-0000-4000-a000-000000000002'),
  'TC-213 [T-02] updated_at del profilo cambiato');

select * from finish();
rollback;
