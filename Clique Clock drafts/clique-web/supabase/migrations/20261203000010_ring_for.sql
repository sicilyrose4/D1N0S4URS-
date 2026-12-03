-- Round 5 (2026-12-03): editors pick exactly who an alarm rings for.
-- cc_save_alarm gets p_ring_for text[] (person keys). When given, muted = every device on the team whose
-- person is NOT in the list (replaces the old list). Null keeps muted, and p_ring_me still works (variant B).
-- People who join later, or a muted person's new phone, ring by default until an editor un-ticks them.
-- The old 14-argument function is dropped so named RPC calls never become ambiguous; old clients still
-- resolve because the new argument defaults to null.
begin;

drop function if exists cc_save_alarm(uuid, text, uuid, uuid, text, int, int, int[], date[], text, boolean, boolean, text, text);

create function cc_save_alarm(p_device uuid, p_secret text, p_team uuid, p_alarm uuid, p_title text,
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

revoke execute on function cc_save_alarm(uuid, text, uuid, uuid, text, int, int, int[], date[], text, boolean, boolean, text, text, text[]) from public, anon, authenticated;
grant execute on function cc_save_alarm(uuid, text, uuid, uuid, text, int, int, int[], date[], text, boolean, boolean, text, text, text[]) to anon;

notify pgrst, 'reload schema';
commit;
