-- Show a person's name as their first device spelled it.
create or replace function cc_team_state(p_device uuid, p_secret text, p_team uuid)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare t cc_teams; r cc_rings;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_member(p_device, p_team);
  select * into t from cc_teams where id = p_team;
  select * into r from cc_rings where team_id = p_team order by rang_at desc limit 1;
  return json_build_object(
    'team', json_build_object('id', t.id, 'name', t.name, 'code', t.code),
    'alarm', json_build_object('title', t.alarm_title, 'hour', t.alarm_hour, 'minute', t.alarm_minute,
                               'days', t.alarm_days, 'where', t.alarm_where, 'on', t.alarm_on, 'tz', t.alarm_tz),
    'occurrence', cc_last_occurrence(t),
    -- one entry per person: id is the person key, ids are their devices
    'members', (select json_agg(p order by p_joined) from (
        select json_build_object('id', k, 'ids', json_agg(device_id), 'first', (array_agg(first_name order by joined_at))[1], 'last', (array_agg(last_name order by joined_at))[1],
                                 'role', case when bool_or(role = 'coach') then 'coach' else 'player' end) p,
               min(joined_at) p_joined
        from (select m.device_id, m.role, m.joined_at, d.first_name, d.last_name, cc_person_key(d.first_name, d.last_name) k
              from cc_members m join cc_devices d on d.id = m.device_id where m.team_id = p_team) x
        group by k) q),
    'ring', case when r.id is null then null else json_build_object(
      'id', r.id, 'at', r.rang_at, 'ended', r.ended_at,
      -- earliest wake per person
      'wakes', coalesce((select json_agg(json_build_object('id', k, 'at', at) order by at) from (
          select cc_person_key(d.first_name, d.last_name) k, min(w.woke_at) at
          from cc_wakes w join cc_devices d on d.id = w.device_id where w.ring_id = r.id group by 1) z), '[]'::json)) end,
    'now', now());
end $$;
