-- Teams v2: owner/editor/member roles, many alarms per team, custom sounds, name filter.
-- Keeps existing data: coaches/players become owner/editor/member, and each team's single
-- alarm (cc_teams.alarm_* columns, now unused) moves into cc_alarms.
-- Security model unchanged: tables have RLS on and no policies; phones only call the cc_*
-- SECURITY DEFINER functions, which check the device secret first. Re-runnable.

begin;

-- ---------- roles ----------
alter table cc_members drop constraint if exists cc_members_role_check;
-- per team: earliest-joined coach -> owner, other coaches -> editor, players -> member
update cc_members m set role = case
    when (m.team_id, m.device_id) in (select distinct on (team_id) team_id, device_id from cc_members
                                      order by team_id, (role = 'coach') desc, joined_at) then 'owner'
    when m.role = 'coach' then 'editor' else 'member' end
  where m.role in ('coach', 'player');
alter table cc_members add constraint cc_members_role_check check (role in ('owner', 'editor', 'member'));

-- ---------- alarms ----------
create table if not exists cc_alarms (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references cc_teams(id) on delete cascade,
  title text not null check (length(title) between 1 and 40),
  hour int not null check (hour between 0 and 23),
  minute int not null check (minute between 0 and 59),
  days int[] not null default '{}' check (days <@ array[0,1,2,3,4,5,6] and array_position(days, null) is null),
  dates date[] not null default '{}' check (cardinality(dates) <= 60 and array_position(dates, null) is null),
  paused date[] not null default '{}' check (cardinality(paused) <= 200),
  location text not null default '' check (length(location) <= 40),
  rings boolean not null default true,
  muted uuid[] not null default '{}',
  sound text not null default 'default:bell' check (length(sound) <= 80),
  tz text not null default 'America/Chicago',
  created_by uuid references cc_devices(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_by uuid references cc_devices(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (cardinality(days) > 0 or cardinality(dates) > 0)
);
create index if not exists cc_alarms_team_idx on cc_alarms (team_id);

-- move each team's old alarm over, first run only (teams whose old alarm had no days had no schedule; skipped)
insert into cc_alarms (team_id, title, hour, minute, days, location, rings, tz, created_by, created_at, updated_by, updated_at)
select t.id, t.alarm_title, t.alarm_hour, t.alarm_minute, t.alarm_days, t.alarm_where, t.alarm_on, t.alarm_tz,
       t.created_by, t.created_at, t.created_by, now()
from cc_teams t
where cardinality(t.alarm_days) > 0 and not exists (select 1 from cc_alarms);

alter table cc_rings add column if not exists alarm_id uuid references cc_alarms(id) on delete cascade;
create index if not exists cc_rings_alarm_idx on cc_rings (alarm_id, rang_at desc);
update cc_rings r set alarm_id = (select a.id from cc_alarms a where a.team_id = r.team_id)
  where r.alarm_id is null and (select count(*) from cc_alarms a where a.team_id = r.team_id) = 1;

-- ---------- sounds ----------
create table if not exists cc_sounds (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references cc_teams(id) on delete cascade,
  name text not null check (length(name) between 1 and 40),
  data text not null check (data like 'data:audio/%;base64,%' and length(data) <= 1600000),
  created_by uuid references cc_devices(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists cc_sounds_team_idx on cc_sounds (team_id);

-- ---------- name filter ----------
-- worst = slurs; also blocked when hidden inside a longer word ("xxSLURxx").
-- Left out on purpose because they are real names: dick, fanny, willy, gay, butt, kike (Spanish nickname), coon, hoe.
create table if not exists cc_bad_words (word text primary key, worst boolean not null default false);
insert into cc_bad_words (word, worst) values
  ('nigger',true),('niggers',true),('nigga',true),('niggas',true),('faggot',true),('faggots',true),('wetback',true),
  ('jigaboo',true),('porchmonkey',true),('raghead',true),('towelhead',true),('fuck',true),
  ('fag',false),('fags',false),('dyke',false),('tranny',false),('chink',false),('gook',false),('spic',false),
  ('beaner',false),('paki',false),('wop',false),('honky',false),('retard',false),('retarded',false),('tard',false),
  ('spastic',false),('nazi',false),('hitler',false),('kkk',false),('fucker',false),('fucking',false),('fucked',false),
  ('fucks',false),('fuckface',false),('motherfucker',false),('mf',false),('wtf',false),('stfu',false),('shit',false),
  ('shits',false),('shitty',false),('shithead',false),('bullshit',false),('ass',false),('asses',false),('asshole',false),
  ('arse',false),('arsehole',false),('jackass',false),('dumbass',false),('badass',false),('bitch',false),('bitches',false),
  ('bitchy',false),('bastard',false),('cunt',false),('cunts',false),('dickhead',false),('cock',false),('cocks',false),
  ('cocksucker',false),('pussy',false),('pussies',false),('piss',false),('prick',false),('twat',false),('wanker',false),
  ('wank',false),('slut',false),('sluts',false),('whore',false),('whores',false),('skank',false),('tits',false),
  ('titties',false),('boobs',false),('penis',false),('vagina',false),('dildo',false),('cum',false),('jizz',false),
  ('porn',false),('porno',false),('sex',false),('sexy',false),('nude',false),('nudes',false),('anal',false),('anus',false),
  ('rape',false),('rapist',false),('molest',false),('pedo',false),('pedophile',false),('douche',false),('douchebag',false),
  ('bollocks',false),('bugger',false),('blowjob',false),('handjob',false),('boner',false),('horny',false),('milf',false),
  ('thot',false),('kys',false),('goddamn',false),('negroid',false),('heil',false)
on conflict (word) do nothing;

alter table cc_alarms enable row level security;
alter table cc_sounds enable row level security;
alter table cc_bad_words enable row level security;
revoke all on cc_alarms, cc_sounds, cc_bad_words from anon, authenticated;

-- ---------- old phone functions whose signatures change ----------
drop function if exists cc_set_alarm(uuid, text, uuid, text, int, int, int[], text, boolean, text);
drop function if exists cc_ring_now(uuid, text, uuid);
drop function if exists cc_im_up(uuid, text, uuid);
drop function if exists cc_end_ring(uuid, text, uuid);
drop function if exists cc_last_occurrence(cc_teams);

-- ---------- helpers (not callable by phones) ----------
create or replace function cc_auth(p_device uuid, p_secret text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from cc_devices where id = p_device and secret_hash = encode(extensions.digest(p_secret, 'sha256'), 'hex')) then
    raise exception 'not signed in' using errcode = '28000';
  end if;
end $$;

create or replace function cc_new_code() returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0/O/1/I
  c text;
begin
  loop
    select string_agg(substr(alphabet, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % 32), 1), '') into c
    from generate_series(1, 6);
    exit when not exists (select 1 from cc_teams where code = c);
  end loop;
  return c;
end $$;

create or replace function cc_person_key(first text, last text) returns text
language sql immutable set search_path = public, pg_temp as $$ select lower(regexp_replace(trim(first) || ' ' || trim(last), '\s+', ' ', 'g')) $$;

create or replace function cc_device_key(p_device uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select cc_person_key(first_name, last_name) from cc_devices where id = p_device $$;

-- device ids of one person on one team
create or replace function cc_person_devices(p_team uuid, p_key text) returns uuid[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(m.device_id), '{}') from cc_members m join cc_devices d on d.id = m.device_id
  where m.team_id = p_team and cc_person_key(d.first_name, d.last_name) = p_key $$;

create or replace function cc_best_role(roles text[]) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case when 'owner' = any(roles) then 'owner' when 'editor' = any(roles) then 'editor' else 'member' end $$;

-- The caller's person's best role on the team (raises if the device isn't on it).
create or replace function cc_require_member(p_device uuid, p_team uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from cc_members where team_id = p_team and device_id = p_device) then
    raise exception 'not on this team' using errcode = '42501';
  end if;
  return (select cc_best_role(array_agg(role)) from cc_members
          where team_id = p_team and device_id = any(cc_person_devices(p_team, cc_device_key(p_device))));
end $$;

create or replace function cc_require_editor(p_device uuid, p_team uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if cc_require_member(p_device, p_team) not in ('owner', 'editor') then
    raise exception 'Only the owner or an editor can do that.';
  end if;
end $$;

create or replace function cc_name_ok(p text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select not exists (select 1 from cc_bad_words b
    where b.word = any(regexp_split_to_array(trim(regexp_replace(lower(p), '[^[:alpha:]]+', ' ', 'g')), ' '))
       or (b.worst and position(b.word in regexp_replace(lower(p), '[^[:alpha:]]+', '', 'g')) > 0)) $$;

-- Latest scheduled time <= now (null for info-only alarms). Skips paused dates.
create or replace function cc_alarm_last(a cc_alarms) returns timestamptz
language plpgsql stable set search_path = public, pg_temp as $$
declare local_now timestamp; d int; cand timestamp; best timestamp; t interval;
begin
  if not a.rings then return null; end if;
  local_now := now() at time zone a.tz;
  t := make_interval(hours => a.hour, mins => a.minute);
  for d in 0..7 loop
    cand := date_trunc('day', local_now) - make_interval(days => d) + t;
    if cand <= local_now and extract(dow from cand)::int = any(a.days) and not (cand::date = any(a.paused)) then
      best := cand; exit;
    end if;
  end loop;
  select greatest(best, max(x + t)) into best from unnest(a.dates) x
    where x + t <= local_now and not (x = any(a.paused));
  return best at time zone a.tz;
end $$;

-- Next scheduled time > now (also for info-only alarms, for the schedule). Skips paused dates.
create or replace function cc_alarm_next(a cc_alarms) returns timestamptz
language plpgsql stable set search_path = public, pg_temp as $$
declare local_now timestamp; d int; cand timestamp; best timestamp; t interval;
begin
  local_now := now() at time zone a.tz;
  t := make_interval(hours => a.hour, mins => a.minute);
  for d in 0..8 loop
    cand := date_trunc('day', local_now) + make_interval(days => d) + t;
    if cand > local_now and extract(dow from cand)::int = any(a.days) and not (cand::date = any(a.paused)) then
      best := cand; exit;
    end if;
  end loop;
  select least(best, min(x + t)) into best from unnest(a.dates) x
    where x + t > local_now and x + t <= local_now + interval '400 days' and not (x = any(a.paused));
  return best at time zone a.tz;
end $$;

-- earliest wake per person on one ring
create or replace function cc_ring_wakes(p_ring bigint) returns json
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(json_agg(json_build_object('id', k, 'first', f, 'last', l, 'at', at) order by at), '[]'::json) from (
    select distinct on (k) cc_person_key(d.first_name, d.last_name) k, d.first_name f, d.last_name l, w.woke_at at
    from cc_wakes w join cc_devices d on d.id = w.device_id where w.ring_id = p_ring order by k, w.woke_at) z $$;

-- ---------- phone-callable functions ----------

create or replace function cc_register(p_device uuid, p_secret text, p_first text, p_last text default '')
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare f text := trim(coalesce(p_first, '')); l text := trim(coalesce(p_last, ''));
begin
  if length(p_secret) < 20 then raise exception 'bad secret'; end if;
  if length(f) not between 1 and 30 or f !~ '^[[:alpha:] .''’-]+$' or f !~ '[[:alpha:]]'
     or length(l) > 30 or l !~ '^[[:alpha:] .''’-]*$' then
    raise exception 'Use letters only (up to 30).';
  end if;
  if not cc_name_ok(f) or not cc_name_ok(l) or not cc_name_ok(f || ' ' || l) then
    raise exception 'Please pick a different name.';
  end if;
  insert into cc_devices (id, secret_hash, first_name, last_name)
  values (p_device, encode(extensions.digest(p_secret, 'sha256'), 'hex'), f, l)
  on conflict (id) do update
    set first_name = excluded.first_name, last_name = excluded.last_name
    where cc_devices.secret_hash = excluded.secret_hash;
  perform cc_auth(p_device, p_secret);
end $$;

create or replace function cc_set_push_token(p_device uuid, p_secret text, p_token text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  update cc_devices set push_token = left(p_token, 200) where id = p_device;
end $$;

create or replace function cc_create_team(p_device uuid, p_secret text, p_name text)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare t cc_teams; n text := trim(coalesce(p_name, ''));
begin
  perform cc_auth(p_device, p_secret);
  if length(n) not between 1 and 40 then raise exception 'Team names are 1 to 40 characters.'; end if;
  if not cc_name_ok(n) then raise exception 'Please pick a different name.'; end if;
  if (select count(*) from cc_teams where created_by = p_device) >= 10 then raise exception 'team limit reached'; end if;
  insert into cc_teams (name, code, created_by) values (n, cc_new_code(), p_device) returning * into t;
  insert into cc_members (team_id, device_id, role) values (t.id, p_device, 'owner');
  return json_build_object('id', t.id, 'code', t.code);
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
    'owner', (select trim(d.first_name || ' ' || d.last_name) from cc_members m join cc_devices d on d.id = m.device_id
              where m.team_id = t.id and m.role = 'owner' order by m.joined_at limit 1),
    'members', (select count(distinct cc_person_key(d.first_name, d.last_name))
                from cc_members m join cc_devices d on d.id = m.device_id where m.team_id = t.id));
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
  insert into cc_members (team_id, device_id, role) values (t.id, p_device, 'member') on conflict do nothing;
  return json_build_object('id', t.id, 'code', t.code);
end $$;

create or replace function cc_leave_team(p_device uuid, p_secret text, p_team uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r text; k text;
begin
  perform cc_auth(p_device, p_secret);
  if not exists (select 1 from cc_members where team_id = p_team and device_id = p_device) then return; end if;
  perform 1 from cc_teams where id = p_team for update;
  r := cc_require_member(p_device, p_team);
  k := cc_device_key(p_device);
  if r = 'owner' and exists (select 1 from cc_members m join cc_devices d on d.id = m.device_id
                             where m.team_id = p_team and cc_person_key(d.first_name, d.last_name) <> k) then
    raise exception 'Make someone else the owner first.';
  end if;
  delete from cc_members where team_id = p_team and device_id = p_device;
  -- the owner's other devices (the only ones left) stay owner
  if r = 'owner' then update cc_members set role = 'owner' where team_id = p_team; end if;
  delete from cc_teams where id = p_team and not exists (select 1 from cc_members where team_id = p_team);
end $$;

create or replace function cc_delete_team(p_device uuid, p_secret text, p_team uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) <> 'owner' then raise exception 'Only the owner can delete the team.'; end if;
  delete from cc_teams where id = p_team;
end $$;

create or replace function cc_set_logo(p_device uuid, p_secret text, p_team uuid, p_logo text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) <> 'owner' then raise exception 'Only the owner can change the logo.'; end if;
  update cc_teams set logo = nullif(p_logo, '') where id = p_team;
end $$;

-- p_role 'owner' hands the team over: they become owner, you become editor.
create or replace function cc_set_role(p_device uuid, p_secret text, p_team uuid, p_person text, p_role text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare k text; tgt uuid[];
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) <> 'owner' then raise exception 'Only the owner can change roles.'; end if;
  if p_role is null or p_role not in ('owner', 'editor', 'member') then raise exception 'bad role'; end if;
  k := cc_device_key(p_device);
  if p_person = k then raise exception 'You can''t change your own role.'; end if;
  tgt := cc_person_devices(p_team, p_person);
  if cardinality(tgt) = 0 then raise exception 'They''re not on this team.'; end if;
  if p_role = 'owner' then
    update cc_members set role = 'editor' where team_id = p_team and device_id = any(cc_person_devices(p_team, k));
  end if;
  update cc_members set role = p_role where team_id = p_team and device_id = any(tgt);
end $$;

create or replace function cc_my_teams(p_device uuid, p_secret text)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  return coalesce((
    select json_agg(json_build_object(
      'id', t.id, 'name', t.name, 'code', t.code, 'logo', t.logo, 'role', cc_require_member(p_device, t.id),
      'members', (select count(distinct cc_person_key(d.first_name, d.last_name))
                  from cc_members x join cc_devices d on d.id = x.device_id where x.team_id = t.id),
      'alarms', (select count(*) from cc_alarms a where a.team_id = t.id))
      order by m.joined_at)
    from cc_members m join cc_teams t on t.id = m.team_id
    where m.device_id = p_device), '[]'::json);
end $$;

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
        'paused', a.paused, 'location', a.location, 'rings', a.rings, 'muted', a.muted, 'sound', a.sound, 'tz', a.tz,
        'set_by', (select nullif(trim(d.first_name || ' ' || d.last_name), '') from cc_devices d
                   where d.id = coalesce(a.updated_by, a.created_by)),
        'updated_at', a.updated_at, 'last', cc_alarm_last(a), 'next', cc_alarm_next(a),
        'ring', (select json_build_object('id', r.id, 'at', r.rang_at, 'ended', r.ended_at, 'wakes', cc_ring_wakes(r.id))
                 from cc_rings r where r.alarm_id = a.id order by r.rang_at desc limit 1))
        order by a.hour, a.minute, a.created_at)
      from cc_alarms a where a.team_id = p_team), '[]'::json),
    'now', now());
end $$;

-- Create (p_alarm null) or update an alarm. Null optional args keep the current value
-- (or the default on create). p_ring_me false = don't ring my devices, true = ring them.
create or replace function cc_save_alarm(p_device uuid, p_secret text, p_team uuid, p_alarm uuid, p_title text,
    p_hour int, p_minute int, p_days int[] default null, p_dates date[] default null, p_location text default null,
    p_rings boolean default null, p_ring_me boolean default null, p_sound text default null, p_tz text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare a cc_alarms; mine uuid[]; v_title text; v_days int[]; v_dates date[]; v_loc text; v_sound text; v_tz text; v_muted uuid[]; v_id uuid;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_editor(p_device, p_team);
  if p_alarm is not null then
    select * into a from cc_alarms where id = p_alarm and team_id = p_team for update;
    if a.id is null then raise exception 'That alarm was deleted.'; end if;
  else
    perform 1 from cc_teams where id = p_team for update;
    if (select count(*) from cc_alarms where team_id = p_team) >= 100 then raise exception 'A team can have up to 100 alarms.'; end if;
  end if;
  v_title := trim(coalesce(p_title, a.title, ''));
  if length(v_title) not between 1 and 40 then raise exception 'Alarm names are 1 to 40 characters.'; end if;
  if p_hour is null or p_hour not between 0 and 23 or p_minute is null or p_minute not between 0 and 59 then
    raise exception 'bad time';
  end if;
  v_days := coalesce(p_days, a.days, '{}');
  if array_position(v_days, null) is not null or not (v_days <@ array[0,1,2,3,4,5,6]) then raise exception 'bad days'; end if;
  v_days := array(select distinct x from unnest(v_days) x order by 1);
  v_dates := coalesce(p_dates, a.dates, '{}');
  if array_position(v_dates, null) is not null then raise exception 'bad dates'; end if;
  v_dates := array(select distinct x from unnest(v_dates) x order by 1);
  if cardinality(v_dates) > 60 then raise exception 'Pick up to 60 dates.'; end if;
  if cardinality(v_days) = 0 and cardinality(v_dates) = 0 then raise exception 'Pick at least one day or date.'; end if;
  v_loc := trim(coalesce(p_location, a.location, ''));
  if length(v_loc) > 40 then raise exception 'Locations are up to 40 characters.'; end if;
  v_sound := coalesce(nullif(p_sound, ''), a.sound, 'default:bell');
  if not ((v_sound like 'default:%' and length(v_sound) <= 80)
          or (v_sound ~ '^custom:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              and exists (select 1 from cc_sounds where team_id = p_team and id = substr(v_sound, 8)::uuid))) then
    raise exception 'Pick a sound from the list.';
  end if;
  v_tz := coalesce(nullif(p_tz, ''), a.tz, 'America/Chicago');
  if not exists (select 1 from pg_timezone_names where name = v_tz) then raise exception 'bad time zone'; end if;
  mine := cc_person_devices(p_team, cc_device_key(p_device));
  v_muted := coalesce(a.muted, '{}');
  if p_ring_me = false then v_muted := array(select distinct x from unnest(v_muted || mine) x);
  elsif p_ring_me then v_muted := array(select x from unnest(v_muted) x where not (x = any(mine)));
  end if;
  if a.id is null then
    insert into cc_alarms (team_id, title, hour, minute, days, dates, location, rings, muted, sound, tz, created_by, updated_by)
    values (p_team, v_title, p_hour, p_minute, v_days, v_dates, v_loc, coalesce(p_rings, true), v_muted, v_sound, v_tz, p_device, p_device)
    returning id into v_id;
  else
    update cc_alarms set title = v_title, hour = p_hour, minute = p_minute, days = v_days, dates = v_dates, location = v_loc,
      rings = coalesce(p_rings, a.rings), muted = v_muted, sound = v_sound, tz = v_tz, updated_by = p_device, updated_at = now()
    where id = a.id;
    v_id := a.id;
  end if;
  return v_id;
end $$;

create or replace function cc_delete_alarm(p_device uuid, p_secret text, p_team uuid, p_alarm uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_editor(p_device, p_team);
  delete from cc_alarms where id = p_alarm and team_id = p_team;
end $$;

-- Pause (or un-pause) one day's occurrence. Old pauses (over a week ago) are pruned.
create or replace function cc_pause_alarm(p_device uuid, p_secret text, p_team uuid, p_alarm uuid, p_day date, p_paused boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_editor(p_device, p_team);
  if p_day is null then raise exception 'bad date'; end if;
  update cc_alarms set
    paused = case when p_paused then array(select distinct x from unnest(paused || p_day) x where x >= current_date - 7 order by 1)
                  else array_remove(paused, p_day) end,
    updated_by = p_device, updated_at = now()
  where id = p_alarm and team_id = p_team;
  if not found then raise exception 'That alarm was deleted.'; end if;
end $$;

create or replace function cc_ring_now(p_device uuid, p_secret text, p_team uuid, p_alarm uuid)
returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare a cc_alarms; rid bigint;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_editor(p_device, p_team);
  select * into a from cc_alarms where id = p_alarm and team_id = p_team for update;
  if a.id is null then raise exception 'That alarm was deleted.'; end if;
  if not a.rings then raise exception 'This alarm is info only.'; end if;
  if exists (select 1 from cc_rings where alarm_id = p_alarm and rang_at > now() - interval '1 minute') then
    raise exception 'already ringing';
  end if;
  insert into cc_rings (team_id, alarm_id, started_by) values (p_team, p_alarm, p_device) returning id into rid;
  return rid;
end $$;

-- "I'm up": joins this alarm's ring that is going off now: a test ring from the last 30 minutes,
-- or the scheduled time if it was in the last 30 minutes. Not if ended. Rank counts people.
create or replace function cc_im_up(p_device uuid, p_secret text, p_team uuid, p_alarm uuid)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare a cc_alarms; occ timestamptz; rid bigint; rank int; mine timestamptz;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_member(p_device, p_team);
  select * into a from cc_alarms where id = p_alarm and team_id = p_team for update;
  if a.id is null then raise exception 'No alarm is ringing.'; end if;
  occ := cc_alarm_last(a);
  select id into rid from cc_rings
    where alarm_id = p_alarm and rang_at > now() - interval '30 minutes' and ended_at is null
      and (occ is null or rang_at >= occ - interval '90 seconds')
    order by rang_at desc limit 1;
  if rid is null then
    if occ is null or occ < now() - interval '30 minutes'
       or exists (select 1 from cc_rings where alarm_id = p_alarm and rang_at >= occ - interval '90 seconds' and ended_at is not null) then
      raise exception 'No alarm is ringing.';
    end if;
    insert into cc_rings (team_id, alarm_id, rang_at) values (p_team, p_alarm, occ) returning id into rid;
  end if;
  insert into cc_wakes (ring_id, device_id) values (rid, p_device) on conflict do nothing;
  select min(w.woke_at) into mine from cc_wakes w join cc_devices d on d.id = w.device_id
    where w.ring_id = rid and cc_person_key(d.first_name, d.last_name) = cc_device_key(p_device);
  select count(*) into rank from (
    select min(w.woke_at) at from cc_wakes w join cc_devices d on d.id = w.device_id
    where w.ring_id = rid group by cc_person_key(d.first_name, d.last_name)) z where z.at <= mine;
  return json_build_object('ring', rid, 'rank', rank);
end $$;

create or replace function cc_end_ring(p_device uuid, p_secret text, p_team uuid, p_alarm uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare a cc_alarms; occ timestamptz; n int;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_editor(p_device, p_team);
  select * into a from cc_alarms where id = p_alarm and team_id = p_team for update;
  if a.id is null then return; end if;
  update cc_rings set ended_at = now()
    where alarm_id = p_alarm and rang_at > now() - interval '30 minutes' and ended_at is null;
  get diagnostics n = row_count;
  if n = 0 then -- the scheduled alarm is going off but nobody has a ring row yet
    occ := cc_alarm_last(a);
    if occ is not null and occ > now() - interval '30 minutes' then
      insert into cc_rings (team_id, alarm_id, rang_at, ended_at) values (p_team, p_alarm, occ, now());
    end if;
  end if;
end $$;

-- Rings on one local day (in each alarm's time zone).
create or replace function cc_ring_history(p_device uuid, p_secret text, p_team uuid, p_day date)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_member(p_device, p_team);
  return coalesce((
    select json_agg(json_build_object('id', r.id, 'alarm_id', r.alarm_id, 'title', a.title, 'at', r.rang_at,
                                      'ended', r.ended_at, 'wakes', cc_ring_wakes(r.id)) order by r.rang_at)
    from cc_rings r left join cc_alarms a on a.id = r.alarm_id
    where r.team_id = p_team and (r.rang_at at time zone coalesce(a.tz, 'America/Chicago'))::date = p_day), '[]'::json);
end $$;

create or replace function cc_add_sound(p_device uuid, p_secret text, p_team uuid, p_name text, p_data text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare n text := trim(coalesce(p_name, '')); v_id uuid;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_editor(p_device, p_team);
  if length(n) not between 1 and 40 then raise exception 'Sound names are 1 to 40 characters.'; end if;
  if not cc_name_ok(n) then raise exception 'Please pick a different name.'; end if;
  if p_data is null or p_data not like 'data:audio/%;base64,%' or length(p_data) > 1600000 then
    raise exception 'That sound is too big or isn''t audio.';
  end if;
  perform 1 from cc_teams where id = p_team for update;
  if (select count(*) from cc_sounds where team_id = p_team) >= 50 then raise exception 'A team can have up to 50 sounds.'; end if;
  insert into cc_sounds (team_id, name, data, created_by) values (p_team, n, p_data, p_device) returning id into v_id;
  return v_id;
end $$;

create or replace function cc_list_sounds(p_device uuid, p_secret text, p_team uuid)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_member(p_device, p_team);
  return coalesce((
    select json_agg(json_build_object('id', s.id, 'name', s.name,
                    'set_by', (select nullif(trim(d.first_name || ' ' || d.last_name), '') from cc_devices d where d.id = s.created_by))
                    order by s.created_at)
    from cc_sounds s where s.team_id = p_team), '[]'::json);
end $$;

create or replace function cc_get_sound(p_device uuid, p_secret text, p_team uuid, p_sound uuid)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_member(p_device, p_team);
  return (select data from cc_sounds where id = p_sound and team_id = p_team);
end $$;

-- ---------- only the phone-callable functions are exposed ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  cc_register(uuid, text, text, text), cc_set_push_token(uuid, text, text),
  cc_create_team(uuid, text, text), cc_preview_team(uuid, text, text), cc_join_team(uuid, text, text),
  cc_leave_team(uuid, text, uuid), cc_delete_team(uuid, text, uuid), cc_set_logo(uuid, text, uuid, text),
  cc_set_role(uuid, text, uuid, text, text), cc_my_teams(uuid, text), cc_team_state(uuid, text, uuid),
  cc_save_alarm(uuid, text, uuid, uuid, text, int, int, int[], date[], text, boolean, boolean, text, text),
  cc_delete_alarm(uuid, text, uuid, uuid), cc_pause_alarm(uuid, text, uuid, uuid, date, boolean),
  cc_ring_now(uuid, text, uuid, uuid), cc_im_up(uuid, text, uuid, uuid), cc_end_ring(uuid, text, uuid, uuid),
  cc_ring_history(uuid, text, uuid, date),
  cc_add_sound(uuid, text, uuid, text, text), cc_list_sounds(uuid, text, uuid), cc_get_sound(uuid, text, uuid, uuid)
to anon;

notify pgrst, 'reload schema';

commit;
