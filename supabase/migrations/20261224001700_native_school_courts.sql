begin;

-- One optional, school-issued number for the season. Never use it for authorization.
alter table private.native_school_squads add column jersey smallint check(jersey between 0 and 999);
create unique index native_school_jersey on private.native_school_squads(office,jersey) where jersey is not null;

-- A ticket identifies one family's notice, not the whole match. A change to
-- another court or an unlock with no edits must not invalidate a receipt.
alter table private.native_school_lines add column assignment uuid not null default gen_random_uuid();
create table private.native_school_court_notices(
 post uuid references private.native_school_updates on delete cascade,
 athlete uuid references auth.users on delete cascade,
 assignment uuid,
 ticket uuid not null default gen_random_uuid(),
 changed boolean not null default false,
 seen_by uuid references private.native_school_families on delete set null,
 primary key(post,athlete)
);
revoke all on private.native_school_court_notices from public,anon,authenticated,service_role;

create function private.native_rotate_assignment() returns trigger language plpgsql set search_path='' as $$
begin
 new.assignment:=gen_random_uuid();
 return new;
end;
$$;
revoke all on function private.native_rotate_assignment() from public,anon,authenticated,service_role;
create trigger native_rotate_assignment before update of player,partner,doubles,squad,mode,court on private.native_school_lines
 for each row when ((old.player,old.partner,old.doubles,old.squad,old.mode,old.court) is distinct from
 (new.player,new.partner,new.doubles,new.squad,new.mode,new.court)) execute function private.native_rotate_assignment();

create function private.native_issue_court_notices() returns trigger language plpgsql security definer set search_path='' as $$
declare program uuid;
begin
 select office into program from private.native_school_updates where id=new.post
   and topic='match' and starts>now() and cancelled is null;
 if not found then return null; end if;
 -- Include former assignments only for a removal notice. Do not include the
 -- replacement, teammate, guardian name or any previous assignment details.
 insert into private.native_school_court_notices as old_notice(post,athlete,assignment)
 select new.post,m.athlete,l.assignment from private.native_match_members(program) m
 left join private.native_school_lines l on l.post=new.post and m.athlete in(l.player,l.partner)
 left join private.native_school_court_notices n on n.post=new.post and n.athlete=m.athlete
 where l.id is not null or n.post is not null
 on conflict(post,athlete) do update set assignment=excluded.assignment,ticket=gen_random_uuid(),changed=true,seen_by=null
 where old_notice.assignment is distinct from excluded.assignment;
 return null;
end;
$$;
revoke all on function private.native_issue_court_notices() from public,anon,authenticated,service_role;
create trigger native_issue_court_notices after update of lineup_locked on private.native_school_meets
 for each row when(new.lineup_locked and not old.lineup_locked) execute function private.native_issue_court_notices();

create function private.native_forget_court_receipts() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update private.native_school_court_notices n set seen_by=null,ticket=gen_random_uuid()
 from private.native_school_updates e where e.id=n.post and e.office=old.office
  and n.athlete=old.athlete and e.starts>now();
 return null;
end;
$$;
revoke all on function private.native_forget_court_receipts() from public,anon,authenticated,service_role;
create trigger native_forget_court_receipts after update of share_matches,ended_at on private.native_school_families
 for each row when ((old.share_matches and not new.share_matches) or (old.ended_at is null and new.ended_at is not null))
 execute function private.native_forget_court_receipts();

-- Keep existing match, eligibility and reply checks in one place.
alter function public.native_school_lineup(uuid,jsonb) rename to native_school_squad_core;
alter function public.native_school_squad_core(uuid,jsonb) set schema private;
revoke all on function private.native_school_squad_core(uuid,jsonb) from public,anon,authenticated,service_role;
create function public.native_school_lineup(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'intent';
 target uuid:=(p_input->>'scope')::uuid;
 fixture uuid:=(p_input->>'post')::uuid;
 deny constant jsonb:='{"code":"unavailable"}';
 conflict constant jsonb:='{"code":"conflict"}';
 base jsonb;
 program uuid;
 student uuid;
 members jsonb;
 receipts jsonb;
 alerts jsonb;
 number_in integer;
begin
 if p_owner is null or target is null then return deny; end if;
 if op in ('setJersey','confirmCourt') then
   if op='setJersey' then
     select id into program from private.native_school_offices where id=target and official=p_owner;
   else
     select office,athlete into program,student from private.native_school_families where id=target and guardian=p_owner;
   end if;
   if not found then return deny; end if;
   perform 1 from private.native_school_families f where f.office=program and f.ended_at is null
    and (student is null or f.athlete=student) order by f.id for update;
   perform 1 from private.native_school_offices where id=program for update;
 end if;
 if op in ('overview','permission','publish','reply','withdraw','ack','sharing','matchConsent') then
   base:=public.native_school_program(p_owner,p_input);
 elsif op='setJersey' then
   base:=private.native_school_squad_core(p_owner,jsonb_build_object('scope',target,'intent','squadRoster'));
 elsif op='confirmCourt' then
   base:=private.native_school_squad_core(p_owner,jsonb_build_object('scope',target,'intent','match','post',fixture));
 else
   base:=private.native_school_squad_core(p_owner,p_input);
 end if;
 if base->>'code' is distinct from 'ok' then return base; end if;
 if op='setJersey' then
   if base->>'role' is distinct from 'staff' or not (p_input?'jersey')
    or jsonb_typeof(p_input->'jersey') not in ('null','number') then return deny; end if;
   if (p_input->>'revision')::integer is distinct from (base#>>'{roster,revision}')::integer then return conflict; end if;
   number_in:=(p_input->>'jersey')::integer;
   if number_in is not null and number_in not between 0 and 999 then return deny; end if;
   select athlete into student from private.native_match_members(program) where handle=(p_input->>'handle')::uuid;
   if not found or exists(select 1 from private.native_school_squads s where s.office=program
      and s.athlete<>student and s.jersey=number_in) then return conflict; end if;
   insert into private.native_school_squads(office,athlete,eligibility,jersey) values(program,student,'both',number_in)
    on conflict(office,athlete) do update set jersey=excluded.jersey;
   update private.native_school_offices set squad_revision=squad_revision+1 where id=program;
   base:=jsonb_set(base,'{roster,revision}',to_jsonb((base#>>'{roster,revision}')::integer+1));
 end if;
 if op='confirmCourt' then
   if base->>'role' is distinct from 'guardian' or base#>>'{matches,shared}' is distinct from 'true' then return deny; end if;
   update private.native_school_court_notices n set seen_by=case when exists(
      select 1 from private.native_active_families(program) a where a.id=n.seen_by and a.athlete=student)
      then n.seen_by else target end
    from private.native_school_meets x join private.native_school_updates e on x.post=e.id
    where n.post=fixture and n.athlete=student and n.ticket=(p_input->>'ticket')::uuid
     and x.post=n.post and x.lineup_locked and not x.closed and e.office=program and e.starts>clock_timestamp()
     and e.cancelled is null and n.assignment is not distinct from
       (select l.assignment from private.native_school_lines l where l.post=fixture and student in(l.player,l.partner));
   if not found then return conflict; end if;
 end if;
 if base->>'role'='staff' then
   if not (base?'roster') then return base; end if;
   select coalesce(jsonb_agg(v||jsonb_build_object('jersey',s.jersey) order by v->>'handle'),'[]') into members
    from jsonb_array_elements(base#>'{roster,members}') v
    join private.native_match_members(target) m on m.handle=(v->>'handle')::uuid
    left join private.native_school_squads s on s.office=target and s.athlete=m.athlete;
   base:=jsonb_set(base,'{roster,members}',members);
   if base#>>'{roster,locked}'='true' and base#>>'{matches,detail,started}'='false' then
     select coalesce(jsonb_agg(jsonb_build_object('line',l.id,'seat',v.seat,'confirmed',f.id is not null)
       order by l.court,v.seat),'[]') into receipts
      from private.native_school_lines l
      cross join lateral (values ('player',l.player),('partner',l.partner)) v(seat,athlete)
      join private.native_match_members(target) m on m.athlete=v.athlete
      left join private.native_school_court_notices n on n.post=l.post and n.athlete=m.athlete and n.assignment=l.assignment
      left join private.native_active_families(target) f on f.id=n.seen_by and f.athlete=m.athlete
      where l.post=fixture;
     base:=base||jsonb_build_object('courtReceipts',receipts);
   end if;
   return base;
 end if;
 if base#>>'{matches,shared}' is distinct from 'true' then return base; end if;
 select f.office,f.athlete into program,student from private.native_school_families f
   where f.id=target and p_owner in(f.guardian,f.athlete);
 if not found then return deny; end if;
 select coalesce(jsonb_agg(jsonb_build_object('post',n.post,'ticket',n.ticket,'confirmed',f.id is not null,
   'state',case when n.assignment is null then 'removed' when n.changed then 'changed' else 'assigned' end)
   order by e.starts,n.post),'[]') into alerts
  from private.native_school_court_notices n
  join private.native_school_updates e on e.id=n.post
  join private.native_school_meets x on x.post=e.id
  left join private.native_active_families(program) f on f.id=n.seen_by and f.athlete=student
  where n.athlete=student and e.office=program and e.cancelled is null and e.starts>now()
   and x.lineup_locked and not x.closed and n.assignment is not distinct from
     (select l.assignment from private.native_school_lines l where l.post=n.post and student in(l.player,l.partner))
   and (n.post=(base#>>'{matches,detail,post}')::uuid or exists(
     select 1 from jsonb_array_elements(base->'posts') p where (p->>'id')::uuid=n.post));
 select jersey into number_in from private.native_school_squads where office=program and athlete=student;
 return base||jsonb_build_object('courtNotices',alerts,'myJersey',number_in);
end;
$$;
revoke all on function public.native_school_lineup(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_school_lineup(uuid,jsonb) to service_role;
commit;
