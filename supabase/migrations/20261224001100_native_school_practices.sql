begin;

-- A verified school can grant coaching independently of calendar and bulletin access.
alter table private.native_school_offices add column can_coach boolean not null default false;
alter table private.native_school_families add column share_practice boolean not null default false;

create table private.native_school_plans (
 post uuid primary key references private.native_school_updates on delete cascade,
 courts integer not null check(courts between 1 and 10),
 minutes integer not null check(minutes in (60,75,90,120)),
 focus text not null check(focus in ('serve','rally','net','pressure')),
 honor text not null check(honor in ('none','teamwork','resilience','energy')),
 revision integer not null default 1
);
create table private.native_school_reps (
 post uuid references private.native_school_updates on delete cascade,
 athlete uuid references auth.users(id) on delete cascade,
 attendance text not null check(attendance in ('unmarked','present','away')),
 cue text not null check(cue in ('none','split','recover','contact','target')),
 drill text not null check(drill in ('none','wall-rally-rhythm','wall-return-recovery','reaction-volley-wall','pressure-basket')),
 medal text not null check(medal in ('none','effort','teammate','focus')),
 revision integer not null default 1,
 primary key(post,athlete),
 check(attendance='present' or (cue='none' and medal='none'))
);
revoke all on private.native_school_plans,private.native_school_reps from public,anon,authenticated,service_role;

-- Collapse multiple guardian links into one participant. A link is a handle
-- within this appointment only. A family never receives another player's row.
create function private.native_practice_members(p_office uuid)
returns table(athlete uuid,handle uuid) language sql stable security definer set search_path='' as $$
 select f.athlete,(array_agg(f.id order by f.requested_at,f.id))[1]
 from private.native_active_families(p_office) f
 group by f.athlete having bool_and(f.share_practice)
$$;
revoke all on function private.native_practice_members(uuid) from public,anon,authenticated,service_role;

create function public.native_school_workspace(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'intent';
 target uuid:=(p_input->>'scope')::uuid;
 coaching boolean:=op in ('practice','plan','record','sharing');
 writing boolean:=op in ('sharing','plan','record');
 deny constant jsonb:='{"code":"unavailable"}';
 base jsonb;
 office_row private.native_school_offices;
 link private.native_school_families;
 event private.native_school_updates;
 staff boolean;
 guardian boolean;
 shared boolean:=false;
 player uuid;
 expected integer;
 recent jsonb:='[]';
 detail jsonb;
 members jsonb:='[]';
begin
 -- Reuse the existing membership checks, role resolution and response projection.
 base:=public.native_school_dashboard(p_owner,case when coaching then
    jsonb_build_object('intent','overview','scope',target) else p_input end);
 if base->>'code' is distinct from 'ok' then return base; end if;
 staff:=base->>'role'='staff';
 guardian:=base->>'role'='guardian';
 if not staff then
   select * into link from private.native_school_families f where f.id=target and p_owner in(f.guardian,f.athlete);
   if not found then return deny; end if;
 end if;
 if writing then
   -- Match the family and office lock order used for revocation and cancellation.
   perform 1 from private.native_school_families f where f.office=coalesce(link.office,target)
     and f.ended_at is null and (staff or f.athlete=link.athlete) order by f.id for update;
   perform 1 from private.native_school_offices where id=coalesce(link.office,target) for update;
 end if;
 select * into office_row from private.native_school_offices o
  where o.id=coalesce(link.office,target) and not o.suspended and o.valid_until>now()
   and (not staff or o.official=p_owner) and private.native_age_matches(o.official,'adult');
 if not found then return deny; end if;
 if not staff then
   select * into link from private.native_active_families(office_row.id) f where f.id=target and p_owner in(f.guardian,f.athlete);
   if not found then return deny; end if;
 end if;
 if op='sharing' then
   if not guardian or jsonb_typeof(p_input->'enabled') is distinct from 'boolean' or
     (not office_row.can_coach and (p_input->>'enabled')::boolean) then return deny; end if;
   update private.native_school_families set share_practice=(p_input->>'enabled')::boolean
    where id=target returning * into link;
 elsif coaching and not office_row.can_coach then return deny;
 end if;
 if office_row.can_coach then
   if not staff then
     shared:=exists(select 1 from private.native_practice_members(office_row.id) m where m.athlete=link.athlete);
   end if;
   select coalesce(jsonb_agg(jsonb_build_object('post',e.id,'starts',e.starts) order by e.starts desc,e.id),'[]')
    into recent from (select id,starts from private.native_school_updates
     where office=office_row.id and topic='practice' and cancelled is null
       and starts between now()-interval '14 days' and now() order by starts desc,id limit 20) e;
 end if;
 if op in ('practice','plan','record') then
   select * into event from private.native_school_updates e
    where e.id=(p_input->>'post')::uuid and e.office=office_row.id and e.topic='practice'
     and e.starts>=now()-interval '14 days' and e.cancelled is null;
   if not found then return deny; end if;
   if writing then
     expected:=(p_input->>'revision')::integer;
     if not staff or expected is null or expected<0 then return deny; end if;
     if op='plan' then
       if event.starts>now() and (p_input->>'honor') is distinct from 'none' then return deny; end if;
       if expected=0 then
         insert into private.native_school_plans(post,courts,minutes,focus,honor) values
          (event.id,(p_input->>'courts')::integer,(p_input->>'minutes')::integer,p_input->>'focus',p_input->>'honor')
          on conflict do nothing;
       else
         update private.native_school_plans set courts=(p_input->>'courts')::integer,
          minutes=(p_input->>'minutes')::integer,focus=p_input->>'focus',honor=p_input->>'honor',revision=revision+1
          where post=event.id and revision=expected;
       end if;
     else
       select m.athlete into player from private.native_practice_members(office_row.id) m
        where m.handle=(p_input->>'handle')::uuid;
       if not found or event.starts>now()+interval '30 minutes' or
           (event.starts>now() and (p_input->>'medal'<>'none' or p_input->>'cue'<>'none')) then return deny; end if;
       if expected=0 then
         insert into private.native_school_reps(post,athlete,attendance,cue,drill,medal)
          values(event.id,player,p_input->>'attendance',p_input->>'cue',p_input->>'drill',p_input->>'medal')
          on conflict do nothing;
       else
         update private.native_school_reps set attendance=p_input->>'attendance',cue=p_input->>'cue',
          drill=p_input->>'drill',medal=p_input->>'medal',revision=revision+1
          where post=event.id and athlete=player and revision=expected;
       end if;
     end if;
     if not found then return '{"code":"conflict"}'; end if;
   end if;
   select coalesce(jsonb_agg(jsonb_build_object(
      'handle',case when staff then m.handle end,'code',upper(left(m.handle::text,8)),
      'hint',case when staff then left(a.email,2)||'•••' end,
      'attendance',coalesce(r.attendance,'unmarked'),'cue',coalesce(r.cue,'none'),
      'drill',coalesce(r.drill,'none'),'medal',coalesce(r.medal,'none'),'revision',coalesce(r.revision,0)
    ) order by m.handle),'[]') into members
    from private.native_practice_members(office_row.id) m join auth.users a on a.id=m.athlete
    left join private.native_school_reps r on r.athlete=m.athlete and r.post=event.id
    where staff or m.athlete=link.athlete;
   detail:=jsonb_build_object('post',event.id,'starts',event.starts,'started',event.starts<=now(),
     'checkIn',event.starts<=now()+interval '30 minutes','members',members,
     'plan',(select jsonb_build_object('courts',p.courts,'minutes',p.minutes,'focus',p.focus,
       'honor',p.honor,'revision',p.revision) from private.native_school_plans p where p.post=event.id));
 end if;
 return base||jsonb_build_object('coaching',jsonb_build_object('enabled',office_row.can_coach,
   'consent',case when guardian then link.share_practice end,'shared',shared,'recent',recent,'detail',detail));
end;
$$;
revoke all on function public.native_school_workspace(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_school_workspace(uuid,jsonb) to service_role;
commit;
