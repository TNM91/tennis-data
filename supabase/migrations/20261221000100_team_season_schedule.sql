begin;
set local lock_timeout='5s';

create table public.team_season_dates (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.internal_conversations(id) on delete cascade,
  match_date date not null,
  fixture jsonb not null check(jsonb_typeof(fixture)='object' and fixture->>'date'=match_date::text),
  unique(room_id,match_date), unique(room_id,id)
);
create table public.team_season_availability (
  room_id uuid not null, match_id uuid not null, profile_id uuid not null,
  choice text not null check(choice in ('in','maybe','out')),
  primary key(match_id,profile_id),
  foreign key(room_id,match_id) references public.team_season_dates(room_id,id) on delete cascade,
  foreign key(room_id,profile_id) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
alter table public.team_season_dates enable row level security;
alter table public.team_season_availability enable row level security;
revoke all on public.team_season_dates,public.team_season_availability from public,anon,authenticated;
grant select,insert,update,delete on public.team_season_dates,public.team_season_availability to service_role;

-- Older clients still write the single live match. Prevent a duplicate that would strand advance replies.
create function public.guard_team_season_slot() returns trigger language plpgsql security invoker
set search_path=pg_catalog,public as $$
begin
 if new.fixture is not null and exists(
  select 1 from public.team_season_dates d where d.room_id=new.room_id and d.match_date=(new.fixture->>'date')::date
  and (d.id<>new.revision or d.fixture<>new.fixture or current_setting('tenaceiq.activating',true) is distinct from d.id::text)
 ) then raise exception 'Existing season date' using errcode='23505'; end if;
 return new;
end $$;
revoke all on function public.guard_team_season_slot() from public,anon,authenticated;
create trigger guard_team_season_slot before insert or update of fixture on public.native_team_next_fixtures
 for each row execute function public.guard_team_season_slot();

create function public.team_season_action(p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,
 p_captain boolean,p_change jsonb) returns jsonb language plpgsql security invoker
set search_path=pg_catalog,public set lock_timeout='3s' as $$
declare
 op text:=p_change->>'kind';
 target uuid:=(p_change->>'id')::uuid;
 live public.native_team_next_fixtures%rowtype;
 planned public.team_season_dates%rowtype;
 code integer;
begin
 if op is null or op not in ('list','publish','reply','cancel','activate') then return '400'; end if;
 perform 1 from public.internal_conversations where id=p_room and status='open'
  and related_entity_type='team_room' and related_entity_id=concat_ws('__',
  btrim(regexp_replace(lower(p_team),'[^a-z0-9]+',' ','g')),
  btrim(regexp_replace(lower(p_league),'[^a-z0-9]+',' ','g')),
  btrim(regexp_replace(lower(p_flight),'[^a-z0-9]+',' ','g'))) for update;
 if not found then return '403'; end if;
 perform 1 from public.internal_conversation_participants where conversation_id=p_room and profile_id=p_owner for share;
 if not found or exists(select 1 from public.team_room_member_removals where conversation_id=p_room and profile_id=p_owner)
 then return '403'; end if;
 if op in ('publish','cancel','activate') then
  if p_captain is not true then return '403'; end if;
  perform 1 from public.team_profile_links where profile_user_id=p_owner and team_name=p_team and league_name=p_league
   and flight=p_flight and status='accepted' and archived_at is null and source_type in ('manual_invite','tiq_entry')
   and coalesce(team_roles,array[team_role]) && array['captain','co_captain']::text[] for share;
  if not found then return '403'; end if;
 end if;
 select * into live from public.native_team_next_fixtures where room_id=p_room for update;
 if op='publish' then
  if coalesce(jsonb_array_length(p_change->'matches'),0) not between 1 and 52 then return '400'; end if;
  if exists(select 1 from jsonb_array_elements(p_change->'matches') m
    left join public.team_season_dates d on d.room_id=p_room and d.match_date=(m->>'date')::date
    where d.fixture is distinct from m and (d.id is not null or live.fixture->>'date'>=m->>'date'))
   then return '409'; end if;
  insert into public.team_season_dates(room_id,match_date,fixture)
   select p_room,(m->>'date')::date,m from jsonb_array_elements(p_change->'matches') m
   on conflict(room_id,match_date) do nothing;
  if (select count(*) from public.team_season_dates where room_id=p_room and match_date>=current_date-1)>52
   then raise exception 'season capacity' using errcode='23514'; end if;
 elsif op<>'list' then
  select * into planned from public.team_season_dates where room_id=p_room and id=target for update;
  if not found then return '409'; end if;
  if op='cancel' then
   delete from public.team_season_dates where room_id=p_room and id=target;
  else
   if planned.match_date < (now() at time zone (planned.fixture->>'timeZone'))::date or
     (planned.fixture->>'time'<>'' and (planned.match_date+(planned.fixture->>'time')::time) at time zone (planned.fixture->>'timeZone')<=now())
    then return '409'; end if;
   if op='reply' then
    insert into public.team_season_availability(room_id,match_id,profile_id,choice)
     values(p_room,target,p_owner,p_change->>'choice')
     on conflict(match_id,profile_id) do update set choice=excluded.choice;
   else
    if live.revision is distinct from (p_change->>'expected')::uuid then return '409'; end if;
    if live.fixture is not null and ((live.fixture->>'date')::date >= (now() at time zone (live.fixture->>'timeZone'))::date
       and (live.fixture->>'time'='' or ((live.fixture->>'date')::date+(live.fixture->>'time')::time) at time zone (live.fixture->>'timeZone')>=now()))
    then return '409'; end if;
    perform set_config('tenaceiq.activating',target::text,true);
    code:=public.set_native_team_next_fixture(p_owner,p_room,p_team,p_league,p_flight,live.revision,target,planned.fixture,live.fixture is not null);
    perform set_config('tenaceiq.activating','',true);
    if code is distinct from 200 then return to_jsonb(coalesce(code,409)); end if;
    insert into public.native_team_fixture_replies(room_id,profile_id,fixture_revision,operation_id,choice)
     select p_room,a.profile_id,target,gen_random_uuid(),a.choice from public.team_season_availability a
     where a.match_id=target and a.room_id=p_room and not exists(select 1 from public.team_room_member_removals r
       where r.conversation_id=p_room and r.profile_id=a.profile_id);
    delete from public.team_season_dates where room_id=p_room and id=target;
   end if;
  end if;
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'match',d.fixture,
  'choice',(select a.choice from public.team_season_availability a where a.match_id=d.id and a.profile_id=p_owner),
  'counts',case when p_captain then (select jsonb_build_array(count(*) filter(where choice='in'),
   count(*) filter(where choice='maybe'),count(*) filter(where choice='out')) from public.team_season_availability a
   where a.match_id=d.id and not exists(select 1 from public.team_room_member_removals r
    where r.conversation_id=p_room and r.profile_id=a.profile_id)) end) order by d.match_date),'[]')
  from public.team_season_dates d where d.room_id=p_room and d.match_date>=current_date-1);
end $$;
revoke all on function public.team_season_action(uuid,uuid,text,text,text,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.team_season_action(uuid,uuid,text,text,text,boolean,jsonb) to service_role;
commit;
