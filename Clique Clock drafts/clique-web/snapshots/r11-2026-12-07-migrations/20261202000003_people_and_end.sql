-- 1. One person, several devices: members of a team with the same name (ignoring case and
--    spaces) are treated as one person. They show once, share the coach role, and waking on
--    any of their devices counts for all of them.
-- 2. Coaches can end a ring early ("End alarm").

alter table cc_rings add column ended_at timestamptz;

create or replace function cc_person_key(first text, last text) returns text
language sql immutable as $$ select lower(regexp_replace(trim(first) || ' ' || trim(last), '\s+', ' ', 'g')) $$;

-- Role check that counts the whole person: if any of your devices is the coach, you're the coach.
create or replace function cc_require_member(p_device uuid, p_team uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare r text; k text;
begin
  select role into r from cc_members where team_id = p_team and device_id = p_device;
  if r is null then raise exception 'not on this team' using errcode = '42501'; end if;
  select cc_person_key(first_name, last_name) into k from cc_devices where id = p_device;
  if exists (select 1 from cc_members m join cc_devices d on d.id = m.device_id
             where m.team_id = p_team and m.role = 'coach' and cc_person_key(d.first_name, d.last_name) = k) then
    return 'coach';
  end if;
  return r;
end $$;

create or replace function cc_my_teams(p_device uuid, p_secret text)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  return coalesce((
    select json_agg(json_build_object(
      'id', t.id, 'name', t.name, 'code', t.code, 'role', cc_require_member(p_device, t.id),
      'alarm', json_build_object('title', t.alarm_title, 'hour', t.alarm_hour, 'minute', t.alarm_minute,
                                 'days', t.alarm_days, 'where', t.alarm_where, 'on', t.alarm_on),
      'members', (select count(distinct cc_person_key(d.first_name, d.last_name))
                  from cc_members x join cc_devices d on d.id = x.device_id where x.team_id = t.id))
      order by m.joined_at)
    from cc_members m join cc_teams t on t.id = m.team_id
    where m.device_id = p_device), '[]'::json);
end $$;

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
        select json_build_object('id', k, 'ids', json_agg(device_id), 'first', min(first_name), 'last', min(last_name),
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

-- "I'm up" also refuses rings the coach ended; rank counts people, not devices.
create or replace function cc_im_up(p_device uuid, p_secret text, p_team uuid)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare t cc_teams; occ timestamptz; rid bigint; rank int; mine timestamptz;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_member(p_device, p_team);
  select * into t from cc_teams where id = p_team for update;
  occ := cc_last_occurrence(t);
  select id into rid from cc_rings
    where team_id = p_team and rang_at > now() - interval '30 minutes' and ended_at is null
      and (occ is null or rang_at >= occ - interval '90 seconds')
    order by rang_at desc limit 1;
  if rid is null then
    if occ is null or occ < now() - interval '30 minutes'
       or exists (select 1 from cc_rings where team_id = p_team and rang_at >= occ - interval '90 seconds' and ended_at is not null) then
      raise exception 'No alarm is ringing.';
    end if;
    insert into cc_rings (team_id, rang_at) values (p_team, occ) returning id into rid;
  end if;
  insert into cc_wakes (ring_id, device_id) values (rid, p_device) on conflict do nothing;
  select min(w.woke_at) into mine from cc_wakes w join cc_devices d on d.id = w.device_id
    where w.ring_id = rid and cc_person_key(d.first_name, d.last_name) =
      (select cc_person_key(first_name, last_name) from cc_devices where id = p_device);
  select count(*) into rank from (
    select min(w.woke_at) at from cc_wakes w join cc_devices d on d.id = w.device_id
    where w.ring_id = rid group by cc_person_key(d.first_name, d.last_name)) z where z.at <= mine;
  return json_build_object('ring', rid, 'rank', rank);
end $$;

create or replace function cc_end_ring(p_device uuid, p_secret text, p_team uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare t cc_teams; occ timestamptz; n int;
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) <> 'coach' then raise exception 'Only the coach can end the alarm.'; end if;
  update cc_rings set ended_at = now()
    where team_id = p_team and rang_at > now() - interval '30 minutes' and ended_at is null;
  get diagnostics n = row_count;
  if n = 0 then -- the scheduled alarm is going off but nobody has a ring row yet
    select * into t from cc_teams where id = p_team;
    occ := cc_last_occurrence(t);
    if occ is not null and occ > now() - interval '30 minutes' then
      insert into cc_rings (team_id, rang_at, ended_at) values (p_team, occ, now());
    end if;
  end if;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  cc_register(uuid, text, text, text), cc_set_push_token(uuid, text, text),
  cc_create_team(uuid, text, text), cc_preview_team(uuid, text, text), cc_join_team(uuid, text, text),
  cc_leave_team(uuid, text, uuid), cc_my_teams(uuid, text), cc_team_state(uuid, text, uuid),
  cc_set_alarm(uuid, text, uuid, text, int, int, int[], text, boolean, text),
  cc_ring_now(uuid, text, uuid), cc_im_up(uuid, text, uuid), cc_end_ring(uuid, text, uuid)
to anon;
