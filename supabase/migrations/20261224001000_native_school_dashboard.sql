begin;

-- An office is one verified program appointment for one season. Staff cannot
-- grant themselves distribution rights from the device or a family request.
alter table private.native_school_offices
  add column can_schedule boolean not null default false,
  add column can_announce boolean not null default false;
alter table private.native_school_families
  add column athlete_replies boolean not null default false;

create table private.native_school_updates(
 id uuid primary key default gen_random_uuid(),
 office uuid not null references private.native_school_offices on delete cascade,
 request uuid not null,
 topic text not null check(topic in ('practice','match','meeting','weather','equipment','early','indoors')),
 starts timestamptz,
 posted timestamptz not null default now(),
 cancelled timestamptz,
 unique(office,request),
 check((topic in ('practice','match','meeting'))=(starts is not null))
);
create index native_school_upcoming on private.native_school_updates(office,starts,posted);
create table private.native_school_answers(
 post uuid not null references private.native_school_updates on delete cascade,
 athlete uuid not null references auth.users(id) on delete cascade,
 answer text not null check(answer in ('going','maybe','out')),
 actor uuid not null references auth.users(id) on delete cascade,
 revision integer not null default 1,
 primary key(post,athlete)
);
create table private.native_school_receipts(
 post uuid not null references private.native_school_updates on delete cascade,
 guardian uuid not null references auth.users(id) on delete cascade,
 primary key(post,guardian)
);
revoke all on private.native_school_updates,private.native_school_answers,private.native_school_receipts
 from public,anon,authenticated,service_role;

-- Both the permission check and the read use the same live audience. No
-- notification tokens, private chat IDs, contact endpoints or delivery lists.
create function private.native_active_families(p_office uuid)
returns setof private.native_school_families language sql stable security definer set search_path='' as $$
 select f.* from private.native_school_families f
 join private.native_school_offices o on o.id=f.office
 where f.office=p_office and not o.suspended and o.valid_until>now()
  and private.native_age_matches(o.official,'adult')
  and f.ended_at is null and f.athlete_at is not null and f.guardian_at is not null
  and private.native_age_matches(f.athlete,'teen') and private.native_age_matches(f.guardian,'adult')
$$;
revoke all on function private.native_active_families(uuid) from public,anon,authenticated,service_role;

create function public.native_school_dashboard(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 target uuid := (p_input->>'scope')::uuid;
 op text := p_input->>'intent';
 program private.native_school_offices;
 family private.native_school_families;
 item private.native_school_updates;
 student uuid;
 role_name text;
 allowed boolean := false;
 expected integer;
 stamp timestamptz;
 deny constant jsonb := '{"code":"unavailable"}';
 result jsonb;
begin
 if p_owner is null or target is null or op is null or op not in
  ('overview','publish','withdraw','ack','reply','permission') then return deny; end if;
 -- A target is either the actor's appointment or their own completed link.
 select * into program from private.native_school_offices where
   id=target and official=p_owner and not suspended and valid_until>now();
 if found then
  role_name:='staff';
 else
  select * into family from private.native_school_families f where f.id=target
    and p_owner in (f.athlete,f.guardian) and ended_at is null and guardian_at is not null;
  if not found then return deny; end if;
  select * into program from private.native_school_offices where id=family.office and not suspended and valid_until>now();
  if not found then return deny; end if;
  role_name:=case when p_owner=family.guardian then 'guardian' else 'athlete' end;
  student:=family.athlete;
 end if;
 if not private.native_age_matches(program.official,'adult') then return deny; end if;
 if op<>'overview' then
  -- Serialize mutations per program. Lock family rows first, matching unlink.
  if student is not null then
   perform 1 from private.native_school_families f where f.office=program.id and f.athlete=student
    and f.ended_at is null order by f.id for update;
  end if;
  select o.* into program from private.native_school_offices o where o.id=program.id
    and not o.suspended and o.valid_until>now() and o.official=program.official for update;
  if not found then return deny; end if;
 end if;
 if student is not null then
  select * into family from private.native_active_families(program.id) f where f.id=target and p_owner in(f.athlete,f.guardian);
  if not found then return deny; end if;
  if op='permission' then
   if role_name<>'guardian' or jsonb_typeof(p_input->'enabled') is distinct from 'boolean' then return deny; end if;
   update private.native_school_families set athlete_replies=(p_input->>'enabled')::boolean where id=target returning * into family;
  end if;
  select coalesce(bool_and(f.athlete_replies),false) into allowed from private.native_active_families(program.id) f
   where f.athlete=student;
 elsif op='permission' then return deny;
 end if;

 if op='publish' then
  if role_name<>'staff' or (p_input->>'topic') is null or (p_input->>'request') is null then return deny; end if;
  if p_input->>'topic' in ('practice','match','meeting') then
   stamp:=(p_input->>'starts')::timestamptz;
   if not program.can_schedule or stamp is null or stamp<=now() or stamp>=program.valid_until
    or stamp>now()+interval '180 days' then return deny; end if;
  elsif not program.can_announce or p_input?'starts' or p_input->>'topic' not in ('weather','equipment','early','indoors') then return deny;
  end if;
  if (select count(*) from private.native_school_updates u where u.office=program.id and posted>now()-interval '1 day')>=24
    and not exists(select 1 from private.native_school_updates u where u.office=program.id and u.request=(p_input->>'request')::uuid)
   then return deny; end if;
  insert into private.native_school_updates(office,request,topic,starts)
   values(program.id,(p_input->>'request')::uuid,p_input->>'topic',stamp) on conflict do nothing;
  if not exists(select 1 from private.native_school_updates u where u.office=program.id and u.request=(p_input->>'request')::uuid
    and u.topic=p_input->>'topic' and u.starts is not distinct from stamp) then return deny; end if;
 elsif op in ('withdraw','reply','ack') then
  select * into item from private.native_school_updates u where u.office=program.id and u.id=(p_input->>'post')::uuid
    and u.cancelled is null and (u.starts>now() or (u.starts is null and u.posted>now()-interval '14 days'));
  if not found then return deny; end if;
  if op='withdraw' then
   if role_name<>'staff' or (item.starts is null and not program.can_announce)
     or (item.starts is not null and not program.can_schedule) then return deny; end if;
   update private.native_school_updates set cancelled=now() where id=item.id;
  elsif op='ack' then
   if role_name<>'guardian' or item.starts is not null then return deny; end if;
   insert into private.native_school_receipts(post,guardian) values(item.id,p_owner) on conflict do nothing;
  else
   expected:=(p_input->>'revision')::integer;
   if item.starts is null or role_name='staff' or (role_name='athlete' and not allowed)
     or expected is null or expected<0 or (p_input->>'answer') is null or p_input->>'answer' not in ('going','maybe','out')
    then return deny; end if;
   if expected=0 then
    insert into private.native_school_answers(post,athlete,answer,actor) values(item.id,student,p_input->>'answer',p_owner)
      on conflict do nothing;
   else
    update private.native_school_answers set answer=p_input->>'answer',actor=p_owner,revision=revision+1
     where post=item.id and athlete=student and revision=expected;
   end if;
   if not found then return '{"code":"conflict"}'; end if;
  end if;
 end if;

 -- Families see one athlete's reply. Only the authorized school gets totals.
 with audience as materialized (select * from private.native_active_families(program.id)),
 updates as (
  (select * from private.native_school_updates where office=program.id and starts>now()
    order by starts,id limit 40)
  union all
  (select * from private.native_school_updates where office=program.id and starts is null and posted>now()-interval '14 days'
    and cancelled is null order by posted desc,id limit 20)
 )
 select jsonb_build_object('code','ok','scope',target,'role',role_name,'school',program.school,
  'expires',program.valid_until,'schedule',role_name='staff' and program.can_schedule,
  'announce',role_name='staff' and program.can_announce,
  'students',case when student is null then (select count(distinct athlete) from audience) end,
  'guardians',case when student is null then (select count(distinct guardian) from audience) end,
  'permission',case when role_name='guardian' then family.athlete_replies end,'athleteReplies',allowed,
  'posts',coalesce((select jsonb_agg(jsonb_build_object(
   'id',u.id,'topic',u.topic,'starts',u.starts,'posted',u.posted,'cancelled',u.cancelled is not null,
   'answer',a.answer,'revision',coalesce(a.revision,0),
   'by',case when a.actor=student then 'athlete' when a.actor is not null then 'guardian' end,
   'seen',role_name='guardian' and exists(select 1 from private.native_school_receipts r where r.post=u.id and r.guardian=p_owner),
   'totals',case when student is null then (
     select jsonb_build_object('going',count(*) filter(where answer='going'),'maybe',count(*) filter(where answer='maybe'),
      'out',count(*) filter(where answer='out'),'seen',(select count(*) from private.native_school_receipts r
       where r.post=u.id and r.guardian in (select guardian from audience)))
     from private.native_school_answers where post=u.id and athlete in (select athlete from audience)
    ) end
   ) order by u.starts asc nulls last,u.posted desc,u.id)
   from updates u left join private.native_school_answers a on a.post=u.id and a.athlete=student),'[]'::jsonb))
 into result;
 return result;
end;
$$;
revoke all on function public.native_school_dashboard(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_school_dashboard(uuid,jsonb) to service_role;
commit;
