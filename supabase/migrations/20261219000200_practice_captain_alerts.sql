-- Private practice changes go to the organizing captain's Updates only.
create table private.practice_captain_alerts(
 notification_id uuid primary key references public.internal_notifications(id) on delete cascade,
 person uuid not null unique references public.captain_practice_invitees(id) on delete cascade,
 event_stamp timestamptz not null, reply_stamp timestamptz not null,
 kind text not null check(kind in ('late','out'))
);
alter table private.practice_captain_alerts enable row level security;
revoke all on private.practice_captain_alerts from public,anon,authenticated;

-- Reuse the same membership and privacy checks at send time and on every read.
create view private.practice_member_context as
select i.id person,i.profile_id player,i.player_name,i.response_status,i.updated_at reply_stamp,
 e.id practice,e.created_by_user_id captain,e.updated_at event_stamp,v.capacity,t.room_id,t.team_name,t.flight
from public.captain_practice_invitees i
join public.internal_schedule_events e on e.id=i.event_id
join public.captain_practice_invites v on v.event_id=e.id and v.id=i.invite_id and v.created_by_user_id=e.created_by_user_id
join public.native_private_teams t on e.metadata->>'leagueName'='Private team '||t.room_id::text
 and e.metadata->>'teamName'=t.team_name and e.metadata->>'flight'=t.flight
join public.internal_conversations c on c.id=t.room_id and c.related_entity_type='team_room' and c.status='open'
where e.event_type='captain_practice' and e.status in ('proposed','confirmed') and i.profile_id<>e.created_by_user_id
 and (e.scheduled_date>(now() at time zone 'America/Chicago')::date or
 (e.scheduled_date=(now() at time zone 'America/Chicago')::date and
 (nullif(e.metadata->>'practiceEndTime','') is null or to_char(now() at time zone 'America/Chicago','HH24:MI')<e.metadata->>'practiceEndTime')))
 and not exists(select 1 from private.practice_live where event_id=e.id and state->>'finished'='true')
 and not exists(select 1 from public.team_chat_blocks where
 (owner_user_id=i.profile_id and blocked_user_id=e.created_by_user_id) or (owner_user_id=e.created_by_user_id and blocked_user_id=i.profile_id))
 and not exists(select 1 from public.team_room_member_removals where conversation_id=t.room_id and profile_id in (i.profile_id,e.created_by_user_id))
 and not exists(
 select 1 from (values(i.profile_id),(e.created_by_user_id)) as party(uid)
 where not exists(select 1 from public.internal_conversation_participants m where m.conversation_id=t.room_id and m.profile_id=party.uid
  )
 or 1<>(select count(*) from public.team_profile_links l where l.profile_user_id=party.uid and l.team_name=t.team_name
  and l.league_name='Private team '||t.room_id::text and l.flight=t.flight and l.status='accepted'
  and l.archived_at is null and l.source_type='manual_invite'
  and (party.uid=i.profile_id or coalesce(nullif(l.team_roles,'{}'),array[l.team_role]) && array['captain','co_captain']::text[]))
 );
revoke all on private.practice_member_context from public,anon,authenticated;
create view private.practice_alert_context as
select c.* from private.practice_member_context c
where not exists(select 1 from public.internal_notification_preferences where profile_id=c.captain and schedule_alerts_enabled=false)
 and exists(select 1 from public.internal_conversation_participants m where m.conversation_id=c.room_id and m.profile_id=c.captain and not m.muted);
revoke all on private.practice_alert_context from public,anon,authenticated;

create function private.practice_captain_change() returns trigger language plpgsql security definer set search_path='' as $$
declare
 p uuid;
 prior public.captain_practice_invitees;
 info record;
 alert uuid;
 kind text;
begin
 if tg_table_name='practice_arrivals' then
  p:=new.person;
  if tg_op='UPDATE' and old.state=new.state and old.reply_stamp=new.reply_stamp and old.event_stamp=new.event_stamp then return null; end if;
  kind:=new.state;
 else
  p:=new.id;
  prior:=old;
  kind:=new.response_status;
 end if;
 delete from public.internal_notifications n using private.practice_captain_alerts a
 where a.person=p and a.notification_id=n.id;
 if kind is null or kind not in ('late','out') then return null; end if;
 select * into info from private.practice_alert_context where person=p;
 if not found then return null; end if;
 if kind='out' then
  if prior.response_status is distinct from 'in' or prior.profile_id is distinct from info.player then return null; end if;
 else
  if new.profile_id<>info.player or new.event_stamp<>info.event_stamp or new.reply_stamp<>info.reply_stamp then return null; end if;
 end if;
 if not exists(select 1 from private.practice_in_order(info.practice,prior) q
  where q.person=p and (q.confirmed or info.capacity is null or q.place<=info.capacity)) then return null; end if;
 insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id,schedule_event_id)
 values(info.captain,info.player,'schedule',case when kind='late' then 'Running late' else 'Practice withdrawal' end,
 'Check practice sign-ups and court assignments.',
 '/team-room?practiceCaptain='||info.practice::text||'&team='||private.practice_url_part(info.team_name)
 ||'&league=Private+team+'||info.room_id::text||'&flight='||private.practice_url_part(info.flight)||'&request='||gen_random_uuid()::text,
 info.room_id,info.practice) returning id into alert;
 insert into private.practice_captain_alerts values(alert,p,info.event_stamp,info.reply_stamp,kind);
 return null;
end $$;
revoke all on function private.practice_captain_change() from public,anon,authenticated;
create trigger practice_arrival_alert after insert or update on private.practice_arrivals
 for each row execute function private.practice_captain_change();
create trigger practice_withdrawal_alert after update of response_status on public.captain_practice_invitees
 for each row when (old.response_status is distinct from new.response_status) execute function private.practice_captain_change();

create function private.practice_captain_updates()
returns table(id uuid, recipient_profile_id uuid, notification_type text, title text, body text, href text,
 conversation_id uuid, schedule_event_id uuid, read_at timestamptz, created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select n.id,n.recipient_profile_id,'schedule',n.title,
 coalesce(nullif(trim(x.player_name),''),'A player')||case when a.kind='late' then ' is running late for ' else ' withdrew from ' end||x.team_name||' practice.',
 n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from public.internal_notifications n
 join private.practice_captain_alerts a on a.notification_id=n.id
 join private.practice_alert_context x on x.person=a.person and x.practice=n.schedule_event_id and x.room_id=n.conversation_id
 and x.captain=n.recipient_profile_id and x.player=n.actor_user_id and x.event_stamp=a.event_stamp and x.reply_stamp=a.reply_stamp
 where n.recipient_profile_id=(select auth.uid()) and n.notification_type='schedule'
 and ((a.kind='out' and x.response_status='out') or (a.kind='late' and x.response_status='in'
 and exists(select 1 from private.practice_in_order(x.practice) q where q.person=x.person and (q.confirmed or x.capacity is null or q.place<=x.capacity))));
$$;
revoke all on function private.practice_captain_updates() from public,anon,authenticated;
grant execute on function private.practice_captain_updates() to authenticated;
do $$
declare definition text := rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass), ';' || chr(10) || ' ');
begin
 execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
 ||definition||' union all select * from private.practice_captain_updates()';
end $$;
notify pgrst, 'reload schema';

-- Send a private Update only when a player actually moves to a different court.
create function private.practice_round_change() returns trigger language plpgsql security definer set search_path='' as $$
declare
 target record;
 notice uuid;
begin
 if new.revision<>old.revision or new.state->>'finished'='true' or
   (new.state->>'round')::int is distinct from (old.state->>'round')::int+1 then return null; end if;
 for target in
  select c.*,seat.court from private.practice_member_context c
  join private.practice_in_order(new.event_id) q on q.person=c.person
  join private.practice_courts seat on seat.person=c.person and seat.event_id=c.practice and seat.revision=c.event_stamp
   and seat.round_no=(new.state->>'round')::int
  join private.practice_courts prev on prev.person=seat.person and prev.event_id=c.practice and prev.revision=seat.revision
   and prev.round_no=seat.round_no-1 and prev.court<>seat.court
  where c.practice=new.event_id and c.event_stamp=new.revision and (q.confirmed or c.capacity is null or q.place<=c.capacity)
   and exists(select 1 from public.internal_conversation_participants m where m.conversation_id=c.room_id and m.profile_id=c.player and not m.muted)
   and not exists(select 1 from public.internal_notification_preferences where profile_id=c.player and schedule_alerts_enabled=false)
 loop
  insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id,schedule_event_id)
  values(target.player,target.captain,'schedule','Practice court','Court '||target.court||' · Open practice for details.',
   '/team-room?practiceReminder='||new.event_id::text||'&team='||private.practice_url_part(target.team_name)
   ||'&league=Private+team+'||target.room_id::text||'&flight='||private.practice_url_part(target.flight)||'&request='||gen_random_uuid()::text,
   target.room_id,new.event_id) returning id into notice;
  update private.practice_courts set alert=case when round_no=(new.state->>'round')::int then notice end
   where person=target.person and event_id=new.event_id;
  insert into private.practice_series_alerts(notification_id,occurrence,court_alert) values(notice,new.event_id,true);
 end loop;
 return null;
end $$;
revoke all on function private.practice_round_change() from public,anon,authenticated;
create trigger practice_round_change after update of state on private.practice_live
 for each row execute function private.practice_round_change();
