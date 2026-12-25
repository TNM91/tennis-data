begin;
set local lock_timeout = '5s';

-- One room, club and notification per invitation. The last start is also a
-- valid single-time proposal for older clients, and determines expiry.
alter table private.native_chat_hits add column offered_starts timestamptz[];

create or replace function public.native_chat_hit_state_for_room(p_owner uuid,p_room uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  with current_hit as (
    select hit.* from private.native_chat_hits hit
    where hit.room_id=p_room and hit.starts_at>now()
      and (hit.status<>'proposed' or private.chat_hit_waiting(hit))
      and private.can_read_native_chat_hit(hit,p_owner)
    order by case hit.status when 'proposed' then 0 when 'accepted' then 1 else 2 end,hit.created_at desc,hit.id
    limit 1
  )
  select jsonb_build_object(
    'canOfferTimes',true,
    'hit',(select private.chat_hit_json(hit) ||
      case when hit.status='proposed' and hit.offered_starts is not null
        then jsonb_build_object('offeredStarts',hit.offered_starts) else '{}'::jsonb end
      from current_hit hit),
    'confirmedHit',(
      select private.chat_hit_json(original)
      from current_hit hit
      join private.native_chat_hits original on original.id=hit.confirmed_hit_id and original.room_id=hit.room_id
      where hit.status='proposed' and original.status='accepted'
        and private.can_read_native_chat_hit(original,p_owner)
    )
  );
$$;

create function public.native_chat_hit_options(
  p_owner uuid,p_room uuid,p_hit uuid,p_action text,p_club text,p_starts timestamptz[]
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  chat public.internal_conversations;
  hit private.native_chat_hits;
  chosen timestamptz;
  wall timestamp;
  result jsonb;
begin
  -- Serialize choices with single-slot replies, withdrawals and membership changes.
  select * into chat from public.internal_conversations where id=p_room for update;
  if not found or p_owner is null or chat.related_entity_type is distinct from 'player_chat'
      or not private.native_player_chat_account(p_owner) or not private.native_player_chat_visible(chat,p_owner)
    then return jsonb_build_object('code','forbidden'); end if;
  if p_hit is null or array_ndims(p_starts) is distinct from 1 or array_lower(p_starts,1)<>1
      or cardinality(p_starts) not between 1 and 3
      or exists(select from unnest(p_starts) with ordinality as slot(t,i)
        where t is null or not isfinite(t) or date_trunc('minute',t)<>t or t<=p_starts[i-1])
    then return jsonb_build_object('code','invalid'); end if;
  chosen := p_starts[cardinality(p_starts)];
  wall := chosen at time zone 'America/Chicago';
  select * into hit from private.native_chat_hits where id=p_hit and room_id=p_room;

  if p_action='hit_propose' and cardinality(p_starts) in (2,3) then
    if hit.id is not null then
      if hit.proposed_by=p_owner and hit.club_id=p_club and hit.offered_starts=p_starts
          and private.can_read_native_chat_hit(hit,p_owner) then return jsonb_build_object('code','ok'); end if;
      return jsonb_build_object('code','hit_stale');
    end if;
    if p_starts[1]<=now() or chosen>now()+interval '365 days' then return jsonb_build_object('code','invalid'); end if;
    result := private.write_chat_hit(p_owner,p_room,p_hit,'hit_propose',p_club,wall::date,wall::time,chosen,null,null);
    if result->>'code'='ok' then
      update private.native_chat_hits set offered_starts=p_starts where id=p_hit and room_id=p_room;
    end if;
    return result;
  end if;

  if p_action is distinct from 'hit_reply' or cardinality(p_starts)<>1 or p_club is not null
    then return jsonb_build_object('code','invalid'); end if;
  if hit.id is null or not private.can_read_native_chat_hit(hit,p_owner)
    then return jsonb_build_object('code','hit_stale'); end if;
  if p_owner<>hit.invited_player then return jsonb_build_object('code','forbidden'); end if;
  if (chosen=any(hit.offered_starts)) is not true then return jsonb_build_object('code','hit_stale'); end if;
  if hit.status='accepted' and hit.starts_at=chosen then return jsonb_build_object('code','ok'); end if;
  if not private.chat_hit_waiting(hit) or chosen<=now() then return jsonb_build_object('code','hit_stale'); end if;

  -- Set the selected time before the status trigger schedules both reminders.
  -- Roll back the time too if the shared writer rejects the transition.
  begin
    update private.native_chat_hits set play_date=wall::date,play_time=wall::time,starts_at=chosen
      where id=p_hit and room_id=p_room;
    result := private.write_chat_hit(p_owner,p_room,p_hit,'hit_reply',null,null,null,null,'accepted',null);
    if result->>'code' is distinct from 'ok' then raise exception sqlstate 'P1001'; end if;
  exception when sqlstate 'P1001' then
    return result;
  end;
  return result;
end;
$$;

revoke all on function public.native_chat_hit_options(uuid,uuid,uuid,text,text,timestamptz[]) from public,anon,authenticated;
grant execute on function public.native_chat_hit_options(uuid,uuid,uuid,text,text,timestamptz[]) to service_role;
notify pgrst,'reload schema';
commit;
