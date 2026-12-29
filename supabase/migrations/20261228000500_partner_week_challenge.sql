begin;
set local lock_timeout='5s';

-- Joining is separate from the completion, chat recap and reminder. Keep a
-- revision after withdrawal so a delayed retry cannot reinstate consent.
create table private.partner_week_choices(
 practice uuid not null references private.partner_practices(invite) on delete cascade,
 player uuid not null references public.profiles(id) on delete cascade,
 revision uuid not null default gen_random_uuid(),
 session_id text references public.level_up_sessions(id) on delete set null,
 event_revision timestamptz,
 primary key(practice,player)
);
alter table private.partner_week_choices enable row level security;
revoke all on private.partner_week_choices from public,anon,authenticated,service_role;
create unique index partner_one_week_credit on private.partner_week_choices(player,session_id) where session_id is not null;
create index partner_week_session on private.partner_week_choices(session_id) where session_id is not null;

-- Only the caller's own completion can be selected. No scores or notes are read.
create function private.partner_week_session(who uuid,ev text,d date,card text)
returns text language sql stable set search_path='' as $$
 select s.id
 from public.my_lab_goals g
 join public.level_up_sessions s on s.id=g.payload->>'sessionId' and s.player_user_id=who
 where g.user_id=who and g.goal_id=ev and g.player_id='practice-completion:v1'
  and g.payload->>'eventId'=ev and g.payload->>'version'='1'
  and s.access_mode='player_plus' and s.shared_with_coach=false and s.focus_id=card and s.session_json->>'cardId'=card
  and (s.completed_at at time zone 'America/Chicago')::date=d
  and s.completed_at<=now()+interval '5 minutes'
$$;
revoke all on function private.partner_week_session(uuid,text,date,text) from public,anon,authenticated,service_role;

-- A completed week belongs to one pair. Deduplicate weeks before counting runs.
-- If a connection or its confirmed practice becomes invalid, stop returning it.
create function private.partner_week_stats(who uuid,conversation uuid)
returns table(best int,streak int,this_week boolean) language sql stable set search_path='' as $$
 with weeks as (
  select distinct i.room,date_trunc('week',i.play_date::timestamp)::date as monday
  from private.partner_week_choices mine
  join private.partner_practices i on i.invite=mine.practice and who in (i.host,i.guest)
  join private.partner_week_choices other on other.practice=i.invite and other.player=case when who=i.host then i.guest else i.host end
  join public.player_calendar_items h on h.id=i.event
  join public.player_calendar_items g on g.id=i.guest_event
  where mine.player=who and mine.session_id is not null and other.session_id is not null
   and (conversation is null or i.room=conversation)
   and private.partner_session_valid(i)
   and h.updated_at=case when who=i.host then mine.event_revision else other.event_revision end
   and g.updated_at=case when who=i.guest then mine.event_revision else other.event_revision end
   and private.partner_week_session(i.host,i.event,i.play_date,i.card)=case when who=i.host then mine.session_id else other.session_id end
   and private.partner_week_session(i.guest,i.guest_event,i.play_date,i.card)=case when who=i.guest then mine.session_id else other.session_id end
 ), numbered as (
  select room,monday,monday-7*(row_number() over(partition by room order by monday))::int as run from weeks
 ), runs as (
  select room,max(monday) as last_week,count(*)::int as len from numbered group by room,run
 ), clock as (select date_trunc('week',now() at time zone 'America/Chicago')::date as monday)
 select coalesce(max(len),0),coalesce(max(len) filter(where last_week>=monday-7),0),
  coalesce(bool_or(last_week=monday),false) from runs cross join clock
$$;
revoke all on function private.partner_week_stats(uuid,uuid) from public,anon,authenticated,service_role;

create function public.native_partner_challenge(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'action';
 i private.partner_practices%rowtype;
 mine private.partner_week_choices%rowtype;
 other uuid; ev text; peer_ev text; clock_day date:=(now() at time zone 'America/Chicago')::date;
 source timestamptz; linked text; credit boolean; peer boolean; status text;
 stats record;
begin
 if p_owner is null then return '{"code":"forbidden"}'; end if;
 if op='medals' then
  select * into stats from private.partner_week_stats(p_owner,null);
  return jsonb_build_object('code','ok','best',stats.best);
 end if;
 if op is null or op not in ('read','count','remove') then return '{"code":"invalid"}'; end if;
 if op<>'read' then
  perform from private.partner_practices where invite=(p_input->>'practice')::uuid and p_owner in (host,guest) for update;
 end if;
 select * into i from private.partner_practices where invite=(p_input->>'practice')::uuid and p_owner in (host,guest);
 if not found or private.partner_session_valid(i) is not true then return '{"code":"forbidden"}'; end if;
 ev:=case when i.host=p_owner then i.event else i.guest_event end;
 peer_ev:=case when i.host=p_owner then i.guest_event else i.event end;
 other:=case when i.host=p_owner then i.guest else i.host end;
 if ev is distinct from p_input->>'event' then return '{"code":"forbidden"}'; end if;
 select * into mine from private.partner_week_choices where player=p_owner and practice=i.invite;
 if op<>'read' and (p_input->>'revision')::uuid is distinct from coalesce(mine.revision,i.invite) then return '{"code":"stale"}'; end if;
 select updated_at into source from public.player_calendar_items where id=ev and player_user_id=p_owner;
 linked:=private.partner_week_session(p_owner,ev,i.play_date,i.card);
 status:=case when i.play_date<clock_day-7 then 'closed'
   when private.partner_session_phase(i.play_date,i.play_time) in ('scheduled','arriving') then 'early'
   when linked is null then 'finish'
   when exists(select from private.partner_week_choices c where c.player=p_owner and c.session_id=linked and c.practice<>i.invite) then 'used'
   else 'ready' end;
 if op='count' then
  if status<>'ready' or linked is distinct from p_input->>'session'
    or source is distinct from (p_input->>'updatedAt')::timestamptz
    then return '{"code":"stale"}'; end if;
  insert into private.partner_week_choices(practice,player,session_id,event_revision)
   values(i.invite,p_owner,linked,source) on conflict(practice,player)
   do update set session_id=excluded.session_id,event_revision=excluded.event_revision,revision=gen_random_uuid()
   returning * into mine;
 elsif op='remove' then
  update private.partner_week_choices set session_id=null,event_revision=null,revision=gen_random_uuid()
   where practice=i.invite and player=p_owner returning * into mine;
 end if;
 credit:=coalesce(mine.session_id=linked and source=mine.event_revision,false);
 select exists(select from private.partner_week_choices c join public.player_calendar_items e on e.id=peer_ev
  where c.practice=i.invite and c.player=other and c.event_revision=e.updated_at and c.session_id is not null
  and c.session_id=private.partner_week_session(other,peer_ev,i.play_date,i.card)) into peer;
 select * into stats from private.partner_week_stats(p_owner,i.room);
 return jsonb_build_object('code','ok','revision',coalesce(mine.revision,i.invite),'mine',credit,
  'partner',peer,'status',status,'streak',stats.streak,'best',stats.best,'thisWeek',stats.this_week);
exception when unique_violation then return '{"code":"stale"}';
end $$;
revoke all on function public.native_partner_challenge(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_partner_challenge(uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
