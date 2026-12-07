-- r10 (Dec 7): delete one day of a repeating alarm from the schedule list, the other days stay.
-- A removed day is also paused, so every ring rule (next, last, push) already skips it;
-- "removed" only tells the app to hide that day instead of showing it as paused.
begin;

alter table cc_alarms add column if not exists removed date[] not null default '{}' check (cardinality(removed) <= 200);

-- Remove (or bring back) one day's occurrence. Old days (over a week ago) are pruned, like pauses.
create or replace function cc_remove_day(p_device uuid, p_secret text, p_team uuid, p_alarm uuid, p_day date, p_removed boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_editor(p_device, p_team);
  if p_day is null then raise exception 'bad date'; end if;
  update cc_alarms set
    removed = case when p_removed then array(select distinct x from unnest(removed || p_day) x where x >= current_date - 7 order by 1)
                   else array_remove(removed, p_day) end,
    paused = case when p_removed then array(select distinct x from unnest(paused || p_day) x where x >= current_date - 7 order by 1)
                  else array_remove(paused, p_day) end,
    updated_by = p_device, updated_at = now()
  where id = p_alarm and team_id = p_team;
  if not found then raise exception 'That alarm was deleted.'; end if;
end $$;

-- Same as teams_v2, plus 'removed' on each alarm.
create or replace function cc_team_state(p_device uuid, p_secret text, p_team uuid)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare t cc_teams;
begin
  perform cc_auth(p_device, p_secret);
  select * into t from cc_teams where id = p_team;
  return json_build_object(
    'team', json_build_object('id', t.id, 'name', t.name, 'code', t.code, 'logo', t.logo),
    'me', json_build_object('key', cc_device_key(p_device), 'role', cc_require_member(p_device, p_team)),
    -- one entry per person: id is the person key, ids are their devices, name from their first device
    'members', (select json_agg(p order by p_joined) from (
        select json_build_object('id', k, 'ids', json_agg(device_id),
                                 'first', (array_agg(first_name order by joined_at))[1],
                                 'last', (array_agg(last_name order by joined_at))[1],
                                 'role', cc_best_role(array_agg(role))) p,
               min(joined_at) p_joined
        from (select m.device_id, m.role, m.joined_at, d.first_name, d.last_name, cc_person_key(d.first_name, d.last_name) k
              from cc_members m join cc_devices d on d.id = m.device_id where m.team_id = p_team) x
        group by k) q),
    'alarms', coalesce((select json_agg(json_build_object(
        'id', a.id, 'title', a.title, 'hour', a.hour, 'minute', a.minute, 'days', a.days, 'dates', a.dates,
        'paused', a.paused, 'removed', a.removed, 'location', a.location, 'rings', a.rings, 'muted', a.muted, 'sound', a.sound, 'tz', a.tz,
        'set_by', (select nullif(trim(d.first_name || ' ' || d.last_name), '') from cc_devices d
                   where d.id = coalesce(a.updated_by, a.created_by)),
        'updated_at', a.updated_at, 'last', cc_alarm_last(a), 'next', cc_alarm_next(a),
        'ring', (select json_build_object('id', r.id, 'at', r.rang_at, 'ended', r.ended_at, 'wakes', cc_ring_wakes(r.id))
                 from cc_rings r where r.alarm_id = a.id order by r.rang_at desc limit 1))
        order by a.hour, a.minute, a.created_at)
      from cc_alarms a where a.team_id = p_team), '[]'::json),
    'now', now());
end $$;

revoke execute on function cc_remove_day(uuid, text, uuid, uuid, date, boolean) from public, authenticated;
grant execute on function cc_remove_day(uuid, text, uuid, uuid, date, boolean) to anon;

notify pgrst, 'reload schema';

commit;
