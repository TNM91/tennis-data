begin;
set local lock_timeout='5s';

-- One working copy per upcoming team date. No Match Day or publication writes.
create table private.season_captain_lineups (
 room_id uuid not null, match_id uuid primary key,
 team text not null, league text not null, flight text not null,
 version uuid not null default gen_random_uuid(),
 author uuid not null, courts jsonb not null,
 notification_ids uuid[] not null default '{}',
 foreign key(room_id,match_id) references public.team_season_dates(room_id,id) on delete cascade,
 foreign key(room_id,author) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
create index season_lineups_by_room on private.season_captain_lineups(room_id);
alter table private.season_captain_lineups enable row level security;
revoke all on private.season_captain_lineups from public,anon,authenticated,service_role;

-- One independent sign-off per version. It never grants the right to publish.
create table private.season_lineup_approvals (
 match_id uuid primary key references private.season_captain_lineups(match_id) on delete cascade,
 room_id uuid not null, version uuid not null, approver uuid not null, notification_id uuid,
 foreign key(room_id,approver) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
alter table private.season_lineup_approvals enable row level security;
revoke all on private.season_lineup_approvals from public,anon,authenticated,service_role;

create function private.recheck_season_approval() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from private.season_lineup_approvals a using private.season_captain_lineups s
 where a.match_id=new.match_id and s.match_id=a.match_id
 and s.courts @> jsonb_build_array(jsonb_build_object('players',jsonb_build_array(new.profile_id)));
 return new;
end $$;
revoke all on function private.recheck_season_approval() from public,anon,authenticated,service_role;
create trigger recheck_season_approval after update of choice on public.team_season_availability
 for each row when(old.choice is distinct from new.choice) execute function private.recheck_season_approval();

create function private.invalidate_season_lineup() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from private.season_captain_lineups where match_id=old.id;
 return new;
end $$;
revoke all on function private.invalidate_season_lineup() from public,anon,authenticated,service_role;
create trigger invalidate_season_lineup after update of fixture on public.team_season_dates
 for each row when(old.fixture is distinct from new.fixture) execute function private.invalidate_season_lineup();

create function private.season_captains(r uuid,t text,l text,f text,actor uuid)
returns table(id uuid,alerts boolean) language sql stable security invoker set search_path='' as $$
 select m.profile_id, not m.muted and coalesce(p.schedule_alerts_enabled,true)
 from public.internal_conversation_participants m
 left join public.internal_notification_preferences p on p.profile_id=m.profile_id
 where m.conversation_id=r and private.native_communication_allowed(m.profile_id)
 and exists(select from public.team_profile_links x where x.profile_user_id=m.profile_id
   and x.team_name=t and x.league_name=l and x.flight=f and x.status='accepted' and x.archived_at is null
   and x.source_type in ('manual_invite','tiq_entry')
   and (case when cardinality(x.team_roles)>0 then x.team_roles else array[x.team_role] end)
       && array['captain','co_captain']::text[])
 and not exists(select from public.team_room_member_removals x where x.conversation_id=r and x.profile_id=m.profile_id)
 and not exists(select from public.team_chat_blocks b where
   (b.owner_user_id=actor and b.blocked_user_id=m.profile_id) or (b.blocked_user_id=actor and b.owner_user_id=m.profile_id))
$$;
revoke all on function private.season_captains(uuid,text,text,text,uuid) from public,anon,authenticated,service_role;

create function private.season_approval_current(s private.season_captain_lineups, reviewer uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select reviewer<>s.author and exists(
   select from private.season_captains(s.room_id,s.team,s.league,s.flight,s.author) c where c.id=reviewer)
 and not exists(
   select from jsonb_array_elements(s.courts) court, jsonb_array_elements_text(court->'players') pick
   where not exists(select from private.season_members(s.room_id,s.team,s.league,s.flight) m
    join public.team_season_availability a on a.room_id=s.room_id and a.match_id=s.match_id and a.profile_id=m.id
    where m.id::text=pick and a.choice='in'))
$$;
revoke all on function private.season_approval_current(private.season_captain_lineups,uuid) from public,anon,authenticated,service_role;

create function public.native_season_captain_lineups(p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,
 p_change jsonb,p_href text) returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 desk jsonb;
 target uuid:=(p_change->>'id')::uuid;
 picks jsonb:=p_change->'courts';
 prior private.season_captain_lineups%rowtype;
 reviewer uuid;
 managers uuid[];
 saved uuid[]:='{}';
 ids uuid[];
begin
 -- This takes the same room lock as availability and schedule edits and checks the caller's captain role.
 desk:=public.team_season_hub(p_owner,p_room,p_team,p_league,p_flight,'{"kind":"desk"}');
 if jsonb_typeof(desk) is distinct from 'object' then return desk; end if;
 select array_agg(id) into managers from private.season_captains(p_room,p_team,p_league,p_flight,p_owner);
 if managers is null or not p_owner=any(managers) then return '403'; end if;
 if p_change->>'kind' in ('sync-lineup','approve-lineup') then
  if target is null or not (p_change ? 'expected') or p_href is null or length(p_href)>1800
    or p_href not like '/team-room?%&seasonLineup='||target::text
    or jsonb_typeof(picks) is distinct from 'array' or jsonb_array_length(picks) not between 1 and 30
    or exists(select from jsonb_array_elements(picks) c where jsonb_typeof(c)<>'object'
      or (c-'format'-'players')<>'{}' or coalesce(c->>'format','') not in ('singles','doubles')
      or jsonb_typeof(c->'players') is distinct from 'array'
      or jsonb_array_length(c->'players')<>case when c->>'format'='singles' then 1 else 2 end)
    then return '400'; end if;
  if not exists(select from public.team_season_dates d where d.room_id=p_room and d.id=target
    and d.fixture=p_change->'match' and (case when d.fixture->>'time'='' then
     d.match_date>=(now() at time zone (d.fixture->>'timeZone'))::date
     else (d.match_date+(d.fixture->>'time')::time) at time zone (d.fixture->>'timeZone')>now() end))
   then return '409'; end if;
  select * into prior from private.season_captain_lineups where match_id=target for update;
  if prior.author is not null and not prior.author=any(managers) then
   -- A block must not allow either captain to replace the other's hidden draft.
   -- Once its author has left the role, a fresh draft may take its place.
   if p_change->>'expected' is not null or exists(
     select from private.season_captains(p_room,p_team,p_league,p_flight,prior.author) m where m.id=prior.author
   ) then return '409'; end if;
   prior.courts:=null;
   prior.version:=null;
  end if;
  select array_agg(player::uuid) into ids from jsonb_array_elements(picks) court,
    jsonb_array_elements_text(court->'players') player where player<>'';
  if ids is null or cardinality(ids)<>(select count(distinct id) from unnest(ids) id) then return '400'; end if;
  if cardinality(ids)<>(select count(*) from private.season_members(p_room,p_team,p_league,p_flight) m
    join public.team_season_availability a on a.profile_id=m.id and a.room_id=p_room and a.match_id=target
    where m.id=any(ids) and a.choice='in') then return '409'; end if;
  if p_change->>'kind'='approve-lineup' then
   if prior.author=p_owner then return '403'; end if;
   if prior.version is null or prior.version is distinct from (p_change->>'expected')::uuid
    or prior.courts is distinct from picks or not private.season_approval_current(prior,p_owner)
    then return '409'; end if;
   select a.approver into reviewer from private.season_lineup_approvals a where a.match_id=target and a.version=prior.version;
   if reviewer is not null and private.season_approval_current(prior,reviewer) then
    if reviewer<>p_owner then return '409'; end if;
   else
    with alerts as (
     insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id)
     select m.id,p_owner,'schedule','Captain draft approved',
       'Your draft for '||to_char((p_change->'match'->>'date')::date,'FMMonth FMDD')||' was approved. It’s still private.',p_href,p_room
     from private.season_captains(p_room,p_team,p_league,p_flight,p_owner) m where m.id=prior.author and m.alerts
     returning id
    ) select coalesce(array_agg(id),'{}') into saved from alerts;
    insert into private.season_lineup_approvals(match_id,room_id,version,approver,notification_id)
     values(target,p_room,prior.version,p_owner,saved[1])
     on conflict(match_id) do update set version=excluded.version,approver=excluded.approver,notification_id=excluded.notification_id;
   end if;
  elsif prior.courts is distinct from picks then
   if prior.version is distinct from (p_change->>'expected')::uuid then return '409'; end if;
   delete from private.season_lineup_approvals where match_id=target;
   with alerts as (
    insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id)
    select m.id,p_owner,'schedule','Captain lineup updated',
      'Review the draft for '||to_char((p_change->'match'->>'date')::date,'FMMonth FMDD')||' before Match Day.',p_href,p_room
    from private.season_captains(p_room,p_team,p_league,p_flight,p_owner) m where m.id<>p_owner and m.alerts
    returning id
   ) select coalesce(array_agg(id),'{}') into saved from alerts;
   insert into private.season_captain_lineups(room_id,match_id,team,league,flight,author,courts,notification_ids)
   values(p_room,target,p_team,p_league,p_flight,p_owner,picks,saved)
   on conflict(match_id) do update set version=gen_random_uuid(),author=excluded.author,
    courts=excluded.courts,notification_ids=excluded.notification_ids;
  end if;
 elsif p_change is distinct from '{"kind":"desk"}'::jsonb then return '400';
 end if;
 return desk||jsonb_build_object('alerted',cardinality(saved),'sharedLineups',coalesce((
   select jsonb_agg(jsonb_build_object('id',s.match_id,'version',s.version,'author',s.author,'courts',s.courts,
     'approvedBy',case when a.approver=any(managers) then a.approver end,
     'mayApprove',s.author<>p_owner and a.approver is null))
   from private.season_captain_lineups s
   left join private.season_lineup_approvals a on a.match_id=s.match_id and a.version=s.version
     and private.season_approval_current(s,a.approver)
   where s.room_id=p_room and s.author=any(managers)
    and exists(select from jsonb_array_elements(desk->'rows') d where d->>'id'=s.match_id::text)
 ),'[]'));
exception when invalid_text_representation or invalid_parameter_value then return '400';
end $$;
revoke all on function public.native_season_captain_lineups(uuid,uuid,text,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.native_season_captain_lineups(uuid,uuid,text,text,text,jsonb,text) to service_role;

-- Only the current version appears in Updates. Recheck both roles, blocks and alert preferences at read time.
create function private.season_captain_updates()
returns table(id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,
 conversation_id uuid,schedule_event_id uuid,read_at timestamptz,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select n.id,n.recipient_profile_id,n.notification_type,n.title,n.body,n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from public.internal_notifications n
 join private.season_captain_lineups s on s.room_id=n.conversation_id
 left join private.season_lineup_approvals a on a.match_id=s.match_id and a.version=s.version
 join public.team_season_dates d on d.id=s.match_id
 join public.internal_conversations c on c.id=s.room_id and c.status='open' and c.related_entity_type='team_room'
 where n.recipient_profile_id=(select auth.uid()) and n.notification_type='schedule'
 and ((n.id=any(s.notification_ids) and s.author=n.actor_user_id)
   or (n.id=a.notification_id and n.actor_user_id=a.approver and n.recipient_profile_id=s.author
     and private.season_approval_current(s,a.approver)))
 and (case when d.fixture->>'time'='' then d.match_date>=(now() at time zone (d.fixture->>'timeZone'))::date
   else (d.match_date+(d.fixture->>'time')::time) at time zone (d.fixture->>'timeZone')>now() end)
 and 2=(select count(*) from private.season_captains(s.room_id,s.team,s.league,s.flight,n.actor_user_id) m
    where m.id=n.actor_user_id or (m.id=n.recipient_profile_id and m.alerts))
$$;
revoke all on function private.season_captain_updates() from public,anon,authenticated;
grant execute on function private.season_captain_updates() to authenticated;
do $$
declare definition text:=rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass),';'||chr(10)||' ');
begin
 execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
   ||definition||' union all select * from private.season_captain_updates()';
 if public.account_erasure_catalog_ready() is distinct from true then raise exception 'Check account erasure catalog'; end if;
end $$;
-- Check replies under the same conversation lock as RSVP writes and publication.
-- Keep the existing permission checks, retry behavior, tactics and alert paths.
create function public.publish_reviewed_team_lineup(
 p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,
 p_revision uuid,p_expected uuid,p_version uuid,p_courts jsonb,
 p_keep_tactics boolean,p_tactics jsonb,p_publish boolean,p_href text,p_replies jsonb
) returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare
 saved public.native_team_next_fixtures%rowtype;
 choices jsonb;
begin
 if p_publish is not true or jsonb_typeof(p_replies) is distinct from 'array'
   or jsonb_typeof(p_courts) is distinct from 'array' then return '{"status":400}'; end if;
 perform 1 from public.internal_conversations where id=p_room for update;
 select * into saved from public.native_team_next_fixtures where room_id=p_room and revision=p_revision;
 if not found then return '{"status":409}'; end if;
 if saved.lineup->>'version' is distinct from p_version::text then
  if saved.lineup->>'version' is distinct from p_expected::text then return '{"status":409}'; end if;
  select jsonb_agg(r.choice order by c.ord,p.ord) into choices
   from jsonb_array_elements(p_courts) with ordinality c(court,ord)
   cross join lateral jsonb_array_elements_text(c.court->'players') with ordinality p(player,ord)
   left join public.native_team_fixture_replies r on r.room_id=p_room and r.fixture_revision=p_revision
    and r.profile_id=p.player::uuid;
  if choices is distinct from p_replies then return '{"status":412}'; end if;
 end if;
 if p_href is not null then
  return public.publish_team_lineup_with_alerts(p_owner,p_room,p_team,p_league,p_flight,p_revision,
   p_expected,p_version,p_courts,p_keep_tactics,p_tactics,true,p_href);
 end if;
 return public.save_native_team_match_plan(p_owner,p_room,p_team,p_league,p_flight,p_revision,
  p_expected,p_version,p_courts,p_keep_tactics,p_tactics,true);
end $$;
revoke all on function public.publish_reviewed_team_lineup(uuid,uuid,text,text,text,uuid,uuid,uuid,jsonb,boolean,jsonb,boolean,text,jsonb)
 from public,anon,authenticated;
grant execute on function public.publish_reviewed_team_lineup(uuid,uuid,text,text,text,uuid,uuid,uuid,jsonb,boolean,jsonb,boolean,text,jsonb)
 to service_role;
notify pgrst,'reload schema';
commit;
