-- r11 (2026-12-07), from Saj's final round of user testing:
-- 1. Stricter name filter (#6). Testers typed joke and crude team names on purpose and they went through.
--    Now: more words, leetspeak (sh1t, a$$), stretched letters (fuuuck), spaced letters (f u c k),
--    joke number names (69, 420, 80085), and alarm names and locations are checked too.
-- Left out on purpose (real names or leagues): pee (Pee Wee), isis, kush, stoner. Locations skip the number check (street addresses).
-- 2. Owner heads-up (#7). When ownership is handed to you, your phone shows who handed it over, once.
begin;

insert into cc_bad_words (word, worst) values
  -- also blocked inside a longer word (none of these show up inside real names)
  ('bitch',true),('cunt',true),('whore',true),('pussy',true),('penis',true),('vagina',true),('dildo',true),
  ('jizz',true),('blowjob',true),('handjob',true),('asshole',true),('dickhead',true),('bullshit',true),
  ('motherfucker',true),('cocksucker',true),('pedophile',true),('molest',true),('deeznut',true),('ligma',true),
  ('sugma',true),('nigga',true),('nigger',true),('faggot',true),('pornhub',true),('onlyfans',true),('hentai',true),
  -- whole words only
  ('shitter',false),('shitting',false),('shitface',false),('shitshow',false),('sht',false),('crap',false),('crappy',false),
  ('damn',false),('dammit',false),('goddammit',false),('fck',false),('fuk',false),('fuq',false),('phuck',false),('phuk',false),
  ('fking',false),('fkn',false),('effing',false),('fuckboy',false),('fuckboi',false),('gtfo',false),('lmfao',false),
  ('btch',false),('bish',false),('biatch',false),('beyotch',false),('azz',false),('bastards',false),('wankers',false),
  ('twats',false),('pricks',false),('hoes',false),('poop',false),('poopy',false),('poo',false),('peepee',false),
  ('fart',false),('farts',false),('farting',false),('butthole',false),('buttface',false),('butthead',false),
  ('buttcheeks',false),('buttcrack',false),('booty',false),('boob',false),('boobies',false),('titty',false),('tit',false),
  ('testicle',false),('testicles',false),('scrotum',false),('nutsack',false),('ballsack',false),('deez',false),
  ('bofa',false),('joemama',false),('yomama',false),('weed',false),('stoned',false),('cocaine',false),
  ('meth',false),('crackhead',false),('drunk',false),('simp',false),('incel',false),('nazis',false),
  ('suicide',false),('kms',false),('sexting',false),('orgasm',false),('orgy',false),('erection',false),
  ('nsfw',false),('porn',false),('shit',false),('rapist',false),('hitler',false)
on conflict (word) do update set worst = excluded.worst;

-- leetspeak to letters, then lower case
create or replace function cc_name_norm(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select translate(lower(coalesce(p, '')), '0134$@5!7|', 'oieasasitl') $$;

-- runs of one letter become one ("fuuuck" -> "fuck")
create or replace function cc_name_squash(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select regexp_replace(p, '([[:alpha:]])\1+', '\1', 'g') $$;

create or replace function cc_name_ok(p text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  with n as (select cc_name_norm(p) as s),
  x as (select regexp_split_to_array(trim(regexp_replace(s, '[^[:alpha:]]+', ' ', 'g')), ' ') as toks,
               regexp_replace(s, '[^[:alpha:]]+', '', 'g') as joined,
               regexp_split_to_array(trim(regexp_replace(lower(coalesce(p, '')), '[^0-9]+', ' ', 'g')), ' ') as nums
        from n)
  select not exists (
      select 1 from cc_bad_words b, x
      where b.word = any(x.toks) or b.word = x.joined
         -- stretched letters: "asss" is "ass", but "as" is not
         or exists (select 1 from unnest(x.toks) t where length(t) > length(b.word) and cc_name_squash(t) = cc_name_squash(b.word))
         or (b.worst and position(cc_name_squash(b.word) in cc_name_squash(x.joined)) > 0))
    and not (select x.nums && array['69', '420', '8008', '80085', '5318008'] from x) $$;

-- ---------- owner heads-up ----------
alter table cc_members add column if not exists owner_from text;

create or replace function cc_set_role(p_device uuid, p_secret text, p_team uuid, p_person text, p_role text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare k text; tgt uuid[]; me text;
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) <> 'owner' then raise exception 'Only the owner can change roles.'; end if;
  if p_role is null or p_role not in ('owner', 'editor', 'member') then raise exception 'bad role'; end if;
  k := cc_device_key(p_device);
  if p_person = k then raise exception 'You can''t change your own role.'; end if;
  tgt := cc_person_devices(p_team, p_person);
  if cardinality(tgt) = 0 then raise exception 'They''re not on this team.'; end if;
  if p_role = 'owner' then
    select trim(first_name || ' ' || coalesce(last_name, '')) into me from cc_devices where id = p_device;
    update cc_members set role = 'editor', owner_from = null where team_id = p_team and device_id = any(cc_person_devices(p_team, k));
  end if;
  update cc_members set role = p_role, owner_from = case when p_role = 'owner' then coalesce(me, 'The owner') end
  where team_id = p_team and device_id = any(tgt);
end $$;

create or replace function cc_my_teams(p_device uuid, p_secret text)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  return coalesce((
    select json_agg(json_build_object(
      'id', t.id, 'name', t.name, 'code', t.code, 'logo', t.logo, 'role', cc_require_member(p_device, t.id),
      'owner_from', m.owner_from,
      'members', (select count(distinct cc_person_key(d.first_name, d.last_name))
                  from cc_members x join cc_devices d on d.id = x.device_id where x.team_id = t.id),
      'alarms', (select count(*) from cc_alarms a where a.team_id = t.id))
      order by m.joined_at)
    from cc_members m join cc_teams t on t.id = m.team_id
    where m.device_id = p_device), '[]'::json);
end $$;

-- the heads-up was seen: clear it on all of this person's phones on the team
create or replace function cc_owner_seen(p_device uuid, p_secret text, p_team uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  perform cc_require_member(p_device, p_team);
  update cc_members set owner_from = null where team_id = p_team and device_id = any(cc_person_devices(p_team, cc_device_key(p_device)));
end $$;
revoke execute on function cc_owner_seen(uuid, text, uuid) from public, anon, authenticated;
grant execute on function cc_owner_seen(uuid, text, uuid) to anon;

-- ---------- alarm names and locations go through the filter too ----------
create or replace function cc_save_alarm(p_device uuid, p_secret text, p_team uuid, p_alarm uuid, p_title text,
    p_hour int, p_minute int, p_days int[] default null, p_dates date[] default null, p_location text default null,
    p_rings boolean default null, p_ring_me boolean default null, p_sound text default null, p_tz text default null,
    p_ring_for text[] default null)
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
  if not cc_name_ok(v_title) then raise exception 'Please pick a different alarm name.'; end if;
  if not cc_name_ok(regexp_replace(v_loc, '[0-9]', '', 'g')) then raise exception 'Please pick a different location.'; end if;
  v_sound := coalesce(nullif(p_sound, ''), a.sound, 'default:bell');
  if not ((v_sound like 'default:%' and length(v_sound) <= 80)
          or (v_sound ~ '^custom:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              and exists (select 1 from cc_sounds where team_id = p_team and id = substr(v_sound, 8)::uuid))) then
    raise exception 'Pick a sound from the list.';
  end if;
  v_tz := coalesce(nullif(p_tz, ''), a.tz, 'America/Chicago');
  if not exists (select 1 from pg_timezone_names where name = v_tz) then raise exception 'bad time zone'; end if;
  v_muted := coalesce(a.muted, '{}');
  if p_ring_for is not null then
    if array_position(p_ring_for, null) is not null or cardinality(p_ring_for) > 200 then raise exception 'bad ring list'; end if;
    v_muted := array(select m.device_id from cc_members m join cc_devices d on d.id = m.device_id
                     where m.team_id = p_team and not (cc_person_key(d.first_name, d.last_name) = any(p_ring_for)));
  else
    mine := cc_person_devices(p_team, cc_device_key(p_device));
    if p_ring_me = false then v_muted := array(select distinct x from unnest(v_muted || mine) x);
    elsif p_ring_me then v_muted := array(select x from unnest(v_muted) x where not (x = any(mine)));
    end if;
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

notify pgrst, 'reload schema';
commit;
