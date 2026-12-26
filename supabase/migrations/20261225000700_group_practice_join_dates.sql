begin;
set local lock_timeout='5s';

-- A player can join several open dates together. Edits, offer claims, sign-ups
-- and group membership changes all serialize on the conversation row.
create function public.native_join_practice_dates(p_owner uuid,p_room uuid,p_ids uuid[],p_revisions uuid[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  chat public.internal_conversations;
  event private.native_group_practices;
  series uuid;
  reply text;
  queue jsonb;
  additions uuid[]:='{}';
  i integer;
begin
  if p_ids is null or p_revisions is null or cardinality(p_ids) not between 1 and 6
    or cardinality(p_ids)<>cardinality(p_revisions) or array_ndims(p_ids)<>1 or array_ndims(p_revisions)<>1
    or array_lower(p_ids,1)<>1 or array_lower(p_revisions,1)<>1
    or (select count(distinct id) from unnest(p_ids) id)<>cardinality(p_ids)
    or array_position(p_revisions,null) is not null
    then return jsonb_build_object('code','invalid'); end if;
  select * into chat from public.internal_conversations where id=p_room for update;
  if not found or chat.related_entity_type is distinct from 'player_group' or p_owner is null
    or not private.native_player_chat_account(p_owner) or not private.native_player_chat_visible(chat,p_owner)
    then return jsonb_build_object('code','forbidden'); end if;

  -- Validate the entire selection before writing a single RSVP or reminder.
  for i in 1..cardinality(p_ids) loop
    select * into event from private.native_group_practices where id=p_ids[i] and room_id=p_room
      and revision=p_revisions[i] and cancelled_at is null and starts_at>now() and series_id is not null;
    if not found or (series is not null and event.series_id<>series)
      or not private.native_player_chat_account(event.created_by)
      or not private.native_player_chat_unblocked(p_owner,event.created_by)
      then return jsonb_build_object('code','stale'); end if;
    series:=event.series_id;
    select response into reply from private.native_group_practice_rsvps where practice_id=event.id and player_id=p_owner;
    if reply='in' then continue; end if; -- Retry after a lost response.
    queue:=private.group_practice_queue(event.id,p_owner);
    if reply='out' or queue#>>'{mine,ticket}' is not null then return jsonb_build_object('code','stale'); end if;
    if (select count(*) from private.native_group_practice_rsvps r where r.practice_id=event.id
          and r.response='in' and private.native_player_chat_account(r.player_id))+(queue->>'held')::integer>=event.capacity
      then return jsonb_build_object('code','full'); end if;
    additions:=array_append(additions,event.id);
  end loop;

  if cardinality(additions)>0 then
    insert into private.native_group_practice_rsvps(practice_id,room_id,player_id,response)
      select id,p_room,p_owner,'in' from unnest(additions) id;
    insert into public.team_chat_signals as signal(conversation_id) values(p_room)
      on conflict(conversation_id) do update set revision=signal.revision+1,changed_at=clock_timestamp();
  end if;
  return jsonb_build_object('code','ok');
end;
$$;
revoke all on function public.native_join_practice_dates(uuid,uuid,uuid[],uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.native_join_practice_dates(uuid,uuid,uuid[],uuid[]) to service_role;
notify pgrst,'reload schema';
commit;
