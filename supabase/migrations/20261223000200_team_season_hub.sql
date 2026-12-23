begin;
set local lock_timeout = '5s';

-- Linking a spreadsheet entry never creates membership or changes team roles.
create table private.season_connections (
  contact_id uuid primary key references private.captain_roster(id) on delete cascade,
  room_id uuid not null,
  member_id uuid,
  invited boolean not null default false,
  unique (room_id, member_id),
  foreign key (room_id, member_id) references public.internal_conversation_participants(conversation_id, profile_id) on delete cascade
);
create table private.season_feeds (
  room_id uuid not null,
  owner_id uuid not null,
  team text not null,
  league text not null,
  flight text not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  stamp uuid not null default gen_random_uuid(),
  primary key (room_id, owner_id),
  foreign key (room_id, owner_id) references public.internal_conversation_participants(conversation_id, profile_id) on delete cascade
);
alter table private.season_connections enable row level security;
alter table private.season_feeds enable row level security;
revoke all on private.season_connections, private.season_feeds from public, anon, authenticated, service_role;

create function private.season_members(r uuid, team text, league text, flight_name text)
returns table (id uuid, display_name text) language sql stable set search_path='' as $$
  select p.id, coalesce(nullif(left(btrim(regexp_replace(p.message_display_name,'[[:cntrl:]]','','g')),100),''),
    'Teammate '||upper(right(p.id::text,4)))
  from public.internal_conversation_participants m join public.profiles p on m.profile_id=p.id
  where m.conversation_id=r and exists (
    select from public.team_profile_links l where l.profile_user_id=m.profile_id and l.team_name=team
      and l.league_name=league and l.flight=flight_name and l.status='accepted' and l.archived_at is null
      and l.source_type in ('manual_invite','tiq_entry'))
  and not exists (select from public.team_room_member_removals x where x.conversation_id=r and x.profile_id=m.profile_id)
$$;
revoke all on function private.season_members(uuid,text,text,text) from public,anon,authenticated;

create function public.team_season_hub(p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,p_change jsonb)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
  op text:=p_change->>'kind';
  dates jsonb;
  roster jsonb;
  current_stamp uuid;
  rec_id uuid;
  target uuid;
  linked uuid;
  sent boolean;
  batch jsonb:=p_change->'answers';
begin
  if op is null or op not in ('answers','feed','rotate','revoke','desk','connect','disconnect','invite-status')
    then return '400'; end if;
  -- The schedule RPC locks this conversation, validates its identity and excludes removed members.
  dates:=public.team_season_action(p_owner,p_room,p_team,p_league,p_flight,false,'{"kind":"list"}');
  if jsonb_typeof(dates)<>'array' then return dates; end if;
  if not exists (select from private.season_members(p_room,p_team,p_league,p_flight) where id=p_owner)
    then return '403'; end if;

  if op in ('feed','rotate','revoke') then
    select stamp into current_stamp from private.season_feeds where room_id=p_room and owner_id=p_owner;
    if op<>'feed' and current_stamp is distinct from (p_change->>'stamp')::uuid then return '409'; end if;
    if op='rotate' then
      insert into private.season_feeds(room_id,owner_id,team,league,flight,token_hash)
        values(p_room,p_owner,p_team,p_league,p_flight,p_change->>'hash')
        on conflict(room_id,owner_id) do update set token_hash=excluded.token_hash,stamp=excluded.stamp,
          team=excluded.team,league=excluded.league,flight=excluded.flight returning stamp into current_stamp;
    elsif op='revoke' then
      delete from private.season_feeds where room_id=p_room and owner_id=p_owner;
      current_stamp:=null;
    end if;
    return jsonb_build_object('stamp',current_stamp);
  end if;

  if op='answers' then
    if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch) not between 1 and 52
       or (select count(distinct (a->>'id')::uuid) from jsonb_array_elements(batch) a)<>jsonb_array_length(batch)
       or exists (select from jsonb_array_elements(batch) a where coalesce(a->>'choice','') not in ('in','maybe','out'))
      then return '400'; end if;
    -- Check every fixture and the prior answer before writing any of the changes.
    if exists (
      select from jsonb_array_elements(batch) a
      left join public.team_season_dates d on d.room_id=p_room and d.id=(a->>'id')::uuid
      left join public.team_season_availability v on v.match_id=d.id and v.profile_id=p_owner
      where d.id is null or d.fixture is distinct from a->'expected' or v.choice is distinct from a->>'previous'
        or d.match_date<(now() at time zone (d.fixture->>'timeZone'))::date
        or (d.fixture->>'time'<>'' and (d.match_date+(d.fixture->>'time')::time) at time zone (d.fixture->>'timeZone')<=now())
    ) then return '409'; end if;
    insert into public.team_season_availability(room_id,match_id,profile_id,choice)
      select p_room,(a->>'id')::uuid,p_owner,a->>'choice' from jsonb_array_elements(batch) a
      on conflict(match_id,profile_id) do update set choice=excluded.choice;
    return jsonb_build_object('saved',jsonb_array_length(batch));
  end if;

  roster:=public.captain_roster_action(p_owner,p_room,p_team,p_league,p_flight,'{"kind":"list"}');
  if jsonb_typeof(roster)<>'object' then return roster; end if;
  if op<>'desk' then
    rec_id:=(p_change->>'contactId')::uuid;
    select c.member_id,coalesce(c.invited,false) into linked,sent
      from private.captain_roster r left join private.season_connections c on c.contact_id=r.id and c.room_id=p_room
      where r.room_id=p_room and r.id=rec_id for update of r;
    if not found then return '409'; end if;
    if op='disconnect' then
      if linked is null or linked is distinct from (p_change->>'memberId')::uuid then return '409'; end if;
      update private.season_connections set member_id=null where contact_id=rec_id;
    else
      if linked is not null and exists(select from private.season_members(p_room,p_team,p_league,p_flight) where id=linked)
        then return '409'; end if;
      if op='connect' then
        target:=(p_change->>'memberId')::uuid;
        if not exists(select from private.season_members(p_room,p_team,p_league,p_flight) where id=target)
          then return '409'; end if;
      else
        sent:=(p_change->>'invited')::boolean;
      end if;
      insert into private.season_connections(contact_id,room_id,member_id,invited)
        values(rec_id,p_room,target,sent)
        on conflict(contact_id) do update set member_id=excluded.member_id, invited=excluded.invited;
    end if;
  end if;
  return (
    with members as materialized (select * from private.season_members(p_room,p_team,p_league,p_flight))
    select jsonb_build_object(
      'contacts',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'player',r.player,'memberId',m.id,
        'hasEmail',r.email<>'','invited',coalesce(c.invited,false)) order by lower(r.player))
        from private.captain_roster r left join private.season_connections c on c.contact_id=r.id and c.room_id=p_room
        left join members m on m.id=c.member_id where r.room_id=p_room),'[]'),
      'members',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',display_name) order by display_name,id) from members),'[]'),
      'replies',coalesce((select jsonb_agg(jsonb_build_object('matchId',a.match_id,'memberId',m.id,'choice',a.choice))
        from public.team_season_availability a join members m on a.profile_id=m.id
        join public.team_season_dates d on d.id=a.match_id and d.room_id=p_room and d.match_date>=current_date-1
        where a.room_id=p_room),'[]'),
      'rows',dates)
  );
exception
  when unique_violation or foreign_key_violation then return '409';
  when check_violation or invalid_text_representation or not_null_violation then return '400';
end $$;

-- Calendar clients receive fixture data only. Recheck membership on every poll.
create function public.read_team_season_feed(p_hash text) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('team',f.team,'fixtures',coalesce((
    select jsonb_agg(jsonb_build_object('id',d.id,'match',d.fixture) order by d.fixture->>'date') from (
      select id,fixture from public.team_season_dates where room_id=f.room_id and match_date>=current_date-1
      union all
      select revision,fixture from public.native_team_next_fixtures where room_id=f.room_id and fixture is not null
        and (fixture->>'date')::date>=current_date-1
    ) d),'[]'))
  from private.season_feeds f join public.internal_conversations c on c.id=f.room_id
  where f.token_hash=p_hash and c.status='open' and c.related_entity_type='team_room'
    and c.related_entity_id=concat_ws('__',btrim(regexp_replace(lower(f.team),'[^a-z0-9]+',' ','g')),
      btrim(regexp_replace(lower(f.league),'[^a-z0-9]+',' ','g')),btrim(regexp_replace(lower(f.flight),'[^a-z0-9]+',' ','g')))
    and exists(select from private.season_members(f.room_id,f.team,f.league,f.flight) where id=f.owner_id)
$$;
revoke all on function public.team_season_hub(uuid,uuid,text,text,text,jsonb), public.read_team_season_feed(text)
  from public,anon,authenticated;
grant execute on function public.team_season_hub(uuid,uuid,text,text,text,jsonb), public.read_team_season_feed(text)
  to service_role;
commit;
