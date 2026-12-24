begin;
set local lock_timeout='5s';

-- One next exhibition per personal group. Results belong to the participant
-- who wrote them. No team, competition, rating or practice rows are created.
create table private.player_exhibitions (
  id uuid primary key,
  room_id uuid not null references public.internal_conversations(id) on delete cascade,
  host uuid not null,
  starts_at timestamptz not null,
  club text not null check (club ~ '^[a-z0-9-]{1,80}$'),
  spots integer not null check (spots in (2,4)),
  cancelled boolean not null default false,
  unique (id,room_id),
  foreign key (room_id,host) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
create index player_exhibitions_by_chat on private.player_exhibitions(room_id,starts_at) where not cancelled;
create index player_exhibitions_host on private.player_exhibitions(room_id,host);

create table private.player_exhibition_entries (
  exhibition_id uuid not null,
  room_id uuid not null,
  player uuid not null,
  playing boolean not null,
  replied_at timestamptz not null default clock_timestamp(),
  score text check (length(score) between 3 and 64),
  won boolean,
  partner uuid references public.profiles(id) on delete set null,
  primary key (exhibition_id,player),
  foreign key (exhibition_id,room_id) references private.player_exhibitions(id,room_id) on delete cascade,
  foreign key (room_id,player) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade,
  check ((score is null and won is null and partner is null) or (playing and score is not null and won is not null))
);
create index player_exhibition_member on private.player_exhibition_entries(room_id,player);
create index player_exhibition_partner on private.player_exhibition_entries(partner) where partner is not null;
alter table private.player_exhibitions enable row level security;
alter table private.player_exhibition_entries enable row level security;
revoke all on private.player_exhibitions,private.player_exhibition_entries from public,anon,authenticated,service_role;

-- When someone leaves a chat, their membership FK releases the spot.
-- Wake only an active, upcoming match, never a private score change.
create function private.signal_released_exhibition_spot()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.playing and exists(select 1 from private.player_exhibitions g
    where g.id=old.exhibition_id and not g.cancelled and g.starts_at>now()) then
    insert into public.team_chat_signals as signal(conversation_id) values(old.room_id)
      on conflict(conversation_id) do update set revision=signal.revision+1,changed_at=clock_timestamp();
  end if;
  return old;
end;
$$;
revoke all on function private.signal_released_exhibition_spot() from public,anon,authenticated,service_role;
create trigger exhibition_spot_released after delete on private.player_exhibition_entries
  for each row execute function private.signal_released_exhibition_spot();

create function public.native_chat_exhibition_action(
  p_owner uuid,p_room uuid,p_id uuid,p_action text,p_starts timestamptz default null,p_club text default null,
  p_spots integer default null,p_playing boolean default null,p_partner uuid default null,p_score text default null,p_won boolean default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  chat public.internal_conversations;
  game private.player_exhibitions;
  mine private.player_exhibition_entries;
  players uuid[];
begin
  -- Membership changes and competing replies take this same lock.
  select * into chat from public.internal_conversations where id=p_room for update;
  if not found or chat.related_entity_type is distinct from 'player_group' or
    not private.native_player_chat_account(p_owner) or not private.native_player_chat_visible(chat,p_owner) then
    return jsonb_build_object('code','forbidden');
  end if;
  if p_id is null then return jsonb_build_object('code','invalid'); end if;
  select * into game from private.player_exhibitions where id=p_id and room_id=p_room;
  if p_action='exhibition_create' then
    if chat.created_by_user_id is distinct from p_owner then return jsonb_build_object('code','forbidden'); end if;
    if game.id is not null and not game.cancelled and game.starts_at=p_starts and game.club=p_club and game.spots=p_spots then
      return jsonb_build_object('code','ok');
    end if;
    if p_starts is null or p_starts<=now() or p_starts>now()+interval '365 days' or
      p_club is null or p_club !~ '^[a-z0-9-]{1,80}$' or p_spots is null or p_spots not in (2,4) then
      return jsonb_build_object('code','invalid');
    end if;
    if exists(select 1 from private.player_exhibitions where room_id=p_room and not cancelled and starts_at>now()) then
      return jsonb_build_object('code','stale');
    end if;
    insert into private.player_exhibitions(id,room_id,host,starts_at,club,spots)
      values(p_id,p_room,p_owner,p_starts,p_club,p_spots) on conflict do nothing;
    if not found then return jsonb_build_object('code','stale'); end if;
    insert into private.player_exhibition_entries(exhibition_id,room_id,player,playing) values(p_id,p_room,p_owner,true);
  elsif game.id is null or not private.native_player_chat_account(game.host) or not private.native_player_chat_unblocked(p_owner,game.host) then
    return jsonb_build_object('code','stale');
  elsif p_action='exhibition_cancel' then
    if game.host<>p_owner then return jsonb_build_object('code','forbidden'); end if;
    if game.cancelled then return jsonb_build_object('code','ok'); end if;
    if game.starts_at<=now() then return jsonb_build_object('code','stale'); end if;
    update private.player_exhibitions set cancelled=true where id=p_id;
  else
    if game.cancelled then return jsonb_build_object('code','stale'); end if;
    select * into mine from private.player_exhibition_entries where exhibition_id=p_id and player=p_owner;
    select array(select player from private.player_exhibition_entries where exhibition_id=p_id and playing) into players;
    if p_action='exhibition_reply' then
      if game.starts_at<=now() then return jsonb_build_object('code','stale'); end if;
      if p_playing is null then return jsonb_build_object('code','invalid'); end if;
      if mine.playing=p_playing then return jsonb_build_object('code','ok'); end if;
      if p_playing and cardinality(players)>=game.spots then return jsonb_build_object('code','full'); end if;
      if p_playing and exists(select 1 from unnest(players) u where not private.native_player_chat_unblocked(p_owner,u)) then
        return jsonb_build_object('code','unavailable');
      end if;
      insert into private.player_exhibition_entries(exhibition_id,room_id,player,playing)
        values(p_id,p_room,p_owner,p_playing) on conflict(exhibition_id,player)
        do update set playing=excluded.playing,replied_at=clock_timestamp();
    elsif p_action in ('exhibition_score','exhibition_clear') then
      if game.starts_at>now() or mine.playing is not true then return jsonb_build_object('code','stale'); end if;
      if p_action='exhibition_clear' then
        update private.player_exhibition_entries set score=null,won=null,partner=null where player=p_owner and exhibition_id=p_id;
      else
        if cardinality(players)<>game.spots or exists(select 1 from unnest(players) u
          where not private.native_player_chat_account(u) or not private.native_player_chat_unblocked(p_owner,u)) then
          return jsonb_build_object('code','stale');
        end if;
        if (game.spots=4 and (p_partner is null or p_partner=p_owner or not p_partner=any(players))) or
          (game.spots=2 and p_partner is not null) or p_won is null or p_score is null or
          p_score !~ '^[0-9]{1,2}-[0-9]{1,2}(, [0-9]{1,2}-[0-9]{1,2}){0,2}$' then
          return jsonb_build_object('code','invalid');
        end if;
        update private.player_exhibition_entries set score=p_score,won=p_won,partner=p_partner where player=p_owner and exhibition_id=p_id;
      end if;
      -- A private result must not produce a group notification or activity signal.
      return jsonb_build_object('code','ok');
    else return jsonb_build_object('code','invalid');
    end if;
  end if;
  insert into public.team_chat_signals as signal(conversation_id) values(p_room)
    on conflict(conversation_id) do update set revision=signal.revision+1,changed_at=clock_timestamp();
  return jsonb_build_object('code','ok');
end;
$$;

-- Read alongside the ordinary chat in one snapshot. Only expose the viewer's
-- own recent results, with the record for that exact singles or doubles matchup.
create function public.native_chat_with_exhibitions(p_owner uuid,p_room uuid,p_before_at timestamptz,p_before_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  snapshot jsonb := public.native_player_chat_room_with_practice(p_owner,p_room,p_before_at,p_before_id);
  cards jsonb;
begin
  if snapshot->>'code' is distinct from 'ok' or snapshot#>>'{room,group}' is distinct from 'true' or
    p_before_at is not null or p_before_id is not null then return snapshot; end if;
  with games as (
    select g.*,mine.playing,mine.score,mine.partner,mine.won,
      array(select e.player from private.player_exhibition_entries e where e.exhibition_id=g.id and e.playing order by e.player) as roster
    from private.player_exhibitions g left join private.player_exhibition_entries mine on mine.exhibition_id=g.id and mine.player=p_owner
    where g.room_id=p_room and not g.cancelled and (g.starts_at>now() or mine.playing)
      and private.native_player_chat_account(g.host) and private.native_player_chat_unblocked(p_owner,g.host)
  ), visible as (
    select *,count(*) filter(where won) over matchup wins,count(*) filter(where not won) over matchup losses
    from games where starts_at>now() or (cardinality(roster)=spots and not exists(select 1 from unnest(roster) u
      where not private.native_player_chat_account(u) or not private.native_player_chat_unblocked(p_owner,u)))
    window matchup as (partition by roster,partner)
    order by starts_at desc,id limit 6
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',g.id,'startsAt',g.starts_at,'upcoming',g.starts_at>now(),'clubId',g.club,'spots',g.spots,
    'playing',g.playing,'count',cardinality(g.roster),'players',(
      select coalesce(jsonb_agg(jsonb_build_object('id',e.player,'name',private.native_player_chat_name(e.player)) order by e.replied_at,e.player),'[]'::jsonb)
      from private.player_exhibition_entries e where e.exhibition_id=g.id and e.playing
        and private.native_player_chat_account(e.player) and private.native_player_chat_unblocked(p_owner,e.player)),
    'result',case when g.score is not null then jsonb_build_object('score',g.score,'partner',g.partner,'wins',g.wins,'losses',g.losses) end
  ) order by g.starts_at desc,g.id),'[]'::jsonb) into cards from visible g;
  return jsonb_set(snapshot,'{room,exhibitions}',cards);
end;
$$;

revoke all on function public.native_chat_with_exhibitions(uuid,uuid,timestamptz,uuid),
  public.native_chat_exhibition_action(uuid,uuid,uuid,text,timestamptz,text,integer,boolean,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.native_chat_with_exhibitions(uuid,uuid,timestamptz,uuid),
  public.native_chat_exhibition_action(uuid,uuid,uuid,text,timestamptz,text,integer,boolean,uuid,text,boolean) to service_role;

notify pgrst,'reload schema';
commit;
