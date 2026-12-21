begin;
set local lock_timeout='5s';

create table private.lineup_watch (
 room uuid not null, captain uuid not null, team text not null, league text not null, flight text not null,
 link text not null, needed int not null check (needed between 1 and 60),
 hours int not null check (hours in (0,24,48,72)), stamp uuid not null default gen_random_uuid(),
 primary key(room,captain),
 foreign key(room,captain) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
create index lineup_watch_captain on private.lineup_watch(captain) where hours>0;
create table private.lineup_warnings (
 room uuid not null, captain uuid not null, revision uuid not null,
 notification uuid not null unique references public.internal_notifications(id) on delete cascade,
 primary key(room,captain,revision),
 foreign key(room,captain) references private.lineup_watch on delete cascade
);
alter table private.lineup_watch enable row level security;
alter table private.lineup_warnings enable row level security;
revoke all on private.lineup_watch,private.lineup_warnings from public,anon,authenticated,service_role;

create function private.lineup_captain(w private.lineup_watch) returns boolean
language sql stable set search_path='' as $$
 select exists(select from public.internal_conversations c
 join public.internal_conversation_participants m on m.conversation_id=c.id and m.profile_id=w.captain
 join public.team_profile_links l on l.profile_user_id=m.profile_id
 where c.id=w.room and c.status='open' and c.related_entity_type='team_room'
 and c.related_entity_id=concat_ws('__',btrim(regexp_replace(lower(w.team),'[^a-z0-9]+',' ','g')),
 btrim(regexp_replace(lower(w.league),'[^a-z0-9]+',' ','g')),btrim(regexp_replace(lower(w.flight),'[^a-z0-9]+',' ','g')))
 and l.team_name=w.team and l.league_name=w.league and l.flight=w.flight
 and l.status='accepted' and l.archived_at is null and l.source_type in ('manual_invite','tiq_entry')
 and (case when cardinality(l.team_roles)>0 then l.team_roles else array[l.team_role] end)
 && array['captain','co_captain']::text[]
 and not exists(select from public.team_room_member_removals r where r.conversation_id=w.room and r.profile_id=w.captain))
$$;
revoke all on function private.lineup_captain(private.lineup_watch) from public,anon,authenticated,service_role;

create function public.lineup_watch_settings(p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,p_link text,p_edit jsonb)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='2s' as $$
declare w private.lineup_watch; prior private.lineup_watch;
begin
 w.room:=p_room;w.captain:=p_owner;w.team:=p_team;w.league:=p_league;w.flight:=p_flight;w.link:=p_link;
 if p_link is null or p_link not like '/team-room?team=%&league=%&flight=%&shortage=' or length(p_link)>1750 then return '{"status":400}';end if;
 if p_edit is not null then perform from public.internal_conversations where id=p_room for update;end if;
 if not private.lineup_captain(w) then return '{"status":403}';end if;
 select * into prior from private.lineup_watch where room=p_room and captain=p_owner;
 if p_edit is not null then
  if p_edit->>'stamp' is distinct from prior.stamp::text then return '{"status":409}';end if;
  insert into private.lineup_watch(room,captain,team,league,flight,link,needed,hours)
  values(p_room,p_owner,p_team,p_league,p_flight,p_link,(p_edit->>'needed')::int,(p_edit->>'hours')::int)
  on conflict(room,captain) do update set needed=excluded.needed,hours=excluded.hours,stamp=excluded.stamp,
   team=excluded.team,league=excluded.league,flight=excluded.flight,link=excluded.link returning * into prior;
 end if;
 return jsonb_build_object('status',200,'hours',coalesce(prior.hours,0),'needed',coalesce(prior.needed,0),'stamp',prior.stamp);
end $$;
revoke all on function public.lineup_watch_settings(uuid,uuid,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.lineup_watch_settings(uuid,uuid,text,text,text,text,jsonb) to service_role;

-- A promoted date keeps its UUID. Count the current reply source only.
create function private.lineup_gaps(person uuid) returns table(
 room uuid,captain uuid,revision uuid,href text,missing integer,opponent text,day date,team text)
language sql stable set search_path='' as $$
 select w.room,w.captain,d.id,w.link||d.id::text,w.needed-t.total,d.fixture->>'opponent',d.day,w.team
 from private.lineup_watch w
 join public.internal_conversation_participants m on m.conversation_id=w.room and m.profile_id=w.captain and not m.muted
 left join public.internal_notification_preferences p on p.profile_id=w.captain
 cross join lateral (
  select s.id,s.fixture,s.match_date as day,false as live from public.team_season_dates s
   where s.room_id=w.room and s.match_date between current_date-1 and current_date+4
  union all
  select f.revision,f.fixture,(f.fixture->>'date')::date,true from public.native_team_next_fixtures f
   where f.room_id=w.room and f.fixture is not null
 ) d
 cross join lateral (select (d.day+nullif(d.fixture->>'time','')::time) at time zone (d.fixture->>'timeZone') as kickoff) k
 cross join lateral (
  select count(*)::int total from (
   select a.profile_id from public.team_season_availability a where not d.live and a.room_id=w.room and a.match_id=d.id and a.choice='in'
   union all
   select a.profile_id from public.native_team_fixture_replies a where d.live and a.room_id=w.room and a.fixture_revision=d.id and a.choice='in'
  ) a join public.internal_conversation_participants x on x.conversation_id=w.room and x.profile_id=a.profile_id
  where not exists(select from public.team_room_member_removals r where r.conversation_id=w.room and r.profile_id=a.profile_id)
 ) t
 where w.hours>0 and (person is null or person=w.captain) and coalesce(p.schedule_alerts_enabled,true)
 and k.kickoff>now() and k.kickoff<=now()+w.hours*interval '1 hour'
 and private.lineup_captain(w) and t.total<w.needed
$$;
revoke all on function private.lineup_gaps(uuid) from public,anon,authenticated,service_role;

-- Reuse the existing 15-minute job and serialize overlapping runs.
create function public.deliver_team_alert_batch() returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='1s' as $$
declare g record; saved uuid; sent int:=0; previous int;
begin
 previous:=public.deliver_team_match_alerts();
 begin
  if pg_try_advisory_xact_lock(20261221,3) then
   for g in select gap.* from private.lineup_gaps(null) gap
    where not exists(select from private.lineup_warnings a where a.room=gap.room and a.captain=gap.captain and a.revision=gap.revision)
    order by gap.day,gap.revision,gap.captain limit 50 loop
    insert into public.internal_notifications(recipient_profile_id,notification_type,title,body,href,conversation_id)
    values(g.captain,'schedule','Lineup shortage','Check availability for your upcoming match.',g.href,g.room)
    returning id into saved;
    insert into private.lineup_warnings values(g.room,g.captain,g.revision,saved);
    sent:=sent+1;
   end loop;
  end if;
 exception when others then
  raise warning 'Lineup alert batch failed (%)',sqlstate;
  return jsonb_build_object('teams',previous,'shortages',null);
 end;
 return jsonb_build_object('teams',previous,'shortages',sent);
end $$;
revoke all on function public.deliver_team_alert_batch() from public,anon,authenticated;
grant execute on function public.deliver_team_alert_batch() to service_role;

create function private.lineup_warning_updates() returns table(
 id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,conversation_id uuid,
 schedule_event_id uuid,read_at timestamptz,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select n.id,n.recipient_profile_id,n.notification_type,n.title,
  g.team||' · '||to_char(g.day,'Mon FMDD')||' vs '||g.opponent||' · Need '||g.missing||' more',
  n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from private.lineup_gaps((select auth.uid())) g
 join private.lineup_warnings a on (a.room,a.captain,a.revision)=(g.room,g.captain,g.revision)
 join public.internal_notifications n on n.id=a.notification and n.href=g.href and n.conversation_id=g.room
 where n.recipient_profile_id=(select auth.uid()) and g.captain=n.recipient_profile_id and n.notification_type='schedule'
$$;
revoke all on function private.lineup_warning_updates() from public,anon,authenticated;
grant execute on function private.lineup_warning_updates() to authenticated;
do $$
declare definition text := rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass), ';' || chr(10) || ' ');
begin
 execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
 || definition || ' union all select * from private.lineup_warning_updates()';
end $$;
notify pgrst,'reload schema';
commit;
