begin;
set local lock_timeout='5s';

-- Each counteroffer has a fresh message ID. Only the current offer may be
-- answered. Neither the private goal nor any free-form location is copied.
create table private.partner_practices (
 invite uuid primary key references public.internal_messages(id) on delete cascade,
 room uuid not null references public.internal_conversations(id) on delete cascade,
 host uuid not null references public.profiles(id) on delete cascade,
 guest uuid not null references public.profiles(id) on delete cascade,
 -- A follow-up starts in chat. Its two calendar entries are made on acceptance.
 previous uuid references private.partner_practices(invite) on delete set null,
 source_recap uuid references public.internal_messages(id) on delete set null,
 event text references public.player_calendar_items(id) on delete cascade,
 guest_event text unique references public.player_calendar_items(id) on delete set null,
 source_revision timestamptz,
 card text not null, drill text not null, goal text not null,
 club text, shared_location text not null default '',
 offer uuid not null unique references public.internal_messages(id) on delete cascade,
 proposer uuid not null check(proposer in (host,guest)),
 play_date date not null, play_time text not null,
 decision text check(decision in ('accept','withdraw','decline','stale')),
 answer uuid unique references public.internal_messages(id) on delete set null,
 check(host<>guest),check(decision is distinct from 'accept' or event is not null)
);
create unique index partner_practices_open_room on private.partner_practices(room) where decision is null;
create unique index partner_practices_open_event on private.partner_practices(event) where decision is null;
create index partner_practices_source on private.partner_practices(event);
create unique index partner_practices_one_followup on private.partner_practices(previous) where previous is not null and decision='accept';
alter table private.partner_practices enable row level security;
revoke all on private.partner_practices from public,anon,authenticated,service_role;

create function private.partner_practice_contact(p_room uuid,p_owner uuid) returns uuid
language sql stable set search_path='' as $$
 select p.profile_id from public.internal_conversations c
 join public.internal_conversation_participants p on p.conversation_id=c.id and p.profile_id<>p_owner
 where c.id=p_room and c.related_entity_type='player_chat'
 and private.native_player_chat_visible(c,p_owner) and private.native_player_chat_visible(c,p.profile_id)
 and private.native_age_matches(p_owner,'adult') and private.native_age_matches(p.profile_id,'adult')
 and (select count(*) from public.internal_conversation_participants where conversation_id=c.id)=2
 and exists(select from private.native_player_contacts where owner_id=p_owner and player_id=p.profile_id)
 and exists(select from private.native_player_contacts where owner_id=p.profile_id and player_id=p_owner);
$$;

create function private.partner_slot_future(d date,t text) returns boolean
language sql stable set search_path='' as $$
 select case when t='' then d>=(now() at time zone 'America/Chicago')::date
 else (d+t::time) at time zone 'America/Chicago'>now() and
 ((d+t::time) at time zone 'America/Chicago') at time zone 'America/Chicago'=d+t::time end;
$$;

-- Never infer a link by searching for a similar event. Both exact private
-- bookings, the original contact permissions and any shared club must still match.
create function private.partner_session_valid(i private.partner_practices) returns boolean
language sql stable set search_path='' as $$
 select i.decision='accept' and i.guest_event is not null
  and private.partner_practice_contact(i.room,i.host)=i.guest
  and exists(select from public.internal_messages where id=i.invite and deleted_at is null)
  and exists(select from public.internal_messages where id=i.answer and deleted_at is null)
  and (select count(*) from public.player_calendar_items e
       where ((e.id=i.event and e.player_user_id=i.host) or (e.id=i.guest_event and e.player_user_id=i.guest))
       and e.kind='practice' and e.recurrence_rule='' and e.scheduled_date=i.play_date and e.scheduled_time=i.play_time
       and e.practice_focus->>'cardId'=i.card and (i.shared_location='' or e.location=i.shared_location
         or starts_with(e.location,i.shared_location||' · ')))=2;
$$;
revoke all on function private.partner_session_valid(private.partner_practices) from public,anon,authenticated,service_role;

create function private.partner_practice_current(i private.partner_practices) returns boolean
language sql stable set search_path='' as $$
 select i.decision is null and private.partner_slot_future(i.play_date,i.play_time)
 and (case when i.event is null then
    exists(select from private.partner_practices prior
     join public.internal_messages m on m.id=i.source_recap and m.sender_user_id=i.host and m.deleted_at is null
     where prior.invite=i.previous and prior.room=i.room and private.partner_session_valid(prior))
   else exists(select from public.player_calendar_items e where e.id=i.event and e.player_user_id=i.host
   and e.updated_at=i.source_revision and e.kind='practice' and e.recurrence_rule=''
   and e.practice_focus->>'cardId'=i.card and private.partner_slot_future(e.scheduled_date,e.scheduled_time))
 and not exists(select from public.my_lab_goals where user_id=i.host and player_id='practice-completion:v1' and goal_id=i.event) end)
 and exists(select from public.internal_messages where id=i.invite and deleted_at is null)
 and exists(select from public.internal_messages where id=i.offer and deleted_at is null);
$$;

-- Extend the existing room read without adding a poll or exposing calendar IDs.
create function public.native_partner_chat_state(p_owner uuid,p_room uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select public.native_chat_hit_state_for_room(p_owner,p_room) || jsonb_build_object('partnerOffer',(
   select jsonb_strip_nulls(jsonb_build_object('id',i.offer,'by',i.proposer,'date',i.play_date,
     'time',i.play_time,'cardId',i.card,'clubId',i.club,'focus',case when i.previous is not null then i.goal end))
   from private.partner_practices i where i.room=p_room and i.decision is null and p_owner in (i.host,i.guest)
   and private.partner_practice_contact(p_room,p_owner)=case when p_owner=i.host then i.guest else i.host end
   and private.partner_practice_current(i)
 ));
$$;

create function public.native_partner_practice(p_owner uuid,p_room uuid,p_id uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 other uuid;
 source public.player_calendar_items;
 i private.partner_practices;
 action text:=p_input->>'response';
 starts date:=(p_input->>'date')::date;
 slot text:=p_input->>'time';
 location_text text:=coalesce(p_input->>'location','');
 body text;
 sent jsonb;
begin
 perform from public.internal_conversations where id=p_room for update;
 other:=private.partner_practice_contact(p_room,p_owner);
 if other is null or p_id is null then return '{"code":"forbidden"}'; end if;
 if action='invite' then
  if other is distinct from (p_input->>'recipient')::uuid then return '{"code":"forbidden"}'; end if;
  select * into i from private.partner_practices where invite=p_id;
  if found then
   if i.room=p_room and i.host=p_owner and i.guest=other and i.event=p_input->>'event'
    and exists(select from public.internal_messages where id=p_id and internal_messages.body=p_input->>'text' and deleted_at is null)
    then return '{"code":"ok"}'; end if;
   return '{"code":"stale"}';
  end if;
  select * into source from public.player_calendar_items where id=p_input->>'event' and player_user_id=p_owner for update;
  if not found or source.kind<>'practice' or source.recurrence_rule<>'' or source.practice_focus is null
   or source.practice_focus->>'cardId' is distinct from p_input->>'cardId'
   or source.updated_at is distinct from (p_input->>'updatedAt')::timestamptz
   or source.scheduled_date is distinct from starts or source.scheduled_time is distinct from slot
   or private.partner_slot_future(starts,slot) is not true
   or exists(select from public.my_lab_goals where user_id=p_owner and player_id='practice-completion:v1' and goal_id=source.id)
   then return '{"code":"stale"}'; end if;
  if location_text<>'' and source.location<>location_text and not starts_with(source.location,location_text||' · ')
   then return '{"code":"stale"}'; end if;
  update private.partner_practices x set decision='stale' where (x.room=p_room or x.event=source.id) and x.decision is null
    and (not private.partner_practice_current(x) or private.partner_practice_contact(x.room,x.host) is distinct from x.guest);
  if exists(select from private.partner_practices x where x.decision is null and (x.room=p_room or x.event=source.id))
   or exists(select from private.partner_practices x where x.event=source.id and x.decision='accept'
     and x.play_date=starts and x.play_time=slot)
   then return '{"code":"busy"}'; end if;
  body:=p_input->>'text';
 else
  select * into i from private.partner_practices where room=p_room and p_owner in (host,guest)
    and other in (host,guest) and (offer=(p_input->>'offer')::uuid or offer=p_id) for update;
  if not found then return '{"code":"stale"}'; end if;
  if (i.answer=p_id and i.decision=action or i.offer=p_id and i.proposer=p_owner and action='suggest')
    and exists(select from public.internal_messages where id=p_id and sender_user_id=p_owner)
    then return '{"code":"ok"}'; end if;
  if i.offer is distinct from (p_input->>'offer')::uuid then return '{"code":"stale"}'; end if;
  if (i.proposer=p_owner)<>(action='withdraw') then return '{"code":"forbidden"}'; end if;
  if i.event is null then
   perform from public.player_calendar_items cal join private.partner_practices prior
     on prior.invite=i.previous and cal.id in (prior.event,prior.guest_event) order by cal.id for share of cal;
  else
   select * into source from public.player_calendar_items where id=i.event and player_user_id=i.host for update;
  end if;
  if not found or private.partner_practice_current(i) is not true then return '{"code":"stale"}'; end if;
  if action='suggest' then
   if slot='' or private.partner_slot_future(starts,slot) is not true or starts>current_date+365
     or (starts,slot)=(i.play_date,i.play_time) then return '{"code":"invalid"}'; end if;
   body:='Suggested '||to_char(starts+slot::time,'Mon FMDD, YYYY at FMHH12:MI AM')||' CT for '||i.drill||'.';
  elsif action='accept' then
   if exists(select from public.player_calendar_items where (player_user_id=i.guest or (i.event is null and player_user_id=i.host)) and kind='practice'
    and scheduled_date=i.play_date and scheduled_time=i.play_time and practice_focus->>'cardId'=i.card)
    then return '{"code":"duplicate"}'; end if;
   body:='Practice confirmed · '||i.drill||' · '||to_char(i.play_date,'Mon FMDD, YYYY')||
     case when i.play_time='' then ' · Flexible time' else ' · '||to_char(i.play_time::time,'FMHH12:MI AM')||' CT' end;
  elsif action='decline' then body:='Practice invitation declined.';
  elsif action='withdraw' then body:='Practice invitation withdrawn.';
  else return '{"code":"invalid"}'; end if;
 end if;
 -- Send through the existing moderation, notification and unread-message path.
 if exists(select from public.internal_messages where id=p_id) then return '{"code":"stale"}'; end if;
 sent:=public.native_player_chats_action(p_owner,'send',p_room,p_id,null,null,body,null);
 if sent->>'code' is distinct from 'ok' then return sent; end if;
 if action='invite' then
  insert into private.partner_practices(invite,room,host,guest,event,source_revision,card,drill,goal,
    club,shared_location,offer,proposer,play_date,play_time)
  values(p_id,p_room,p_owner,other,source.id,source.updated_at,p_input->>'cardId',p_input->>'drill',p_input->>'goal',
    p_input->>'clubId',location_text,p_id,p_owner,starts,slot);
 elsif action='suggest' then
  update private.partner_practices set offer=p_id,proposer=p_owner,play_date=starts,play_time=slot where invite=i.invite;
 else
  if action='accept' and i.event is null then
   insert into public.player_calendar_items(id,player_user_id,kind,title,scheduled_date,scheduled_time,location,practice_focus)
    values('player-calendar-'||gen_random_uuid(),i.host,'practice',i.drill,i.play_date,i.play_time,i.shared_location,
     jsonb_build_object('cardId',i.card,'target',i.goal)) returning id,updated_at into i.event,i.source_revision;
  end if;
  update private.partner_practices set decision=action,answer=p_id,event=i.event,source_revision=i.source_revision where invite=i.invite;
  if action='accept' then
   update public.player_calendar_items set scheduled_date=i.play_date,scheduled_time=i.play_time,updated_at=clock_timestamp()
    where id=i.event and player_user_id=i.host and (scheduled_date,scheduled_time)<>(i.play_date,i.play_time);
   insert into public.player_calendar_items(id,player_user_id,kind,title,scheduled_date,scheduled_time,location,practice_focus)
    values('player-calendar-'||gen_random_uuid(),i.guest,'practice',i.drill,i.play_date,i.play_time,i.shared_location,
     jsonb_build_object('cardId',i.card,'target',i.goal)) returning id into i.guest_event;
   update private.partner_practices set guest_event=i.guest_event where invite=i.invite;
  end if;
 end if;
 return '{"code":"ok"}';
end;
$$;
revoke all on function private.partner_practice_contact(uuid,uuid),private.partner_slot_future(date,text),
 private.partner_practice_current(private.partner_practices),public.native_partner_chat_state(uuid,uuid),
 public.native_partner_practice(uuid,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.native_partner_chat_state(uuid,uuid),public.native_partner_practice(uuid,uuid,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
