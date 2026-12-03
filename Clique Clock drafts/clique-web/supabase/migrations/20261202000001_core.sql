-- Clique Clock core schema.
-- No logins: each phone makes a random device id + secret and keeps them.
-- Tables have RLS on and NO policies, so the public key can't read or write them
-- directly. Phones only go through the SECURITY DEFINER functions below, which
-- check the device secret every time.

create extension if not exists pgcrypto;

create table cc_devices (
  id uuid primary key,
  secret_hash text not null,
  first_name text not null check (length(first_name) between 1 and 30),
  last_name text not null default '' check (length(last_name) <= 30),
  push_token text,
  created_at timestamptz not null default now()
);

create table cc_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 40),
  code text not null unique,
  alarm_title text not null default 'Morning lift' check (length(alarm_title) between 1 and 40),
  alarm_hour int not null default 6 check (alarm_hour between 0 and 23),
  alarm_minute int not null default 0 check (alarm_minute between 0 and 59),
  alarm_days int[] not null default '{1,2,3,4,5}',
  alarm_where text not null default '' check (length(alarm_where) <= 40),
  alarm_on boolean not null default true,
  created_by uuid not null references cc_devices(id),
  created_at timestamptz not null default now()
);

create table cc_members (
  team_id uuid not null references cc_teams(id) on delete cascade,
  device_id uuid not null references cc_devices(id) on delete cascade,
  role text not null check (role in ('coach', 'player')),
  joined_at timestamptz not null default now(),
  primary key (team_id, device_id)
);

-- One ring = one time the team's alarm went off (scheduled or "ring now").
create table cc_rings (
  id bigint generated always as identity primary key,
  team_id uuid not null references cc_teams(id) on delete cascade,
  rang_at timestamptz not null default now(),
  started_by uuid references cc_devices(id)
);
create index on cc_rings (team_id, rang_at desc);

create table cc_wakes (
  ring_id bigint not null references cc_rings(id) on delete cascade,
  device_id uuid not null references cc_devices(id) on delete cascade,
  woke_at timestamptz not null default now(),
  primary key (ring_id, device_id)
);

alter table cc_devices enable row level security;
alter table cc_teams enable row level security;
alter table cc_members enable row level security;
alter table cc_rings enable row level security;
alter table cc_wakes enable row level security;
revoke all on cc_devices, cc_teams, cc_members, cc_rings, cc_wakes from anon, authenticated;

-- ---------- helpers (not callable by phones) ----------
create function cc_auth(p_device uuid, p_secret text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from cc_devices where id = p_device and secret_hash = encode(digest(p_secret, 'sha256'), 'hex')) then
    raise exception 'not signed in' using errcode = '28000';
  end if;
end $$;

create function cc_require_member(p_device uuid, p_team uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  select role into r from cc_members where team_id = p_team and device_id = p_device;
  if r is null then raise exception 'not on this team' using errcode = '42501'; end if;
  return r;
end $$;

create function cc_new_code() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0/O/1/I
  c text;
begin
  loop
    select string_agg(substr(alphabet, 1 + (get_byte(gen_random_bytes(1), 0) % 32), 1), '') into c
    from generate_series(1, 6);
    exit when not exists (select 1 from cc_teams where code = c);
  end loop;
  return c;
end $$;

-- ---------- phone-callable functions ----------

-- Create or update this phone's profile. First call sets the secret.
create function cc_register(p_device uuid, p_secret text, p_first text, p_last text default '')
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if length(p_secret) < 20 then raise exception 'bad secret'; end if;
  insert into cc_devices (id, secret_hash, first_name, last_name)
  values (p_device, encode(digest(p_secret, 'sha256'), 'hex'), trim(p_first), trim(coalesce(p_last, '')))
  on conflict (id) do update
    set first_name = excluded.first_name, last_name = excluded.last_name
    where cc_devices.secret_hash = excluded.secret_hash;
  perform cc_auth(p_device, p_secret);
end $$;

create function cc_set_push_token(p_device uuid, p_secret text, p_token text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform cc_auth(p_device, p_secret);
  update cc_devices set push_token = left(p_token, 200) where id = p_device;
end $$;

create function cc_create_team(p_device uuid, p_secret text, p_name text)
returns json language plpgsql security definer set search_path = public as $$
declare t cc_teams;
begin
  perform cc_auth(p_device, p_secret);
  if (select count(*) from cc_teams where created_by = p_device) >= 10 then
    raise exception 'team limit reached';
  end if;
  insert into cc_teams (name, code, created_by) values (trim(p_name), cc_new_code(), p_device) returning * into t;
  insert into cc_members (team_id, device_id, role) values (t.id, p_device, 'coach');
  return json_build_object('id', t.id, 'code', t.code);
end $$;

-- Look a team up by code before joining (for the "Is this your team?" screen).
create function cc_preview_team(p_device uuid, p_secret text, p_code text)
returns json language plpgsql security definer set search_path = public as $$
declare t cc_teams;
begin
  perform cc_auth(p_device, p_secret);
  select * into t from cc_teams where code = upper(trim(p_code));
  if t.id is null then return null; end if;
  return json_build_object('id', t.id, 'name', t.name, 'code', t.code,
    'coach', (select d.first_name || ' ' || d.last_name from cc_members m join cc_devices d on d.id = m.device_id
              where m.team_id = t.id and m.role = 'coach' order by m.joined_at limit 1),
    'members', (select count(*) from cc_members where team_id = t.id));
end $$;

create function cc_join_team(p_device uuid, p_secret text, p_code text)
returns json language plpgsql security definer set search_path = public as $$
declare t cc_teams;
begin
  perform cc_auth(p_device, p_secret);
  select * into t from cc_teams where code = upper(trim(p_code));
  if t.id is null then raise exception 'no team with that code'; end if;
  if (select count(*) from cc_members where team_id = t.id) >= 100 then raise exception 'team is full'; end if;
  insert into cc_members (team_id, device_id, role) values (t.id, p_device, 'player')
  on conflict do nothing;
  return json_build_object('id', t.id, 'code', t.code);
end $$;

create function cc_leave_team(p_device uuid, p_secret text, p_team uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform cc_auth(p_device, p_secret);
  delete from cc_members where team_id = p_team and device_id = p_device;
  -- last person out deletes the team
  delete from cc_teams where id = p_team and not exists (select 1 from cc_members where team_id = p_team);
end $$;

create function cc_my_teams(p_device uuid, p_secret text)
returns json language plpgsql security definer set search_path = public as $$
begin
  perform cc_auth(p_device, p_secret);
  return coalesce((
    select json_agg(json_build_object(
      'id', t.id, 'name', t.name, 'code', t.code, 'role', m.role,
      'alarm', json_build_object('title', t.alarm_title, 'hour', t.alarm_hour, 'minute', t.alarm_minute,
                                 'days', t.alarm_days, 'where', t.alarm_where, 'on', t.alarm_on),
      'members', (select count(*) from cc_members x where x.team_id = t.id))
      order by m.joined_at)
    from cc_members m join cc_teams t on t.id = m.team_id
    where m.device_id = p_device), '[]'::json);
end $$;

-- Everything one screen needs: team, alarm, roster, the latest ring and who's up.
create function cc_team_state(p_device uuid, p_secret text, p_team uuid)
returns json language plpgsql security definer set search_path = public as $$
declare t cc_teams; r cc_rings;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_member(p_device, p_team);
  select * into t from cc_teams where id = p_team;
  select * into r from cc_rings where team_id = p_team order by rang_at desc limit 1;
  return json_build_object(
    'team', json_build_object('id', t.id, 'name', t.name, 'code', t.code),
    'alarm', json_build_object('title', t.alarm_title, 'hour', t.alarm_hour, 'minute', t.alarm_minute,
                               'days', t.alarm_days, 'where', t.alarm_where, 'on', t.alarm_on),
    'members', (select json_agg(json_build_object('id', d.id, 'first', d.first_name, 'last', d.last_name, 'role', m.role)
                                order by m.joined_at)
                from cc_members m join cc_devices d on d.id = m.device_id where m.team_id = p_team),
    'ring', case when r.id is null then null else json_build_object(
      'id', r.id, 'at', r.rang_at,
      'wakes', coalesce((select json_agg(json_build_object('id', w.device_id, 'at', w.woke_at) order by w.woke_at)
                         from cc_wakes w where w.ring_id = r.id), '[]'::json)) end,
    'now', now());
end $$;

create function cc_set_alarm(p_device uuid, p_secret text, p_team uuid, p_title text, p_hour int, p_minute int,
                             p_days int[], p_where text, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) <> 'coach' then raise exception 'only the coach can change the alarm'; end if;
  update cc_teams set alarm_title = trim(p_title), alarm_hour = p_hour, alarm_minute = p_minute,
    alarm_days = p_days, alarm_where = trim(coalesce(p_where, '')), alarm_on = p_on where id = p_team;
end $$;

-- "Ring the team now" (demo / test). Anyone on the team, at most once a minute.
create function cc_ring_now(p_device uuid, p_secret text, p_team uuid)
returns bigint language plpgsql security definer set search_path = public as $$
declare rid bigint;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_member(p_device, p_team);
  if exists (select 1 from cc_rings where team_id = p_team and rang_at > now() - interval '1 minute') then
    raise exception 'already ringing';
  end if;
  insert into cc_rings (team_id, started_by) values (p_team, p_device) returning id into rid;
  return rid;
end $$;

-- "I'm up": joins the current ring (or starts one if the scheduled alarm just went off).
create function cc_im_up(p_device uuid, p_secret text, p_team uuid)
returns json language plpgsql security definer set search_path = public as $$
declare rid bigint; rank int;
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_member(p_device, p_team);
  select id into rid from cc_rings where team_id = p_team and rang_at > now() - interval '3 hours'
    order by rang_at desc limit 1;
  if rid is null then
    insert into cc_rings (team_id) values (p_team) returning id into rid;
  end if;
  insert into cc_wakes (ring_id, device_id) values (rid, p_device) on conflict do nothing;
  select count(*) into rank from cc_wakes where ring_id = rid
    and woke_at <= (select woke_at from cc_wakes where ring_id = rid and device_id = p_device);
  return json_build_object('ring', rid, 'rank', rank);
end $$;

-- Only the phone-callable functions are exposed.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  cc_register(uuid, text, text, text), cc_set_push_token(uuid, text, text),
  cc_create_team(uuid, text, text), cc_preview_team(uuid, text, text), cc_join_team(uuid, text, text),
  cc_leave_team(uuid, text, uuid), cc_my_teams(uuid, text), cc_team_state(uuid, text, uuid),
  cc_set_alarm(uuid, text, uuid, text, int, int, int[], text, boolean),
  cc_ring_now(uuid, text, uuid), cc_im_up(uuid, text, uuid)
to anon;
