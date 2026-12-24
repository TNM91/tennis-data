begin;

-- The report is a private, on-demand read for the current school official.
-- The same authorization snapshot drives the roster and both seven-day windows.
create function public.native_school_week(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 program uuid:=(p_input->>'scope')::uuid;
 deny constant jsonb:='{"code":"unavailable"}';
 base jsonb;
 games boolean;
 training boolean;
 cutoff timestamptz:=now()-interval '168 hours';
 report jsonb;
begin
 if p_owner is null or program is null or
    p_input is distinct from jsonb_build_object('action','school','intent','week','scope',program) or
    not exists(select 1 from private.native_school_offices o where o.id=program and o.official=p_owner
      and not o.suspended and o.valid_until>now() and (o.can_run_matches or o.can_coach))
 then return deny; end if;
 base:=public.native_school_season(p_owner,jsonb_build_object('action','school','scope',program,'intent','season'));
 if base->>'code' is distinct from 'ok' or base->>'role' is distinct from 'staff' then return deny; end if;
 games:=(base#>>'{matches,enabled}')::boolean;
 training:=(base#>>'{coaching,enabled}')::boolean;

 with events as materialized (
   select id,starts,topic from private.native_school_updates
    where office=program and cancelled is null and starts>cutoff-interval '168 hours' and starts<=now()
     and ((games and topic='match') or (training and topic='practice' and starts>cutoff))
 ), roster as materialized (
   select * from private.native_match_members(program) where games
 ), matches as materialized (
   select e.id post,e.starts,coalesce(m.closed,false) closed from events e
    left join private.native_school_meets m on m.post=e.id where e.topic='match'
 ), lines as materialized (
   select l.*,m.starts from matches m join private.native_school_lines l on l.post=m.post
    where m.closed and l.result is not null
 ), finals as (
   select post,starts,squad,count(*) filter(where not doubles and result='won') sw,
    count(*) filter(where not doubles and result='lost') sl,
    count(*) filter(where doubles and result='won') dw,count(*) filter(where doubles and result='lost') dl
   from lines where starts>cutoff group by post,starts,squad
 ), pending as (
   select m.post,m.starts,count(l.id) total,count(l.id) filter(where l.result is null) remaining
   from matches m left join private.native_school_lines l on l.post=m.post
    where not m.closed and m.starts>cutoff group by m.post,m.starts
 ), form as (
   select r.handle,count(*) filter(where l.starts>cutoff and l.result='won') won,
    count(*) filter(where l.starts>cutoff and l.result='lost') lost,
    count(*) filter(where l.starts<=cutoff and l.result='won') previous_wins,
    count(*) filter(where l.starts<=cutoff and l.result='lost') previous_losses
   from lines l join roster r on r.athlete in(l.player,l.partner)
    group by r.handle having count(*) filter(where l.starts>cutoff)>=2 and count(*) filter(where l.starts<=cutoff)>=2
 ), pairs as (
   select least(a.handle,b.handle) a,greatest(a.handle,b.handle) b,
    count(*) filter(where l.result='won') won,count(*) filter(where l.result='lost') lost
   from lines l join roster a on a.athlete=l.player join roster b on b.athlete=l.partner
    where l.doubles and l.starts>cutoff group by least(a.handle,b.handle),greatest(a.handle,b.handle)
    having count(*) filter(where l.result='won')>=2 and count(*) filter(where l.result='won')>count(*) filter(where l.result='lost')
 ), marks as materialized (
   select r.post,e.starts,p.handle,r.attendance from events e
    join private.native_school_reps r on r.post=e.id
    join private.native_practice_members(program) p on p.athlete=r.athlete
   where training and e.topic='practice' and r.attendance in ('present','away')
 ), sessions as (
   select e.id post,e.starts,count(*) filter(where m.attendance='present') here,
    count(*) filter(where m.attendance='away') away
   from events e left join marks m on m.post=e.id where e.topic='practice' group by e.id,e.starts
 ), missed as (
   select handle,count(*) misses,(array_agg(post order by starts desc,post))[1] post
    from marks where attendance='away' group by handle having count(*)>=2
 )
 select jsonb_build_object(
  'asOf',now(),
  'finals',coalesce((select jsonb_agg(f order by starts desc,post,squad desc) from finals f),'[]'),
  'pending',coalesce((select jsonb_agg(p order by starts,post) from pending p),'[]'),
  'form',coalesce((select jsonb_agg(f order by handle) from form f),'[]'),
  'pairs',coalesce((select jsonb_agg(p order by won desc,lost,a,b) from pairs p),'[]'),
  'sessions',coalesce((select jsonb_agg(s order by starts desc,post) from sessions s),'[]'),
  'missed',coalesce((select jsonb_agg(m order by misses desc,handle) from missed m),'[]')
 ) into report;
 return base||jsonb_build_object('week',report);
end;
$$;
revoke all on function public.native_school_week(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_school_week(uuid,jsonb) to service_role;
commit;
