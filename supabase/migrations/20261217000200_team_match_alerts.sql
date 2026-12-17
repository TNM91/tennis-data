begin;
set local lock_timeout='5s';
create table private.team_alert_plan(
 room uuid primary key references public.native_team_next_fixtures on delete cascade,
 actor uuid not null references public.profiles on delete cascade,
 team text not null, league text not null, flight text not null,
 revision uuid not null, href text not null, hours int[] not null,
 changes boolean not null, start_at timestamptz not null, due timestamptz,
 stamp uuid not null default gen_random_uuid(),
 foreign key(room,actor) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
create index team_alert_due on private.team_alert_plan(due) where due is not null;
create table private.team_alert_receipts(
 notification uuid primary key references public.internal_notifications on delete cascade,
 room uuid not null references public.native_team_next_fixtures on delete cascade,
 recipient uuid not null references public.profiles on delete cascade,
 revision uuid not null, tag text not null, href text not null,
 unique(room,revision,recipient,tag)
);
alter table private.team_alert_plan enable row level security;
alter table private.team_alert_receipts enable row level security;
revoke all on private.team_alert_plan,private.team_alert_receipts from public,anon,authenticated,service_role;

create function public.team_alert_preferences(p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,
 p_revision uuid,p_href text,p_edit jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare plan private.team_alert_plan; slot jsonb; kickoff timestamptz; windows int[]; check_result jsonb;
begin
 if p_edit is not null then perform from public.internal_conversations where id=p_room for update; end if;
 check_result:=public.native_team_match_reminder(p_owner,p_room,p_team,p_league,p_flight,p_revision,p_href);
 if check_result->>'status' is distinct from '200' then return check_result; end if;
 select fixture into slot from public.native_team_next_fixtures where room_id=p_room and revision=p_revision;
 if nullif(slot->>'time','') is null then return '{"status":409}'; end if;
 kickoff:=((slot->>'date')::date+(slot->>'time')::time) at time zone (slot->>'timeZone');
 select * into plan from private.team_alert_plan where room=p_room and revision=p_revision;
 if p_edit is not null then
  if (p_edit->>'stamp') is distinct from plan.stamp::text then return '{"status":409}'; end if;
  if jsonb_typeof(p_edit->'hours') is distinct from 'array' or jsonb_typeof(p_edit->'changes') is distinct from 'boolean'
   or not ((p_edit->'hours') <@ '[48,24,2]'::jsonb) then return '{"status":400}'; end if;
  select coalesce(array_agg(distinct val::int order by val::int desc),'{}') into windows from jsonb_array_elements_text(p_edit->'hours') x(val);
  delete from private.team_alert_plan where room=p_room;
  if cardinality(windows)>0 or (p_edit->>'changes')::boolean then
   insert into private.team_alert_plan(room,actor,team,league,flight,revision,href,hours,changes,start_at,due)
   values(p_room,p_owner,p_team,p_league,p_flight,p_revision,p_href,windows,(p_edit->>'changes')::boolean,kickoff,
     (select min(kickoff-h*interval '1 hour') from unnest(windows) h where kickoff-h*interval '1 hour'>now()))
   returning * into plan;
  else plan:=null; end if;
 end if;
 return jsonb_build_object('status',200,'hours',coalesce(plan.hours,'{}'),'changes',coalesce(plan.changes,false),'stamp',plan.stamp);
end $$;
revoke all on function public.team_alert_preferences(uuid,uuid,text,text,text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.team_alert_preferences(uuid,uuid,text,text,text,uuid,text,jsonb) to service_role;

create function private.team_alert_send(plan private.team_alert_plan,person uuid,kind text,link text,heading text,detail text)
returns void language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
 if exists(select from private.team_alert_receipts where room=plan.room and revision=plan.revision and recipient=person and tag=kind)
  or (kind like 'due%' and exists(select from public.internal_notifications where conversation_id=plan.room
   and recipient_profile_id=person and notification_type='schedule' and href=link and created_at>now()-interval '1 hour')) then return; end if;
 insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id)
 values(person,plan.actor,'schedule',heading,detail,link,plan.room) returning id into saved;
 insert into private.team_alert_receipts values(saved,plan.room,person,plan.revision,kind,link);
end $$;
revoke all on function private.team_alert_send(private.team_alert_plan,uuid,text,text,text,text) from public,anon,authenticated,service_role;

create function public.deliver_team_match_alerts() returns int language plpgsql security definer set search_path='' set lock_timeout='1s' as $$
declare plan private.team_alert_plan; member record; lineup jsonb; link text; n int:=0; checked jsonb;
begin
 for plan in select * from private.team_alert_plan where due<=now() order by due limit 12 for update skip locked loop
  update private.team_alert_plan set due=(select min(plan.start_at-h*interval '1 hour') from unnest(plan.hours) h
    where plan.start_at-h*interval '1 hour'>now()) where room=plan.room;
  if plan.start_at<=now() or plan.due<now()-interval '45 minutes' then continue; end if;
  checked:=public.native_team_match_reminder(plan.actor,plan.room,plan.team,plan.league,plan.flight,plan.revision,plan.href);
  if checked->>'status' is distinct from '200' then continue; end if;
  select published_lineup into lineup from public.native_team_next_fixtures where room_id=plan.room and revision=plan.revision;
  if not found then continue; end if;
  link:=plan.href||coalesce('&lineupVersion='||(lineup->>'version'),'');
  for member in
   select id from private.native_team_match_reminder_members(plan.actor,plan.room,plan.team,plan.league,plan.flight,plan.revision) where lineup is null
   union all
   select id from private.native_team_assignment_reminder_members(plan.actor,plan.room,plan.team,plan.league,plan.flight,
    plan.revision,(lineup->>'version')::uuid,lineup->'names') m where lineup is not null
    and not exists(select from private.team_cover c where c.room_id=plan.room and c.player=m.id)
  loop
   perform private.team_alert_send(plan,member.id,'due-'||extract(epoch from plan.due)::text,link,
    case when lineup is null then 'Match RSVP reminder' else 'Court assignment reminder' end,
    plan.team||case when lineup is null then ' · Can you play? Send your availability.' else ' · Review your court and confirm your assignment.' end);
  end loop;
  n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.deliver_team_match_alerts() from public,anon,authenticated;
grant execute on function public.deliver_team_match_alerts() to service_role;

create function private.team_slot(plan jsonb,person uuid) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_array(idx,court->>'format',(select jsonb_agg(p order by p) from jsonb_array_elements_text(court->'players') p))
 from jsonb_array_elements(plan->'courts') with ordinality x(court,idx) where court->'players' ? person::text limit 1
$$;
revoke all on function private.team_slot(jsonb,uuid) from public,anon,authenticated,service_role;

create function private.team_alert_changes() returns trigger language plpgsql security definer set search_path='' as $$
declare plan private.team_alert_plan; member record; link text; changed boolean; checked jsonb;
begin
 select * into plan from private.team_alert_plan where room=new.room_id and revision=old.revision for update;
 if not found then return new; end if;
 changed:=new.revision<>old.revision;
 if changed or new.fixture is null then delete from private.team_alert_plan where room=new.room_id; end if;
 if not plan.changes or new.fixture is null or (not changed and old.published_lineup is not distinct from new.published_lineup) then return new; end if;
 plan.revision:=new.revision;
 plan.href:=replace(plan.href,'&matchReminder='||old.revision::text,'&matchReminder='||new.revision::text);
 checked:=public.native_team_match_reminder(plan.actor,plan.room,plan.team,plan.league,plan.flight,new.revision,plan.href);
 if checked->>'status' is distinct from '200' then return new; end if;
 for member in select id from private.native_team_reminder_members(plan.actor,plan.room,plan.team,plan.league,plan.flight) loop
  if not changed and private.team_slot(old.published_lineup,member.id) is not distinct from private.team_slot(new.published_lineup,member.id) then continue; end if;
  link:=plan.href||coalesce('&lineupVersion='||(new.published_lineup->>'version'),'');
  perform private.team_alert_send(plan,member.id,'change-'||coalesce(new.published_lineup->>'version','schedule'),link,
   case when changed then 'Match schedule changed' else 'Your lineup changed' end,plan.team||' · Review the latest match details.');
 end loop;
 return new;
end $$;
revoke all on function private.team_alert_changes() from public,anon,authenticated,service_role;
create trigger team_alert_changes after update of revision,fixture,published_lineup on public.native_team_next_fixtures
 for each row execute function private.team_alert_changes();

create function private.team_automatic_updates() returns table(
 id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,conversation_id uuid,
 schedule_event_id uuid,read_at timestamptz,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select n.id,n.recipient_profile_id,n.notification_type,n.title,n.body,n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from private.team_alert_receipts a join public.internal_notifications n on n.id=a.notification and n.href=a.href
 join public.native_team_next_fixtures f on f.room_id=a.room and f.revision=a.revision
 join public.internal_conversations r on r.id=a.room and r.status='open' and r.related_entity_type='team_room'
 where a.recipient=(select auth.uid()) and n.recipient_profile_id=a.recipient and n.notification_type='schedule'
 and n.conversation_id=a.room and f.fixture is not null
 and (f.fixture->>'date')::date >= (now() at time zone (f.fixture->>'timeZone'))::date
 and exists(select from public.team_profile_links l where l.profile_user_id=a.recipient and l.status='accepted'
   and l.archived_at is null and l.source_type in ('manual_invite','tiq_entry')
   and r.related_entity_id=concat_ws('__',btrim(regexp_replace(lower(l.team_name),'[^a-z0-9]+',' ','g')),
    btrim(regexp_replace(lower(l.league_name),'[^a-z0-9]+',' ','g')),btrim(regexp_replace(lower(l.flight),'[^a-z0-9]+',' ','g')))
   and exists(select from private.native_team_reminder_members(n.actor_user_id,a.room,l.team_name,l.league_name,l.flight) m where m.id=a.recipient))
$$;
revoke all on function private.team_automatic_updates() from public,anon,authenticated;
grant execute on function private.team_automatic_updates() to authenticated;
do $$
declare definition text:=rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass),';'||chr(10)||' ');
begin
 execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
  ||definition||' union all select * from private.team_automatic_updates()';
 if not public.account_erasure_catalog_ready() then raise exception 'Check account erasure catalog'; end if;
end $$;
notify pgrst,'reload schema';
commit;
