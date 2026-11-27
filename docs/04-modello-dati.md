# 04 · Modello dati

Questo è lo schema completo. Va copiato **così com'è** in `supabase/migrations/0001_schema.sql`. Le policy RLS vanno in `0002_rls.sql` (regole in `03-ruoli-e-permessi.md`), le funzioni RPC in `0003_rpc.sql` (contratti in `07-api.md`).

## Diagramma

```
profiles ─┬─< operator_certifications >── certification_types
          ├─< dog_handlers >── dogs (owner_id → profiles)
          ├─< shift_assignments >── shifts >── projects >── project_types ─< project_type_requirements
          ├─< time_entries ─< breaks          (time_entries.shift_id → shifts)
          ├─< leave_requests
          ├─< shift_swaps (from/to)
          ├─< expense_reports ─< expenses     (expenses.project_id, shift_id)
          ├─< chat_members >── chat_channels ─< chat_messages
          ├─< notifications, push_tokens, sos_events
          └─< audit_log (actor_id)
month_closures, settings
```

## SQL

```sql
-- 0001_schema.sql
create extension if not exists pgcrypto;
create extension if not exists pg_cron;

-- ---------- enum ----------
create type system_role      as enum ('admin','planner','operator');
create type dog_ownership    as enum ('personal','pool');
create type dog_olfactory    as enum ('antidroga','edd','none');
create type dog_status       as enum ('operational','training','resting','injured');
create type shift_kind       as enum ('operational','training');
create type service_status   as enum ('not_open','open','closed');
create type closed_by        as enum ('self','team_leader','admin');
create type oz_resolution    as enum ('confirmed_on_site','arrival_corrected','admin_corrected');
create type leave_status     as enum ('pending','approved','rejected');
create type swap_status      as enum ('pending','accepted','declined','blocked','cancelled');
create type report_status    as enum ('draft','sent','approved','rejected');
create type expense_status   as enum ('draft','sent','approved','rejected');
create type expense_category as enum ('fuel','meals','hotel','taxi','parking','dog','other');
create type project_color    as enum ('blue','purple','pink','sand','sage');
create type channel_kind     as enum ('project','announcements','k9','custom');

-- ---------- persone ----------
create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  full_name     text not null check (length(full_name) between 2 and 80),
  phone         text,
  system_role   system_role not null default 'operator',
  works_shifts  boolean not null default true,
  is_k9         boolean not null default false,
  active        boolean not null default true,
  locale        text not null default 'it' check (locale in ('it','en')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint operator_works check (system_role <> 'operator' or works_shifts)
);

create table certification_types (
  code        text primary key,               -- 'gun_license','driving_license','defensive_driving','k9'
  label_it    text not null,
  label_en    text not null,
  has_expiry  boolean not null default true
);

create table operator_certifications (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles(id) on delete cascade,
  cert_code   text not null references certification_types(code),
  expires_on  date,                           -- null se has_expiry = false
  unique (profile_id, cert_code)
);

-- ---------- cani ----------
create table dogs (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  ownership   dog_ownership not null,
  owner_id    uuid references profiles(id),
  olfactory   dog_olfactory not null default 'none',
  patrol      boolean not null default false,
  protection  boolean not null default false,
  status      dog_status not null default 'operational',
  notes       text,
  active      boolean not null default true,
  constraint personal_has_owner check ((ownership = 'personal') = (owner_id is not null))
);
create unique index one_personal_dog_per_owner on dogs(owner_id) where ownership = 'personal' and active;

create table dog_handlers (
  id          uuid primary key default gen_random_uuid(),
  dog_id      uuid not null references dogs(id) on delete cascade,
  profile_id  uuid not null references profiles(id) on delete cascade,
  is_primary  boolean not null default false,
  valid_from  date not null default current_date,
  valid_to    date,                           -- null = senza fine
  unique (dog_id, profile_id, valid_from)
);

-- ---------- progetti ----------
create table project_types (
  code            text primary key,           -- 'escort','event','surveillance','training'
  label_it        text not null,
  label_en        text not null,
  is_operational  boolean not null default true
);

create table project_type_requirements (
  project_type  text not null references project_types(code) on delete cascade,
  cert_code     text not null references certification_types(code),
  primary key (project_type, cert_code)
);

create table projects (
  id             uuid primary key default gen_random_uuid(),
  code_name      text not null unique,        -- 'VIP-A'. Mai il nome reale
  project_type   text not null references project_types(code),
  color          project_color not null,
  location_name  text not null,               -- 'Hotel Principe'
  lat            double precision not null,
  lng            double precision not null,
  radius_m       integer not null default 150 check (radius_m between 25 and 2000),
  active         boolean not null default true
);

-- ---------- turni ----------
create table shifts (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references projects(id),
  starts_at          timestamptz not null,
  ends_at            timestamptz not null,     -- per i turni aperti: fine presunta
  is_open_ended      boolean not null default false,
  requires_k9        boolean not null default false,
  kind               shift_kind not null default 'operational',
  notes              text,
  -- eccezione al luogo del progetto (tutti e tre null oppure tutti valorizzati)
  override_location_name text,
  override_lat       double precision,
  override_lng       double precision,
  override_radius_m  integer,
  service_status     service_status not null default 'not_open',
  service_opened_at  timestamptz,
  service_closed_at  timestamptz,
  tl_report_notes    text,                     -- note e appunti del TL a fine servizio
  end_reminder_sent_at timestamptz,            -- promemoria fine presunta + 4 h già inviato
  created_by         uuid references profiles(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,              -- soft delete
  constraint ends_after_start check (ends_at > starts_at),
  constraint override_all_or_none check (
    (override_lat is null) = (override_lng is null) and (override_lat is null) = (override_radius_m is null))
);
create index shifts_time on shifts (starts_at, ends_at) where deleted_at is null;

create table shift_assignments (
  id               uuid primary key default gen_random_uuid(),
  shift_id         uuid not null references shifts(id) on delete cascade,
  profile_id       uuid not null references profiles(id),
  dog_id           uuid references dogs(id),
  is_team_leader   boolean not null default false,
  unique (shift_id, profile_id)
);
create unique index one_tl_per_shift on shift_assignments(shift_id) where is_team_leader;
create index assignments_profile on shift_assignments(profile_id);

-- ---------- timbrature ----------
create table time_entries (
  id                 uuid primary key default gen_random_uuid(),
  client_op_id       uuid not null unique,     -- idempotenza della coda offline
  shift_id           uuid not null references shifts(id),
  profile_id         uuid not null references profiles(id),
  clock_in_at        timestamptz not null,
  clock_out_at       timestamptz,
  clock_in_lat       double precision,
  clock_in_lng       double precision,
  clock_in_accuracy_m double precision,
  clock_in_distance_m integer,
  out_of_zone        boolean not null default false,
  oz_resolution      oz_resolution,
  end_requested_at   timestamptz,              -- richiesta di fine turno in attesa del TL
  closed_by          closed_by,
  created_offline    boolean not null default false,
  device_clock_skew_s integer,                 -- orologio telefono - orologio server, al momento dell'invio
  clock_skew_flag    boolean not null default false,
  corrected          boolean not null default false,
  created_at         timestamptz not null default now(),
  unique (shift_id, profile_id),
  constraint out_after_in check (clock_out_at is null or clock_out_at > clock_in_at)
);
create index entries_open on time_entries(profile_id) where clock_out_at is null;

create table breaks (
  id             uuid primary key default gen_random_uuid(),
  client_op_id   uuid not null unique,
  time_entry_id  uuid not null references time_entries(id) on delete cascade,
  started_at     timestamptz not null,
  ended_at       timestamptz,
  constraint break_end_after_start check (ended_at is null or ended_at > started_at)
);
create unique index one_open_break on breaks(time_entry_id) where ended_at is null;

-- ---------- ferie e cambi ----------
create table leave_requests (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references profiles(id),
  start_date    date not null,
  end_date      date not null,
  note          text check (length(note) <= 300),
  status        leave_status not null default 'pending',
  decided_by    uuid references profiles(id),
  decided_at    timestamptz,
  created_at    timestamptz not null default now(),
  constraint leave_range check (end_date >= start_date)
);

create table shift_swaps (
  id             uuid primary key default gen_random_uuid(),
  shift_id       uuid not null references shifts(id),
  from_profile   uuid not null references profiles(id),
  to_profile     uuid not null references profiles(id),
  status         swap_status not null default 'pending',
  block_reasons  text[] not null default '{}',
  created_at     timestamptz not null default now(),
  decided_at     timestamptz,
  constraint swap_different check (from_profile <> to_profile)
);
create unique index one_pending_swap on shift_swaps(shift_id, from_profile) where status = 'pending';

-- ---------- spese ----------
create table expense_reports (
  id                uuid primary key default gen_random_uuid(),
  profile_id        uuid not null references profiles(id),
  period_month      date not null check (extract(day from period_month) = 1),
  status            report_status not null default 'draft',
  sent_at           timestamptz,
  decided_by        uuid references profiles(id),
  decided_at        timestamptz,
  rejection_reason  text,
  last_nudged_at    timestamptz,
  unique (profile_id, period_month)
);

create table expenses (
  id            uuid primary key default gen_random_uuid(),
  report_id     uuid not null references expense_reports(id) on delete cascade,
  profile_id    uuid not null references profiles(id),
  project_id    uuid not null references projects(id),
  shift_id      uuid references shifts(id),     -- collegata in automatico se c'era un turno attivo
  category      expense_category not null,
  amount_cents  integer not null check (amount_cents > 0 and amount_cents <= 500000),
  spent_on      date not null,
  vip_advance   boolean not null default false,
  receipt_path  text not null,                  -- obbligatorio
  note          text check (length(note) <= 200),
  status        expense_status not null default 'draft',
  created_at    timestamptz not null default now()
);

-- ---------- mese ----------
create table month_closures (
  month          date primary key check (extract(day from month) = 1),
  closed_at      timestamptz not null default now(),
  closed_by      uuid not null references profiles(id),
  reopened_at    timestamptz,
  reopened_by    uuid references profiles(id),
  reopen_reason  text
);
-- un mese è chiuso se esiste la riga e reopened_at is null

-- ---------- chat ----------
create table chat_channels (
  id          uuid primary key default gen_random_uuid(),
  kind        channel_kind not null,
  project_id  uuid references projects(id),
  name        text not null,
  read_only   boolean not null default false,   -- true per Annunci: scrivono solo gli admin
  unique (project_id)
);
create table chat_members (
  channel_id  uuid not null references chat_channels(id) on delete cascade,
  profile_id  uuid not null references profiles(id) on delete cascade,
  last_read_at timestamptz,
  primary key (channel_id, profile_id)
);
create table chat_messages (
  id          uuid primary key default gen_random_uuid(),
  channel_id  uuid not null references chat_channels(id) on delete cascade,
  author_id   uuid not null references profiles(id),
  body        text not null check (length(body) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index messages_channel_time on chat_messages(channel_id, created_at desc);

-- ---------- notifiche, SOS, registro ----------
create table notifications (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles(id) on delete cascade,
  kind        text not null,                    -- codici in 11-notifiche-e-job.md
  payload     jsonb not null default '{}',      -- ids per il deep link
  read_at     timestamptz,
  pushed_at   timestamptz,
  created_at  timestamptz not null default now()
);
create index notif_inbox on notifications(profile_id, created_at desc);

create table push_tokens (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles(id) on delete cascade,
  token       text not null unique,
  platform    text not null check (platform in ('ios','android')),
  updated_at  timestamptz not null default now()
);

create table sos_events (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references profiles(id),
  shift_id     uuid references shifts(id),
  lat          double precision,
  lng          double precision,
  accuracy_m   double precision,
  created_at   timestamptz not null default now(),
  resolved_by  uuid references profiles(id),
  resolved_at  timestamptz
);

create table audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor_id    uuid references profiles(id),
  action      text not null,                    -- codici in 05-regole-di-business.md, sezione Registro
  entity      text not null,                    -- nome tabella
  entity_id   uuid,
  before      jsonb,
  after       jsonb,
  reason      text
);
create index audit_time on audit_log(at desc);

create table settings (
  key    text primary key,
  value  jsonb not null
);

-- ---------- updated_at ----------
create function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger t_profiles_touch before update on profiles for each row execute function touch_updated_at();
create trigger t_shifts_touch   before update on shifts   for each row execute function touch_updated_at();
```

## Valori iniziali (vanno in `0001_schema.sql`, dopo le tabelle)

```sql
insert into certification_types (code,label_it,label_en,has_expiry) values
 ('gun_license','Porto d''armi','Gun licence',true),
 ('driving_license','Patente','Driving licence',true),
 ('defensive_driving','Guida difensiva','Defensive driving',true),
 ('k9','Certificazione K9','K9 certification',false);

insert into project_types (code,label_it,label_en,is_operational) values
 ('escort','Scorta','Escort',true),
 ('event','Evento','Event',true),
 ('surveillance','Sorveglianza','Surveillance',true),
 ('training','Training','Training',false);

insert into project_type_requirements values
 ('escort','gun_license'),('event','gun_license'),('surveillance','gun_license');

insert into settings (key,value) values
 ('timezone','"Europe/Rome"'),
 ('retention_months','18'),
 ('rest_min_minutes','660'),                 -- 11 ore di riposo tra turni
 ('cert_expiry_warning_days','30'),
 ('end_reminder_after_minutes','240'),       -- promemoria 4 h dopo la fine presunta
 ('end_reminder_snooze_minutes','30'),
 ('punch_window_before_minutes','120'),      -- si può timbrare da 2 h prima dell'inizio
 ('punch_window_after_minutes','360'),       -- fino a 6 h dopo la fine presunta
 ('gps_accuracy_cap_m','50'),
 ('clock_skew_threshold_seconds','300'),
 ('expense_reminder_days','[1,2,3]');        -- giorni del mese successivo per il sollecito automatico

insert into chat_channels (kind,name,read_only) values
 ('announcements','Annunci',true),
 ('k9','Canale K9',false);
```

## Trigger di appartenenza alla chat

Quando si salva un'assegnazione, l'operatore entra nel canale del progetto. Il canale del progetto si crea con il progetto.

```sql
create function ensure_project_channel() returns trigger language plpgsql security definer as $$
begin
  insert into chat_channels(kind,project_id,name) values ('project',new.id,new.code_name || ' · Team')
  on conflict (project_id) do nothing;
  return new;
end $$;
create trigger t_project_channel after insert on projects for each row execute function ensure_project_channel();

create function join_project_channel() returns trigger language plpgsql security definer as $$
begin
  insert into chat_members(channel_id,profile_id)
  select c.id, new.profile_id from chat_channels c join shifts s on s.project_id = c.project_id
  where s.id = new.shift_id
  on conflict do nothing;
  return new;
end $$;
create trigger t_join_channel after insert on shift_assignments for each row execute function join_project_channel();
```

Tutti gli utenti attivi sono membri di Annunci. I profili con `is_k9 = true` e gli admin sono membri del Canale K9. Gestiscilo nella RPC di creazione utente (`admin_create_user`, vedi `07-api.md`).

## Dati di esempio (`supabase/seed.sql`)

Ricrea i dati del mockup, settimana 23–29 novembre 2026, ora "adesso" del mockup = giovedì 26, 07:26.

| Persona | Ruolo | K9 | Cane | Certificazioni (scadenza) |
|---|---|---|---|---|
| Massimiliano | admin, lavora | no | — | porto d'armi (+500 g), patente (+800 g) |
| Sara Marini | admin, lavora | no | — | porto d'armi (+300 g), guida difensiva (+120 g) |
| Giulia Bianchi | operator | no | — | porto d'armi (+22 g), patente (+700 g) |
| Luca Testa | operator | no | — | porto d'armi (+4 g), patente (+500 g) |
| Marco Polo | operator | sì | Max (personale) | porto d'armi, patente, K9 |
| Davide Ricci | operator | sì | pool | porto d'armi, patente, K9 |

Cani: Max (personale di Marco, antidroga, patrol, protezione), Zeus (pool, EDD, patrol), Ila (pool, antidroga), Bruno (pool, antidroga, patrol, protezione), Tess (pool, EDD).

Progetti: VIP-A (escort, blu, Hotel Principe, 150 m), VIP-B (escort, viola, Residenza Via Verdi, 100 m), Evento Milano (event, rosa, Fiera Rho, 300 m), Sorveglianza sede (surveillance, sabbia, Sede cliente, 200 m), Training K9 (training, salvia, Campo addestramento, 400 m).

Turni: copia la funzione `seed()` del mockup (`Ephorax Mockup.html`, cerca `function seed()`). Note dei turni, timbrature, ferie, spese e messaggi di chat sono tutti lì.

Password di test: generane una per persona, salvala in `supabase/seed.local.md` (in `.gitignore`), mai nel repository.
