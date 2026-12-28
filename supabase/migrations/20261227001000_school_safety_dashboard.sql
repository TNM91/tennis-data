begin;
set local lock_timeout='5s';

-- Retire the pilot RPC that returned all email addresses in the list.
revoke execute on function public.native_school_concerns(uuid,uuid) from service_role;

create table private.school_concern_disclosures (
 id uuid primary key default gen_random_uuid(),
 report uuid not null references private.school_guardian_concerns on delete cascade,
 reviewer uuid references auth.users(id) on delete set null,
 opened_at timestamptz not null default clock_timestamp()
);
create index school_disclosure_time on private.school_concern_disclosures(opened_at desc);
create index school_disclosure_report on private.school_concern_disclosures(report);
revoke all on private.school_concern_disclosures from public,anon,authenticated,service_role;

-- Check all offices for the same school, including previous seasons. Ending
-- a family link must not let that person review another family's report.
create function private.school_review_offices(member_id uuid)
returns table(id uuid,school text) language sql stable set search_path='' as $$
 with conflicts as (
   select lower(btrim(o.school)) from private.native_school_offices o where o.official=member_id
   union
   select lower(btrim(o.school)) from private.native_school_families f
     join private.native_school_offices o on o.id=f.office where member_id in (f.guardian,f.athlete)
 )
 select o.id,btrim(o.school) from private.native_school_offices o
 where lower(btrim(o.school)) not in (select * from conflicts)
$$;
revoke all on function private.school_review_offices(uuid) from public,anon,authenticated,service_role;

create function public.native_school_safety(p_reviewer uuid,p_view text,p_offset integer,p_report uuid)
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
     select c.id,c.topic,o.school,c.created_at from private.school_guardian_concerns c
     join private.native_school_families f on f.id=c.family
     join private.school_review_offices(p_reviewer) o on o.id=f.office
     where c.reviewed_at is null
   ), page as (select * from available order by created_at,id limit 20 offset p_offset)
   select jsonb_build_object('total',(select count(*) from available),
     'rows',coalesce(jsonb_agg(to_jsonb(p) order by p.created_at,p.id),'[]')) into payload from page p;
 elsif p_view='links' then
   -- Count link states, never optional consent decisions or student records.
   with offices as materialized (
     select o.id,o.school,s.suspended from private.school_review_offices(p_reviewer) o
     join private.native_school_offices s on s.id=o.id where s.valid_until>now()
   ), active as materialized (
     select a.id from offices o cross join lateral private.native_active_families(o.id) a
   ), states as (
     select lower(o.school) as key,o.school,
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
