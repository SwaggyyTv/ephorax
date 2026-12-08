-- T-02 schema (docs/04 SQL, enum, Valori iniziali, estensioni).
-- TC-203 tabelle e colonne · TC-204 enum · TC-205 valori iniziali · TC-214 estensioni.
-- Docs/04 elenca 28 tabelle (il catalogo dice 26: vedi sviluppo/DECISIONI.md, Test).
begin;
create extension if not exists pgtap with schema extensions;
select plan(28 + 1 + 15 + 9 + 3);

-- ---------- TC-203 [T-02] tutte le tabelle e le colonne di 04 esistono ----------
select columns_are('public', 'profiles', array['id','full_name','first_name','last_name','alias','legal_name','email','phone','system_role','works_shifts','is_k9','active','locale','created_at','updated_at'], 'TC-203 [T-02] profiles');
select columns_are('public', 'certification_types', array['code','label_it','label_en','has_expiry'], 'TC-203 [T-02] certification_types');
select columns_are('public', 'operator_certifications', array['id','profile_id','cert_code','expires_on'], 'TC-203 [T-02] operator_certifications');
select columns_are('public', 'dogs', array['id','name','ownership','owner_id','olfactory','patrol','protection','status','notes','active'], 'TC-203 [T-02] dogs');
select columns_are('public', 'dog_handlers', array['id','dog_id','profile_id','is_primary','valid_from','valid_to'], 'TC-203 [T-02] dog_handlers');
select columns_are('public', 'project_types', array['code','label_it','label_en','is_operational'], 'TC-203 [T-02] project_types');
select columns_are('public', 'project_type_requirements', array['project_type','cert_code'], 'TC-203 [T-02] project_type_requirements');
select columns_are('public', 'projects', array['id','code_name','project_type','color','location_name','lat','lng','radius_m','active'], 'TC-203 [T-02] projects');
select columns_are('public', 'shifts', array['id','project_id','starts_at','ends_at','is_open_ended','requires_k9','kind','notes',
  'override_location_name','override_lat','override_lng','override_radius_m','service_status','service_opened_at','service_closed_at',
  'service_closed_by','report_owner_id','tl_report_notes','end_reminder_sent_at','created_by','created_at','updated_at','deleted_at'], 'TC-203 [T-02] shifts');
select columns_are('public', 'shift_assignments', array['id','shift_id','profile_id','dog_id','is_team_leader'], 'TC-203 [T-02] shift_assignments');
select columns_are('public', 'time_entries', array['id','client_op_id','shift_id','profile_id','clock_in_at','clock_out_at','clock_in_lat','clock_in_lng',
  'clock_in_accuracy_m','clock_in_distance_m','mock_location','out_of_zone','oz_resolution','end_requested_at','end_request_reminded_at',
  'closed_by','created_offline','device_clock_skew_s','clock_skew_flag','corrected','created_at'], 'TC-203 [T-02] time_entries');
select columns_are('public', 'breaks', array['id','client_op_id','time_entry_id','shift_id','profile_id','started_at','ended_at'], 'TC-203 [T-02] breaks');
select columns_are('public', 'leave_requests', array['id','profile_id','start_date','end_date','note','status','decided_by','decided_at',
  'cancelled_by','cancelled_at','cancel_reason','created_at'], 'TC-203 [T-02] leave_requests');
select columns_are('public', 'shift_swaps', array['id','shift_id','from_profile','to_profile','status','block_reasons','created_at','decided_at'], 'TC-203 [T-02] shift_swaps');
select columns_are('public', 'expense_reports', array['id','profile_id','period_month','status','sent_at','decided_by','decided_at','rejection_reason',
  'last_nudged_at','archive_status','archive_path','archive_downloaded_at','archive_backed_up_at','sent_pdf_path'], 'TC-203 [T-02] expense_reports');
select columns_are('public', 'expenses', array['id','report_id','profile_id','project_id','shift_id','category','amount_cents','spent_on','vip_advance',
  'receipt_path','receipt_deleted_at','note','status','created_at'], 'TC-203 [T-02] expenses');
select columns_are('public', 'month_closures', array['month','closed_at','closed_by','reopened_at','reopened_by','reopen_reason'], 'TC-203 [T-02] month_closures');
select columns_are('public', 'chat_channels', array['id','kind','project_id','name','read_only'], 'TC-203 [T-02] chat_channels');
select columns_are('public', 'chat_members', array['channel_id','profile_id','last_read_at','last_seen_at'], 'TC-203 [T-02] chat_members');
select columns_are('public', 'chat_messages', array['id','channel_id','author_id','body','created_at'], 'TC-203 [T-02] chat_messages');
select columns_are('public', 'notifications', array['id','profile_id','kind','payload','read_at','pushed_at','created_at'], 'TC-203 [T-02] notifications');
select columns_are('public', 'push_tokens', array['id','profile_id','token','platform','web_keys','updated_at'], 'TC-203 [T-02] push_tokens');
select columns_are('public', 'sos_events', array['id','client_op_id','profile_id','shift_id','lat','lng','accuracy_m','position_at','live_at','device_at','delayed',
  'created_at','resolved_by','resolved_at','closed_reason','report','report_by','report_at'], 'TC-203 [T-02] sos_events');
select columns_are('public', 'audit_log', array['id','at','actor_id','action','entity','entity_id','before','after','reason'], 'TC-203 [T-02] audit_log');
select columns_are('public', 'client_ops', array['client_op_id','profile_id','rpc','result','created_at'], 'TC-203 [T-02] client_ops');
select columns_are('public', 'storage_usage', array['day','receipts_mb','archives_mb','db_mb'], 'TC-203 [T-02] storage_usage');
select columns_are('public', 'job_runs', array['job','run_key','ran_at'], 'TC-203 [T-02] job_runs');
select columns_are('public', 'settings', array['key','value'], 'TC-203 [T-02] settings');
select tables_are('public', array['profiles','certification_types','operator_certifications','dogs','dog_handlers','project_types',
  'project_type_requirements','projects','shifts','shift_assignments','time_entries','breaks','leave_requests','shift_swaps',
  'expense_reports','expenses','month_closures','chat_channels','chat_members','chat_messages','notifications','push_tokens',
  'sos_events','sos_alerts','sos_live_sessions','audit_log','client_ops','storage_usage','job_runs','settings'], 'TC-203 [T-02] nessuna tabella in più in public');

-- ---------- TC-204 [T-02] enum con i valori di 04 (niente planner, D-08) ----------
select enum_has_labels('public', 'system_role', array['admin','operator'], 'TC-204 [T-02] system_role senza planner');
select enum_has_labels('public', 'dog_ownership', array['personal','pool'], 'TC-204 [T-02] dog_ownership');
select enum_has_labels('public', 'dog_olfactory', array['antidroga','edd','none'], 'TC-204 [T-02] dog_olfactory');
select enum_has_labels('public', 'dog_status', array['operational','training','resting','injured'], 'TC-204 [T-02] dog_status');
select enum_has_labels('public', 'shift_kind', array['operational','training'], 'TC-204 [T-02] shift_kind');
select enum_has_labels('public', 'service_status', array['not_open','open','closed'], 'TC-204 [T-02] service_status');
select enum_has_labels('public', 'entry_closed_by', array['self','team_leader','admin'], 'TC-204 [T-02] entry_closed_by');
select enum_has_labels('public', 'oz_resolution', array['confirmed_on_site','arrival_corrected','admin_corrected'], 'TC-204 [T-02] oz_resolution');
select enum_has_labels('public', 'leave_status', array['pending','approved','rejected','cancelled'], 'TC-204 [T-02] leave_status');
select enum_has_labels('public', 'swap_status', array['pending','accepted','declined','blocked','cancelled'], 'TC-204 [T-02] swap_status');
select enum_has_labels('public', 'report_status', array['draft','sent','approved','rejected'], 'TC-204 [T-02] report_status');
select enum_has_labels('public', 'expense_status', array['draft','sent','approved','rejected'], 'TC-204 [T-02] expense_status');
select enum_has_labels('public', 'expense_category', array['fuel','meals','hotel','taxi','parking','dog','other'], 'TC-204 [T-02] expense_category');
select enum_has_labels('public', 'project_color', array['blue','purple','pink','sand','sage'], 'TC-204 [T-02] project_color');
select enum_has_labels('public', 'channel_kind', array['project','announcements','k9','custom'], 'TC-204 [T-02] channel_kind');

-- ---------- TC-205 [T-02] valori iniziali ----------
select results_eq(
  $$ select code, label_it, label_en, has_expiry from certification_types order by code $$,
  $$ values ('defensive_driving'::text,'Guida difensiva'::text,'Defensive driving'::text,true),
            ('driving_license','Patente','Driving licence',true),
            ('gun_license','Porto d''armi','Gun licence',true),
            ('k9','Certificazione K9','K9 certification',false) $$,
  'TC-205 [T-02] 4 certificazioni');
select results_eq(
  $$ select code, label_it, label_en, is_operational from project_types order by code $$,
  $$ values ('escort'::text,'Scorta'::text,'Escort'::text,true),
            ('event','Evento','Event',true),
            ('surveillance','Sorveglianza','Surveillance',true),
            ('training','Training','Training',false) $$,
  'TC-205 [T-02] 4 tipi di progetto');
select results_eq(
  $$ select project_type, cert_code from project_type_requirements order by project_type $$,
  $$ values ('escort'::text,'gun_license'::text),('event','gun_license'),('surveillance','gun_license') $$,
  'TC-205 [T-02] 3 requisiti');
select set_eq(
  $$ select key, value from settings $$,
  $$ values ('timezone'::text,'"Europe/Rome"'::jsonb),('retention_months','18'),('rest_min_minutes','660'),
            ('cert_expiry_warning_days','30'),('end_reminder_after_minutes','240'),('end_reminder_snooze_minutes','30'),
            ('punch_window_before_minutes','120'),('punch_window_after_minutes','360'),('gps_accuracy_cap_m','50'),
            ('clock_skew_threshold_seconds','300'),
            ('online_device_at_tolerance_seconds','120'),('max_offline_age_hours','24'),('sos_stale_minutes','10'),
            ('project_chat_access_days','30'),('end_request_reminder_minutes','30'),('min_android_version','"1.0.0"'),
            ('storage_limit_mb','1024'),('db_limit_mb','500'),('storage_warning_months','2'),
            ('notification_keep_days','90'),('pwa_inactivity_days','30'),('backup_alert_after_hours','36'),
            ('cert_summary_weekday','1') $$, -- D-59
  'TC-205 [T-02] tutte le chiavi di settings con i loro valori');
select results_eq(
  $$ select name, read_only, project_id is null from chat_channels where kind = 'announcements' $$,
  $$ values ('Annunci'::text, true, true) $$,
  'TC-205 [T-02] canale Annunci in sola lettura');
select results_eq(
  $$ select name, read_only, project_id is null from chat_channels where kind = 'k9' $$,
  $$ values ('Canale K9'::text, false, true) $$,
  'TC-205 [T-02] Canale K9');
select has_function('public', 'touch_updated_at', 'TC-205 [T-02] touch_updated_at esiste');
select has_trigger('public', 'projects', 't_project_channel', 'TC-205 [T-02] canale del progetto creato col progetto');
select has_index('public', 'time_entries', 'one_open_entry_per_person', 'TC-205 [T-02] indice una sola timbratura aperta');

-- ---------- TC-214 [T-02] estensioni ----------
select ok(exists(select 1 from pg_extension where extname = 'pgcrypto'), 'TC-214 [T-02] pgcrypto');
select ok(exists(select 1 from pg_extension where extname = 'pg_cron'), 'TC-214 [T-02] pg_cron');
select ok(exists(select 1 from pg_extension where extname = 'pg_net'), 'TC-214 [T-02] pg_net');

select * from finish();
rollback;
