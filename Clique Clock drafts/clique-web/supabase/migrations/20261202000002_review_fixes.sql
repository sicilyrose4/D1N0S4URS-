-- Fixes from code review (2026-12-02).
-- 1. The server decides when the scheduled alarm went off, in the team's time zone,
--    so every phone agrees and a wake can't attach to an old test ring.
-- 2. Only coaches can "ring now"; "I'm up" only works while an alarm is actually ringing.
-- 3. Validate alarm days, keep a coach when the coach leaves, throttle code guessing.

alter table cc_teams add column alarm_tz text not null default 'America/Chicago';
alter table cc_teams add constraint cc_days_valid
  check (alarm_days <@ array[0,1,2,3,4,5,6] and cardinality(alarm_days) <= 7 and array_position(alarm_days, null) is null);

create table cc_attempts (
  device_id uuid not null,
  at timestamptz not null default now()
);
create index on cc_attempts (device_id, at);
alter table cc_attempts enable row level security;
revoke all on cc_attempts from anon, authenticated;

-- Most recent scheduled ring at or before now (null if the alarm is off).
create or replace function cc_last_occurrence(t cc_teams) returns timestamptz
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare local_now timestamp; d int; cand timestamp;
begin
  if not t.alarm_on or cardinality(t.alarm_days) = 0 then return null; end if;
  local_now := now() at time zone t.alarm_tz;
  for d in 0..7 loop
    cand := date_trunc('day', local_now) - make_interval(days => d) + make_interval(hours => t.alarm_hour, mins => t.alarm_minute);
    if cand <= local_now and extract(dow from cand)::int = any (t.alarm_days) then
      return cand at time zone t.alarm_tz;
    end if;
  end loop;
  return null;
end $$;

-- Wrong code guesses: at most 15 per device per hour.
create or replace function cc_throttle(p_device uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select count(*) from cc_attempts where device_id = p_device and at > now() - interval '1 hour') >= 15 then
    raise exception 'Too many tries. Wait a bit and try again.';
  end if;
end $$;

create or replace function cc_preview_team(p_device uuid, p_secret text, p_code text)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare t cc_teams;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_throttle(p_device);
  select * into t from cc_teams where code = upper(trim(p_code));
  if t.id is null then insert into cc_attempts (device_id) values (p_device); return null; end if;
  return json_build_object('id', t.id, 'name', t.name, 'code', t.code,
    'coach', (select d.first_name || ' ' || d.last_name from cc_members m join cc_devices d on d.id = m.device_id
              where m.team_id = t.id and m.role = 'coach' order by m.joined_at limit 1),
    'members', (select count(*) from cc_members where team_id = t.id));
end $$;

create or replace function cc_join_team(p_device uuid, p_secret text, p_code text)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare t cc_teams;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_throttle(p_device);
  select * into t from cc_teams where code = upper(trim(p_code)) for update;
  if t.id is null then insert into cc_attempts (device_id) values (p_device); raise exception 'No team with that code.'; end if;
  if not exists (select 1 from cc_members where team_id = t.id and device_id = p_device)
     and (select count(*) from cc_members where team_id = t.id) >= 100 then
    raise exception 'This team is full.';
  end if;
  insert into cc_members (team_id, device_id, role) values (t.id, p_device, 'player') on conflict do nothing;
  return json_build_object('id', t.id, 'code', t.code);
end $$;

create or replace function cc_leave_team(p_device uuid, p_secret text, p_team uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  delete from cc_members where team_id = p_team and device_id = p_device;
  -- last person out deletes the team; if the last coach left, the longest member becomes coach
  delete from cc_teams where id = p_team and not exists (select 1 from cc_members where team_id = p_team);
  if not exists (select 1 from cc_members where team_id = p_team and role = 'coach') then
    update cc_members set role = 'coach'
    where (team_id, device_id) = (select team_id, device_id from cc_members where team_id = p_team order by joined_at limit 1);
  end if;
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
    'members', (select json_agg(json_build_object('id', d.id, 'first', d.first_name, 'last', d.last_name, 'role', m.role)
                                order by m.joined_at)
                from cc_members m join cc_devices d on d.id = m.device_id where m.team_id = p_team),
    'ring', case when r.id is null then null else json_build_object(
      'id', r.id, 'at', r.rang_at,
      'wakes', coalesce((select json_agg(json_build_object('id', w.device_id, 'at', w.woke_at) order by w.woke_at)
                         from cc_wakes w where w.ring_id = r.id), '[]'::json)) end,
    'now', now());
end $$;

drop function cc_set_alarm(uuid, text, uuid, text, int, int, int[], text, boolean);
create function cc_set_alarm(p_device uuid, p_secret text, p_team uuid, p_title text, p_hour int, p_minute int,
                             p_days int[], p_where text, p_on boolean, p_tz text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) <> 'coach' then raise exception 'Only the coach can change the alarm.'; end if;
  if p_tz is not null and not exists (select 1 from pg_timezone_names where name = p_tz) then raise exception 'bad time zone'; end if;
  update cc_teams set alarm_title = trim(p_title), alarm_hour = p_hour, alarm_minute = p_minute,
    alarm_days = p_days, alarm_where = trim(coalesce(p_where, '')), alarm_on = p_on,
    alarm_tz = coalesce(p_tz, alarm_tz) where id = p_team;
end $$;

create or replace function cc_ring_now(p_device uuid, p_secret text, p_team uuid)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare rid bigint;
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) <> 'coach' then raise exception 'Only the coach can ring the team.'; end if;
  if exists (select 1 from cc_rings where team_id = p_team and rang_at > now() - interval '1 minute') then
    raise exception 'already ringing';
  end if;
  insert into cc_rings (team_id, started_by) values (p_team, p_device) returning id into rid;
  return rid;
end $$;

-- "I'm up": joins the ring that is going off right now: a coach's test ring from the last
-- 30 minutes, or the scheduled alarm if it went off in the last 30 minutes.
create or replace function cc_im_up(p_device uuid, p_secret text, p_team uuid)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare t cc_teams; occ timestamptz; rid bigint; rank int;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_member(p_device, p_team);
  select * into t from cc_teams where id = p_team for update;
  occ := cc_last_occurrence(t);
  select id into rid from cc_rings
    where team_id = p_team and rang_at > now() - interval '30 minutes'
      and (occ is null or rang_at >= occ - interval '90 seconds')
    order by rang_at desc limit 1;
  if rid is null then
    if occ is null or occ < now() - interval '30 minutes' then raise exception 'No alarm is ringing.'; end if;
    insert into cc_rings (team_id, rang_at) values (p_team, occ) returning id into rid;
  end if;
  insert into cc_wakes (ring_id, device_id) values (rid, p_device) on conflict do nothing;
  select count(*) into rank from cc_wakes where ring_id = rid
    and woke_at <= (select woke_at from cc_wakes where ring_id = rid and device_id = p_device);
  return json_build_object('ring', rid, 'rank', rank);
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  cc_register(uuid, text, text, text), cc_set_push_token(uuid, text, text),
  cc_create_team(uuid, text, text), cc_preview_team(uuid, text, text), cc_join_team(uuid, text, text),
  cc_leave_team(uuid, text, uuid), cc_my_teams(uuid, text), cc_team_state(uuid, text, uuid),
  cc_set_alarm(uuid, text, uuid, text, int, int, int[], text, boolean, text),
  cc_ring_now(uuid, text, uuid), cc_im_up(uuid, text, uuid)
to anon;
