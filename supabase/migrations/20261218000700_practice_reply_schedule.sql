begin;
set local lock_timeout='3s';
create table private.practice_reply_schedule (
 event_id uuid primary key references public.internal_schedule_events(id) on delete cascade,
 owner_id uuid not null, room_id uuid not null, team text not null, flight text not null,
 revision timestamptz not null, due date not null, request_id uuid not null,
 recipients uuid[] not null check(cardinality(recipients) between 1 and 200), href text not null
);
create index practice_reply_due on private.practice_reply_schedule(due);
alter table private.practice_reply_schedule enable row level security;
revoke all on private.practice_reply_schedule from public,anon,authenticated;
grant select,insert,update,delete on private.practice_reply_schedule to service_role;

create function private.reset_practice_reply_plan() returns trigger language plpgsql security definer
set search_path='' as $$
begin
 delete from private.practice_reply_schedule where event_id=old.id;
 return new;
end $$;
revoke all on function private.reset_practice_reply_plan() from public,anon,authenticated;
create trigger reset_practice_reply_plan after update on public.internal_schedule_events
 for each row when (old.event_type='captain_practice' and (old.updated_at is distinct from new.updated_at
 or old.created_by_user_id is distinct from new.created_by_user_id or new.status='cancelled'))
 execute function private.reset_practice_reply_plan();

create function public.practice_reply_plan(p_owner uuid,p_room uuid,p_event uuid,p_team text,p_flight text,
 p_request uuid default null,p_revision timestamptz default null,p_recipients uuid[] default null,p_href text default null,
 p_days int default null,p_cancel uuid default null)
returns jsonb language plpgsql security invoker set search_path='' set lock_timeout='3s' as $$
declare
 review jsonb;
 plan private.practice_reply_schedule%rowtype;
 today date:=(now() at time zone 'America/Chicago')::date;
 target date;
begin
 perform 1 from public.internal_schedule_events where id=p_event and created_by_user_id=p_owner for update;
 if not found then return jsonb_build_object('status',404); end if;
 review:=public.native_private_practice_reminder(p_owner,p_room,p_event,p_team,p_flight);
 if review->>'status' is distinct from '200' then return review; end if;
 select * into plan from private.practice_reply_schedule where event_id=p_event for update;
 if found and (plan.revision is distinct from (review->>'updatedAt')::timestamptz or plan.owner_id<>p_owner
  or plan.room_id<>p_room or (review->>'alreadySent')::boolean) then
  delete from private.practice_reply_schedule where event_id=p_event;
  plan:=null;
 end if;
 if p_cancel is not null then
  if plan.request_id is distinct from p_cancel then return jsonb_build_object('status',409); end if;
  delete from private.practice_reply_schedule where event_id=p_event;
  plan:=null;
 elsif p_request is not null then
  if p_days is null or p_days not between 1 and 3 or p_revision is distinct from (review->>'updatedAt')::timestamptz
    or (review->>'alreadySent')::boolean or p_href is null or length(p_href)>1500 or
    p_href not like '/team-room?practiceReminder='||p_event::text||'&%&request='||p_request::text
    then return jsonb_build_object('status',409); end if;
  target:=(review->>'date')::date-p_days;
  if plan.request_id is not null then
   if plan.request_id<>p_request or plan.due<>target or plan.recipients is distinct from p_recipients then return jsonb_build_object('status',409); end if;
  else
   if target<=today or coalesce(cardinality(p_recipients),0) not between 1 and 200 or
     cardinality(p_recipients)<>(select count(distinct r->>'id') from jsonb_array_elements(review->'recipients') r where (r->>'id')::uuid=any(p_recipients))
     then return jsonb_build_object('status',409); end if;
   insert into private.practice_reply_schedule values(p_event,p_owner,p_room,p_team,p_flight,p_revision,target,p_request,p_recipients,p_href) returning * into plan;
  end if;
 end if;
 if plan.request_id is not null then
  review:=jsonb_set(review,'{recipients}',coalesce((
   select jsonb_agg(r) from jsonb_array_elements(review->'recipients') r where (r->>'id')::uuid=any(plan.recipients)
  ),'[]'::jsonb));
 end if;
 return review||jsonb_build_object('today',today,'scheduled',case when plan.request_id is not null then jsonb_build_object('id',plan.request_id,'date',plan.due,'count',cardinality(plan.recipients)) end);
end $$;
revoke all on function public.practice_reply_plan(uuid,uuid,uuid,text,text,uuid,timestamptz,uuid[],text,int,uuid) from public,anon,authenticated;
grant execute on function public.practice_reply_plan(uuid,uuid,uuid,text,text,uuid,timestamptz,uuid[],text,int,uuid) to service_role;

-- Reuse the manual reminder receipt. A concurrent manual send wins at most once.
create function public.run_practice_reply_plans() returns int language plpgsql security invoker
set search_path='' set lock_timeout='2s' set statement_timeout='15s' as $$
declare
 plan private.practice_reply_schedule%rowtype;
 today date:=(now() at time zone 'America/Chicago')::date;
 result jsonb;
 total int:=0;
begin
 for plan in select s.* from private.practice_reply_schedule s join public.internal_schedule_events e on e.id=s.event_id
  where s.due<=today order by s.due desc,s.event_id limit 100 for update of e,s loop
  if plan.due=today and not exists(select 1 from private.native_practice_reminders where event_id=plan.event_id) then
   result:=public.native_private_practice_reminder(plan.owner_id,plan.room_id,plan.event_id,plan.team,plan.flight,
     plan.request_id,plan.revision,plan.recipients,plan.href);
   if result->>'status'='200' then
    update public.internal_notifications n set body='Please reply by this evening. Open practice to mark In, Out, or Maybe.'
     where n.schedule_event_id=plan.event_id and n.href=plan.href and n.actor_user_id=plan.owner_id;
    total:=total+(result->>'count')::int;
   end if;
  end if;
  delete from private.practice_reply_schedule where event_id=plan.event_id;
 end loop;
 return total;
end $$;
revoke all on function public.run_practice_reply_plans() from public,anon,authenticated;
grant execute on function public.run_practice_reply_plans() to service_role;
commit;
