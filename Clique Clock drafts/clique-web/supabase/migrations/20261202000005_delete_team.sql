-- Coaches can delete their team. Members, rings and wake-ups go with it (cascade).
create or replace function cc_delete_team(p_device uuid, p_secret text, p_team uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) <> 'coach' then raise exception 'Only the coach can delete the team.'; end if;
  delete from cc_teams where id = p_team;
end $$;
revoke execute on function cc_delete_team(uuid, text, uuid) from public, anon, authenticated;
grant execute on function cc_delete_team(uuid, text, uuid) to anon;
