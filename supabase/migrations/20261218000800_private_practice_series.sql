begin;
set local lock_timeout='3s';
create table private.practice_series_dates(
 root uuid not null references public.internal_schedule_events(id) on delete cascade,
 occurrence uuid primary key references public.internal_schedule_events(id) on delete cascade,
 ordinal int not null check(ordinal between 1 and 6),
 unique(root,ordinal)
);
create table private.practice_series_alerts(
 notification_id uuid primary key references public.internal_notifications(id) on delete cascade,
 occurrence uuid not null references public.internal_schedule_events(id) on delete cascade,
 court_alert boolean not null default false,
 promoted_to uuid, unique(occurrence,promoted_to),
 offer_to uuid, unique(occurrence,offer_to)
);
create table private.practice_courts(
 event_id uuid not null references public.internal_schedule_events(id) on delete cascade,
 round_no int not null check(round_no between 1 and 6),
 person uuid not null references public.captain_practice_invitees(id) on delete cascade,
 revision timestamptz not null, court int not null, seat int not null,
 alert uuid unique references public.internal_notifications(id) on delete set null,
 primary key(person,round_no), unique(event_id,round_no,court,seat)
);
alter table private.practice_courts enable row level security;
revoke all on private.practice_courts from public,anon,authenticated;
grant select,insert,update,delete on private.practice_courts to service_role;
alter table private.practice_series_dates enable row level security;
alter table private.practice_series_alerts enable row level security;
revoke all on private.practice_series_dates,private.practice_series_alerts from public,anon,authenticated;
grant select,insert on private.practice_series_dates,private.practice_series_alerts to service_role;

-- Compare the prior lineup to the current one, including pre-existing waitlists.
create function private.practice_in_order(p_event uuid, p_previous public.captain_practice_invitees default null)
returns table(person uuid,place bigint,confirmed boolean)
language sql stable security invoker set search_path='' as $$
 select id,row_number() over(order by captain_confirmed_at is null,responded_at,id),captain_confirmed_at is not null
 from (
  select id,responded_at,captain_confirmed_at from public.captain_practice_invitees
  where event_id=p_event and response_status='in' and id is distinct from (p_previous).id
  union all
  select (p_previous).id,(p_previous).responded_at,(p_previous).captain_confirmed_at
  where (p_previous).response_status='in'
 ) people
$$;
revoke all on function private.practice_in_order(uuid,public.captain_practice_invitees) from public,anon,authenticated;
grant execute on function private.practice_in_order(uuid,public.captain_practice_invitees) to service_role;

create function private.practice_url_part(input text) returns text language sql immutable set search_path='' as $$
 select coalesce(string_agg('%'||substr(bytes,n,2),'' order by n),'')
 from (select encode(convert_to(input,'UTF8'),'hex') bytes) v,
 lateral generate_series(1,length(bytes),2) n
$$;
revoke all on function private.practice_url_part(text) from public,anon,authenticated;

create function private.practice_move_alert() returns trigger language plpgsql security definer set search_path='' as $$
declare
 prior public.captain_practice_invitees;
 practice uuid:=old.event_id;
 previous_capacity int;
 info record;
 promoted record;
 alert_id uuid;
 destination text;
begin
 if tg_table_name='captain_practice_invitees' then
  prior:=old;
  if tg_op='INSERT' then practice:=new.event_id; end if;
  if prior.response_status is distinct from 'in' and not exists(
   select 1 from private.practice_series_alerts a where a.occurrence=practice and a.promoted_to is not null
  ) then return null; end if;
 else
  previous_capacity:=old.capacity;
  if new.capacity is not distinct from previous_capacity then return null; end if;
 end if;
 select e.created_by_user_id as captain,t.room_id,t.team_name,t.flight,v.capacity,v.id as invite,e.scheduled_date
 into info from public.internal_schedule_events e
 join public.captain_practice_invites v on v.event_id=e.id and v.created_by_user_id=e.created_by_user_id
 join public.native_private_teams t on e.metadata->>'leagueName'='Private team '||t.room_id::text
  and e.metadata->>'teamName'=t.team_name and e.metadata->>'flight'=t.flight
 join public.internal_conversations c on c.id=t.room_id and c.related_entity_type='team_room' and c.status='open'
 where e.id=practice and e.event_type='captain_practice' and e.status in ('proposed','confirmed')
  and e.scheduled_date>=(now() at time zone 'America/Chicago')::date
  and exists(select 1 from public.internal_conversation_participants m where m.conversation_id=t.room_id and m.profile_id=e.created_by_user_id)
 for update of e;
 if not found then return null; end if;
 -- Retire an old receipt on demotion so it cannot reappear after a muted promotion.
 delete from private.practice_series_alerts a where a.occurrence=practice and a.promoted_to is not null
  and not exists(select 1 from private.practice_in_order(practice) q
   join public.captain_practice_invitees i on i.id=q.person and i.profile_id=a.promoted_to
   where q.confirmed or info.capacity is null or q.place<=info.capacity);
 if tg_table_name='captain_practice_invitees' then
  if prior.response_status is distinct from 'in' then return null; end if;
 elsif previous_capacity is null or info.capacity<=previous_capacity then return null;
 end if;
 previous_capacity:=coalesce(previous_capacity,info.capacity);
 if previous_capacity is null then return null; end if;
 for promoted in
  select distinct i.profile_id from private.practice_in_order(practice,prior) before_change
  join private.practice_in_order(practice) after_change using(person)
  join public.captain_practice_invitees i on i.id=after_change.person and i.invite_id=info.invite
  join public.internal_conversation_participants m on m.profile_id=i.profile_id and m.conversation_id=info.room_id
  left join public.internal_notification_preferences prefs on prefs.profile_id=i.profile_id
  where before_change.place>previous_capacity and not before_change.confirmed
   and (after_change.place<=info.capacity or info.capacity is null or after_change.confirmed)
   and i.profile_id<>info.captain and not m.muted and coalesce(prefs.schedule_alerts_enabled,true)
   and 1=(select count(*) from public.team_profile_links l where l.profile_user_id=i.profile_id
    and l.team_name=info.team_name and l.league_name='Private team '||info.room_id::text and l.flight=info.flight
    and l.status='accepted' and l.archived_at is null and l.source_type='manual_invite')
   and not exists(select 1 from public.team_room_member_removals r where r.conversation_id=info.room_id and r.profile_id in (info.captain,i.profile_id))
   and not exists(select 1 from public.team_chat_blocks b where
    (b.owner_user_id=i.profile_id and b.blocked_user_id=info.captain) or (b.owner_user_id=info.captain and b.blocked_user_id=i.profile_id))
 loop
  destination:='/team-room?practiceReminder='||practice::text||'&team='||private.practice_url_part(info.team_name)
   ||'&league=Private+team+'||info.room_id::text||'&flight='||private.practice_url_part(info.flight)||'&request='||gen_random_uuid()::text;
  delete from private.practice_series_alerts where occurrence=practice and promoted_to=promoted.profile_id;
  insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id,schedule_event_id)
   values(promoted.profile_id,info.captain,'schedule','Off the waitlist','You’re in for practice. Open your RSVP for details.',destination,info.room_id,practice)
   returning id into alert_id;
  insert into private.practice_series_alerts(notification_id,occurrence,promoted_to) values(alert_id,practice,promoted.profile_id);
 end loop;
 return null;
end $$;
revoke all on function private.practice_move_alert() from public,anon,authenticated;
create trigger practice_move_after_join after insert on public.captain_practice_invitees
 for each row when (new.response_status='in') execute function private.practice_move_alert();
create trigger practice_move_after_reply after update of response_status,responded_at,captain_confirmed_at or delete
 on public.captain_practice_invitees for each row execute function private.practice_move_alert();
create trigger practice_move_after_capacity after update of capacity on public.captain_practice_invites
 for each row execute function private.practice_move_alert();

-- Reuse the ordinary private practice creation transaction for every date.
create function public.native_practice_series(p_owner uuid,p_room uuid,p_team text,p_flight text,p_event uuid,
 p_step int,p_total int,p_action text,p_snapshot text,p_request uuid,p_href text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public set lock_timeout='3s' as $$
declare
 league text:='Private team '||p_room::text;
 today date:=(now() at time zone 'America/Chicago')::date;
 base public.internal_schedule_events%rowtype;
 root_id uuid;
 roster jsonb;
 dates jsonb;
 stamp text;
 details jsonb;
 outcome jsonb;
 capacity_limit int;
 child uuid;
 invitation uuid;
 n int;
 recipient uuid;
 result_count int:=0;
begin
 if p_action is null or p_action not in ('preview','create','stop','offers','offer') or p_step is null or p_step not in (7,14)
  or p_total is null or p_total not in (2,4,6) or p_room is null or p_owner is null then return jsonb_build_object('status',400); end if;
 -- Authorize the captain and serialize all writers for this team.
 outcome:=public.native_create_practice(p_owner,p_team,league,p_flight,'preview');
 if outcome->>'ok' is distinct from 'true' then return jsonb_build_object('status',coalesce((outcome->>'status')::int,403)); end if;
 roster:=outcome->'roster';
 select root into root_id from private.practice_series_dates where occurrence=p_event;
 root_id:=coalesce(root_id,p_event);
 select * into base from public.internal_schedule_events where id=root_id and event_type='captain_practice'
 and created_by_user_id=p_owner and metadata->>'teamName'=p_team and metadata->>'leagueName'=league
 and metadata->>'flight'=p_flight for update;
 if not found then return jsonb_build_object('status',403); end if;
 if exists(select 1 from private.practice_series_dates where root=root_id) then
  perform 1 from public.internal_schedule_events e join private.practice_series_dates d on d.occurrence=e.id
    where d.root=root_id order by e.id for update of e;
  -- Include the original practice for planning, but never in the cancellation set.
  -- Captain-confirmed players retain a place even when confirmations exceed capacity.
  select jsonb_agg(jsonb_build_object(
    'id',e.id,'original',e.id=root_id,'offerable',e.scheduled_date>today,'date',e.scheduled_date,'time',e.scheduled_time,'status',e.status,
    'active',e.scheduled_date>=today and e.status in ('proposed','confirmed'),
    'upcoming',e.id<>root_id and e.scheduled_date>today and e.status in ('proposed','confirmed'),
    'revision',e.updated_at,'capacity',v.capacity,'confirmed',r.confirmed,
    'expected',case when v.capacity is null then r.joined else least(r.joined,greatest(v.capacity,r.confirmed)) end,
    'waiting',case when v.capacity is null then 0 else greatest(0,r.joined-greatest(v.capacity,r.confirmed)) end,
    'invitations',coalesce((
     select jsonb_agg(jsonb_build_object('name',i.player_name,'reply',
      case when i.response_status<>'in' then i.response_status
       when q.confirmed then 'confirmed'
       when q.place>v.capacity then 'waitlist' else 'in' end) order by i.player_name,i.id)
     from private.practice_series_alerts a
     join public.captain_practice_invitees i on i.profile_id=a.offer_to and i.invite_id=v.id and i.event_id=e.id
     left join private.practice_in_order(e.id) q on q.person=i.id
     where a.occurrence=e.id and a.offer_to is not null
    ),'[]'::jsonb),
    'maybe',r.maybe,'unanswered',r.unanswered) order by e.scheduled_date,e.scheduled_time,e.id)
   into dates from public.internal_schedule_events e
   join public.captain_practice_invites v on v.event_id=e.id and v.created_by_user_id=p_owner
   cross join lateral (
    select count(*) filter(where response_status='in') joined,
     count(*) filter(where response_status='in' and captain_confirmed_at is not null) confirmed,
     count(*) filter(where response_status='maybe') maybe,
     count(*) filter(where response_status='unanswered') unanswered
    from public.captain_practice_invitees where invite_id=v.id and event_id=e.id
   ) r
   where (e.id=root_id or e.id in (select occurrence from private.practice_series_dates where root=root_id))
    and e.created_by_user_id=p_owner and e.event_type='captain_practice'
    and e.metadata->>'teamName'=p_team and e.metadata->>'leagueName'=league and e.metadata->>'flight'=p_flight;
  if jsonb_array_length(dates) is distinct from (select count(*)+1 from private.practice_series_dates where root=root_id)
   then return jsonb_build_object('status',409); end if;
  stamp:=md5(root_id::text||dates::text);
  if p_action in ('offers','offer') then
   if stamp is distinct from p_snapshot or not exists(
    select 1 from jsonb_array_elements(dates) day_row where day_row->>'id'=p_event::text
     and (day_row->>'date')::date>today and (day_row->>'active')::boolean
     and (day_row->>'expected')::int<(day_row->>'capacity')::int
   ) then return jsonb_build_object('status',409); end if;
   select id into invitation from public.captain_practice_invites where event_id=p_event;
   -- An In RSVP moves up automatically on its own date. Offer a different date only.
   with ranked as (
    select i.profile_id,i.captain_confirmed_at,v.capacity,d.scheduled_date,
     row_number() over(partition by i.event_id order by i.captain_confirmed_at is null,i.responded_at,i.id) as position
    from public.captain_practice_invitees i
    join public.captain_practice_invites v on v.id=i.invite_id and v.event_id=i.event_id
    join public.internal_schedule_events d on d.id=i.event_id
    where i.response_status='in' and i.event_id<>p_event and v.capacity is not null
     and d.id in (select (x->>'id')::uuid from jsonb_array_elements(dates) x where (x->>'active')::boolean)
   ), eligible as (
    select r.id,r.player_name,r.profile_id,min(w.scheduled_date) as waiting_date
    from private.native_practice_reminder_recipients(p_owner,p_room,p_event,invitation,p_team,p_flight) r
    join ranked w on w.profile_id=r.profile_id and w.position>w.capacity and w.captain_confirmed_at is null
    where not exists(select 1 from private.practice_series_alerts a where a.occurrence=p_event and a.offer_to=r.profile_id)
    group by r.id,r.player_name,r.profile_id
   )
   select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',player_name,'waitingDate',waiting_date)
      order by waiting_date,player_name,id),'[]'::jsonb),
      (array_agg(profile_id) filter(where id=p_request))[1]
    into details,recipient from eligible;
   if p_action='offers' then return jsonb_build_object('status',200,'mode','offers','people',details); end if;
   if recipient is null or p_href is null or p_href not like '/team-room?practiceReminder='||p_event::text||'&%'
    then return jsonb_build_object('status',409); end if;
   insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id,schedule_event_id)
    values(recipient,p_owner,'schedule','Practice opening','Check availability and RSVP. Your other dates stay the same.',p_href,p_room,p_event)
    returning id into child;
   insert into private.practice_series_alerts(notification_id,occurrence,offer_to) values(child,p_event,recipient);
   return jsonb_build_object('status',200,'mode','offered');
  end if;
  if p_action='stop' then
   if stamp is null or p_snapshot is distinct from stamp then return jsonb_build_object('status',409); end if;
   update public.internal_schedule_events e set status='cancelled',updated_at=clock_timestamp()
    from private.practice_series_dates d where d.root=root_id and d.occurrence=e.id
     and e.created_by_user_id=p_owner and e.event_type='captain_practice' and e.metadata->>'teamName'=p_team
     and e.metadata->>'leagueName'=league and e.metadata->>'flight'=p_flight and e.scheduled_date>today
     and e.status in ('proposed','confirmed');
   get diagnostics result_count=row_count;
   return jsonb_build_object('status',200,'mode','stopped','count',result_count);
  end if;
  return jsonb_build_object('status',200,'mode','existing','dates',dates,'snapshot',stamp);
 end if;
 if p_action in ('stop','offers','offer') or base.status not in ('proposed','confirmed') or base.scheduled_date<today or base.metadata?'nextPracticeId'
 then return jsonb_build_object('status',409); end if;
 select capacity into capacity_limit from public.captain_practice_invites where event_id=root_id and created_by_user_id=p_owner for share;
 if not found then return jsonb_build_object('status',409); end if;
 select jsonb_agg(jsonb_build_object('date',base.scheduled_date+i*p_step,'time',base.scheduled_time,
  'conflict',exists(select 1 from public.internal_schedule_events e where e.event_type='captain_practice'
    and e.metadata->>'leagueName'=league and e.scheduled_date=base.scheduled_date+i*p_step
    and e.scheduled_time=base.scheduled_time and e.status<>'cancelled')) order by i)
  into dates from generate_series(1,p_total) i;
 stamp:=md5(jsonb_build_array(root_id,base.updated_at,capacity_limit,dates,roster)::text);
 if p_action='preview' then
  return jsonb_build_object('status',200,'mode','preview','dates',dates,'snapshot',stamp,'revision',base.updated_at,
    'names',(select jsonb_agg(r->>'name') from jsonb_array_elements(roster) r));
 end if;
 if p_request is null or p_snapshot is distinct from stamp or dates @> '[{"conflict":true}]'::jsonb or
   p_href is null or length(p_href)>1500 or p_href not like '/team-room?practiceReminder='||p_request::text||'&%&request='||p_request::text
   or exists(select 1 from public.internal_schedule_events where id=p_request)
 then return jsonb_build_object('status',409); end if;
 for n in 1..p_total loop
  child:=case when n=1 then p_request else gen_random_uuid() end;
  details:=jsonb_build_object('date',base.scheduled_date+n*p_step,'time',coalesce(base.scheduled_time,''),
    'endTime',coalesce(base.metadata->>'practiceEndTime',''),'facility',coalesce(base.facility,''),
    'focus',coalesce(base.metadata->>'practiceNotes',''),'recurrence','');
  outcome:=public.native_create_practice(p_owner,p_team,league,p_flight,'create',child,details,capacity_limit,roster);
  if outcome->>'ok' is distinct from 'true' then raise exception 'Roster or dates changed' using errcode='P0001'; end if;
  insert into private.practice_series_dates values(root_id,child,n);
  update public.internal_schedule_events set metadata=metadata||jsonb_build_object('nativeSeriesDate',true) where id=child;
 end loop;
 if base.recurrence_rule in ('weekly','biweekly') then
  update public.internal_schedule_events set metadata=metadata||jsonb_build_object('nextPracticeId',p_request::text)
   where id=root_id;
 end if;
 select id into invitation from public.captain_practice_invites where event_id=p_request;
 with saved as (
  insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id,schedule_event_id)
   select r.profile_id,p_owner,'schedule','New practice series','Open the first date and RSVP for each practice.',p_href,p_room,p_request
   from private.native_practice_reminder_recipients(p_owner,p_room,p_request,invitation,p_team,p_flight) r returning id)
 insert into private.practice_series_alerts(notification_id,occurrence) select id,p_request from saved;
 get diagnostics result_count=row_count;
 return jsonb_build_object('status',200,'mode','created','count',p_total,'alerts',result_count);
exception when raise_exception then return jsonb_build_object('status',409);
end $$;
revoke all on function public.native_practice_series(uuid,uuid,text,text,uuid,int,int,text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.native_practice_series(uuid,uuid,text,text,uuid,int,int,text,text,uuid,text) to service_role;

create function private.practice_series_updates()
returns table (
  id uuid, recipient_profile_id uuid, notification_type text, title text, body text, href text,
  conversation_id uuid, schedule_event_id uuid, read_at timestamptz, created_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select n.id, n.recipient_profile_id, 'schedule', case when receipt.court_alert then 'Practice court' when receipt.promoted_to is not null then 'Off the waitlist' when receipt.offer_to is null then 'New practice series' else 'Practice opening' end,
    case when receipt.court_alert then 'Court '||assignment.court||' · Open practice for details.' when receipt.promoted_to is not null then 'You’re in for practice. Open your RSVP for details.' when receipt.offer_to is null then 'Open the first date and RSVP for each practice.' else 'Check availability and RSVP. Your other dates stay the same.' end, n.href, n.conversation_id, n.schedule_event_id, n.read_at, n.created_at
  from public.internal_notifications n
  join private.practice_series_alerts receipt on receipt.occurrence=n.schedule_event_id and receipt.notification_id=n.id
  left join private.practice_courts assignment on assignment.alert=n.id
  join public.internal_schedule_events e on e.id = n.schedule_event_id and e.created_by_user_id = n.actor_user_id
  join public.native_private_teams t on t.room_id = n.conversation_id
  join public.internal_conversations c on c.id = t.room_id and c.related_entity_type = 'team_room' and c.status = 'open'
  where n.recipient_profile_id = (select auth.uid()) and n.notification_type = 'schedule'
    and (not receipt.court_alert or (assignment.revision=e.updated_at and e.status in ('confirmed','proposed')
     and exists(select 1 from private.practice_in_order(e.id) q join public.captain_practice_invitees i on i.id=q.person
      join public.captain_practice_invites v on v.id=i.invite_id where q.person=assignment.person and i.profile_id=n.recipient_profile_id
       and (q.confirmed or v.capacity is null or q.place<=v.capacity))))
    and (receipt.promoted_to is null or (receipt.promoted_to=n.recipient_profile_id and e.status in ('proposed','confirmed')
      and e.scheduled_date>=(now() at time zone 'America/Chicago')::date and exists(
       select 1 from private.practice_in_order(e.id) q
       join public.captain_practice_invitees i on i.id=q.person and i.profile_id=n.recipient_profile_id
       join public.captain_practice_invites v on v.id=i.invite_id
       where q.confirmed or v.capacity is null or q.place<=v.capacity)))
    and (receipt.offer_to is null or (receipt.offer_to=n.recipient_profile_id and e.status in ('confirmed','proposed') and e.scheduled_date>=(now() at time zone 'America/Chicago')::date))
    and n.actor_user_id <> n.recipient_profile_id
    and e.status <> 'cancelled' and e.event_type = 'captain_practice' and e.metadata->>'teamName' = t.team_name
    and e.metadata->>'leagueName' = 'Private team ' || t.room_id::text and e.metadata->>'flight' = t.flight
    and exists (
      select 1 from public.captain_practice_invitees person
      join public.captain_practice_invites invite on invite.id = person.invite_id and invite.event_id = e.id
      where person.event_id = e.id and person.profile_id = n.recipient_profile_id
    )
    and exists (
      select 1 from public.internal_conversation_participants member
      join public.team_profile_links link on link.profile_user_id = member.profile_id
      where member.conversation_id = t.room_id and member.profile_id = n.recipient_profile_id
        and link.team_name = t.team_name and link.league_name = 'Private team ' || t.room_id::text
        and link.flight = t.flight and link.status = 'accepted' and link.archived_at is null and link.source_type = 'manual_invite'
    )
    and not exists (
      select 1 from public.team_room_member_removals removal
      where removal.conversation_id = t.room_id and removal.profile_id = n.recipient_profile_id
    )
    and not exists (
      select 1 from public.team_chat_blocks block
      where (block.owner_user_id = n.recipient_profile_id and block.blocked_user_id = n.actor_user_id)
         or (block.owner_user_id = n.actor_user_id and block.blocked_user_id = n.recipient_profile_id)
    );
$$;
revoke all on function private.practice_series_updates() from public, anon, authenticated;
grant execute on function private.practice_series_updates() to authenticated;

-- Preserve the existing view OID so marking Updates read uses the same visibility rules.
do $$
declare definition text := rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass), ';' || chr(10) || ' ');
begin
  execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
    || definition || ' union all select * from private.practice_series_updates()';
end;
$$;
notify pgrst, 'reload schema';
commit;
