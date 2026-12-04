-- T-10 registro delle anagrafiche (04 audit_master_data; R-90). TC-113 TC-285
begin;
\ir _tt.psql
select no_plan();

-- ---------- TC-113 [T-10] settings.retention_months → master.updated con entity_id testuale ----------
select tt.login('Massimiliano', 'aal2');
select is(tt.try($$ update settings set value = '24' where key = 'retention_months' $$), 'ok:1', 'TC-113 [T-10] admin cambia retention_months');
reset role;
select is((select entity_id from audit_log where action in ('master.updated', 'settings.updated') and entity = 'settings' order by id desc limit 1),
  'retention_months', 'TC-113 [T-10] riga nel registro con entity_id = retention_months');
select is((select count(*)::int from audit_log where action = 'master.updated' and entity_id = 'retention_months'), 1,
  'TC-113 [T-10] azione master.updated (docs/13)');

-- ---------- TC-285 [T-10] una riga master.updated per ogni anagrafica, con attore e soli campi cambiati ----------
select tt.login('Massimiliano', 'aal2');
select is(tt.try(format($$ update profiles set phone = '+39 347 000 0000' where id = %L $$, tt.uid('Luca Testa'))), 'ok:1', 'TC-285 [T-10] profilo');
select is(tt.try(format($$ update operator_certifications set expires_on = '2027-06-30' where profile_id = %L and cert_code = 'driving_license' $$, tt.uid('Luca Testa'))), 'ok:1', 'TC-285 [T-10] certificazione');
select is(tt.try($$ update dogs set notes = 'nota' where name = 'Zeus' $$), 'ok:1', 'TC-285 [T-10] cane');
select is(tt.try($$ update dog_handlers set is_primary = not is_primary where dog_id = (select id from dogs where name = 'Zeus') and valid_to is null and profile_id = (select id from profiles where legal_name = 'Davide Ricci') $$), 'ok:1', 'TC-285 [T-10] binomio');
select is(tt.try($$ update projects set radius_m = 160 where code_name = 'VIP-A' $$), 'ok:1', 'TC-285 [T-10] progetto');
select is(tt.try($$ update project_types set label_it = 'Scorta' where code = 'escort' $$), 'ok:1', 'TC-285 [T-10] tipo di progetto');
select is(tt.try($$ update certification_types set label_it = 'Patente B' where code = 'driving_license' $$), 'ok:1', 'TC-285 [T-10] certificazione di catalogo');
select is(tt.try($$ insert into project_type_requirements (project_type, cert_code) values ('training', 'k9') $$), 'ok:1', 'TC-285 [T-10] requisito');
reset role;
select ok((select count(distinct entity)::int from audit_log where action = 'master.updated') >= 8, 'TC-285 [T-10] master.updated per tutte le 8 anagrafiche');
select is((select count(*)::int from audit_log where action = 'master.updated' and actor_id is distinct from tt.uid('Massimiliano')), 0, 'TC-285 [T-10] attore = admin');
select is((select array(select jsonb_object_keys(after)) from audit_log where action = 'master.updated' and entity = 'profiles' order by id desc limit 1),
  array['phone'], 'TC-285 [T-10] after con i soli campi cambiati');

select * from finish();
rollback;
