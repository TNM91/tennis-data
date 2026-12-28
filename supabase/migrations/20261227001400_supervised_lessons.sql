begin;
set local lock_timeout='5s';

-- A supervised instructor uses the existing safeguarding registry, with a
-- dedicated appointment for one family. An instructor never becomes a school.
alter table private.verified_schools add column instructor boolean not null default false;
alter table private.native_school_offices add column lesson_link uuid unique;
alter table private.native_school_families add column allow_team_questions boolean not null default false;

create function private.guard_lesson_scope() returns trigger language plpgsql security definer set search_path='' as $$
declare bound uuid;
begin
 if tg_table_name='native_school_offices' then
   if exists(select from private.verified_schools s where s.school_id=new.school_id and s.instructor)
      is distinct from (new.lesson_link is not null)
      or (tg_op='UPDATE' and new.lesson_link is distinct from old.lesson_link)
      or (new.lesson_link is not null and (new.can_announce or new.can_run_matches
       or (tg_op='UPDATE' and (new.valid_until>old.valid_until or (old.suspended and not new.suspended))))) then
     raise insufficient_privilege using message='New verification required';
   end if;
 else
   select o.lesson_link into bound from private.native_school_offices o where o.id=new.office;
   if bound is not null and bound<>new.id then
     raise insufficient_privilege using message='Family scope unavailable';
   end if;
 end if;
 return new;
end;
$$;
revoke all on function private.guard_lesson_scope() from public,anon,authenticated,service_role;
create trigger protect_appointment before insert or update on private.native_school_offices
 for each row execute function private.guard_lesson_scope();
create trigger protect_lesson_link before insert or update of id,office on private.native_school_families
 for each row execute function private.guard_lesson_scope();

create function public.native_lesson_setup(p_operator uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 provider text:=p_input->>'school';
 label text:=btrim(p_input->>'label');
 deadline timestamptz:=(p_input->>'until')::timestamptz;
 coach uuid; athlete_id uuid; parent_id uuid; receipt uuid;
 appointment uuid:=gen_random_uuid(); link uuid:=gen_random_uuid();
 denied constant jsonb:='{"code":"unavailable"}';
begin
 if not private.native_age_matches(p_operator,'adult') or not exists(select from public.profiles where id=p_operator and role='admin')
    or p_input->>'action' is distinct from 'lesson' or p_input->'confirmed' is distinct from 'true'::jsonb
    or p_input->'ages' is distinct from 'true'::jsonb or p_input->'relationship' is distinct from 'true'::jsonb
    or coalesce(p_input->>'method','') not in ('inPerson','verifiedRecords')
    or provider is null or provider!~'^IC-[A-Z0-9]{3,12}$'
    or label is null or length(label) not between 2 and 72 or label~'[[:cntrl:]@<>]'
    or deadline is null or deadline<=now() or deadline>now()+interval '180 days' then return denied; end if;
 select id into coach from auth.users where lower(email)=lower(btrim(p_input->>'email')) and email_confirmed_at is not null;
 select id into athlete_id from auth.users where lower(email)=lower(btrim(p_input->>'athlete')) and email_confirmed_at is not null;
 select id into parent_id from auth.users where lower(email)=lower(btrim(p_input->>'guardian')) and email_confirmed_at is not null;
 if (select count(distinct v) from unnest(array[p_operator,coach,athlete_id,parent_id]) v)<>4
    or not private.native_age_matches(coach,'adult') or not private.native_age_matches(athlete_id,'teen')
    or not private.native_age_matches(parent_id,'adult')
    or exists(select from public.team_chat_blocks where owner_user_id=any(array[coach,athlete_id,parent_id])
        and blocked_user_id=any(array[coach,athlete_id,parent_id])) then return denied; end if;
 perform pg_advisory_xact_lock(hashtextextended(coach::text||athlete_id::text,1400));
 perform pg_advisory_xact_lock(hashtextextended(provider,1400));
 if private.school_affiliated(p_operator,provider)
   or exists(select from private.verified_schools s where s.school_id=provider and (not s.instructor or s.name<>label))
   or exists(select from private.native_school_offices o where o.school_id=provider and o.official<>coach)
   or exists(select from private.native_school_offices o join private.native_school_families f on f.id=o.lesson_link
      where o.official=coach and f.athlete=athlete_id and f.ended_at is null and not o.suspended and o.valid_until>now()
       and (f.guardian_at is not null or f.requested_at>now()-interval '7 days')) then return denied; end if;
 -- Check prospective affiliations as well as existing ones.
 if (select count(distinct d.duty) from private.school_safety_duty d join public.profiles p on p.id=d.reviewer
       where d.valid_until>now() and p.role='admin' and private.native_age_matches(d.reviewer,'adult')
       and d.reviewer not in (coach,athlete_id,parent_id) and not private.school_affiliated(d.reviewer,provider))<2 then return denied; end if;
 insert into private.verified_schools(school_id,name,instructor) values(provider,label,true) on conflict do nothing;
 insert into private.native_school_offices(id,official,school_id,school,valid_until,can_schedule,can_coach,lesson_link)
  values(appointment,coach,provider,'Lessons · '||label,deadline,false,false,link);
 insert into private.native_school_families(id,office,athlete,guardian) values(link,appointment,athlete_id,parent_id);
 insert into private.school_setup_log(operator_id,action,school_id,office,subject,method,settings)
 values(p_operator,'lesson',provider,appointment,coach,p_input->>'method',
    jsonb_build_object('until',deadline,'agesChecked',true,'relationshipChecked',true)) returning id into receipt;
 return jsonb_build_object('code','ok','receipt',receipt);
end;
$$;
revoke all on function public.native_lesson_setup(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_lesson_setup(uuid,jsonb) to service_role;

-- Independent appointments are reviewed through the same register, but
-- changes require a fresh verification. Emergency suspension stays available.
alter function public.native_school_setup(uuid,jsonb) set schema private;
revoke all on function private.native_school_setup(uuid,jsonb) from public,anon,authenticated,service_role;
create function public.native_school_setup(p_operator uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if p_input->>'action' in ('appoint','map','change') and exists(
     select from private.verified_schools where school_id=p_input->>'school' and instructor)
 then return '{"code":"unavailable"}'::jsonb; end if;
 result:=private.native_school_setup(p_operator,p_input);
 if result->>'code'='ok' and p_input->>'action'='catalog' then
   return result||jsonb_build_object('items',coalesce((
     select jsonb_agg(x||jsonb_build_object('instructor',s.instructor) order by ord)
       from jsonb_array_elements(result->'items') with ordinality t(x,ord)
       join private.verified_schools s on s.school_id=x->>'school'
   ),'[]'::jsonb));
 end if;
 return result;
end;
$$;
revoke all on function public.native_school_setup(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_school_setup(uuid,jsonb) to service_role;

-- A new block within an independent lesson suspends only that family's
-- appointment. Removing the block cannot silently restore adult access.
create function private.stop_blocked_lessons() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update private.native_school_offices o set suspended=true
 from private.native_school_families f
 where o.lesson_link=f.id and not o.suspended and f.ended_at is null
   and new.owner_user_id in (o.official,f.athlete,f.guardian)
   and new.blocked_user_id in (o.official,f.athlete,f.guardian);
 return null;
end;
$$;
revoke all on function private.stop_blocked_lessons() from public,anon,authenticated,service_role;
create trigger stop_blocked_lessons after insert or update of owner_user_id,blocked_user_id on public.team_chat_blocks
 for each row execute function private.stop_blocked_lessons();

-- A feedback receipt is personal to one link. Changes to the coach's
-- record create a new notification. No copies of feedback or device tokens.
create table private.family_feedback_receipts(
 family uuid references private.native_school_families on delete cascade,
 post uuid references private.native_school_updates on delete cascade,
 revision integer not null, primary key(family,post)
);
create table private.team_questions(
 office uuid primary key references private.native_school_offices on delete cascade,
 ticket uuid unique not null default gen_random_uuid(),
 topic text not null check(topic in ('focus','demo')),
 opened timestamptz not null default now()
);
create table private.team_choices(
 ticket uuid references private.team_questions(ticket) on delete cascade,
 family uuid references private.native_school_families on delete cascade,
 choice text not null check(choice in ('serve','return','net')),
 by_teen boolean not null,primary key(ticket,family)
);
revoke all on private.team_questions,private.team_choices,private.family_feedback_receipts from public,anon,authenticated,service_role;

-- Revisions for notifications follow coach changes, never a teen's response.
alter table private.native_school_reps add column feedback_revision integer not null default 1;
create function private.note_coach_feedback() returns trigger language plpgsql set search_path='' as $$
begin
 if row(new.cue,new.drill,new.medal) is distinct from row(old.cue,old.drill,old.medal)
    or (new.drill_response is not null and new.drill_response is distinct from old.drill_response) then
   new.feedback_revision:=old.feedback_revision+1;
 end if;
 return new;
end;
$$;
revoke all on function private.note_coach_feedback() from public,anon,authenticated,service_role;
create trigger record_coach_feedback before update on private.native_school_reps
 for each row execute function private.note_coach_feedback();

create function private.family_feedback(p_link uuid)
returns table(post uuid,revision integer,reply boolean,starts timestamptz)
language sql stable set search_path='' as $$
 select e.id,r.feedback_revision,r.drill_response is not null and private.school_drill_allowed(f.office,e.id,f.athlete),e.starts
 from private.native_school_families f
 join private.native_school_offices o on o.id=f.office and o.can_coach
 join private.native_school_updates e on e.office=f.office and e.topic='practice' and e.cancelled is null
 join private.native_school_reps r on r.post=e.id and r.athlete=f.athlete
 left join private.family_feedback_receipts a on a.family=f.id and a.post=e.id
 where f.id=p_link and f.share_practice and f.ended_at is null and f.guardian_at is not null
   and e.starts between greatest(f.guardian_at,now()-interval '14 days') and now()
   and exists(select from private.native_active_families(f.office) x where x.id=f.id)
   and exists(select from private.native_practice_members(f.office) x where x.athlete=f.athlete)
   and (r.cue<>'none' or r.medal<>'none' or r.drill<>'none')
   and a.revision is distinct from r.feedback_revision
 order by e.starts desc,e.id limit 20
$$;
revoke all on function private.family_feedback(uuid) from public,anon,authenticated,service_role;

-- Leave the original age decisions and approvals intact. Older clients ignore
-- these optional fields. Do not expose a lesson workspace while approval is pending.
alter function public.native_family_access(uuid,text,jsonb) set schema private;
revoke all on function private.native_family_access(uuid,text,jsonb) from public,anon,authenticated,service_role;
create function public.native_family_access(p_owner uuid,p_action text,p_input jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; denied constant jsonb:='{"code":"unavailable"}';
begin
 if p_action='request' and exists(select from private.native_school_offices where id=(p_input->>'office')::uuid
    and lesson_link is not null) then return denied; end if;
 result:=private.native_family_access(p_owner,p_action,p_input);
 if result->>'code' is distinct from 'ok' then return result; end if;
 return result||jsonb_build_object('offices',coalesce((
   select jsonb_agg(x||jsonb_build_object('lesson',o.lesson_link is not null) order by ord)
   from jsonb_array_elements(result->'offices') with ordinality t(x,ord)
   join private.native_school_offices o on o.id=(x->>'id')::uuid
   where o.lesson_link is null or exists(select from private.native_active_families(o.id) f where f.id=o.lesson_link)
 ),'[]'::jsonb),'links',coalesce((
   select jsonb_agg(x||jsonb_build_object('lesson',o.lesson_link is not null,
     'feedback',case when x->>'role'='guardian' and x->>'status'='linked'
       then (select count(*) from private.family_feedback(f.id)) else 0 end) order by ord)
   from jsonb_array_elements(result->'links') with ordinality t(x,ord)
   join private.native_school_families f on f.id=(x->>'id')::uuid
   join private.native_school_offices o on o.id=f.office
 ),'[]'::jsonb));
end;
$$;
revoke all on function public.native_family_access(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.native_family_access(uuid,text,jsonb) to service_role;

create function private.apply_lesson_consent() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or new.ended_at is not null then
   update private.native_school_offices set suspended=true where lesson_link=old.id;
 elsif old.guardian_at is null and new.guardian_at is not null then
   update private.native_school_offices set can_schedule=true,can_coach=true
     where lesson_link=new.id and not suspended and valid_until>now();
 end if;
 return null;
end;
$$;
revoke all on function private.apply_lesson_consent() from public,anon,authenticated,service_role;
create trigger bind_lesson_consent after update of guardian_at,ended_at or delete on private.native_school_families
 for each row execute function private.apply_lesson_consent();

create function private.lesson_events_only() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from private.native_school_offices o where o.id=new.office and o.lesson_link is not null
    and (new.topic<>'practice' or not exists(select from private.native_active_families(o.id)))) then
    raise insufficient_privilege using message='Practice unavailable';
 end if;
 return new;
end;
$$;
revoke all on function private.lesson_events_only() from public,anon,authenticated,service_role;
create trigger protect_lesson_events before insert on private.native_school_updates for each row execute function private.lesson_events_only();

-- One team-wide question at a time, no text, recipient selection or direct reply.
create function public.native_family_center(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'intent';
 scope_id uuid:=(p_input->>'scope')::uuid;
 app private.native_school_offices;
 link private.native_school_families;
 q private.team_questions;
 allowed boolean:=false;
 result jsonb; role_name text;
 feedback jsonb:='[]'; poll jsonb; counts jsonb; answer text;
 denied constant jsonb:='{"code":"unavailable"}';
 stale constant jsonb:='{"code":"conflict"}';
begin
 if p_owner is null or scope_id is null or op is null or op not in
    ('center','feedbackSeen','openQuestion','closeQuestion','teamPermission','teamAnswer') then return denied; end if;
 if op<>'center' then
   select * into link from private.native_school_families where id=scope_id and p_owner in (athlete,guardian);
   if found then
     perform 1 from private.native_school_families f where f.office=link.office and f.athlete=link.athlete
       and f.ended_at is null order by f.id for update;
   end if;
   perform 1 from private.native_school_offices where id=coalesce(link.office,scope_id) for update;
 end if;
 result:=public.native_school_program(p_owner,jsonb_build_object('intent','overview','scope',scope_id));
 if result->>'code' is distinct from 'ok' then return denied; end if;
 role_name:=result->>'role';
 if role_name='staff' then
   select * into app from private.native_school_offices where id=scope_id and official=p_owner;
 else
   select * into link from private.native_school_families where id=scope_id and ended_at is null and guardian_at is not null;
   if not found or p_owner not in (link.athlete,link.guardian) then return denied; end if;
   select * into app from private.native_school_offices where id=link.office;
 end if;
 if app.id is null or app.suspended or app.valid_until<=now() then return denied; end if;
 if app.lesson_link is not null and (op not in ('center','feedbackSeen') or not exists(
     select from private.native_active_families(app.id) where id=app.lesson_link)) then return denied; end if;

 select * into q from private.team_questions where office=app.id and opened>now()-interval '72 hours';
 if op='feedbackSeen' then
    if role_name<>'guardian' then return denied; end if;
    insert into private.family_feedback_receipts as a(family,post,revision)
      select link.id,n.post,n.revision from private.family_feedback(link.id) n
       where n.post=(p_input->>'post')::uuid and n.revision=(p_input->>'revision')::integer
      on conflict(family,post) do update set revision=excluded.revision;
    if not found then return stale; end if;
 elsif op='openQuestion' then
    if role_name<>'staff' or not app.can_announce or coalesce(p_input->>'topic','') not in ('focus','demo') then return denied; end if;
    if q.ticket is not null then return stale; end if;
    delete from private.team_questions where office=app.id;
    insert into private.team_questions(office,topic) values(app.id,p_input->>'topic') returning * into q;
 elsif op='closeQuestion' then
    if role_name<>'staff' or not app.can_announce then return denied; end if;
    if q.ticket is null or q.ticket is distinct from (p_input->>'ticket')::uuid then return stale; end if;
    delete from private.team_questions where office=app.id;
    q:=null;
 elsif op='teamPermission' then
    if role_name<>'guardian' or jsonb_typeof(p_input->'enabled') is distinct from 'boolean' then return denied; end if;
    update private.native_school_families set allow_team_questions=(p_input->>'enabled')::boolean
     where id=link.id returning * into link;
    if not link.allow_team_questions then
     delete from private.team_choices c using private.native_school_families f
      where c.ticket=q.ticket and c.family=f.id and f.athlete=link.athlete and c.by_teen;
    end if;
 end if;
 if role_name='guardian' then
    select coalesce(jsonb_agg(to_jsonb(n) order by n.starts desc),'[]'::jsonb)
     into feedback from private.family_feedback(link.id) n;
 end if;
 if role_name<>'staff' then
   select coalesce(bool_and(f.allow_team_questions and private.native_age_matches(f.guardian,'adult')),false)
     into allowed from private.native_school_families f where f.office=app.id and f.athlete=link.athlete
       and f.ended_at is null and f.guardian_at is not null;
 end if;
 if op='teamAnswer' then
   if not app.can_announce or role_name='staff' or (role_name='athlete' and not allowed)
    or coalesce(p_input->>'choice','') not in ('serve','return','net') then return denied; end if;
   if q.ticket is null or q.ticket is distinct from (p_input->>'ticket')::uuid then return stale; end if;
   if exists(select from private.team_choices c join private.native_school_families f on f.id=c.family
       where c.ticket=q.ticket and f.athlete=link.athlete and f.ended_at is null) then return stale; end if;
   insert into private.team_choices values(q.ticket,link.id,p_input->>'choice',role_name='athlete');
 end if;
 if q.ticket is not null and app.can_announce then
   if role_name='staff' then
     select jsonb_build_object('serve',count(*) filter(where c.choice='serve'),
       'return',count(*) filter(where c.choice='return'),'net',count(*) filter(where c.choice='net')) into counts
       from private.team_choices c join private.native_active_families(app.id) f on f.id=c.family
       where c.ticket=q.ticket;
   else
     select c.choice into answer from private.team_choices c join private.native_active_families(app.id) f on f.id=c.family
       where c.ticket=q.ticket and f.athlete=link.athlete;
   end if;
   poll:=jsonb_build_object('ticket',q.ticket,'topic',q.topic,'closes',q.opened+interval '72 hours','counts',counts,'choice',answer);
 end if;
 return result||jsonb_build_object('center',jsonb_build_object('lesson',app.lesson_link is not null,
    'feedback',feedback,'question',poll,'canAnswer',allowed,
    'permission',case when role_name='guardian' then link.allow_team_questions end));
end;
$$;
revoke all on function public.native_family_center(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_family_center(uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
