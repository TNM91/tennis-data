begin;
set local lock_timeout='5s';

create table private.group_practice_polls (
  id uuid primary key,
  room_id uuid not null,
  creator uuid not null,
  court text not null check (length(btrim(court)) between 1 and 120 and court !~ '[[:cntrl:]]'),
  capacity integer not null check (capacity between 2 and 32),
  starts timestamptz[] not null check (cardinality(starts) between 2 and 3),
  closed boolean not null default false,
  chosen timestamptz,
  unique(id,room_id),
  foreign key (room_id,creator) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
create unique index group_practice_poll_open on private.group_practice_polls(room_id) where not closed;
create index group_practice_poll_creator on private.group_practice_polls(room_id,creator);
create table private.group_practice_votes (
  poll_id uuid not null,
  room_id uuid not null,
  player uuid not null,
  starts timestamptz[] not null check (cardinality(starts)<=3),
  primary key(poll_id,player),
  foreign key(poll_id,room_id) references private.group_practice_polls(id,room_id) on delete cascade,
  foreign key(room_id,player) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
create index group_practice_vote_member on private.group_practice_votes(room_id,player);
alter table private.group_practice_polls enable row level security;
alter table private.group_practice_votes enable row level security;
revoke all on private.group_practice_polls,private.group_practice_votes from public,anon,authenticated,service_role;

-- Older clients can still post a practice. Retire the open poll in that same transaction.
create function private.close_group_poll_on_practice() returns trigger
language plpgsql security definer set search_path='' as $$
declare retired uuid;
begin
  update private.group_practice_polls set closed=true,chosen=case when id=new.id then new.starts_at end
    where room_id=new.room_id and not closed returning id into retired;
  if found then delete from private.group_practice_votes where poll_id=retired; end if;
  return new;
end;
$$;
revoke all on function private.close_group_poll_on_practice() from public,anon,authenticated,service_role;
create trigger close_poll_on_practice after insert on private.native_group_practices
  for each row execute function private.close_group_poll_on_practice();

-- Keep the room snapshot used by both practice and exhibition clients. Only the
-- signed-in member's selections and anonymous totals leave the database.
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
  group by event.id order by event.starts_at limit 1;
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

create function public.native_group_practice_poll(
  p_owner uuid,p_room uuid,p_id uuid,p_action text,p_starts timestamptz[],p_court text,p_capacity integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  chat public.internal_conversations;
  poll private.group_practice_polls;
begin
  select * into chat from public.internal_conversations where id=p_room for update;
  if not found or p_owner is null or chat.related_entity_type is distinct from 'player_group'
      or not private.native_player_chat_account(p_owner) or not private.native_player_chat_visible(chat,p_owner)
      or (p_action<>'poll_vote' and chat.created_by_user_id is distinct from p_owner)
    then return jsonb_build_object('code','forbidden'); end if;
  if p_id is null or p_starts is null or cardinality(p_starts)>3
      or (cardinality(p_starts)>0 and (array_ndims(p_starts)<>1 or array_lower(p_starts,1)<>1))
      or exists(select from unnest(p_starts) with ordinality as slot(t,i)
        where t is null or not isfinite(t) or date_trunc('minute',t)<>t or t<=p_starts[i-1])
    then return jsonb_build_object('code','invalid'); end if;
  select * into poll from private.group_practice_polls where id=p_id and room_id=p_room;
  if p_action='poll_create' then
    if poll.id is not null then
      if not poll.closed and (poll.creator,poll.starts,poll.court,poll.capacity)=(p_owner,p_starts,p_court,p_capacity)
        then return jsonb_build_object('code','ok'); end if;
      return jsonb_build_object('code','stale');
    end if;
    if cardinality(p_starts)<2 or p_starts[1]<=now() or now()+interval '365 days'<any(p_starts)
        or p_court is null or length(btrim(p_court)) not between 1 and 120 or p_court ~ '[[:cntrl:]]'
        or p_capacity is null or p_capacity not between 2 and 32 then return jsonb_build_object('code','invalid'); end if;
    if exists(select from private.native_group_practices where room_id=p_room and cancelled_at is null and starts_at>now())
        or exists(select from private.group_practice_polls where room_id=p_room and not closed and now()<any(starts))
      then return jsonb_build_object('code','stale'); end if;
    delete from private.group_practice_polls where room_id=p_room and not closed;
    insert into private.group_practice_polls(id,room_id,creator,court,capacity,starts)
      values(p_id,p_room,p_owner,p_court,p_capacity,p_starts) on conflict do nothing;
    if not found then return jsonb_build_object('code','stale'); end if;
  else
    if p_court is not null or p_capacity is not null then return jsonb_build_object('code','invalid'); end if;
    if poll.id is null or not private.native_player_chat_account(poll.creator)
        or not private.native_player_chat_unblocked(p_owner,poll.creator)
      then return jsonb_build_object('code','stale'); end if;
    if poll.closed then
      if (p_action='poll_post' and cardinality(p_starts)=1 and poll.chosen=p_starts[1])
          or (p_action='poll_cancel' and poll.chosen is null and cardinality(p_starts)=0)
        then return jsonb_build_object('code','ok'); end if;
      return jsonb_build_object('code','stale');
    end if;
    if not (now()<any(poll.starts)) or not (p_starts<@poll.starts) or now()>=any(p_starts)
      then return jsonb_build_object('code','stale'); end if;
    if p_action='poll_vote' then
      insert into private.group_practice_votes as v(poll_id,room_id,player,starts)
        values(p_id,p_room,p_owner,p_starts)
        on conflict(poll_id,player) do update set starts=excluded.starts where v.starts<>excluded.starts;
      if not found then return jsonb_build_object('code','ok'); end if;
    elsif p_action='poll_post' and cardinality(p_starts)=1 then
      -- Votes are availability only. Keep the usual separate, capacity-limited RSVP.
      return public.native_group_practice_action(p_owner,p_room,p_id,'practice_create',p_starts[1],poll.court,poll.capacity,null);
    elsif p_action='poll_cancel' and cardinality(p_starts)=0 then
      update private.group_practice_polls set closed=true where id=p_id;
      delete from private.group_practice_votes where poll_id=p_id;
    else return jsonb_build_object('code','invalid');
    end if;
  end if;
  insert into public.team_chat_signals as signal(conversation_id) values(p_room)
    on conflict(conversation_id) do update set revision=signal.revision+1,changed_at=clock_timestamp();
  return jsonb_build_object('code','ok');
end;
$$;
revoke all on function public.native_group_practice_poll(uuid,uuid,uuid,text,timestamptz[],text,integer) from public,anon,authenticated;
grant execute on function public.native_group_practice_poll(uuid,uuid,uuid,text,timestamptz[],text,integer) to service_role;
notify pgrst,'reload schema';
commit;
