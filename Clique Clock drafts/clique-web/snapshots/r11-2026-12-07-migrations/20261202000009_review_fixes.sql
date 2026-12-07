-- Fixes from the v2 code review (2026-12-02).
-- 1. Roles belong to the phone, not the name. Before, a new phone using the owner's name got owner rights.
--    The member list still groups same-name phones as one person; a person's second phone starts as
--    member until the owner promotes that person.
-- 2. The owner can remove someone (a lost phone or a misspelled name that never wakes up).
-- 3. Push tokens must look like APNs tokens; a "ring" push needs a real ring from the last 2 minutes.
begin;

create or replace function cc_require_member(p_device uuid, p_team uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare r text;
begin
  select role into r from cc_members where team_id = p_team and device_id = p_device;
  if r is null then raise exception 'not on this team' using errcode = '42501'; end if;
  return r;
end $$;

-- An owner leaving must hand the team over first if anyone else (any other phone) is on it.
create or replace function cc_leave_team(p_device uuid, p_secret text, p_team uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  if not exists (select 1 from cc_members where team_id = p_team and device_id = p_device) then return; end if;
  perform 1 from cc_teams where id = p_team for update;
  if cc_require_member(p_device, p_team) = 'owner'
     and exists (select 1 from cc_members where team_id = p_team and device_id <> p_device) then
    raise exception 'Make someone else the owner first.';
  end if;
  delete from cc_members where team_id = p_team and device_id = p_device;
  delete from cc_teams where id = p_team and not exists (select 1 from cc_members where team_id = p_team);
end $$;

create or replace function cc_remove_member(p_device uuid, p_secret text, p_team uuid, p_person text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) <> 'owner' then raise exception 'Only the owner can remove people.'; end if;
  if p_person = cc_device_key(p_device) then raise exception 'You can''t remove yourself. Leave the team instead.'; end if;
  delete from cc_members where team_id = p_team and device_id = any(cc_person_devices(p_team, p_person)) and device_id <> p_device;
end $$;

create or replace function cc_set_push_token(p_device uuid, p_secret text, p_token text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform cc_auth(p_device, p_secret);
  if p_token is not null and p_token !~ '^[0-9a-f]{64,200}$' then raise exception 'bad push token'; end if;
  update cc_devices set push_token = p_token where id = p_device;
end $$;

create or replace function cc_push_targets(p_device uuid, p_secret text, p_team uuid, p_alarm uuid, p_kind text)
returns json language plpgsql security definer set search_path = public, pg_temp as $$
declare a cc_alarms; who text;
begin
  perform cc_auth(p_device, p_secret);
  if cc_require_member(p_device, p_team) not in ('owner', 'editor') then raise exception 'Only the owner or an editor can notify the team.'; end if;
  select * into a from cc_alarms where id = p_alarm and team_id = p_team;
  if a.id is null then raise exception 'no such alarm'; end if;
  if p_kind = 'ring' and not (a.rings and exists (select 1 from cc_rings where alarm_id = a.id and started_by = p_device and rang_at > now() - interval '2 minutes')) then
    raise exception 'not ringing';
  end if;
  select trim(first_name || ' ' || last_name) into who from cc_devices where id = p_device;
  return json_build_object('title', a.title, 'hour', a.hour, 'minute', a.minute, 'who', who,
    'team', (select name from cc_teams where id = p_team),
    'tokens', coalesce((select json_agg(distinct d.push_token) from cc_members m join cc_devices d on d.id = m.device_id
      where m.team_id = p_team and d.push_token ~ '^[0-9a-f]{64,200}$' and d.id <> p_device
        and (p_kind <> 'ring' or not (d.id = any (a.muted)))), '[]'::json));
end $$;

revoke execute on function cc_remove_member(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function cc_remove_member(uuid, text, uuid, text) to anon;
revoke execute on function cc_push_targets(uuid, text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function cc_push_targets(uuid, text, uuid, uuid, text) to service_role;
commit;
