begin;
set local lock_timeout='5s';

-- A single check-in and team-practice response on an existing assignment.
-- No contact details, recipient supplied by the athlete, or message body.
alter table private.native_school_reps
 add column drill_report text check(drill_report in ('done','help')),
 add column reported_at timestamptz,
 add column drill_response text check(drill_response in ('demo','repeat','credit')),
 add column responded_at timestamptz,
 add constraint valid_school_drill_update check(
   (drill_report is null)=(reported_at is null)
   and (drill_response is null)=(responded_at is null)
   and (drill_report is null or drill<>'none')
   and (drill_response is null or (drill_report is not null and
     (drill_report<>'help' or drill_response='demo'))));

create table private.native_school_drill_grants(
 post uuid not null,
 athlete uuid not null,
 family uuid not null references private.native_school_families(id) on delete cascade,
 primary key(post,family),
 foreign key(post,athlete) references private.native_school_reps(post,athlete) on delete cascade
);
create index school_drill_family_idx on private.native_school_drill_grants(family);
revoke all on private.native_school_drill_grants from public,anon,authenticated,service_role;

-- Retain the check-in when a coach corrects attendance or adds an award.
-- A different drill always starts fresh, including edits from older clients.
create function private.reset_school_drill() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='native_school_families' then
   delete from private.native_school_drill_grants where family=old.id;
 else
   delete from private.native_school_drill_grants where post=old.post and athlete=old.athlete;
   new.drill_report:=null;
   new.reported_at:=null;
   new.drill_response:=null;
   new.responded_at:=null;
 end if;
 return new;
end;
$$;
revoke all on function private.reset_school_drill() from public,anon,authenticated,service_role;
create trigger reset_school_drill before update of drill on private.native_school_reps
 for each row when (old.drill is distinct from new.drill) execute function private.reset_school_drill();
create trigger reset_school_drill_permission after update of share_practice,ended_at on private.native_school_families
 for each row when (not new.share_practice or new.ended_at is not null) execute function private.reset_school_drill();

-- Never count a suspended guardian as silently agreeing. Every confirmed
-- guardian for this student at this school must still qualify and opt in.
create function private.school_drill_allowed(p_office uuid,p_post uuid,p_athlete uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(bool_and(f.share_practice and private.native_age_matches(f.guardian,'adult')
    and exists(select from private.native_school_drill_grants g
     where g.family=f.id and g.post=p_post and g.athlete=p_athlete)),false)
 from private.native_school_families f where f.office=p_office and f.athlete=p_athlete
   and f.ended_at is null and f.guardian_at is not null and f.athlete_at is not null;
$$;
revoke all on function private.school_drill_allowed(uuid,uuid,uuid) from public,anon,authenticated,service_role;

create function public.native_school_drills(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'intent';
 target uuid:=(p_input->>'scope')::uuid;
 event_id uuid:=(p_input->>'post')::uuid;
 query_input jsonb:=jsonb_build_object('intent','practice','scope',target,'post',event_id);
 deny constant jsonb:='{"code":"unavailable"}';
 conflict constant jsonb:='{"code":"conflict"}';
 board jsonb;
 office_id uuid;
 player uuid;
 member_role text;
 rep private.native_school_reps;
 choices jsonb;
begin
 if op in ('practice','record','plan') then
   board:=public.native_school_program(p_owner,p_input);
 elsif op in ('drillConsent','drillReport','drillReply') then
   if p_input->>'action' is distinct from 'school' or
    (p_input-'action'-'intent'-'scope'-'post'-'revision') is distinct from
     (case op when 'drillConsent' then jsonb_build_object('enabled',p_input->'enabled')
       when 'drillReport' then jsonb_build_object('report',p_input->'report')
       else jsonb_build_object('handle',p_input->'handle','response',p_input->'response') end)
    or jsonb_typeof(p_input->'revision') is distinct from 'number' then return deny; end if;
   board:=public.native_school_program(p_owner,query_input);
   if board->>'code' is distinct from 'ok' then return deny; end if;
   member_role:=board->>'role';
   if member_role is distinct from (case op when 'drillConsent' then 'guardian'
       when 'drillReport' then 'athlete' else 'staff' end) then return deny; end if;
   if member_role='staff' then office_id:=target;
   else
     select f.office,f.athlete into office_id,player from private.native_school_families f
       where f.id=target and p_owner in (f.athlete,f.guardian);
     if not found then return deny; end if;
   end if;
   -- Match the lock order used for ending a link and cancelling practice.
   perform 1 from private.native_school_families f where f.office=office_id and f.ended_at is null
      and (member_role='staff' or f.athlete=player) order by f.id for update;
   perform 1 from private.native_school_offices where id=office_id for update;
   board:=public.native_school_program(p_owner,query_input);
   if board->>'code' is distinct from 'ok' or board->>'role' is distinct from member_role
      or board#>>'{coaching,detail,started}' is distinct from 'true' then return deny; end if;
   if member_role='staff' then
     select m.athlete into player from private.native_practice_members(office_id) m
       where m.handle=(p_input->>'handle')::uuid;
     if not found then return deny; end if;
   elsif board#>>'{coaching,shared}' is distinct from 'true' then return deny;
   end if;
   select * into rep from private.native_school_reps r
     where r.post=event_id and r.athlete=player and r.drill<>'none' for update;
   if not found then return deny; end if;
   if rep.revision is distinct from (p_input->>'revision')::integer then return conflict; end if;
   if op='drillConsent' then
     if jsonb_typeof(p_input->'enabled') is distinct from 'boolean' then return deny; end if;
     if (p_input->>'enabled')::boolean then
       insert into private.native_school_drill_grants(post,athlete,family)
         values(event_id,player,target) on conflict do nothing;
     else
       delete from private.native_school_drill_grants where post=event_id and family=target;
     end if;
     update private.native_school_reps set revision=revision+1 where post=event_id and athlete=player;
   elsif not private.school_drill_allowed(office_id,event_id,player) then return deny;
   elsif op='drillReport' then
     if coalesce(p_input->>'report','') not in ('done','help') then return deny; end if;
     if rep.drill_report is not null then return conflict; end if;
     update private.native_school_reps set drill_report=p_input->>'report',reported_at=now(),revision=revision+1
      where post=event_id and athlete=player;
   else
     if rep.drill_report is null or coalesce(p_input->>'response','') not in ('demo','repeat','credit')
       or (rep.drill_report='help' and p_input->>'response'<>'demo') then return deny; end if;
     if rep.drill_response is not null then return conflict; end if;
     update private.native_school_reps set drill_response=p_input->>'response',responded_at=now(),revision=revision+1
      where post=event_id and athlete=player;
   end if;
   board:=public.native_school_program(p_owner,query_input);
 else return deny;
 end if;
 if board->>'code' is distinct from 'ok' or board#>>'{coaching,detail,started}' is distinct from 'true'
    then return board; end if;
 member_role:=board->>'role';
 if member_role='staff' then office_id:=target;
 else
   select f.office,f.athlete into office_id,player from private.native_school_families f
     where f.id=target and p_owner in (f.athlete,f.guardian);
 end if;
 -- Only decorate members already scoped by the practice RPC. Use the full
 -- handle for staff, never a display code or a family-provided recipient.
 with members as materialized (
   select v.item,v.ord,case when member_role='staff' then m.athlete else player end as who
   from jsonb_array_elements(board#>'{coaching,detail,members}') with ordinality as v(item,ord)
   left join private.native_practice_members(office_id) m on m.handle=(v.item->>'handle')::uuid
 ), updates as materialized (
   select v.*,r.drill_report,r.reported_at,r.drill_response,r.responded_at,
     case when r.drill<>'none' then private.school_drill_allowed(office_id,event_id,v.who) end as allowed
   from members v left join private.native_school_reps r on r.post=event_id and r.athlete=v.who
       and r.revision=(v.item->>'revision')::integer
 )
 select coalesce(jsonb_agg(case when u.allowed is null then u.item else u.item||jsonb_build_object('followUp',
    jsonb_build_object('allowed',u.allowed,'consent',case when member_role='guardian' then
      exists(select from private.native_school_drill_grants g where g.post=event_id and g.family=target) end,
      'report',case when u.allowed then u.drill_report end,'reportedAt',case when u.allowed then u.reported_at end,
      'response',case when u.allowed then u.drill_response end,'respondedAt',case when u.allowed then u.responded_at end))
   end order by u.ord),'[]') into choices from updates u;
 return jsonb_set(board,'{coaching,detail,members}',choices);
end;
$$;
revoke all on function public.native_school_drills(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_school_drills(uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
