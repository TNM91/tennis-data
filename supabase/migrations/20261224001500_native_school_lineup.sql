begin;

-- Sharing a match record does not make a family's RSVP visible to staff.
-- Each active guardian must opt in to this particular Going reply.
create table private.native_school_lineup_ok (
 post uuid not null references private.native_school_updates on delete cascade,
 link uuid not null references private.native_school_families on delete cascade,
 revision integer not null check(revision>0),
 primary key(link,post)
);
revoke all on private.native_school_lineup_ok from public,anon,authenticated,service_role;

create function private.native_forget_lineup_ok() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='native_school_families' then
   delete from private.native_school_lineup_ok where link=old.id;
 else
   delete from private.native_school_lineup_ok k using private.native_school_families f
     where k.post=old.post and k.link=f.id and f.athlete=old.athlete;
 end if;
 return null;
end;
$$;
revoke all on function private.native_forget_lineup_ok() from public,anon,authenticated,service_role;
create trigger native_forget_match_access after update of share_matches,ended_at on private.native_school_families
 for each row when(not new.share_matches or new.ended_at is not null) execute function private.native_forget_lineup_ok();
create trigger native_forget_reply after update or delete on private.native_school_answers
 for each row execute function private.native_forget_lineup_ok();

create function private.native_lineup_pool(p_office uuid,p_post uuid)
returns table(athlete uuid,handle uuid) language sql stable security definer set search_path='' as $$
 select f.athlete,(array_agg(f.id order by f.requested_at,f.id))[1]
 from private.native_active_families(p_office) f
 join private.native_school_answers r on r.athlete=f.athlete and r.post=p_post and r.answer='going'
 left join private.native_school_lineup_ok k on k.link=f.id and k.post=r.post and k.revision=r.revision
 group by f.athlete having bool_and(f.share_matches and k.link is not null)
$$;
revoke all on function private.native_lineup_pool(uuid,uuid) from public,anon,authenticated,service_role;

create function public.native_school_lineup(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'intent';
 target uuid:=(p_input->>'scope')::uuid;
 fixture uuid:=(p_input->>'post')::uuid;
 reading jsonb:=jsonb_build_object('scope',target,'intent','match','post',fixture);
 deny constant jsonb:='{"code":"unavailable"}';
 conflict constant jsonb:='{"code":"conflict"}';
 base jsonb;
 program uuid;
 child uuid;
 staff boolean;
 reply integer;
 approved boolean;
 available boolean;
 plan jsonb;
 picks jsonb;
begin
 if op is null or op not in ('match','lineupConsent','saveLineup','lineup','removeLine') then return deny; end if;
 if op in ('saveLineup','lineupConsent') then
   -- Same lock order as Match Day and family replies. Recheck the appointment
   -- and live links inside the lock before acting on any preview.
   if op='saveLineup' then
     select id into program from private.native_school_offices where id=target and official=p_owner;
   else
     select office,athlete into program,child from private.native_school_families where id=target and guardian=p_owner;
   end if;
   if not found then return deny; end if;
   perform 1 from private.native_school_families f where f.office=program and f.ended_at is null
     and (child is null or f.athlete=child) order by f.id for update;
   perform 1 from private.native_school_offices where id=program for update;
 end if;
 base:=public.native_school_program(p_owner,case when op in ('lineup','removeLine') then p_input else reading end);
 if base->>'code' is distinct from 'ok' then return base; end if;
 if (base#>>'{matches,detail,started}')::boolean or (base#>>'{matches,detail,closed}')::boolean then
   if op in ('saveLineup','lineupConsent') then return deny; end if;
   return base;
 end if;
 staff:=base->>'role'='staff';
 if not staff then
   if op='saveLineup' then return deny; end if;
   select office,athlete into program,child from private.native_school_families where id=target and p_owner in(guardian,athlete);
   if not found then return deny; end if;
   select r.revision into reply from private.native_school_answers r where r.post=fixture and r.athlete=child and r.answer='going';
   if op='lineupConsent' then
     if base->>'role'<>'guardian' or jsonb_typeof(p_input->'enabled') is distinct from 'boolean' then return deny; end if;
     if reply is null or reply is distinct from (p_input->>'revision')::integer then return conflict; end if;
     if (p_input->>'enabled')::boolean then
       if base#>>'{matches,shared}' is distinct from 'true' then return deny; end if;
       insert into private.native_school_lineup_ok(link,post,revision) values(target,fixture,reply)
        on conflict(link,post) do update set revision=excluded.revision;
     else
       delete from private.native_school_lineup_ok where link=target and post=fixture;
     end if;
   end if;
   select exists(select 1 from private.native_school_lineup_ok where link=target and post=fixture and revision=reply) into approved;
   select exists(select 1 from private.native_lineup_pool(program,fixture) where athlete=child) into available;
   return base||jsonb_build_object('planning',jsonb_build_object('kind','family','revision',coalesce(reply,0),
     'consent',case when base->>'role'='guardian' then approved end,'ready',available));
 end if;
 if op='lineupConsent' or base#>>'{matches,detail,editable}' is distinct from 'true' then return deny; end if;
 if op='saveLineup' then
   if (p_input->>'revision')::integer is distinct from (base#>>'{matches,detail,revision}')::integer then return conflict; end if;
   if coalesce(p_input->>'mode','') not in ('one','best','pro') or coalesce(p_input->>'squad','') not in ('varsity','jv')
      or jsonb_typeof(p_input->'slots') is distinct from 'array' then return deny; end if;
   if jsonb_array_length(p_input->'slots') not between 1 and 10 then return deny; end if;
   -- Resolve every handle once. Only add open courts, across both squads, or none.
   with pool as materialized (select * from private.native_lineup_pool(target,fixture)),
   resolved as (
    select s.court,a.athlete player,b.athlete partner
    from jsonb_to_recordset(p_input->'slots') s(court int,player uuid,partner uuid)
    join pool a on a.handle=s.player left join pool b on b.handle=s.partner
    where s.court between 1 and 10 and (s.partner is null or b.athlete is not null)
   ), players as (select player from resolved union all select partner from resolved where partner is not null)
   select jsonb_agg(to_jsonb(r)) into picks from resolved r
   having count(*)=jsonb_array_length(p_input->'slots') and count(distinct r.court)=count(*)
    and (select count(*)=count(distinct player) from players)
    and not exists(select 1 from private.native_school_lines l where l.post=fixture and
     (l.court in(select court from resolved) or l.player in(select player from players) or l.partner in(select player from players)));
   if picks is null then return conflict; end if;
   insert into private.native_school_meets as m(post,revision) values(fixture,1)
    on conflict(post) do update set revision=m.revision+1;
   insert into private.native_school_lines(post,squad,court,mode,doubles,player,partner)
    select fixture,p_input->>'squad',s.court,p_input->>'mode',s.partner is not null,s.player,s.partner
    from jsonb_to_recordset(picks) s(court int,player uuid,partner uuid);
   base:=public.native_school_program(p_owner,reading);
   if base->>'code' is distinct from 'ok' then raise exception 'School access changed'; end if;
 end if;

 -- Use only finalized courts in this appointment. No attendance data, other
 -- replies, raw user IDs or unavailable partner handles leave the database.
 with pool as materialized (select * from private.native_lineup_pool(target,fixture)),
 finals as materialized (
   select l.*,e.starts from private.native_school_updates e
   join private.native_school_meets x on x.post=e.id and x.closed
   join private.native_school_lines l on l.post=x.post
   where e.office=target and e.topic='match' and e.cancelled is null and e.starts<=now() and l.result is not null
 ), records as (
   select p.handle,count(*) filter(where not l.doubles and l.result='won') sw,
    count(*) filter(where not l.doubles and l.result='lost') sl,count(*) filter(where l.doubles and l.result='won') dw,
    count(*) filter(where l.doubles and l.result='lost') dl,
    coalesce(left(string_agg(case when l.result='won' then 'W' else 'L' end,'' order by l.starts desc,l.id)
      filter(where l.id is not null),5),'') form
   from pool p left join finals l on p.athlete in(l.player,l.partner) group by p.handle
 ), pairs as (
   select least(p.handle,q.handle) a,greatest(p.handle,q.handle) b,
    count(*) filter(where l.result='won') won,count(*) filter(where l.result='lost') lost
   from finals l join pool p on p.athlete=l.player join pool q on q.athlete=l.partner
   where l.doubles group by 1,2
 )
 select jsonb_build_object('kind','staff','players',coalesce((select jsonb_agg(to_jsonb(r) order by r.handle) from records r),'[]'),
  'pairs',coalesce((select jsonb_agg(to_jsonb(t) order by t.a,t.b) from pairs t),'[]')) into plan;
 return base||jsonb_build_object('planning',plan);
end;
$$;
revoke all on function public.native_school_lineup(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_school_lineup(uuid,jsonb) to service_role;
commit;
