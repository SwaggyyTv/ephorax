-- T-12 un progetto nuovo crea il suo canale (04 Canali chat). TC-293
begin;
\ir _tt.psql
select no_plan();

select tt.login('Massimiliano', 'aal2');
select is(tt.try($$ insert into projects (code_name, project_type, color, location_name, lat, lng, radius_m)
  values ('VIP-C', 'escort', 'sage', 'Villa', 45.47, 9.2, 150) $$), 'ok:1', 'TC-293 [T-12] admin crea VIP-C');
reset role;
select is((select name from chat_channels where project_id = (select id from projects where code_name = 'VIP-C')), 'VIP-C · Team', 'TC-293 [T-12] canale "VIP-C · Team"');
select is((select kind::text from chat_channels where project_id = (select id from projects where code_name = 'VIP-C')), 'project', 'TC-293 [T-12] kind = project');

select tt.login('Luca Testa');
select isnt(tt.try($$ insert into projects (code_name, project_type, color, location_name, lat, lng) values ('VIP-D', 'escort', 'sage', 'X', 45, 9) $$), 'ok:1',
  'TC-293 [T-12] un operatore non crea progetti');
reset role;

select * from finish();
rollback;
