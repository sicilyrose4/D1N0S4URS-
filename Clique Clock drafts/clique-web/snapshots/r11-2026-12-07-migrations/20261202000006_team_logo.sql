-- Team logos. The phone crops the image to a small square JPEG and sends it as a data URL
-- (at most ~90 KB). Stored on the team row; only the coach can set or clear it.
alter table cc_teams add column logo text check (logo is null or (logo like 'data:image/jpeg;base64,%' and length(logo) <= 120000));

create or replace function cc_set_logo(p_device uuid, p_secret text, p_team uuid, p_logo text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) <> 'coach' then raise exception 'Only the coach can change the logo.'; end if;
  update cc_teams set logo = nullif(p_logo, '') where id = p_team;
end $$;
revoke execute on function cc_set_logo(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function cc_set_logo(uuid, text, uuid, text) to anon;

create or replace function cc_team_state(p_device uuid, p_secret text, p_team uuid)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare t cc_teams; r cc_rings;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_member(p_device, p_team);
  select * into t from cc_teams where id = p_team;
  select * into r from cc_rings where team_id = p_team order by rang_at desc limit 1;
  return json_build_object(
    'team', json_build_object('id', t.id, 'name', t.name, 'code', t.code, 'logo', t.logo),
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

create or replace function cc_my_teams(p_device uuid, p_secret text)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  return coalesce((
    select json_agg(json_build_object(
      'id', t.id, 'name', t.name, 'code', t.code, 'logo', t.logo, 'role', cc_require_member(p_device, t.id),
      'alarm', json_build_object('title', t.alarm_title, 'hour', t.alarm_hour, 'minute', t.alarm_minute,
                                 'days', t.alarm_days, 'where', t.alarm_where, 'on', t.alarm_on),
      'members', (select count(distinct cc_person_key(d.first_name, d.last_name))
                  from cc_members x join cc_devices d on d.id = x.device_id where x.team_id = t.id))
      order by m.joined_at)
    from cc_members m join cc_teams t on t.id = m.team_id
    where m.device_id = p_device), '[]'::json);
end $$;

create or replace function cc_preview_team(p_device uuid, p_secret text, p_code text)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare t cc_teams;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_throttle(p_device);
  select * into t from cc_teams where code = upper(trim(p_code));
  if t.id is null then insert into cc_attempts (device_id) values (p_device); return null; end if;
  return json_build_object('id', t.id, 'name', t.name, 'code', t.code, 'logo', t.logo,
    'coach', (select d.first_name || ' ' || d.last_name from cc_members m join cc_devices d on d.id = m.device_id
              where m.team_id = t.id and m.role = 'coach' order by m.joined_at limit 1),
    'members', (select count(*) from cc_members where team_id = t.id));
end $$;
