begin;
set local lock_timeout='3s';
create table private.practice_live(
 event_id uuid primary key references public.internal_schedule_events(id) on delete cascade,
 revision timestamptz not null,state jsonb not null,results jsonb not null default '{}'
);
alter table private.practice_live enable row level security;
revoke all on private.practice_live from public,anon,authenticated;
grant select,insert,update on private.practice_live to service_role;
create function public.practice_courts(p_owner uuid,p_room uuid,p_team text,p_flight text,p_event uuid,
 p_revision timestamptz,p_snapshot text default null,p_plan jsonb default null,p_href text default null,p_action text default null,p_minutes int default null,p_score jsonb default null)
returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare
 league text:='Private team '||p_room::text;
 players jsonb;
 existing jsonb;
 stamp text;
 sent int:=0;
 v_capacity int;
 saved record;
 notification uuid;
 live jsonb;
 archive boolean;
 scores jsonb;
 score_key text;
 court_number int;
 attendance jsonb;
 assigned jsonb;
 today boolean;
 idx int;
 total int;
 duration int;
 deadline bigint;
 remaining bigint;
 tick bigint;
begin
 if (public.native_create_practice(p_owner,p_team,league,p_flight,'preview')->>'ok') is distinct from 'true' then return null; end if;
 select v.capacity,e.scheduled_date=(now() at time zone 'America/Chicago')::date and e.status<>'completed',e.scheduled_date<(now() at time zone 'America/Chicago')::date or e.status='completed' into v_capacity,today,archive from public.internal_schedule_events e
 join public.captain_practice_invites v on v.event_id=e.id and v.created_by_user_id=p_owner
 where e.id=p_event and e.created_by_user_id=p_owner and e.event_type='captain_practice'
 and e.metadata->>'leagueName'=league and e.metadata->>'teamName'=p_team and e.metadata->>'flight'=p_flight
 and e.updated_at=p_revision and e.status in ('confirmed','proposed','completed') for update of e,v;
 if not found then return null; end if;
 perform 1 from public.captain_practice_invitees where event_id=p_event order by id for update;
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'name',i.player_name) order by q.place),'[]') into players
 from private.practice_in_order(p_event) q join public.captain_practice_invitees i on i.id=q.person
 where q.confirmed or v_capacity is null or q.place<=v_capacity;
 select coalesce(jsonb_agg(jsonb_build_object('id',person,'court',court,'seat',seat,'round',round_no) order by round_no,court,seat),'[]')
 into existing from private.practice_courts where event_id=p_event and revision=p_revision;
 tick:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 if archive and (p_plan is not null or coalesce(p_action,'score')<>'score') then return null; end if;
 select state,results into live,scores from private.practice_live where event_id=p_event and revision=p_revision;
 scores:=coalesce(scores,'{}');
 stamp:=md5(players::text||existing::text||coalesce(live::text,'')||scores::text);
 if p_action='score' then
  if live is null or p_snapshot is distinct from stamp or p_plan is not null
   or jsonb_typeof(p_score) is distinct from 'object'
   or not coalesce(p_score->>'round' ~ '^[1-6]$' and p_score->>'court' ~ '^[1-9][0-9]{0,2}$',false)
   then return null; end if;
  idx:=(p_score->>'round')::int;
  court_number:=(p_score->>'court')::int;
  if idx>(live->>'round')::int or (select count(*) from private.practice_courts
    where event_id=p_event and revision=p_revision and round_no=idx and court=court_number) not in (2,4)
    then return null; end if;
  score_key:=idx::text||'-'||court_number::text;
  if p_score->'clear'='true'::jsonb then
   scores:=scores-score_key;
  elsif p_score->>'a' ~ '^[0-9]{1,2}$' and p_score->>'b' ~ '^[0-9]{1,2}$'
   and (p_score->>'a')::int+(p_score->>'b')::int>0 then
   scores:=scores||jsonb_build_object(score_key,jsonb_build_object('a',(p_score->>'a')::int,'b',(p_score->>'b')::int));
  else return null; end if;
  update private.practice_live set results=scores where event_id=p_event and revision=p_revision;
  stamp:=md5(players::text||existing::text||live::text||scores::text);
 elsif p_action is not null then
  if not today or p_plan is not null or p_snapshot is distinct from stamp or existing='[]'::jsonb then return null; end if;
  select max(round_no) into total from private.practice_courts where event_id=p_event and revision=p_revision;
  idx:=coalesce((live->>'round')::int,1);
  duration:=(live->>'minutes')::int;
  deadline:=(live->>'endsAt')::bigint;
  remaining:=(live->>'pausedMs')::bigint;
  if p_action='finish' and live is not null and not (live->>'finished')::boolean then
   live:=jsonb_build_object('finished',true,'round',idx,'minutes',duration);
  else
   if exists(select 1 from generate_series(1,total) n where
    (select count(*) from private.practice_courts a where a.event_id=p_event and a.round_no=n)<>jsonb_array_length(players)
    or exists(select 1 from jsonb_array_elements(players) x where not exists(
     select 1 from private.practice_courts a where a.event_id=p_event and a.round_no=n and a.person=(x->>'id')::uuid)))
    then return null; end if;
   if p_action='start' and live is null and p_minutes between 1 and 90 then
    duration:=p_minutes;
    deadline:=tick+duration*60000;
   elsif p_action='next' and idx<total and live->>'finished'='false' then
    idx:=idx+1; deadline:=tick+duration*60000; remaining:=null;
   elsif p_action='pause' and deadline>tick then
    remaining:=deadline-tick; deadline:=null;
   elsif p_action='resume' and remaining>0 then
    deadline:=tick+remaining; remaining:=null;
   else return null;
   end if;
   live:=jsonb_build_object('round',idx,'minutes',duration,'endsAt',deadline,'pausedMs',remaining,'finished',false);
  end if;
  -- Each transition gets a fresh version even when two changes land in the same millisecond.
  live:=live||jsonb_build_object('version',gen_random_uuid());
  insert into private.practice_live(event_id,revision,state) values(p_event,p_revision,live)
   on conflict(event_id) do update set revision=excluded.revision,state=excluded.state,results=scores;
  stamp:=md5(players::text||existing::text||live::text||scores::text);
 end if;
 if p_plan is null then
  select jsonb_build_object('present',count(*) filter(where a.present),'absent',count(*) filter(where not a.present),
    'unmarked',count(*) filter(where a.present is null)) into attendance
   from public.captain_practice_invitees i left join public.native_practice_attendance a on a.invitee_id=i.id
   where i.event_id=p_event;
  -- Use assigned players for historical results even after an RSVP changes.
  if live is not null then
   select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'name',i.player_name) order by a.court,a.seat),'[]')
    into assigned from private.practice_courts a join public.captain_practice_invitees i on i.id=a.person
    where a.event_id=p_event and a.round_no=1;
  end if;
  return jsonb_build_object('players',players,'assigned',assigned,'plan',existing,'snapshot',stamp,'today',today,'live',live,
   'date',(select scheduled_date from public.internal_schedule_events where id=p_event),'archive',archive,'scores',scores,'attendance',attendance);
 end if;
 if live is not null then return null; end if;
 if p_snapshot is distinct from stamp or jsonb_typeof(p_plan)<>'array' or jsonb_array_length(p_plan) not between 2 and 1500
 or p_href is null or p_href not like '/team-room?practiceReminder='||p_event::text||'&%' then return null; end if;
 -- Legacy single-round plans omit the round number.
 select jsonb_agg(x||jsonb_build_object('round',coalesce((x->>'round')::int,1))) into p_plan from jsonb_array_elements(p_plan) x;
 if exists(
  with seats as (select * from jsonb_to_recordset(p_plan) x(id uuid,court int,seat int,round int)),
  bookings as (select round,court,count(*) n,count(distinct seat) distinct_seats,max(seat) last_seat from seats group by round,court),
  rounds as (select round,count(*) n,count(distinct id) people from seats group by round)
  select 1 from seats x where x.id is null or x.court is null or x.court not between 1 and 999
   or x.seat is null or x.seat not between 1 and 4 or x.round not between 1 and 6
   or not exists(select 1 from jsonb_array_elements(players) r where r->>'id'=x.id::text)
  union all select 1 from rounds where n<>jsonb_array_length(players) or people<>n
  union all select 1 from rounds having max(round)<>count(*)
  union all select 1 from bookings b where n not between 2 and 4 or distinct_seats<>n or last_seat<>n
   or not exists(select 1 from bookings opening where opening.round=1 and opening.court=b.court and opening.n=b.n)
 ) then return null; end if;
 if existing @> p_plan and p_plan @> existing then return jsonb_build_object('sent',0); end if;
 delete from private.practice_courts where event_id=p_event;
 insert into private.practice_courts(event_id,person,revision,court,seat,round_no)
 select p_event,id,p_revision,court,seat,round from jsonb_to_recordset(p_plan) x(id uuid,court int,seat int,round int);
 for saved in
  select i.profile_id,i.id,a.court from private.practice_courts a
  join public.captain_practice_invitees i on i.id=a.person
  join public.internal_conversation_participants m on m.conversation_id=p_room and m.profile_id=i.profile_id
  left join public.internal_notification_preferences prefs on prefs.profile_id=i.profile_id
  where a.event_id=p_event and a.round_no=1 and i.profile_id<>p_owner and not m.muted and coalesce(prefs.schedule_alerts_enabled,true)
  and exists(select 1 from public.team_profile_links l where l.profile_user_id=i.profile_id and l.team_name=p_team
   and l.league_name=league and l.flight=p_flight and l.status='accepted' and l.archived_at is null and l.source_type='manual_invite')
  and not exists(select 1 from public.team_room_member_removals r where r.profile_id=i.profile_id and r.conversation_id=p_room)
  and not exists(select 1 from public.team_chat_blocks b where (b.owner_user_id=i.profile_id and b.blocked_user_id=p_owner)
   or (b.owner_user_id=p_owner and b.blocked_user_id=i.profile_id))
 loop
  insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id,schedule_event_id)
   values(saved.profile_id,p_owner,'schedule','Practice court','Court '||saved.court||' · Open practice for details.',p_href,p_room,p_event) returning id into notification;
  update private.practice_courts set alert=notification where person=saved.id and round_no=1;
  insert into private.practice_series_alerts(notification_id,occurrence,court_alert) values(notification,p_event,true);
  sent:=sent+1;
 end loop;
 return jsonb_build_object('sent',sent);
end $$;
revoke all on function public.practice_courts(uuid,uuid,text,text,uuid,timestamptz,text,jsonb,text,text,int,jsonb) from public,anon,authenticated;
grant execute on function public.practice_courts(uuid,uuid,text,text,uuid,timestamptz,text,jsonb,text,text,int,jsonb) to service_role;

create function public.my_practice_courts(p_owner uuid,p_events uuid[])
returns table(event_id uuid,person uuid,court int,seat int,round_no int,players int,live jsonb,won int,lost int)
language sql stable security invoker set search_path='' as $$
 select a.event_id,a.person,a.court,a.seat,a.round_no,
  size.n,case when done.finished then jsonb_build_object('round',l.state->'round','finished',true) else l.state end,
  case when done.finished then (result.score->>(case when a.seat<=size.n/2 then 'a' else 'b' end))::int end,
  case when done.finished then (result.score->>(case when a.seat<=size.n/2 then 'b' else 'a' end))::int end
 from private.practice_courts a join public.internal_schedule_events e on e.id=a.event_id and e.updated_at=a.revision
 left join private.practice_live l on l.event_id=e.id and l.revision=e.updated_at
 cross join lateral (select count(*)::int n from private.practice_courts b where b.event_id=a.event_id and b.round_no=a.round_no and b.court=a.court) size
 cross join lateral (select l.state is not null and (l.state->>'finished'='true' or e.status='completed' or e.scheduled_date<(now() at time zone 'America/Chicago')::date) finished) done
 cross join lateral (select l.results->(a.round_no::text||'-'||a.court::text) score) result
 join public.captain_practice_invitees i on i.id=a.person and i.profile_id=p_owner and i.response_status='in'
 join public.captain_practice_invites v on v.id=i.invite_id
 join lateral private.practice_in_order(e.id) q on q.person=i.id
 where (q.confirmed or v.capacity is null or q.place<=v.capacity) and a.event_id=any(p_events) and e.status in ('confirmed','proposed','completed') order by a.event_id,a.round_no
$$;
revoke all on function public.my_practice_courts(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.my_practice_courts(uuid,uuid[]) to service_role;
notify pgrst,'reload schema';
commit;
