begin;
set local lock_timeout='5s';

-- Runs between registry creation and the NOT NULL activation gate. The
-- reviewer tables are only referenced in PL/pgSQL after activation.
create table private.school_setup_log(
 id uuid primary key default gen_random_uuid(),
 happened timestamptz not null default now(),
 operator_id uuid references auth.users on delete set null,
 action text not null,
 school_id text references private.verified_schools,
 office uuid references private.native_school_offices on delete set null,
 subject uuid references auth.users on delete set null,
 method text,
 settings jsonb not null
);
revoke all on private.school_setup_log from public,anon,authenticated,service_role;

-- Same affiliation rule as safety review, including past offices and links.
-- Accept an office as well as a school so legacy records can be checked.
create function private.school_affiliated(member_id uuid,institution text,team uuid default null)
returns boolean language sql stable set search_path='' as $$
 select exists(
   select from private.native_school_offices o
    where (o.school_id=institution or o.id=team)
    and (o.official=member_id or exists(
      select from private.native_school_families f where f.office=o.id and member_id in (f.guardian,f.athlete)
    ))
 )
$$;
revoke all on function private.school_affiliated(uuid,text,uuid) from public,anon,authenticated,service_role;

create function private.school_coverage(institution text)
returns jsonb language plpgsql stable set search_path='' as $$
declare counts jsonb;
begin
 if to_regclass('private.school_safety_queue') is null then return null; end if;
 select jsonb_build_object('primary',count(*) filter(where duty='primary'),
                           'backup',count(*) filter(where duty='backup')) into counts
 from private.school_safety_duty d join public.profiles p on p.id=d.reviewer and p.role='admin'
 where d.valid_until>now() and private.native_age_matches(d.reviewer,'adult')
   and not private.school_affiliated(d.reviewer,institution);
 return counts;
end;
$$;
revoke all on function private.school_coverage(text) from public,anon,authenticated,service_role;

create function public.native_school_setup(p_operator uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'action';
 institution text:=p_input->>'school';
 team uuid:=(p_input->>'office')::uuid;
 actor uuid;
 label text:=btrim(p_input->>'label');
 method text:=p_input->>'method';
 duty_kind text:=p_input->>'duty';
 deadline timestamptz:=(p_input->>'until')::timestamptz;
 rights jsonb:=p_input->'rights';
 start_at integer:=coalesce((p_input->>'offset')::integer,0);
 term text:=lower(btrim(coalesce(p_input->>'search','')));
 ready boolean:=to_regclass('private.school_safety_queue') is not null;
 unassigned integer;
 result jsonb;
 transaction_id uuid;
 staff private.native_school_offices;
 deny constant jsonb:='{"code":"unavailable"}';
 stale constant jsonb:='{"code":"conflict"}';
 invalid constant jsonb:='{"code":"invalid"}';
begin
 if not exists(select from public.profiles where id=p_operator and role='admin')
    or not private.native_age_matches(p_operator,'adult') then return deny; end if;
 if op is null or start_at<0 or start_at%12<>0 or length(term)>96 then return invalid; end if;
 if not ready and op not in ('catalog','legacy','register','map') then return deny; end if;

 if op in ('catalog','legacy','program','duties') then
   select count(*) into unassigned from private.native_school_offices where school_id is null;
   if op='catalog' then
     with matches as (
       select s.school_id,s.name from private.verified_schools s
       where strpos(lower(s.name),term)>0 or strpos(lower(s.school_id),term)>0
     ), page as (select * from matches order by name,school_id limit 12 offset start_at)
     select jsonb_build_object('total',(select count(*) from matches),'items',
       coalesce(jsonb_agg(jsonb_build_object('school',s.school_id,'name',s.name,
         'coverage',private.school_coverage(s.school_id),
         'restricted',private.school_affiliated(p_operator,s.school_id),
         'active',(select count(*) from private.native_school_offices o where o.school_id=s.school_id
           and not o.suspended and o.valid_until>now() and private.native_age_matches(o.official,'adult')))
         order by s.name,s.school_id),'[]')) into result from page s;
   elsif op in ('legacy','program') then
     if op='program' and (not exists(select from private.verified_schools where school_id=institution)
       or private.school_affiliated(p_operator,institution)) then return deny; end if;
     with matches as (
       select o.*,o.xmin::text as stamp from private.native_school_offices o
       where case when op='program' then o.school_id=institution else o.school_id is null end
     ), page as (select * from matches order by valid_until desc,id limit 12 offset start_at)
     select jsonb_build_object('total',(select count(*) from matches),
       'coverage',case when op='program' then private.school_coverage(institution) end,
       'items',coalesce(jsonb_agg(jsonb_build_object(
         'office',o.id,'revision',o.stamp,'label',btrim(o.school),'until',o.valid_until,'suspended',o.suspended,
         'hint',coalesce(left(split_part(u.email,'@',1),2)||'•••@'||split_part(u.email,'@',2),'•••@unavailable'),
         'restricted',o.official=p_operator or (op='legacy' and private.school_affiliated(p_operator,null,o.id)),
         'eligible',private.native_age_matches(o.official,'adult'),
         'rights',jsonb_build_object('coach',o.can_coach,'schedule',o.can_schedule,
           'announce',o.can_announce,'matches',o.can_run_matches))
           order by o.valid_until desc,o.id),'[]'))
       into result from page o join auth.users u on u.id=o.official;
   else
     with members as (
       select d.*,d.xmin::text as stamp from private.school_safety_duty d
     ), page as (select * from members order by valid_until,reviewer limit 12 offset start_at)
     select jsonb_build_object('total',(select count(*) from members),'items',
       coalesce(jsonb_agg(jsonb_build_object(
         'reviewer',d.reviewer,'revision',d.stamp,'duty',d.duty,'until',d.valid_until,
         'hint',coalesce(left(split_part(u.email,'@',1),2)||'•••@'||split_part(u.email,'@',2),'•••@unavailable'),
         'restricted',d.reviewer=p_operator,
         'eligible',private.native_age_matches(d.reviewer,'adult') and exists(
           select from public.profiles p where p.id=d.reviewer and p.role='admin'))
         order by d.valid_until,d.reviewer),'[]'))
       into result from page d join auth.users u on u.id=d.reviewer;
   end if;
   return result||jsonb_build_object('code','ok','ready',ready,'unassigned',unassigned);
 end if;

 if p_input->'confirmed' is distinct from 'true'::jsonb then return invalid; end if;
 if op in ('register','map','appoint','change') then
   if method is null or method not in ('callback','district') then return invalid; end if;
 elsif op in ('assign','renew') then
   if method is distinct from 'duty' then return invalid; end if;
 else method:=null;
 end if;
 if op in ('appoint','change','assign','renew') and
   (deadline is null or not isfinite(deadline) or deadline<=now()) then return invalid; end if;
 if op in ('register','appoint') and (label is null or length(label) not between 2 and 96 or
    label~'[[:cntrl:]]') then return invalid; end if;
 if op in ('appoint','assign') then
   select u.id into actor from auth.users u
   where lower(u.email)=lower(btrim(p_input->>'email')) and u.email_confirmed_at is not null
   and private.native_age_matches(u.id,'adult');
   if not found or actor=p_operator then return deny; end if;
 end if;
 if op in ('appoint','change') and (jsonb_typeof(rights) is distinct from 'object' or
    rights-'coach'-'schedule'-'announce'-'matches'<>'{}'::jsonb or exists(
     select from unnest(array['coach','schedule','announce','matches']) k
     where jsonb_typeof(rights->k) is distinct from 'boolean')) then return invalid; end if;

 if op='register' then
   if institution is null or institution!~'^[A-Z0-9][A-Z0-9-]{2,15}$' then return invalid; end if;
   -- Serialize registrations with the same display name across operators.
   perform pg_advisory_xact_lock(hashtextextended(lower(label), 1150));
   if exists(select from private.verified_schools where school_id=institution) then return stale; end if;
   if exists(select from private.verified_schools where lower(name)=lower(label))
     and p_input->'distinctSchool' is distinct from 'true'::jsonb then return '{"code":"same_name"}'; end if;
   insert into private.verified_schools(school_id,name) values(institution,label)
     on conflict do nothing;
   if not found then return stale; end if;
 elsif op in ('map','appoint','change','suspend') then
   perform 1 from private.verified_schools where school_id=institution for update;
   if not found or private.school_affiliated(p_operator,institution,team) then return deny; end if;
   if op<>'appoint' then
     select o.* into staff from private.native_school_offices o where o.id=team
       and o.xmin::text=p_input->>'revision' for update;
     if not found or (op='map' and staff.school_id is not null)
        or (op<>'map' and staff.school_id is distinct from institution) then return stale; end if;
     actor:=staff.official;
   end if;
   if op='map' then
     update private.native_school_offices set school_id=institution where id=team;
   elsif op='suspend' then
     update private.native_school_offices set suspended=true where id=team and not suspended;
     if not found then return stale; end if;
   else
     if not private.native_age_matches(actor,'adult') or actor=p_operator then return deny; end if;
     if op='change' then
       if staff.valid_until<=now() then return stale; end if;
       label:=staff.school;
     end if;
     if exists(select from private.native_school_offices o where o.school_id=institution
       and o.official=actor and lower(btrim(o.school))=lower(label) and o.valid_until>now()
       and o.id is distinct from team) then return stale; end if;
     if op='appoint' then
       insert into private.native_school_offices(official,school_id,school,valid_until,can_coach,can_schedule,can_announce,can_run_matches)
         values(actor,institution,label,deadline,(rights->>'coach')::boolean,(rights->>'schedule')::boolean,
           (rights->>'announce')::boolean,(rights->>'matches')::boolean) returning id into team;
     else
       update private.native_school_offices set valid_until=deadline,suspended=false,
         can_coach=(rights->>'coach')::boolean,can_schedule=(rights->>'schedule')::boolean,
         can_announce=(rights->>'announce')::boolean,can_run_matches=(rights->>'matches')::boolean where id=team;
     end if;
   end if;
 elsif op in ('assign','renew','endDuty') then
   if op<>'assign' then
     select d.reviewer into actor from private.school_safety_duty d
       where d.reviewer=(p_input->>'reviewer')::uuid and d.xmin::text=p_input->>'revision' for update;
     if not found then return stale; end if;
   end if;
   if actor=p_operator then return deny; end if;
   if op='endDuty' then
     delete from private.school_safety_duty where reviewer=actor;
   else
     if duty_kind is null or duty_kind not in ('primary','backup') then return invalid; end if;
     if not exists(select from public.profiles where id=actor and role='admin')
       or not private.native_age_matches(actor,'adult') then return deny; end if;
     if op='assign' then
       insert into private.school_safety_duty(reviewer,duty,valid_until) values(actor,duty_kind,deadline)
         on conflict do nothing;
       if not found then return stale; end if;
     else
       update private.school_safety_duty set duty=duty_kind,valid_until=deadline where reviewer=actor;
     end if;
   end if;
 else return invalid;
 end if;
 insert into private.school_setup_log(operator_id,action,school_id,office,subject,method,settings)
  values(p_operator,op,institution,team,actor,method,jsonb_strip_nulls(jsonb_build_object(
    'until',deadline,'rights',rights,'duty',duty_kind))) returning id into transaction_id;
 return jsonb_build_object('code','ok','receipt',transaction_id);
end;
$$;
revoke all on function public.native_school_setup(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_school_setup(uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
