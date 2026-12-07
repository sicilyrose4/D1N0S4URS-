-- Push: the "push" edge function (service role) asks who to notify. Phones can't call this.
-- Ring: everyone on the team the alarm rings for (not muted), except the caller.
-- Alarm changed: everyone except the caller. Only owner/editor may trigger either.
create or replace function cc_push_targets(p_device uuid, p_secret text, p_team uuid, p_alarm uuid, p_kind text)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare a cc_alarms; who text;
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) not in ('owner', 'editor') then raise exception 'Only the owner or an editor can notify the team.'; end if;
  select * into a from cc_alarms where id = p_alarm and team_id = p_team;
  if a.id is null then raise exception 'no such alarm'; end if;
  select trim(first_name || ' ' || last_name) into who from cc_devices where id = p_device;
  return json_build_object('title', a.title, 'hour', a.hour, 'minute', a.minute, 'who', who,
    'team', (select name from cc_teams where id = p_team),
    'tokens', coalesce((select json_agg(distinct d.push_token) from cc_members m join cc_devices d on d.id = m.device_id
      where m.team_id = p_team and d.push_token is not null and d.id <> p_device
        and (p_kind <> 'ring' or not (d.id = any (a.muted)))), '[]'::json));
end $$;
revoke execute on function cc_push_targets(uuid, text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function cc_push_targets(uuid, text, uuid, uuid, text) to service_role;
