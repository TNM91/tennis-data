begin;
set local lock_timeout='5s';

-- Declining a particular drill is different from not having reviewed it.
-- This table can never confer access. Grants are still checked separately.
create table private.school_drill_declines(
 family uuid references private.native_school_families(id) on delete cascade,
 post uuid not null,
 athlete uuid not null,
 primary key(family,post),
 foreign key(post,athlete) references private.native_school_reps(post,athlete) on delete cascade
);
create index school_declined_practice on private.school_drill_declines(post,athlete);
create function private.clear_drill_declines() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from private.school_drill_declines where post=old.post and athlete=old.athlete;
 return new;
end;
$$;
revoke all on function private.clear_drill_declines() from public,anon,authenticated,service_role;
create trigger clear_drill_declines after update of drill on private.native_school_reps
 for each row when (old.drill is distinct from new.drill) execute function private.clear_drill_declines();

-- Kept out of practice records, family messages and the coach's workspace.
-- No incident narrative, student name or contact details are copied here.
create table private.school_guardian_concerns(
 id uuid primary key default gen_random_uuid(),
 family uuid not null references private.native_school_families(id) on delete cascade,
 topic text not null check(topic in ('contact','conduct','privacy','link')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewer uuid references auth.users(id) on delete set null
);
create unique index school_guardian_open_concern on private.school_guardian_concerns(family,topic) where reviewed_at is null;
create index school_guardian_concerns_queue on private.school_guardian_concerns(created_at,id) where reviewed_at is null;
revoke all on private.school_drill_declines,private.school_guardian_concerns from public,anon,authenticated,service_role;

create function public.native_guardian_activity(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'intent';
 target uuid:=(p_input->>'scope')::uuid;
 deny constant jsonb:='{"code":"unavailable"}';
 link private.native_school_families;
 base jsonb;
 result jsonb;
 items jsonb:='[]';
 pending jsonb;
begin
 if p_input->>'action' is distinct from 'school' or op is null
    or op not in ('guardianActivity','guardianDecision','guardianReport','drillConsent') then return deny; end if;
 select * into link from private.native_school_families f where f.id=target and f.guardian=p_owner;
 if not found then return deny; end if;
 if op='guardianReport' then
   perform 1 from private.native_school_families where id=target for update;
   perform 1 from private.native_school_offices where id=link.office for update;
 end if;
 if not exists(select from private.native_active_families(link.office) f where f.id=target and f.guardian=p_owner)
   then return deny; end if;
 if op in ('guardianDecision','drillConsent') then
   -- The drill routine takes the family and office locks, rechecks every
   -- participant, and rejects old revisions before changing a permission.
   result:=public.native_school_drills(p_owner,p_input||'{"intent":"drillConsent"}'::jsonb);
   if result->>'code' is distinct from 'ok' then return result; end if;
   if (p_input->>'enabled')::boolean then
     delete from private.school_drill_declines where family=target and post=(p_input->>'post')::uuid;
   else
     insert into private.school_drill_declines(family,post,athlete)
      values(target,(p_input->>'post')::uuid,link.athlete) on conflict do nothing;
   end if;
   if op='drillConsent' then return result; end if;
 elsif op='guardianReport' then
   if p_input-'scope'-'intent'-'action'-'topic'<>'{}'::jsonb
     or coalesce(p_input->>'topic','') not in ('contact','conduct','privacy','link') then return deny; end if;
   insert into private.school_guardian_concerns(family,topic) values(target,p_input->>'topic')
     on conflict(family,topic) where reviewed_at is null do nothing;
 elsif p_input-'scope'-'intent'-'action'<>'{}'::jsonb then return deny;
 end if;

 base:=public.native_school_program(p_owner,jsonb_build_object('scope',target,'intent','overview'));
 if base->>'code' is distinct from 'ok' or base->>'role' is distinct from 'guardian' then return deny; end if;
 if base#>>'{coaching,shared}'='true' then
   -- One bounded read for this athlete. Never fan out to the team's roll.
   with recent as (
     select (v->>'post')::uuid as post from jsonb_array_elements(base#>'{coaching,recent}') v
   ), visible as materialized (
     select r.*,e.starts,g.family is not null as consent,d.family is not null as declined,
       case when r.drill<>'none' then private.school_drill_allowed(link.office,e.id,link.athlete) else false end as allowed
     from recent a join private.native_school_updates e on e.id=a.post and e.office=link.office
     join private.native_school_reps r on r.post=e.id and r.athlete=link.athlete
     left join private.native_school_drill_grants g on g.post=e.id and g.family=target
     left join private.school_drill_declines d on d.post=e.id and d.family=target
     where e.topic='practice' and e.cancelled is null and e.starts between now()-interval '14 days' and now()
       and (r.drill<>'none' or r.cue<>'none' or r.medal<>'none')
   )
   select coalesce(jsonb_agg(jsonb_build_object(
     'post',post,'attendance',attendance,'revision',revision,'drill',drill,'cue',cue,'medal',medal,
     'declined',declined and not consent,
     'followUp',case when drill<>'none' then jsonb_build_object(
       'allowed',allowed,'consent',consent,
       'report',case when allowed then drill_report end,'reportedAt',case when allowed then reported_at end,
       'response',case when allowed then drill_response end,'respondedAt',case when allowed then responded_at end) end
    ) order by starts desc,post),'[]') into items from visible;
 end if;
 select coalesce(jsonb_agg(topic order by topic),'[]') into pending
   from private.school_guardian_concerns where family=target and reviewed_at is null;
 return base||jsonb_build_object('guardianActivity',jsonb_build_object('items',items,'pending',pending));
end;
$$;
revoke all on function public.native_guardian_activity(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_guardian_activity(uuid,jsonb) to service_role;

-- The authenticated admin route supplies the reviewer. Recheck the current
-- role here and exclude school officials and members of that school.
create function public.native_school_concerns(p_reviewer uuid,p_resolve uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 cases jsonb;
begin
 if not exists(select from public.profiles where id=p_reviewer and role='admin') then
   return '{"code":"unavailable"}'; end if;
 if p_resolve is not null then
   update private.school_guardian_concerns c set reviewed_at=now(),reviewer=p_reviewer
    from private.native_school_families f join private.native_school_offices o on o.id=f.office
    where c.id=p_resolve and c.reviewed_at is null and f.id=c.family
     and not exists(select from private.native_school_offices s where lower(btrim(s.school))=lower(btrim(o.school)) and s.official=p_reviewer)
     and not exists(select from private.native_school_families a join private.native_school_offices s on s.id=a.office
       where lower(btrim(s.school))=lower(btrim(o.school)) and p_reviewer in (a.guardian,a.athlete));
   if not found then return '{"code":"unavailable"}'; end if;
 end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at,q.id),'[]') into cases from (
   select c.id,c.created_at,c.topic,o.school,u.email
   from private.school_guardian_concerns c join private.native_school_families f on f.id=c.family
    join private.native_school_offices o on o.id=f.office join auth.users u on u.id=f.guardian
   where c.reviewed_at is null
    and not exists(select from private.native_school_offices s where lower(btrim(s.school))=lower(btrim(o.school)) and s.official=p_reviewer)
    and not exists(select from private.native_school_families a join private.native_school_offices s on s.id=a.office
      where lower(btrim(s.school))=lower(btrim(o.school)) and p_reviewer in (a.guardian,a.athlete))
   order by c.created_at,c.id limit 50
 ) q;
 return jsonb_build_object('code','ok','cases',cases);
end;
$$;
revoke all on function public.native_school_concerns(uuid,uuid) from public,anon,authenticated;
grant execute on function public.native_school_concerns(uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;
