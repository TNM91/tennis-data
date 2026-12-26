begin;
set local lock_timeout='5s';

-- Each date has an ordinary RSVP list, waitlist, reminder and edit revision.
alter table private.native_group_practices add column series_id uuid;
alter table private.native_group_practice_rsvps add column attended boolean;
create unique index group_weekly_start on private.native_group_practices(room_id,starts_at)
  where cancelled_at is null and series_id is not null;

create function public.native_group_practice_weeks(p_owner uuid,p_room uuid,p_id uuid,
  p_starts timestamptz[],p_zone text,p_court text,p_capacity integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  chat public.internal_conversations;
  result jsonb;
  first_local timestamp;
begin
  select * into chat from public.internal_conversations where id=p_room for update;
  if not found or chat.related_entity_type is distinct from 'player_group' or chat.created_by_user_id is distinct from p_owner
     or not private.native_player_chat_account(p_owner) or not private.native_player_chat_visible(chat,p_owner)
    then return jsonb_build_object('code','forbidden'); end if;
  if p_id is null or p_zone is null or length(p_zone)>80 or p_zone !~ '^(UTC|[a-zA-Z_]+/[a-zA-Z_0-9+/-]+)$'
    or p_starts is null or array_ndims(p_starts)<>1 or array_lower(p_starts,1)<>1 or cardinality(p_starts) not between 2 and 6
    or p_court is null or length(btrim(p_court)) not between 1 and 120 or p_court ~ '[[:cntrl:]]'
    or p_capacity is null or p_capacity not between 2 and 32
    then return jsonb_build_object('code','invalid'); end if;
  first_local:=timezone(p_zone,p_starts[1]);
  if exists(select from unnest(p_starts) with ordinality s(at_time,n)
    where at_time is null or not isfinite(at_time) or at_time<=now() or at_time>now()+interval '365 days'
      or timezone(p_zone,at_time) is distinct from first_local+(n-1)*interval '7 days')
    then return jsonb_build_object('code','invalid'); end if;
  -- A lost response must never recreate an edited or cancelled week.
  if exists(select from private.native_group_practices where id=p_id or (room_id=p_room and series_id=p_id)) then
    if (select array_agg(starts_at order by starts_at)=p_starts
          and bool_and(created_by=p_owner and cancelled_at is null and court=p_court and capacity=p_capacity)
          from private.native_group_practices where room_id=p_room and series_id=p_id)
      then return jsonb_build_object('code','ok'); end if;
    return jsonb_build_object('code','stale');
  end if;
  if exists(select from private.group_practice_polls where room_id=p_room and not closed and now()<any(starts))
    then return jsonb_build_object('code','stale'); end if;
  -- Reuse the existing room lock, single-active-plan rule and chat signal.
  result:=public.native_group_practice_action(p_owner,p_room,p_id,'practice_create',p_starts[1],p_court,p_capacity,null);
  if result->>'code' is distinct from 'ok' then return result; end if;
  update private.native_group_practices set series_id=p_id where room_id=p_room and id=p_id;
  insert into private.native_group_practices(id,room_id,created_by,starts_at,court,capacity,series_id)
    select gen_random_uuid(),p_room,p_owner,t,p_court,p_capacity,p_id from unnest(p_starts[2:]) t;
  return result;
exception when invalid_parameter_value or datetime_field_overflow then return jsonb_build_object('code','invalid');
end;
$$;

-- Called only by versions with a date selector. Keep the existing room RPC and
-- its first upcoming date unchanged for older apps and paginated messages.
create function public.native_chat_with_practice_dates(p_owner uuid,p_room uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  snapshot jsonb:=public.native_chat_with_exhibitions(p_owner,p_room,null,null);
  later jsonb;
  recent jsonb;
begin
  if snapshot->>'code' is distinct from 'ok' or snapshot#>>'{room,group}' is distinct from 'true' then return snapshot; end if;
  if snapshot#>>'{room,practice,id}' is not null then
    with dates as (
      select e.* from private.native_group_practices e
      where e.room_id=p_room and e.series_id is not null and e.starts_at>now() and e.cancelled_at is null
        and e.id<>(snapshot#>>'{room,practice,id}')::uuid
        and private.native_player_chat_account(e.created_by) and private.native_player_chat_unblocked(p_owner,e.created_by)
      order by e.starts_at limit 5
    )
    select jsonb_agg(jsonb_build_object(
      'id',e.id,'revision',e.revision,'startsAt',e.starts_at,'court',e.court,'capacity',e.capacity,
      'mine',roster.mine,'inCount',roster.going,'players',coalesce(roster.players,'[]'::jsonb),
      'queue',private.group_practice_queue(e.id,p_owner)) order by e.starts_at)
    into later from dates e cross join lateral (
      select max(r.response) filter(where r.player_id=p_owner) as mine,count(*) filter(where r.response='in') as going,
        jsonb_agg(jsonb_build_object('id',r.player_id,'name',private.native_player_chat_name(r.player_id))
          order by r.answered_at,r.player_id) filter(where r.response='in' and private.native_player_chat_unblocked(p_owner,r.player_id)) as players
      from private.native_group_practice_rsvps r where r.practice_id=e.id and private.native_player_chat_account(r.player_id)
    ) roster;
  end if;
  if snapshot#>>'{room,manage}'='true' then
    with played as (
      select id,starts_at,court from private.native_group_practices
      where room_id=p_room and created_by=p_owner and series_id is not null and cancelled_at is null
        and starts_at between now()-interval '30 days' and now()
      order by starts_at desc limit 6
    ), history as (
      select e.id,e.starts_at,e.court,jsonb_agg(jsonb_build_object(
        'id',r.player_id,'name',private.native_player_chat_name(r.player_id),'attended',r.attended)
        order by r.answered_at,r.player_id) as players
      from played e join private.native_group_practice_rsvps r on r.practice_id=e.id and r.response='in'
      where private.native_player_chat_account(r.player_id) and private.native_player_chat_unblocked(p_owner,r.player_id)
      group by e.id,e.starts_at,e.court
    )
    select jsonb_agg(jsonb_build_object('id',id,'startsAt',starts_at,'court',court,'players',players)
      order by starts_at desc) into recent from history;
  end if;
  return jsonb_set(snapshot,'{room,weekly}',jsonb_build_object(
    'later',coalesce(later,'[]'::jsonb),'attendance',coalesce(recent,'[]'::jsonb)));
end;
$$;

create function public.native_group_practice_attendance(p_owner uuid,p_room uuid,p_id uuid,
  p_player uuid,p_previous boolean,p_attended boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare chat public.internal_conversations;
begin
  select * into chat from public.internal_conversations where id=p_room for update;
  if not found or chat.related_entity_type is distinct from 'player_group' or chat.created_by_user_id is distinct from p_owner
     or not private.native_player_chat_account(p_owner) or not private.native_player_chat_visible(chat,p_owner)
    then return jsonb_build_object('code','forbidden'); end if;
  update private.native_group_practice_rsvps r set attended=p_attended
    from private.native_group_practices e
    where e.id=p_id and e.room_id=p_room and e.created_by=p_owner and e.series_id is not null and e.cancelled_at is null
      and e.starts_at between now()-interval '30 days' and now()
      and r.practice_id=e.id and r.player_id=p_player and r.response='in'
      and (r.attended is not distinct from p_previous or r.attended is not distinct from p_attended)
      and private.native_player_chat_account(p_player) and private.native_player_chat_unblocked(p_owner,p_player);
  if not found then return jsonb_build_object('code','stale'); end if;
  return jsonb_build_object('code','ok');
end;
$$;

-- A change to a later week must open that date, even with another practice pinned.
create or replace function private.native_group_practice_updates()
returns table(id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,
  conversation_id uuid,schedule_event_id uuid,read_at timestamptz,created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select n.id,n.recipient_profile_id,'schedule','Group practice changed',chat.subject,
    '/chats?room='||chat.id||case when event.series_id is null then '' else '&practice='||event.id end,
    chat.id,case when event.series_id is not null then event.id end,n.read_at,n.created_at
  from public.internal_notifications n
  join private.native_group_practice_change_notices notice on notice.notification_id=n.id
  join private.native_group_practices event on event.id=notice.practice_id
  join public.internal_conversations chat on chat.id=event.room_id and chat.id=n.conversation_id
  where n.recipient_profile_id=(select auth.uid()) and event.cancelled_at is null and event.starts_at>now()
    and n.actor_user_id=event.created_by and private.native_player_chat_account(event.created_by)
    and private.native_player_chat_account(n.recipient_profile_id)
    and private.native_player_chat_visible(chat,n.recipient_profile_id)
    and private.native_player_chat_unblocked(n.recipient_profile_id,event.created_by);
$$;

revoke all on function public.native_group_practice_weeks(uuid,uuid,uuid,timestamptz[],text,text,integer),
  public.native_chat_with_practice_dates(uuid,uuid),public.native_group_practice_attendance(uuid,uuid,uuid,uuid,boolean,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.native_group_practice_weeks(uuid,uuid,uuid,timestamptz[],text,text,integer),
  public.native_chat_with_practice_dates(uuid,uuid),public.native_group_practice_attendance(uuid,uuid,uuid,uuid,boolean,boolean)
  to service_role;
notify pgrst,'reload schema';
commit;
