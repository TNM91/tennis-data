begin;

-- A report is read on demand. No snapshots, new grants for staff or queued jobs.
create function public.native_school_season(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 target uuid:=(p_input->>'scope')::uuid;
 deny constant jsonb:='{"code":"unavailable"}';
 base jsonb;
 staff boolean;
 program uuid;
 child uuid;
 matches boolean;
 coaching boolean;
 report jsonb;
begin
 if p_input is distinct from jsonb_build_object('action','school','intent','season','scope',target)
   or target is null or p_owner is null then return deny; end if;
 base:=public.native_school_program(p_owner,jsonb_build_object('intent','overview','scope',target));
 if base->>'code' is distinct from 'ok' then return base; end if;
 staff:=base->>'role'='staff';
 matches:=(base#>>'{matches,enabled}')::boolean;
 coaching:=(base#>>'{coaching,enabled}')::boolean;
 if not (matches or coaching) then return deny; end if;
 if staff then
   program:=target;
 else
   select f.office,f.athlete into program,child from private.native_school_families f
    where f.id=target and p_owner in (f.athlete,f.guardian);
   if not found then return deny; end if;
 end if;

 with eligible as materialized (
   -- Match and practice sharing are independent, even for the same child.
   select coalesce(m.athlete,p.athlete) athlete,coalesce(m.handle,p.handle) handle,
     m.athlete is not null play,p.athlete is not null train
    from (select * from private.native_match_members(program) where matches) m
    full join (select * from private.native_practice_members(program) where coaching) p using(athlete)
    where staff or coalesce(m.athlete,p.athlete)=child
 ), finals as materialized (
   select l.*,e.starts from private.native_school_updates e
   join private.native_school_meets x on x.post=e.id and x.closed
   join private.native_school_lines l on l.post=x.post
   where matches and e.office=program and e.topic='match' and e.cancelled is null
    and e.starts<=now() and l.result is not null
 ), fixtures as (
   select squad,post,starts,count(*) filter(where result='won') won,count(*) filter(where result='lost') lost,
    row_number() over(partition by squad order by starts desc,post) seq
   from finals group by squad,post,starts
 ), team as (
   select squad,count(*) filter(where not doubles and result='won') sw,
    count(*) filter(where not doubles and result='lost') sl,
    count(*) filter(where doubles and result='won') dw,count(*) filter(where doubles and result='lost') dl
   from finals group by squad
 ), played as materialized (
   select e.athlete,l.id,l.starts,l.result,l.doubles,
    case when l.doubles then (case when e.athlete=l.player then l.partner else l.player end) end partner
   from finals l join eligible e on e.play and e.athlete in(l.player,l.partner)
 ), performance as (
   select athlete,count(*) filter(where not doubles and result='won') sw,
    count(*) filter(where not doubles and result='lost') sl,
    count(*) filter(where doubles and result='won') dw,count(*) filter(where doubles and result='lost') dl,
    left(string_agg(case when result='won' then 'W' else 'L' end,'' order by starts desc,id),10) form
   from played group by athlete
 ), pairs as (
   select l.athlete,e.handle,count(*) filter(where l.result='won') won,count(*) filter(where l.result='lost') lost,
    row_number() over(partition by l.athlete order by count(*) desc,max(l.starts) desc,e.handle) seq
   from played l join eligible e on e.athlete=l.partner and e.play
   where staff and l.doubles group by l.athlete,e.handle
 ), roll as (
   select r.athlete,count(*) filter(where r.attendance='present') here,
    count(*) filter(where r.attendance='away') away,count(*) filter(where r.medal<>'none') awards,
    (array_agg(r.drill order by e.starts desc,e.id) filter(where r.drill<>'none'))[1] drill,
    (array_agg(r.post order by e.starts desc,e.id) filter(where r.drill<>'none'))[1] practice,
    (array_agg(r.medal order by e.starts desc,e.id) filter(where r.medal<>'none'))[1] medal
   from private.native_school_reps r join private.native_school_updates e on r.post=e.id
    join eligible a on a.athlete=r.athlete and a.train
   where e.office=program and e.topic='practice' and e.cancelled is null
    and e.starts between now()-interval '14 days' and now()
   group by r.athlete
 )
 select jsonb_build_object(
  'teams',coalesce((select jsonb_agg(to_jsonb(t)||jsonb_build_object('recent',(
    select jsonb_agg(jsonb_build_object('post',f.post,'starts',f.starts,'won',f.won,'lost',f.lost) order by f.seq)
    from fixtures f where f.squad=t.squad and f.seq<=5)) order by t.squad desc) from team t),'[]'),
  'players',coalesce((select jsonb_agg(jsonb_build_object(
   'handle',case when staff then e.handle end,'hint',case when staff then left(coalesce(a.email,''),2)||'•••' end,
   'results',case when e.play then jsonb_build_object('sw',coalesce(p.sw,0),'sl',coalesce(p.sl,0),
     'dw',coalesce(p.dw,0),'dl',coalesce(p.dl,0),'form',coalesce(p.form,''),
     'pairs',coalesce((select jsonb_agg(jsonb_build_object('partner',q.handle,'won',q.won,'lost',q.lost) order by q.seq)
       from pairs q where staff and q.athlete=e.athlete and q.seq<=3),'[]')) end,
   'training',case when e.train then jsonb_build_object('here',coalesce(r.here,0),'away',coalesce(r.away,0),
     'awards',coalesce(r.awards,0),'medal',r.medal,'practice',r.practice,'drill',r.drill) end
   ) order by e.handle) from eligible e join auth.users a on a.id=e.athlete
     left join performance p on p.athlete=e.athlete left join roll r on r.athlete=e.athlete),'[]')
 ) into report;
 return base||jsonb_build_object('report',report);
end;
$$;
revoke all on function public.native_school_season(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_school_season(uuid,jsonb) to service_role;
commit;
