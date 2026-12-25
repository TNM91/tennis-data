begin;
set local lock_timeout='5s';

-- One private row per player and practice, either a queue ticket or a reminder.
-- A queue position is never an RSVP. Membership removal also removes its ticket.
create table private.group_practice_alerts (
  id uuid primary key default gen_random_uuid(),
  practice_id uuid not null,
  room_id uuid not null,
  player uuid not null,
  kind text not null check (kind in ('wait','reminder')),
  joined_at timestamptz not null default clock_timestamp(),
  due_at timestamptz,
  ends_at timestamptz,
  read_at timestamptz,
  unique(practice_id,player),
  foreign key(practice_id,room_id) references private.native_group_practices(id,room_id) on delete cascade,
  foreign key(room_id,player) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
create index group_practice_alerts_due on private.group_practice_alerts(player,due_at) where due_at is not null;
create index group_practice_alerts_member on private.group_practice_alerts(room_id,player);
alter table private.group_practice_alerts enable row level security;
revoke all on private.group_practice_alerts from public,anon,authenticated,service_role;

-- The room lock serializes offers, edits and claims. Precompute later windows so
-- a missed offer passes to the next player even if nobody opens the app.
create function private.reflow_group_practice(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
  event private.native_group_practices;
  ticket private.group_practice_alerts;
  free integer;
  available timestamptz[];
  lane integer;
  first_at timestamptz;
  last_at timestamptz;
begin
  select e.* into event from private.native_group_practices e join public.internal_conversations c on c.id=e.room_id
    where e.id=p_id and e.cancelled_at is null and e.starts_at>now() and c.status='open' for update of c;
  if not found then return; end if;
  select greatest(0,event.capacity-count(*)::integer) into free from private.native_group_practice_rsvps r
    where r.practice_id=p_id and r.response='in' and private.native_player_chat_account(r.player_id);
  available:=array_fill(now(),array[free]);
  for ticket in select * from private.group_practice_alerts a
    where a.practice_id=p_id and a.kind='wait' and (a.ends_at is null or a.ends_at>now())
    order by a.joined_at,a.id
  loop
    first_at:=null;
    last_at:=null;
    if free>0 and private.native_player_chat_account(ticket.player) and private.native_player_chat_unblocked(ticket.player,event.created_by) then
      select i into lane from generate_subscripts(available,1) i order by available[i],i limit 1;
      if available[lane]<event.starts_at then
        first_at:=available[lane];
        -- Keep a live deadline when another player joins or a different spot opens.
        if ticket.due_at<=now() and first_at=now() then first_at:=ticket.due_at; end if;
        last_at:=least(first_at+interval '30 minutes',event.starts_at);
        available[lane]:=last_at;
      end if;
    end if;
    if (ticket.due_at,ticket.ends_at) is distinct from (first_at,last_at) then
      update private.group_practice_alerts set due_at=first_at,ends_at=last_at,
        read_at=case when first_at=due_at then read_at end where id=ticket.id;
    end if;
  end loop;
end;
$$;

create function private.sync_group_practice_alerts() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  event private.native_group_practices;
  who uuid;
begin
  if tg_table_name='native_group_practices' then
    event:=new;
    if event.cancelled_at is not null then
      delete from private.group_practice_alerts where practice_id=event.id;
      return null;
    end if;
    if event.starts_at is distinct from old.starts_at then
      update private.group_practice_alerts set id=gen_random_uuid(),read_at=null,
        due_at=greatest(now(),event.starts_at-interval '2 hours') where practice_id=event.id and kind='reminder';
    end if;
  elsif tg_table_name='group_practice_alerts' then
    if old.kind='wait' and old.ends_at>now() then perform private.reflow_group_practice(old.practice_id); end if;
    return null;
  else
    who:=coalesce(new.player_id,old.player_id);
    select * into event from private.native_group_practices where id=coalesce(new.practice_id,old.practice_id)
      and cancelled_at is null and starts_at>now();
    if not found then return null; end if;
    if tg_op<>'DELETE' and new.response='in' then
      insert into private.group_practice_alerts(practice_id,room_id,player,kind,due_at)
        values(event.id,event.room_id,who,'reminder',greatest(now(),event.starts_at-interval '2 hours'))
        on conflict(practice_id,player) do update set id=excluded.id,kind='reminder',due_at=excluded.due_at,ends_at=null,read_at=null;
    else
      delete from private.group_practice_alerts where practice_id=event.id and player=who;
    end if;
  end if;
  perform private.reflow_group_practice(event.id);
  return null;
end;
$$;
revoke all on function private.reflow_group_practice(uuid),private.sync_group_practice_alerts() from public,anon,authenticated,service_role;
create trigger group_practice_timing after update of starts_at,capacity,cancelled_at on private.native_group_practices
  for each row execute function private.sync_group_practice_alerts();
create trigger group_practice_signup after insert or update of response or delete on private.native_group_practice_rsvps
  for each row execute function private.sync_group_practice_alerts();
create trigger group_practice_ticket_removed after delete on private.group_practice_alerts
  for each row when (old.kind='wait') execute function private.sync_group_practice_alerts();

insert into private.group_practice_alerts(practice_id,room_id,player,kind,due_at)
select e.id,e.room_id,r.player_id,'reminder',greatest(now(),e.starts_at-interval '2 hours')
from private.native_group_practices e join private.native_group_practice_rsvps r on r.practice_id=e.id
where r.response='in' and e.cancelled_at is null and e.starts_at>now() on conflict do nothing;

create function private.group_practice_queue(p_id uuid,p_viewer uuid) returns jsonb
language sql stable set search_path='' as $$
  with queue as (
    select a.*,row_number() over(order by a.joined_at,a.id) as place
    from private.group_practice_alerts a join private.native_group_practices e on e.id=a.practice_id
    where a.practice_id=p_id and a.kind='wait' and (a.ends_at is null or a.ends_at>now())
      and private.native_player_chat_account(a.player) and private.native_player_chat_unblocked(a.player,e.created_by)
  )
  select jsonb_build_object('waiting',count(*),'held',count(*) filter(where due_at<=now()),
    'mine',(select jsonb_build_object('ticket',id,'position',place,'until',case when due_at<=now() then ends_at end)
      from queue where player=p_viewer)) from queue;
$$;
revoke all on function private.group_practice_queue(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function public.native_player_chat_room_with_practice(p_owner uuid,p_room uuid,p_before_at timestamptz,p_before_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  snapshot jsonb := public.native_player_chats_read(p_owner,p_room,p_before_at,p_before_id);
  practice jsonb;
  poll jsonb;
begin
  if snapshot->>'code' is distinct from 'ok' or snapshot#>>'{room,group}' is distinct from 'true' then return snapshot; end if;
  select jsonb_build_object(
    'id',event.id,'revision',event.revision,'startsAt',event.starts_at,'court',event.court,'capacity',event.capacity,
    'mine',max(r.response) filter (where r.player_id=p_owner),
    'inCount',count(*) filter (where r.response='in'),
    'players',coalesce(jsonb_agg(jsonb_build_object('id',r.player_id,'name',private.native_player_chat_name(r.player_id))
      order by r.answered_at,r.player_id) filter (where r.response='in' and private.native_player_chat_unblocked(p_owner,r.player_id)),
      '[]'::jsonb)
  ) into practice
  from private.native_group_practices event
  left join private.native_group_practice_rsvps r on r.practice_id=event.id and private.native_player_chat_account(r.player_id)
  where event.room_id=p_room and event.cancelled_at is null and event.starts_at>now()
    and private.native_player_chat_account(event.created_by)
    and private.native_player_chat_unblocked(p_owner,event.created_by)
  group by event.id order by event.starts_at limit 1;
  if practice is not null and p_before_at is null and p_before_id is null then
    practice:=practice||jsonb_build_object('queue',private.group_practice_queue((practice->>'id')::uuid,p_owner));
  end if;
  snapshot := jsonb_set(snapshot,'{room,practice}',coalesce(practice,'null'::jsonb));
  if practice is not null or p_before_at is not null or p_before_id is not null then return snapshot; end if;
  with current_poll as (
    select * from private.group_practice_polls p where p.room_id=p_room and not p.closed
      and now()<any(p.starts) and private.native_player_chat_account(p.creator)
      and private.native_player_chat_unblocked(p_owner,p.creator)
  ), votes as (
    select v.* from private.group_practice_votes v join current_poll p on p.id=v.poll_id
    where private.native_player_chat_account(v.player) and private.native_player_chat_unblocked(p_owner,v.player)
      and private.native_player_chat_unblocked(p.creator,v.player)
  )
  select jsonb_build_object(
    'id',p.id,'court',p.court,'capacity',p.capacity,'replies',(select count(*) from votes),
    'voted',exists(select from votes where player=p_owner),
    'options',(select jsonb_agg(jsonb_build_object(
      'startsAt',t,'count',(select count(*) from votes where t=any(starts)),
      'mine',exists(select from votes where player=p_owner and t=any(starts))
    ) order by t) from unnest(p.starts) t where t>now())
  ) into poll from current_poll p;
  return jsonb_set(snapshot,'{room,practicePoll}',coalesce(poll,'null'::jsonb));
end;
$$;

create or replace function public.native_group_practice_action(
  p_owner uuid,p_room uuid,p_id uuid,p_action text,p_starts_at timestamptz,p_court text,p_capacity integer,p_response text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  chat public.internal_conversations;
  event private.native_group_practices;
  existing_reply text;
  queue jsonb;
begin
  if p_id is null or not private.native_player_chat_account(p_owner) then return jsonb_build_object('code','forbidden'); end if;
  -- Use the same room lock as player-chat membership changes. Only one player
  -- can take the last spot and removed players lose their sign-up atomically.
  select * into chat from public.internal_conversations where id=p_room for update;
  if not found or chat.related_entity_type<>'player_group' or not private.native_player_chat_visible(chat,p_owner) then
    return jsonb_build_object('code','forbidden');
  end if;
  if p_action in ('practice_create','practice_cancel') and chat.created_by_user_id is distinct from p_owner then
    return jsonb_build_object('code','forbidden');
  end if;
  select * into event from private.native_group_practices where id=p_id and room_id=p_room;
  if p_action='practice_create' then
    if event.id is not null then
      if event.starts_at=p_starts_at and event.court=p_court and event.capacity=p_capacity and event.cancelled_at is null then
        return jsonb_build_object('code','ok');
      end if;
      return jsonb_build_object('code','stale');
    end if;
    if p_starts_at is null or p_starts_at<=now() or p_starts_at>now()+interval '365 days' or
      p_court is null or length(btrim(p_court)) not between 1 and 120 or p_court ~ '[[:cntrl:]]' or
      p_capacity is null or p_capacity not between 2 and 32 then return jsonb_build_object('code','invalid'); end if;
    if exists(select 1 from private.native_group_practices e where e.room_id=p_room and e.cancelled_at is null and e.starts_at>now()) then
      return jsonb_build_object('code','stale');
    end if;
    insert into private.native_group_practices(id,room_id,created_by,starts_at,court,capacity)
      values(p_id,p_room,p_owner,p_starts_at,p_court,p_capacity) on conflict(id) do nothing;
    if not found then return jsonb_build_object('code','stale'); end if;
  elsif p_action='practice_cancel' then
    if event.cancelled_at is not null then return jsonb_build_object('code','ok'); end if;
    if event.id is null or event.starts_at<=now() then return jsonb_build_object('code','stale'); end if;
    update private.native_group_practices set cancelled_at=now() where id=event.id;
  elsif p_action='practice_reply' then
    if event.id is null or event.cancelled_at is not null or event.starts_at<=now() or
      not private.native_player_chat_account(event.created_by) then return jsonb_build_object('code','stale'); end if;
    if p_response is null or p_response not in ('in','out') then return jsonb_build_object('code','invalid'); end if;
    select response into existing_reply from private.native_group_practice_rsvps where practice_id=event.id and player_id=p_owner;
    if existing_reply=p_response then return jsonb_build_object('code','ok'); end if;
    -- A legacy client may still see a vacancy while somebody else's offer is live.
    if p_response='in' then
      if not private.native_player_chat_unblocked(p_owner,event.created_by) then
        return jsonb_build_object('code','stale');
      end if;
      queue:=private.group_practice_queue(event.id,p_owner);
      if (queue->>'held')::integer>0 and queue#>>'{mine,until}' is null and
        (select count(*) from private.native_group_practice_rsvps r where r.practice_id=event.id
          and r.response='in' and private.native_player_chat_account(r.player_id))+(queue->>'held')::integer>=event.capacity
        then return jsonb_build_object('code','full'); end if;
    end if;
    if p_response='in' and (select count(*) from private.native_group_practice_rsvps r
      where r.practice_id=event.id and r.response='in' and private.native_player_chat_account(r.player_id))>=event.capacity then
      return jsonb_build_object('code','full');
    end if;
    insert into private.native_group_practice_rsvps(practice_id,room_id,player_id,response) values(event.id,p_room,p_owner,p_response)
      on conflict(practice_id,player_id) do update set response=excluded.response,answered_at=clock_timestamp();
  else
    return jsonb_build_object('code','invalid');
  end if;
  insert into public.team_chat_signals as signal(conversation_id) values(p_room)
    on conflict(conversation_id) do update set revision=signal.revision+1,changed_at=clock_timestamp();
  return jsonb_build_object('code','ok');
end;
$$;

create function public.native_group_practice_waitlist(
  p_owner uuid,p_room uuid,p_id uuid,p_action text,p_revision uuid,p_ticket uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  chat public.internal_conversations;
  event private.native_group_practices;
  ticket private.group_practice_alerts;
  queue jsonb;
  attending integer;
begin
  select * into chat from public.internal_conversations where id=p_room for update;
  if not found or chat.related_entity_type is distinct from 'player_group' or p_owner is null
      or not private.native_player_chat_account(p_owner) or not private.native_player_chat_visible(chat,p_owner)
    then return jsonb_build_object('code','forbidden'); end if;
  select * into event from private.native_group_practices where id=p_id and room_id=p_room
    and starts_at>now() and cancelled_at is null and revision=p_revision;
  if not found or not private.native_player_chat_account(event.created_by)
      or not private.native_player_chat_unblocked(p_owner,event.created_by)
    then return jsonb_build_object('code','stale'); end if;
  select * into ticket from private.group_practice_alerts where practice_id=p_id and player=p_owner;
  if p_action='practice_wait' and p_ticket is null then
    if ticket.kind='reminder' then return jsonb_build_object('code','stale'); end if;
    if ticket.kind='wait' and (ticket.ends_at is null or ticket.ends_at>now()) then return jsonb_build_object('code','ok'); end if;
    queue:=private.group_practice_queue(p_id,p_owner);
    select count(*) into attending from private.native_group_practice_rsvps r where r.practice_id=p_id
      and r.response='in' and private.native_player_chat_account(r.player_id);
    if attending+(queue->>'held')::integer<event.capacity then return jsonb_build_object('code','open'); end if;
    delete from private.group_practice_alerts where id=ticket.id;
    insert into private.group_practice_alerts(practice_id,room_id,player,kind) values(p_id,p_room,p_owner,'wait');
    perform private.reflow_group_practice(p_id);
  elsif p_action='practice_leave_queue' and p_ticket is not null then
    if ticket.id is null then return jsonb_build_object('code','ok'); end if;
    if ticket.kind<>'wait' or ticket.id<>p_ticket then return jsonb_build_object('code','stale'); end if;
    delete from private.group_practice_alerts where id=ticket.id;
  elsif p_action='practice_claim' and p_ticket is not null then
    if ticket.kind='reminder' then return jsonb_build_object('code','ok'); end if;
    if ticket.id is distinct from p_ticket or ticket.due_at is null or ticket.due_at>now() or ticket.ends_at<=now()
      then return jsonb_build_object('code','stale'); end if;
    return public.native_group_practice_action(p_owner,p_room,p_id,'practice_reply',null,null,null,'in');
  else return jsonb_build_object('code','invalid');
  end if;
  insert into public.team_chat_signals as signal(conversation_id) values(p_room)
    on conflict(conversation_id) do update set revision=signal.revision+1,changed_at=clock_timestamp();
  return jsonb_build_object('code','ok');
end;
$$;
revoke all on function public.native_group_practice_waitlist(uuid,uuid,uuid,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.native_group_practice_waitlist(uuid,uuid,uuid,text,uuid,uuid) to service_role;

create function private.group_practice_updates()
returns table(id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,
  conversation_id uuid,schedule_event_id uuid,read_at timestamptz,created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select a.id,a.player,'schedule',
    case a.kind when 'wait' then 'Practice spot available' else 'Group practice coming up' end,
    c.subject||' · '||to_char(e.starts_at at time zone 'America/Chicago','Dy Mon FMDD, FMHH12:MI AM')||' CT · '||e.court||
      case a.kind when 'wait' then ' · Claim by '||to_char(a.ends_at at time zone 'America/Chicago','FMHH12:MI AM')||' CT' else '' end,
    '/chats?room='||a.room_id||'&practice='||e.id,a.room_id,e.id,a.read_at,a.due_at
  from private.group_practice_alerts a join private.native_group_practices e on e.id=a.practice_id
  join public.internal_conversations c on c.id=a.room_id
  join public.internal_conversation_participants p on p.conversation_id=a.room_id and p.profile_id=a.player
  left join public.internal_notification_preferences prefs on prefs.profile_id=a.player
  where a.player=(select auth.uid()) and a.due_at<=now() and (a.ends_at is null or a.ends_at>now())
    and e.cancelled_at is null and e.starts_at>now() and not p.muted and coalesce(prefs.schedule_alerts_enabled,true)
    and c.related_entity_type='player_group' and private.native_player_chat_visible(c,a.player)
    and private.native_player_chat_account(a.player) and private.native_player_chat_account(e.created_by)
    and private.native_player_chat_unblocked(a.player,e.created_by);
$$;
create function private.mark_group_practice_alerts_read(p_ids uuid[])
returns void language sql security definer set search_path='' as $$
  update private.group_practice_alerts a set read_at=now()
    where a.player=(select auth.uid()) and a.read_at is null and a.id=any(p_ids)
      and a.id in (select visible.id from private.group_practice_updates() visible);
$$;
revoke all on function private.group_practice_updates(),private.mark_group_practice_alerts_read(uuid[]) from public,anon,authenticated,service_role;
grant execute on function private.group_practice_updates(),private.mark_group_practice_alerts_read(uuid[]) to authenticated;

do $view$
declare definition text := rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass), ';' || chr(10) || ' ');
begin
  execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
    || definition || ' union all select * from private.group_practice_updates()';
end $view$;

create or replace function public.native_first_party_mark_updates_read(p_ids uuid[])
returns table (id uuid, recipient_profile_id uuid, read_at timestamptz)
language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare
  owner_id uuid := auth.uid();
  requested integer := cardinality(p_ids);
begin
  if owner_id is null or p_ids is null or requested not between 1 and 100
    or requested <> (select count(distinct item) from unnest(p_ids) as ids(item)) then
    raise exception 'Invalid update IDs' using errcode = '22023';
  end if;

  if requested <> (select count(*) from public.native_first_party_updates visible where visible.id = any(p_ids)) then
    raise exception 'Updates changed. Refresh before trying again.' using errcode = 'P0001';
  end if;

  update public.internal_notifications n
  set read_at = now()
  where n.recipient_profile_id = owner_id and n.read_at is null and n.id = any(p_ids)
    and exists (select 1 from public.native_first_party_updates visible where visible.id = n.id);

  perform private.mark_native_chat_hit_reminders_read(p_ids);
  perform private.mark_cover_expiry_read(p_ids);
  perform private.mark_exhibition_alerts_read(p_ids);
  perform private.mark_group_practice_alerts_read(p_ids);

  return query
    select visible.id, visible.recipient_profile_id, visible.read_at
    from public.native_first_party_updates visible
    where visible.id = any(p_ids) and visible.read_at is not null;
  if (select count(*) from public.native_first_party_updates visible where visible.id = any(p_ids) and visible.read_at is not null) <> requested then
    raise exception 'Updates changed. Refresh before trying again.' using errcode = 'P0001';
  end if;
end;
$$;

notify pgrst,'reload schema';
commit;
