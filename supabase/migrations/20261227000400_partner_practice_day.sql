begin;
set local lock_timeout='5s';

-- An opt-in is per person and practice. A reminder is never a shared chat message.
create table private.partner_practice_players (
 practice uuid not null references private.partner_practices(invite) on delete cascade,
 player uuid not null references public.profiles(id) on delete cascade,
 revision uuid not null unique,
 arrival text check(arrival in ('way','here','late')),
 recap uuid references public.internal_messages(id) on delete set null,
 minutes smallint not null default 0 check(minutes in (0,30,60,120)),
 due_at timestamptz,
 primary key(practice,player)
);
alter table private.partner_practice_players enable row level security;
create index partner_practice_due on private.partner_practice_players(due_at) where due_at is not null;
create index partner_practices_confirmed on private.partner_practices(room,play_date) where decision='accept';
revoke all on private.partner_practice_players from public,anon,authenticated,service_role;

-- Re-registration from a build without these cards must clear its capability.
alter table private.native_hit_push_devices add column partner_enabled boolean not null default false;
create function private.reset_partner_device() returns trigger language plpgsql set search_path='' as $$
begin
 new.partner_enabled:=false;
 return new;
end $$;
revoke all on function private.reset_partner_device() from public,anon,authenticated,service_role;
create trigger reset_partner_device before update of profile_id,enabled,device_token on private.native_hit_push_devices
 for each row execute function private.reset_partner_device();
create function public.bind_native_partner_push(p_installation uuid,p_secret_hash text,p_profile uuid,p_token text,
 p_enabled boolean,p_coach_activity boolean,p_android boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare accepted boolean;
begin
 accepted:=public.bind_native_score_push(p_installation,p_secret_hash,p_profile,p_token,p_enabled,p_coach_activity,p_android);
 if accepted and p_enabled then
  update private.native_hit_push_devices set partner_enabled=true
   where installation_id=p_installation and profile_id=p_profile and secret_hash=p_secret_hash and enabled;
 end if;
 return accepted;
end $$;

create function private.partner_session_phase(d date,t text) returns text
language sql stable set search_path='' as $$
 select case when d<today-7 then 'past'
  when t='' then case when d>today then 'scheduled' when d=today then 'playing' else 'recap' end
  when now()<starts-interval '2 hours' then 'scheduled'
  when now()<starts then 'arriving'
  when now()<starts+interval '2 hours' then 'playing'
  else 'recap' end
 from (select (now() at time zone 'America/Chicago')::date today,
  (d+nullif(t,'')::time) at time zone 'America/Chicago' starts) clock;
$$;

-- One read for the direct chat. Only the caller sees their notification settings.
create function public.native_partner_day_state(p_owner uuid,p_room uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 with sessions as materialized (
  select i.*,private.partner_session_phase(i.play_date,i.play_time) as phase
  from private.partner_practices i where i.room=p_room and i.decision='accept' and p_owner in (i.host,i.guest)
   and i.play_date>=(now() at time zone 'America/Chicago')::date-7 and private.partner_session_valid(i)
 ), ranked as (
  select s.*,row_number() over(order by case phase when 'playing' then 0 when 'arriving' then 1
    when 'scheduled' then 2 else 3 end,case when phase='recap' then play_date end desc,play_date,play_time,invite) pos
  from sessions s
 )
 select public.native_partner_chat_state(p_owner,p_room)||jsonb_build_object('partnerSessions',coalesce((
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'id',s.invite,'cardId',s.card,'clubId',s.club,'date',s.play_date,'time',s.play_time,'phase',s.phase,
   'revision',coalesce(me.revision,s.invite),'minutes',coalesce(me.minutes,0),
   'phone',exists(select from private.native_hit_push_devices d where d.profile_id=p_owner and d.enabled and d.partner_enabled and d.expires_at>now()),
   'muted',p.muted or not coalesce(pref.schedule_alerts_enabled,true),
   'arrival',me.arrival,'partnerArrival',them.arrival,'shared',me.recap is not null,'partnerShared',them.recap is not null,
   'focus',case when s.previous is not null then s.goal end,
   -- Only read the sender's own structured, published recap. No calendar notes.
   'nextFocus',case when mine.id is not null and not exists(
      select from private.partner_practices f where f.previous=s.invite and f.decision='accept')
     then nullif(split_part(mine.body,chr(10)||'Next time: ',2),'') end
  )) order by s.pos)
  from ranked s join public.internal_conversation_participants p on p.conversation_id=s.room and p.profile_id=p_owner
  left join public.internal_notification_preferences pref on pref.profile_id=p_owner
  left join private.partner_practice_players me on me.practice=s.invite and me.player=p_owner
  left join public.internal_messages mine on mine.id=me.recap and mine.sender_user_id=p_owner and mine.deleted_at is null
  left join private.partner_practice_players them on them.practice=s.invite and them.player<>p_owner
  where s.pos<=8),'[]'::jsonb));
$$;

create function public.native_partner_session(p_owner uuid,p_room uuid,p_id uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 s private.partner_practices;
 me private.partner_practice_players;
 op text:=p_input->>'action';
 phase text;
 starts timestamptz;
 body text;
 result jsonb;
 next_day date;
 next_time text;
 focus text;
 other uuid;
begin
 perform from public.internal_conversations where id=p_room for update;
 select * into s from private.partner_practices where room=p_room and invite=(p_input->>'practice')::uuid
  and p_owner in (host,guest) and decision='accept' for update;
 if not found or private.partner_practice_contact(p_room,p_owner) is null then return '{"code":"forbidden"}'; end if;
 perform from public.player_calendar_items where id in (s.event,s.guest_event) order by id for share;
 if private.partner_session_valid(s) is not true then return '{"code":"stale"}'; end if;
 select * into me from private.partner_practice_players where practice=s.invite and player=p_owner for update;
 if op='partner_again' then
  if me.recap is null or me.revision is distinct from (p_input->>'revision')::uuid
    or s.card is distinct from p_input->>'cardId'
    or not exists(select from public.internal_messages where id=me.recap and sender_user_id=p_owner and deleted_at is null)
    then return '{"code":"stale"}'; end if;
  other:=case when p_owner=s.host then s.guest else s.host end;
  next_day:=(p_input->>'date')::date;
  next_time:=p_input->>'time';
  focus:=btrim(p_input->>'focus');
  body:='Practice again · '||s.drill||' · '||to_char(next_day,'Mon FMDD, YYYY')||
    case when next_time='' then ' · Flexible time' else ' · '||to_char(next_time::time,'FMHH12:MI AM')||' CT' end||
    chr(10)||'Focus: '||focus;
  if exists(select from private.partner_practices f join public.internal_messages m on m.id=f.invite
    where f.invite=p_id and f.previous=s.invite and f.source_recap=me.recap and f.host=p_owner and f.guest=other
     and f.club is not distinct from p_input->>'clubId' and m.deleted_at is null)
    and (select m.body from public.internal_messages m where m.id=p_id)=body
    then return '{"code":"ok"}'; end if;
  if phase not in ('playing','recap') or exists(select from public.internal_messages where id=p_id)
    or exists(select from private.partner_practices f where f.previous=s.invite and f.decision='accept')
    then return '{"code":"stale"}'; end if;
  if next_day is null or next_time is null or private.partner_slot_future(next_day,next_time) is not true
    or (next_time='' and next_day<=(now() at time zone 'America/Chicago')::date)
    or next_day>(now() at time zone 'America/Chicago')::date+365
    or coalesce(length(focus),0) not between 1 and 160 or focus ~ '[[:cntrl:]]'
    then return '{"code":"invalid"}'; end if;
  update private.partner_practices x set decision='stale' where x.room=p_room and x.decision is null
    and not private.partner_practice_current(x);
  if exists(select from private.partner_practices where room=p_room and decision is null)
    then return '{"code":"busy"}'; end if;
  result:=public.native_player_chats_action(p_owner,'send',p_room,p_id,null,null,body,null);
  if result->>'code' is distinct from 'ok' then return result; end if;
  insert into private.partner_practices(invite,room,host,guest,previous,source_recap,card,drill,goal,
     club,shared_location,offer,proposer,play_date,play_time)
   values(p_id,p_room,p_owner,other,s.invite,me.recap,s.card,s.drill,focus,p_input->>'clubId',
     coalesce(p_input->>'location',''),p_id,p_owner,next_day,next_time);
  return '{"code":"ok"}';
 end if;
 if me.revision=p_id then return '{"code":"ok"}'; end if;
 if coalesce(me.revision,s.invite) is distinct from (p_input->>'revision')::uuid then return '{"code":"stale"}'; end if;
 phase:=private.partner_session_phase(s.play_date,s.play_time);
 starts:=(s.play_date+nullif(s.play_time,'')::time) at time zone 'America/Chicago';
 if phase='past' or me.recap is not null then return '{"code":"stale"}'; end if;
 if op='partner_reminder' then
  me.minutes:=(p_input->>'minutes')::smallint;
  if me.minutes is null or me.minutes not in (0,30,60,120) then return '{"code":"invalid"}'; end if;
  me.due_at:=case when me.minutes>0 then starts-make_interval(mins=>me.minutes) end;
  if me.minutes>0 then
   if me.due_at is null or me.due_at<=now() or me.arrival is not null then return '{"code":"stale"}'; end if;
   if not exists(select from private.native_hit_push_devices d where d.profile_id=p_owner and d.enabled and d.partner_enabled and d.expires_at>now())
    or exists(select from public.internal_conversation_participants p where p.profile_id=p_owner and p.conversation_id=p_room and p.muted)
    or exists(select from public.internal_notification_preferences pref where pref.profile_id=p_owner and not pref.schedule_alerts_enabled)
    then return '{"code":"paused"}'; end if;
  end if;
 elsif op='partner_arrival' then
  if phase not in ('arriving','playing') or p_input->>'arrival' is not distinct from me.arrival then return '{"code":"stale"}'; end if;
  me.arrival:=p_input->>'arrival';
  body:=case me.arrival when 'way' then 'I’m on my way to practice.' when 'late' then 'I’m running late for practice.'
   when 'here' then 'I’m here for practice.' end;
  if body is null then return '{"code":"invalid"}'; end if;
  body:=body||' · '||s.drill;
  me.minutes:=0;me.due_at:=null;
 elsif op='partner_recap' then
  if phase not in ('playing','recap') then return '{"code":"stale"}'; end if;
  if coalesce(length(btrim(p_input->>'win')),0) not between 1 and 160 or coalesce(length(btrim(p_input->>'next')),0) not between 1 and 160
    or ((p_input->>'win')||(p_input->>'next')) ~ '[[:cntrl:]]' then return '{"code":"invalid"}'; end if;
  body:='Practice recap · '||s.drill||' · '||to_char(s.play_date,'Mon FMDD')||chr(10)||
    'What worked: '||btrim(p_input->>'win')||chr(10)||'Next time: '||btrim(p_input->>'next');
  me.recap:=p_id;me.minutes:=0;me.due_at:=null;
 else return '{"code":"invalid"}'; end if;
 if body is not null then
  if exists(select from public.internal_messages where id=p_id) then return '{"code":"stale"}'; end if;
  result:=public.native_player_chats_action(p_owner,'send',p_room,p_id,null,null,body,null);
  if result->>'code' is distinct from 'ok' then return result; end if;
 end if;
 insert into private.partner_practice_players(practice,player,revision,arrival,recap,minutes,due_at)
 values(s.invite,p_owner,p_id,me.arrival,me.recap,coalesce(me.minutes,0),me.due_at)
 on conflict(practice,player) do update set revision=excluded.revision,arrival=excluded.arrival,
   recap=excluded.recap,minutes=excluded.minutes,due_at=excluded.due_at;
 return '{"code":"ok"}';
end $$;

-- The existing 15-minute scheduler claims at most 12 opted-in devices.
-- An edit, check-in, mute or contact change invalidates a claim before delivery.
create table private.partner_practice_delivery (
 reminder_id uuid references private.partner_practice_players(revision) on update cascade on delete cascade,
 installation_id uuid references private.native_hit_push_devices(installation_id) on delete cascade,
 attempt_id uuid unique not null,attempts smallint not null,retry_at timestamptz not null,complete boolean not null,
 primary key(reminder_id,installation_id)
);
alter table private.partner_practice_delivery enable row level security;
revoke all on private.partner_practice_delivery from public,anon,authenticated,service_role;
create function private.reset_partner_attempts() returns trigger language plpgsql set search_path='' as $$
begin
 delete from private.partner_practice_delivery where reminder_id=old.revision;
 return new;
end $$;
revoke all on function private.reset_partner_attempts() from public,anon,authenticated,service_role;
create trigger reset_partner_attempts before update of revision on private.partner_practice_players
 for each row execute function private.reset_partner_attempts();

create view private.due_partner_devices as
 select a.revision reminder_id,a.player,a.practice,a.due_at,s.room,
  (s.play_date+nullif(s.play_time,'')::time) at time zone 'America/Chicago' starts_at,
  d.installation_id,d.device_token,d.updated_at
 from private.partner_practice_players a
 join private.partner_practices s on s.invite=a.practice and a.player in (s.host,s.guest)
 join private.native_hit_push_devices d on d.profile_id=a.player
 join public.internal_conversation_participants p on p.conversation_id=s.room and p.profile_id=a.player
 left join public.internal_notification_preferences pref on pref.profile_id=a.player
 where a.due_at between now()-interval '45 minutes' and now() and a.minutes>0
  and (s.play_date+nullif(s.play_time,'')::time) at time zone 'America/Chicago'>now()
  and d.enabled and d.partner_enabled and d.expires_at>now() and not p.muted
  and coalesce(pref.schedule_alerts_enabled,true) and private.partner_session_valid(s);
revoke all on private.due_partner_devices from public,anon,authenticated,service_role;

create function public.claim_partner_practice_push()
returns table(reminder_id uuid,attempt_id uuid,installation_id uuid,profile_id uuid,device_token text,
 updated_at timestamptz,room_id uuid,practice_id uuid,starts_at timestamptz)
language sql volatile security definer set search_path='' as $$
 with due as materialized (
  select v.* from private.due_partner_devices v join private.partner_practice_players a on a.revision=v.reminder_id
   left join private.partner_practice_delivery d on d.reminder_id=v.reminder_id and d.installation_id=v.installation_id
  where d.reminder_id is null or (not d.complete and d.attempts<3 and d.retry_at<=now())
  order by v.due_at,v.reminder_id,v.installation_id limit 12 for update of a skip locked
 ), claimed as (
  insert into private.partner_practice_delivery as d(reminder_id,installation_id,attempt_id,attempts,retry_at,complete)
   select v.reminder_id,v.installation_id,gen_random_uuid(),1,now()+interval '10 minutes',false from due v
  on conflict(reminder_id,installation_id) do update set attempts=d.attempts+1,attempt_id=excluded.attempt_id,retry_at=excluded.retry_at
   where not d.complete and d.attempts<3 and d.retry_at<=now()
  returning d.reminder_id,d.installation_id,d.attempt_id
 )
 select v.reminder_id,c.attempt_id,v.installation_id,v.player,v.device_token,v.updated_at,v.room,v.practice,v.starts_at
 from due v join claimed c on v.reminder_id=c.reminder_id and v.installation_id=c.installation_id;
$$;

create function public.partner_practice_push_current(p_reminders uuid[],p_attempts uuid[],p_device_versions timestamptz[])
returns table(attempt_id uuid) language sql stable security definer set search_path='' as $$
 select d.attempt_id from unnest(p_reminders,p_attempts,p_device_versions) t(reminder,attempt,version)
 join private.partner_practice_delivery d on d.attempt_id=t.attempt and d.reminder_id=t.reminder and not d.complete
 join private.due_partner_devices v on v.reminder_id=d.reminder_id and v.installation_id=d.installation_id and v.updated_at=t.version;
$$;
create function public.finish_partner_practice_push(p_reminder uuid,p_installation uuid,p_attempt uuid,p_expired_at timestamptz)
returns void language sql security definer set search_path='' as $$
 with finished as (
  update private.partner_practice_delivery d set complete=true
   where d.reminder_id=p_reminder and d.installation_id=p_installation and d.attempt_id=p_attempt and not d.complete
   returning d.installation_id,d.reminder_id
 )
 update private.native_hit_push_devices device set enabled=false,updated_at=now()
 from finished f join private.partner_practice_players a on a.revision=f.reminder_id
 where device.installation_id=f.installation_id and device.profile_id=a.player and device.updated_at=p_expired_at;
$$;

revoke all on function private.partner_session_valid(private.partner_practices),private.partner_session_phase(date,text),
 public.bind_native_partner_push(uuid,text,uuid,text,boolean,boolean,boolean),public.native_partner_day_state(uuid,uuid),
 public.native_partner_session(uuid,uuid,uuid,jsonb),public.claim_partner_practice_push(),
 public.partner_practice_push_current(uuid[],uuid[],timestamptz[]),public.finish_partner_practice_push(uuid,uuid,uuid,timestamptz)
 from public,anon,authenticated,service_role;
grant execute on function public.bind_native_partner_push(uuid,text,uuid,text,boolean,boolean,boolean),
 public.native_partner_day_state(uuid,uuid),public.native_partner_session(uuid,uuid,uuid,jsonb),public.claim_partner_practice_push(),
 public.partner_practice_push_current(uuid[],uuid[],timestamptz[]),public.finish_partner_practice_push(uuid,uuid,uuid,timestamptz)
 to service_role;
notify pgrst,'reload schema';
commit;
