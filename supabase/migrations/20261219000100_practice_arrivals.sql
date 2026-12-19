-- Player-reported arrival is separate from captain attendance and RSVP priority.
create table private.practice_arrivals (
 person uuid primary key references public.captain_practice_invitees(id) on delete cascade,
 profile_id uuid not null references public.profiles(id) on delete cascade,
 event_stamp timestamptz not null,
 reply_stamp timestamptz not null,
 state text not null check(state in ('here','late')),
 revision uuid not null default gen_random_uuid()
);
alter table private.practice_arrivals enable row level security;
revoke all on private.practice_arrivals from public,anon,authenticated;
grant select,insert,update on private.practice_arrivals to service_role;

-- The API checks current player access. Recheck membership and court eligibility under lock.
create function public.practice_arrival(p_owner uuid,p_room uuid,p_event uuid,p_state text,p_expected text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public set lock_timeout='3s' as $$
declare
 e internal_schedule_events%rowtype;
 i captain_practice_invitees%rowtype;
 a private.practice_arrivals%rowtype;
 token text;
 rotations jsonb;
begin
 if p_state is not null and p_state not in ('here','late') then return null; end if;
 perform 1 from internal_conversations c join internal_conversation_participants m on m.conversation_id=c.id
 where c.id=p_room and c.status<>'closed' and c.related_entity_type='team_room' and m.profile_id=p_owner
 and not exists(select 1 from team_room_member_removals where conversation_id=p_room and profile_id=p_owner) for share of c,m;
 if not found then return null; end if;
 select ev.* into e from internal_schedule_events ev join native_private_teams t on t.room_id=p_room
 where ev.id=p_event and ev.event_type='captain_practice' and ev.status in ('confirmed','proposed')
 and ev.metadata->>'leagueName'='Private team '||p_room::text and ev.metadata->>'teamName'=t.team_name
 and ev.metadata->>'flight'=t.flight and ev.scheduled_date=(now() at time zone 'America/Chicago')::date
 and (nullif(ev.metadata->>'practiceEndTime','') is null or (now() at time zone 'America/Chicago')::time < (ev.metadata->>'practiceEndTime')::time)
 for update of ev;
 if not found or (p_state is not null and exists(select 1 from private.practice_live where event_id=p_event and state->>'finished'='true')) then return null; end if;
 perform 1 from captain_practice_invitees where event_id=p_event order by id for share;
 select r.* into i from captain_practice_invitees r join captain_practice_invites v on v.id=r.invite_id and v.event_id=r.event_id
 join private.practice_in_order(p_event) q on q.person=r.id
 where r.event_id=p_event and r.profile_id=p_owner and v.created_by_user_id=e.created_by_user_id
 and (q.confirmed or v.capacity is null or q.place<=v.capacity);
 if not found or (select count(*) from captain_practice_invitees where event_id=p_event and profile_id=p_owner)<>1 then return null; end if;
 select * into a from private.practice_arrivals where person=i.id and profile_id=p_owner
 and event_stamp=e.updated_at and reply_stamp=i.updated_at;
 token:=concat_ws('/',i.id,e.updated_at,i.updated_at,a.revision);
 if p_state is not null then
  if token is distinct from p_expected then return null; end if;
  insert into private.practice_arrivals(person,profile_id,event_stamp,reply_stamp,state)
  values(i.id,p_owner,e.updated_at,i.updated_at,p_state)
  on conflict(person) do update set state=excluded.state,event_stamp=excluded.event_stamp,
   reply_stamp=excluded.reply_stamp,profile_id=excluded.profile_id,revision=gen_random_uuid() returning * into a;
  token:=concat_ws('/',i.id,e.updated_at,i.updated_at,a.revision);
 end if;
 -- Only saved seats for the current revision. Seat pairs 1+2 and 3+4 play doubles.
 -- Keep the player's court visible even when the paired name cannot be shared.
 with mine as (
  select * from public.my_practice_courts(p_owner,array[p_event]) where person=i.id
 ), eligible as (
  select r.id,r.profile_id,r.player_name from public.captain_practice_invitees r
  join public.captain_practice_invites v on v.id=r.invite_id and v.event_id=p_event
  join private.practice_in_order(p_event) q on q.person=r.id
  where r.event_id=p_event and (q.confirmed or v.capacity is null or q.place<=v.capacity)
 )
 select jsonb_build_object('round',coalesce(max((m.live->>'round')::int),1),
  'started',bool_or(m.live is not null),'live',jsonb_agg(m.live)->0,
  'attended',(select present from public.native_practice_attendance where invitee_id=i.id),
  'rounds',jsonb_agg(jsonb_build_object('court',m.court,'round',m.round_no,'players',m.players,'won',m.won,'lost',m.lost,
    'side',case when m.players=4 then case when m.seat<=2 then 'A' else 'B' end end,
    'partner',case when partner.profile_id<>p_owner
     and exists(select 1 from public.internal_conversation_participants t where t.conversation_id=p_room and t.profile_id=partner.profile_id)
     and not exists(select 1 from public.team_room_member_removals d where d.conversation_id=p_room and d.profile_id=partner.profile_id)
     and not exists(select 1 from public.team_chat_blocks b where
      (b.owner_user_id=p_owner and b.blocked_user_id=partner.profile_id) or
      (b.owner_user_id=partner.profile_id and b.blocked_user_id=p_owner))
     and exists(select 1 from public.team_profile_links l where l.profile_user_id=partner.profile_id
      and l.team_name=e.metadata->>'teamName' and l.league_name=e.metadata->>'leagueName' and l.flight=e.metadata->>'flight'
      and l.status='accepted' and l.archived_at is null and l.source_type='manual_invite')
     then left(nullif(trim(partner.player_name),''),100) end) order by m.round_no))
 into rotations from mine m
 left join private.practice_courts seat on m.players=4 and seat.event_id=p_event and seat.revision=e.updated_at
  and seat.round_no=m.round_no and seat.court=m.court and seat.seat=case when m.seat%2=1 then m.seat+1 else m.seat-1 end
 left join eligible partner on partner.id=seat.person
 having count(*)>0;
 return jsonb_build_object('rotations',rotations,'revision',token,'state',a.state,'date',e.scheduled_date,'time',coalesce(e.scheduled_time,''),
  'endTime',coalesce(e.metadata->>'practiceEndTime',''),'location',coalesce(e.facility,''));
end $$;
revoke all on function public.practice_arrival(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.practice_arrival(uuid,uuid,uuid,text,text) to service_role;

-- Only an authorized captain can obtain a roll. Never return stale reports after an edit.
create function public.practice_roll_with_arrivals(p_owner uuid,p_team text,p_league text,p_flight text,p_event uuid,p_stamp timestamptz,p_changes jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public set lock_timeout='3s' as $$
declare marks jsonb;
begin
 marks:=public.native_practice_roll(p_owner,p_team,p_league,p_flight,p_event,p_stamp,p_changes);
 if marks is null then return null; end if;
 return (select coalesce(jsonb_agg(item||jsonb_build_object('arrival',a.state) order by n),'[]'::jsonb)
  from jsonb_array_elements(marks) with ordinality as x(item,n)
  left join captain_practice_invitees i on i.id=(item->>'id')::uuid and i.event_id=p_event
  left join private.practice_arrivals a on a.person=i.id and a.profile_id=i.profile_id and a.event_stamp=p_stamp
   and a.reply_stamp=i.updated_at and i.response_status='in');
end $$;
revoke all on function public.practice_roll_with_arrivals(uuid,text,text,text,uuid,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.practice_roll_with_arrivals(uuid,text,text,text,uuid,timestamptz,jsonb) to service_role;
