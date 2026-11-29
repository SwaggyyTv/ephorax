-- T-11 Cani e binomi (05 R-80, R-81; 07 set_dog_status; 09 A-07).
-- R-81 sta già nello schema: indice one_personal_dog_per_owner (un cane personale attivo per proprietario),
-- personal_dog_handler_check, personal_dog_close_others, sync_is_k9 (chi perde il K9 lascia il cane al pool).

-- ---------- set_dog_status (07; R-80; TC-291) ----------
-- Solo admin. Cambia lo stato e ritorna i turni futuri (non cancellati) con quel cane: il pannello mostra
-- "Attenzione: {n} turni con un cane non disponibile" e check_conflicts (T-13) dà loro l'avviso dog_unavailable.
-- Registro dog.status con prima e dopo. Orario da app_now().
create function set_dog_status(p_dog_id uuid, p_status dog_status) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_old dog_status;
  v_ids jsonb;
begin
  perform assert_admin();
  select status into v_old from dogs where id = p_dog_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if v_old is distinct from p_status then
    update dogs set status = p_status where id = p_dog_id;
    insert into audit_log (at, actor_id, action, entity, entity_id, before, after)
      values (app_now(), auth.uid(), 'dog.status', 'dogs', p_dog_id::text,
              jsonb_build_object('status', v_old), jsonb_build_object('status', p_status));
  end if;
  select coalesce(jsonb_agg(distinct s.id), '[]')
    into v_ids
    from shift_assignments a
    join shifts s on s.id = a.shift_id
    where a.dog_id = p_dog_id and s.deleted_at is null and s.starts_at > app_now();
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('affected_shift_ids', v_ids));
end $$;
revoke execute on function set_dog_status(uuid, dog_status) from public, anon;
grant execute on function set_dog_status(uuid, dog_status) to authenticated;
