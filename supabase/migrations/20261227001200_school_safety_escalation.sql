begin;
set local lock_timeout='5s';

-- Mapping is a separate restricted operation. Block activation if even a
-- retired office has an unknown identity. Existing reports remain intact.
alter table private.native_school_offices alter column school_id set not null;

create or replace function private.school_review_offices(member_id uuid)
returns table(id uuid,school text) language sql stable set search_path='' as $$
 with conflicts as (
   select o.school_id from private.native_school_offices o where o.official=member_id
   union
   select o.school_id from private.native_school_families f
    join private.native_school_offices o on o.id=f.office where member_id in (f.guardian,f.athlete)
 )
 select o.id,s.name||' · '||s.school_id from private.native_school_offices o
 join private.verified_schools s on s.school_id=o.school_id
 where not exists(select from conflicts c where c.school_id=o.school_id)
$$;

-- An alert recipient needs an explicit, expiring duty assignment in addition
-- to current adult eligibility, a confirmed account and the admin role.
create table private.school_safety_duty(
 reviewer uuid primary key references auth.users(id) on delete cascade,
 duty text not null check (duty in ('primary','backup')),
 valid_until timestamptz not null
);
create table private.school_safety_alerts(
 report uuid references private.school_guardian_concerns on delete cascade,
 stage text check (stage in ('initial','escalation')),
 reviewer uuid references auth.users(id) on delete set null,
 token uuid,
 delivery_key uuid not null default gen_random_uuid(),
 next_at timestamptz not null,
 attempts integer not null default 1 check (attempts>0),
 accepted_at timestamptz,
 primary key(report,stage)
);
create index school_safety_outstanding on private.school_safety_alerts(token) where token is not null;
create index school_safety_history on private.school_safety_alerts(accepted_at) where accepted_at is not null;
revoke all on private.school_safety_duty,private.school_safety_alerts from public,anon,authenticated,service_role;

-- One active stage per open report. Once a report is 24 hours old we
-- notify a different reviewer, even if the first email was never opened.
create view private.school_safety_queue as
 with eligible as materialized (
   select d.reviewer,d.duty,o.id as office
   from private.school_safety_duty d
   join public.profiles p on p.id=d.reviewer and p.role='admin'
   cross join lateral private.school_review_offices(d.reviewer) o
   where d.valid_until>now() and private.native_age_matches(d.reviewer,'adult')
 ), pending as (
   select c.id,c.created_at,f.office,
     case when c.created_at<=now()-interval '24 hours' then 'escalation' else 'initial' end as stage
   from private.school_guardian_concerns c join private.native_school_families f on f.id=c.family
   where c.reviewed_at is null
 )
 select q.id,q.created_at,q.stage,r.reviewer,a.attempts,a.accepted_at,a.next_at,
   case when a.reviewer=r.reviewer then a.delivery_key end as prior_key
 from pending q
 left join private.school_safety_alerts a on a.report=q.id and a.stage=q.stage
 left join private.school_safety_alerts first_alert on first_alert.report=q.id and first_alert.stage='initial'
 left join lateral (
   select d.reviewer from eligible d where d.office=q.office
    and (q.stage='initial' or first_alert.accepted_at is null or d.reviewer is distinct from first_alert.reviewer)
   order by (d.duty=case when q.stage='initial' then 'primary' else 'backup' end) desc,d.reviewer limit 1
 ) r on a.accepted_at is null;
revoke all on private.school_safety_queue from public,anon,authenticated,service_role;

-- Each stage claims one bounded digest per run. A lease prevents overlap.
-- The provider key survives a timed-out send to the same recipient.
create function public.native_school_alerts(p_action text,p_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 recipient uuid;
 destination text;
 lease uuid:=gen_random_uuid();
 delivery uuid;
 retry_key uuid;
 unavailable constant jsonb:='{"code":"unavailable"}';
 uncovered boolean;
begin
 if p_action in ('accepted','retry') and p_token is not null then
   update private.school_safety_alerts set token=null,
     accepted_at=case when p_action='accepted' then clock_timestamp() end,
     next_at=case when p_action='retry' then now()+case when attempts=1 then interval '50 minutes'
       when attempts=2 then interval '110 minutes' else interval '5 hours 50 minutes' end else next_at end
    where token=p_token and accepted_at is null;
   if not found then return unavailable; end if;
   return '{"code":"ok"}';
 end if;
 if p_action is null or p_action not in ('initial','escalation') or p_token is not null then return unavailable; end if;
 if not exists(select from private.school_guardian_concerns where reviewed_at is null) then
   return '{"code":"idle","uncovered":false}'; end if;

 select exists(select from private.school_safety_queue where stage=p_action and accepted_at is null
   and reviewer is null) into uncovered;
 select q.reviewer,u.email,q.prior_key into recipient,destination,retry_key
   from private.school_safety_queue q join auth.users u on u.id=q.reviewer
   where q.stage=p_action and q.accepted_at is null and (q.next_at is null or q.next_at<=now())
   order by q.created_at,q.id limit 1;
 if not found then return jsonb_build_object('code','idle','uncovered',uncovered); end if;
 if coalesce(btrim(destination),'')='' then return unavailable; end if;

 -- Never add new reports to a retry of an already accepted digest.
 delivery:=coalesce(retry_key,gen_random_uuid());
 with batch as (
   select c.id,q.created_at from private.school_safety_queue q
    join private.school_guardian_concerns c on c.id=q.id and c.reviewed_at is null
    where q.stage=p_action and q.reviewer=recipient and q.accepted_at is null
      and q.prior_key is not distinct from retry_key
      and (q.next_at is null or q.next_at<=now())
    order by q.created_at,q.id limit 100 for update of c skip locked
 )
   insert into private.school_safety_alerts as a(report,stage,reviewer,token,next_at,delivery_key)
     select b.id,p_action,recipient,lease,now()+interval '10 minutes',delivery from batch b
   on conflict(report,stage) do update set reviewer=recipient,token=lease,
     attempts=a.attempts+1,next_at=now()+interval '10 minutes',
     delivery_key=delivery
   where a.accepted_at is null and a.next_at<=now();
 if not found then return jsonb_build_object('code','idle','uncovered',uncovered); end if;
 return jsonb_build_object('code','send','token',lease,'delivery',delivery,'recipient',destination,'uncovered',uncovered);
end;
$$;
revoke all on function public.native_school_alerts(text,uuid) from public,anon,authenticated;
grant execute on function public.native_school_alerts(text,uuid) to service_role;

create or replace function public.native_school_safety(p_reviewer uuid,p_view text,p_offset integer,p_report uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 deny constant jsonb:='{"code":"unavailable"}';
 stale constant jsonb:='{"code":"conflict"}';
 address text;
 payload jsonb;
begin
 if not exists(select from public.profiles where id=p_reviewer and role='admin')
    or not private.native_age_matches(p_reviewer,'adult') then return deny; end if;
 if p_view is null or p_offset is null or p_offset<0 or p_offset%20<>0 then return deny; end if;

 if p_view in ('contact','review') then
   if p_report is null or p_offset<>0 then return deny; end if;
   -- Only an explicit, authorized request can read a single contact.
   -- Lock the report so a simultaneous closure invalidates stale actions.
   select case when p_view='contact' then u.email end into address
     from private.school_guardian_concerns c
     join private.native_school_families f on f.id=c.family
     join private.school_review_offices(p_reviewer) o on o.id=f.office
     join auth.users u on u.id=f.guardian
     where c.id=p_report and c.reviewed_at is null for update of c;
   if not found then return stale; end if;
   if p_view='contact' then
     if coalesce(btrim(address),'')='' then return stale; end if;
     insert into private.school_concern_disclosures(report,reviewer) values(p_report,p_reviewer);
     return jsonb_build_object('code','ok','email',address);
   end if;
   update private.school_guardian_concerns set reviewed_at=clock_timestamp(),reviewer=p_reviewer where id=p_report;
   return '{"code":"ok"}';
 end if;

 if p_report is not null then return deny; end if;
 if p_view='open' then
   with available as (
     select c.id,c.topic,o.school,c.created_at,q.stage,
       case when q.accepted_at is not null then 'accepted'
            when q.reviewer is null then 'uncovered'
            when q.attempts is not null then 'pending'
            else 'queued' end as alert
     from private.school_guardian_concerns c join private.school_safety_queue q on q.id=c.id
     join private.native_school_families f on f.id=c.family
     join private.school_review_offices(p_reviewer) o on o.id=f.office
     where c.reviewed_at is null
   ), page as (select * from available order by created_at,id limit 20 offset p_offset)
   select jsonb_build_object('total',(select count(*) from available),
     'rows',coalesce(jsonb_agg(to_jsonb(p) order by p.created_at,p.id),'[]')) into payload from page p;
 elsif p_view='links' then
   -- Count link states, never optional consent decisions or student records.
   with offices as materialized (
     select o.id,o.school,s.school_id,s.suspended from private.school_review_offices(p_reviewer) o
     join private.native_school_offices s on s.id=o.id where s.valid_until>now()
   ), active as materialized (
     select a.id from offices o cross join lateral private.native_active_families(o.id) a
   ), states as (
     select o.school_id as key,o.school,
       case when f.guardian_at is not null then 'paused'
         when f.requested_at<=now()-interval '7 days' then 'expired'
         when f.athlete_at is null then 'athlete' else 'guardian' end as state
     from offices o
     join private.native_school_families f on f.office=o.id and f.ended_at is null
     where (f.guardian_at is null and f.requested_at>now()-interval '21 days' and not o.suspended)
       or (f.guardian_at is not null and not exists(select from active a where a.id=f.id))
   ), available as (
     select min(school) as school,count(*) filter(where state='paused') as paused,
       count(*) filter(where state='expired') as expired,count(*) filter(where state='athlete') as athlete,
       count(*) filter(where state='guardian') as guardian
     from states group by key
   ), page as (select * from available order by paused desc,expired desc,school limit 20 offset p_offset)
   select jsonb_build_object('total',(select count(*) from available),
     'rows',coalesce(jsonb_agg(to_jsonb(p) order by p.paused desc,p.expired desc,p.school),'[]')) into payload from page p;
 elsif p_view='history' then
   with reports as (
     select c.*,o.school from private.school_guardian_concerns c
     join private.native_school_families f on f.id=c.family
     join private.school_review_offices(p_reviewer) o on o.id=f.office
     where c.reviewed_at is null or c.reviewed_at>=now()-interval '30 days'
   ), log as (
     select id,topic,school,created_at as happened,'received' as event,false as mine,id as seq from reports
     union all
     select id,topic,school,reviewed_at,'reviewed',coalesce(reviewer=p_reviewer,false),id from reports
     union all
     select r.id,r.topic,r.school,d.opened_at,'contact',coalesce(d.reviewer=p_reviewer,false),d.id
     from reports r join private.school_concern_disclosures d on d.report=r.id
     union all
     select r.id,r.topic,r.school,a.accepted_at,
       case when a.stage='initial' then 'alert' else 'escalated' end,false,a.delivery_key
     from reports r join private.school_safety_alerts a on a.report=r.id and a.accepted_at is not null
   ), available as (select * from log where happened>=now()-interval '30 days'),
   page as (select * from available order by happened desc,seq,event limit 20 offset p_offset)
   select jsonb_build_object('total',(select count(*) from available),
     'rows',coalesce(jsonb_agg(to_jsonb(p)-'seq' order by p.happened desc,p.seq,p.event),'[]')) into payload from page p;
 else return deny;
 end if;
 return payload||'{"code":"ok"}'::jsonb;
end;
$$;
revoke all on function public.native_school_safety(uuid,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.native_school_safety(uuid,text,integer,uuid) to service_role;
notify pgrst,'reload schema';
commit;
