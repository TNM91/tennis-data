begin;
set local lock_timeout = '5s';

-- Only a private team the account created counts. Joining a team as a player
-- or accepting a league role never consumes a spot. On expiry keep the oldest
-- open team stable, regardless of chat activity or which device signs in.
create function public.native_free_captain_room(p_owner uuid)
returns uuid language sql stable security invoker set search_path = pg_catalog, public as $$
  select t.room_id from public.native_private_teams t
  join public.internal_conversations c on c.id = t.room_id
  where c.created_by_user_id = p_owner and c.status = 'open'
    and c.related_entity_type = 'team_room'
  order by c.created_at, t.room_id limit 1
$$;

create function public.create_native_free_team(
  p_owner uuid, p_id uuid, p_team text, p_label text, p_flight text
) returns integer language plpgsql security invoker
set search_path = pg_catalog, public set lock_timeout = '3s' as $$
declare
  current_room uuid;
begin
  if p_owner is null or p_id is null then return 400; end if;
  -- Serialize with Pro creation as well. The original function verifies
  -- ownership, exact details, link and membership on same-id retries.
  perform pg_advisory_xact_lock(hashtextextended('native_private_team:' || p_owner::text, 0));
  current_room := public.native_free_captain_room(p_owner);
  if current_room is not null and current_room <> p_id then return 403; end if;
  return public.create_native_private_team(p_owner, p_id, p_team, p_label, p_flight);
end;
$$;

revoke all on function public.native_free_captain_room(uuid), public.create_native_free_team(uuid,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.native_free_captain_room(uuid), public.create_native_free_team(uuid,uuid,text,text,text) to service_role;
notify pgrst, 'reload schema';
commit;
