begin;

-- Eligibility is a coaching decision, scoped to one season appointment.
-- An absent entry preserves the previous "either squad" assignment policy.
alter table private.native_school_offices add column squad_revision integer not null default 0;
alter table private.native_school_meets add column lineup_locked boolean not null default false;
create table private.native_school_squads (
 office uuid references private.native_school_offices on delete cascade,
 athlete uuid references auth.users on delete cascade,
 eligibility text not null check(eligibility in ('varsity','jv','hold','both')),
 primary key(office,athlete)
);
revoke all on private.native_school_squads from public,anon,authenticated,service_role;

-- Guard manual and bulk writes, including older RPCs. Scoring and account
-- deletion must still work on locked courts.
create function private.native_guard_squad() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 program uuid;
 locked boolean;
begin
 if tg_op='UPDATE' and ((new.player is null and old.player is not null)
    or (new.partner is null and old.partner is not null and new.doubles)) then return new; end if;
 select u.office,m.lineup_locked into program,locked from private.native_school_meets m
  join private.native_school_updates u on u.id=m.post
  where m.post=case when tg_op='DELETE' then old.post else new.post end;
 if locked then raise exception using errcode='P1601',message='Lineup locked'; end if;
 if tg_op='DELETE' then return old; end if;
 if exists(select 1 from private.native_school_squads s where s.office=program
   and s.athlete in(new.player,new.partner) and s.eligibility not in ('both',new.squad))
 then raise exception using errcode='P1601',message='Squad eligibility changed'; end if;
 return new;
end;
$$;
revoke all on function private.native_guard_squad() from public,anon,authenticated,service_role;
create trigger native_guard_squad before insert or delete or update of squad,player,partner,court,mode,doubles
 on private.native_school_lines for each row execute function private.native_guard_squad();

-- Preserve the existing authorization, score logic, and family projections.
alter function public.native_school_lineup(uuid,jsonb) set schema private;
revoke all on function private.native_school_lineup(uuid,jsonb) from public,anon,authenticated,service_role;
create function public.native_school_lineup(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'intent';
 target uuid:=(p_input->>'scope')::uuid;
 fixture uuid:=(p_input->>'post')::uuid;
 read_match jsonb:=jsonb_build_object('intent','match','scope',target,'post',fixture);
 deny constant jsonb:='{"code":"unavailable"}';
 conflict constant jsonb:='{"code":"conflict"}';
 base jsonb;
 program private.native_school_offices;
 roster boolean:=op in ('squadRoster','setSquad');
 members jsonb;
 chosen uuid[];
 locked boolean:=false;
 fresh boolean;
 current_line jsonb;
 replacement uuid;
 change jsonb;
begin
 if op is null or p_owner is null or target is null then return deny; end if;
 if op in ('setSquad','lockLineup','substitute') then
   if not exists(select 1 from private.native_school_offices where id=target and official=p_owner) then return deny; end if;
   perform 1 from private.native_school_families f where f.office=target and f.ended_at is null order by f.id for update;
   perform 1 from private.native_school_offices where id=target for update;
 end if;
 if roster then
   base:=public.native_school_program(p_owner,jsonb_build_object('intent','overview','scope',target));
 elsif op in ('lockLineup','substitute') then
   base:=public.native_school_program(p_owner,read_match);
 elsif op in ('game','finish','reopen') then
   base:=public.native_school_program(p_owner,p_input);
 else
   base:=private.native_school_lineup(p_owner,p_input);
 end if;
 if base->>'code' is distinct from 'ok' then return base; end if;
 if base->>'role' is distinct from 'staff' then
   if roster or op in ('lockLineup','substitute') then return deny; end if;
   return base;
 end if;
 if not roster and (base#>>'{matches,detail,editable}' is distinct from 'true'
      or base#>>'{matches,detail,closed}'='true') then
   if op in ('lockLineup','substitute') then return deny; end if;
   return base;
 end if;
 select * into program from private.native_school_offices where id=target and official=p_owner
   and can_run_matches and valid_until>now() and not suspended;
 if not found then return deny; end if;
 if op='setSquad' then
   if (p_input->>'revision')::int is distinct from program.squad_revision then return conflict; end if;
   if coalesce(p_input->>'eligibility','') not in ('both','hold','varsity','jv')
     or jsonb_typeof(p_input->'handles') is distinct from 'array' then return deny; end if;
   if jsonb_array_length(p_input->'handles') not between 1 and 32 then return deny; end if;
   select array_agg(distinct m.athlete) into chosen from private.native_match_members(target) m
    join jsonb_array_elements_text(p_input->'handles') h(v) on m.handle=h.v::uuid;
   if cardinality(chosen) is distinct from jsonb_array_length(p_input->'handles') then return conflict; end if;
   insert into private.native_school_squads(office,athlete,eligibility)
    select target,a,p_input->>'eligibility' from unnest(chosen) a
    on conflict(office,athlete) do update set eligibility=excluded.eligibility;
   update private.native_school_offices set squad_revision=squad_revision+1 where id=target returning * into program;
 end if;
 if not roster then
   select coalesce((select m.lineup_locked from private.native_school_meets m where m.post=fixture),false) into locked;
 end if;
 if op in ('lockLineup','substitute') then
   if (p_input->>'revision')::int is distinct from (base#>>'{matches,detail,revision}')::int then return conflict; end if;
   if op='lockLineup' then
     if jsonb_typeof(p_input->'enabled') is distinct from 'boolean' then return deny; end if;
     fresh:=(p_input->>'enabled')::boolean;
     if locked=fresh or (fresh and not exists(select 1 from private.native_school_lines where post=fixture and result is null))
       then return conflict; end if;
     if fresh and exists(
       select 1 from private.native_school_lines l
       left join private.native_match_members(target) a on a.athlete=l.player
       left join private.native_match_members(target) b on b.athlete=l.partner
       where l.post=fixture and l.result is null and (a.handle is null or (l.doubles and b.handle is null) or
         exists(select 1 from private.native_school_squads s where s.office=target and s.athlete in(l.player,l.partner)
           and s.eligibility not in ('both',l.squad))))
       then return conflict; end if;
     update private.native_school_meets set lineup_locked=fresh,revision=revision+1 where post=fixture;
     locked:=fresh;
     base:=private.native_school_lineup(p_owner,read_match);
   else
     if locked or base#>>'{matches,detail,started}' is distinct from 'false'
        or coalesce(p_input->>'seat','') not in ('player','partner') then return conflict; end if;
     select l into current_line from jsonb_array_elements(base#>'{matches,detail,lines}') l
      where l->>'id'=p_input->>'line' and l->>'games'='';
     if not found or (p_input->>'seat'='partner' and current_line->>'doubles'<>'true') then return conflict; end if;
     select a.handle into replacement from private.native_lineup_pool(target,fixture) a
       where a.handle=(p_input->>'handle')::uuid
         and not exists(select 1 from private.native_school_lines l where l.post=fixture and a.athlete in(l.player,l.partner));
     if not found then return conflict; end if;
     -- Preserve the existing partner and format. A single change must never
     -- downgrade doubles to singles when the partner's authorization expires.
     change:=jsonb_build_object('intent','lineup','scope',target,'post',fixture,'revision',p_input->'revision',
      'line',current_line->'id','squad',current_line->'squad','mode',current_line->'mode','court',current_line->'court',
      'player',current_line->'player','partner',current_line->'partner')||jsonb_build_object(p_input->>'seat',replacement);
     if change->>'player' is null or (current_line->>'doubles'='true' and change->>'partner' is null) then return conflict; end if;
     base:=private.native_school_lineup(p_owner,change);
   end if;
   if base->>'code' is distinct from 'ok' then return base; end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('handle',m.handle,'hint',left(coalesce(a.email,''),2)||'•••',
    'eligibility',coalesce(s.eligibility,'both')) order by m.handle),'[]') into members
  from private.native_match_members(target) m join auth.users a on a.id=m.athlete
  left join private.native_school_squads s on s.athlete=m.athlete and s.office=target;
 return base||jsonb_build_object('roster',jsonb_build_object('revision',program.squad_revision,'locked',locked,'members',members));
exception when sqlstate 'P1601' then return conflict;
end;
$$;
revoke all on function public.native_school_lineup(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_school_lineup(uuid,jsonb) to service_role;
commit;
