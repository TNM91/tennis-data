begin;

-- Match Day has its own school authorization and guardian decision.
alter table private.native_school_offices add column can_run_matches boolean not null default false;
alter table private.native_school_families add column share_matches boolean not null default false;

create table private.native_school_meets (
 post uuid primary key references private.native_school_updates on delete cascade,
 revision integer not null default 0,
 closed boolean not null default false
);
create table private.native_school_lines (
 id uuid primary key default gen_random_uuid(),
 post uuid not null references private.native_school_meets on delete cascade,
 squad text not null check(squad in ('varsity','jv')),
 court smallint not null check(court between 1 and 10),
 mode text not null check(mode in ('one','pro','best')),
 doubles boolean not null,
 player uuid references auth.users on delete set null,
 partner uuid references auth.users on delete set null,
 games text not null default '' check(games ~ '^[01]{0,39}$'),
 result text check(result in ('won','lost')),
 check(player is distinct from partner or player is null),
 check(doubles or partner is null)
);
create unique index native_school_open_court on private.native_school_lines(post,court) where result is null;
create index native_school_scores on private.native_school_lines(post,squad);
revoke all on private.native_school_meets,private.native_school_lines from public,anon,authenticated,service_role;

create function private.native_match_members(p_office uuid)
returns table(athlete uuid,handle uuid) language sql stable security definer set search_path='' as $$
 select f.athlete,(array_agg(f.id order by f.requested_at,f.id))[1]
 from private.native_active_families(p_office) f
 group by f.athlete having bool_and(f.share_matches)
$$;
revoke all on function private.native_match_members(uuid) from public,anon,authenticated,service_role;

-- Each digit represents one game (the deciding tiebreak counts as one game).
-- Replay the history on undo as well. A device cannot submit a winner.
create function private.native_school_winner(mode text,games text)
returns text language plpgsql immutable strict set search_path='' as $$
declare
 target integer:=case when mode='pro' then 8 else 6 end;
 need integer:=case when mode='best' then 2 else 1 end;
 points integer[]:=array[0,0];
 sets integer[]:=array[0,0];
 side integer;
begin
 for i in 1..length(games) loop
   side:=substr(games,i,1)::integer+1;
   points[side]:=points[side]+1;
   if points[side]>target or (points[side]=target and points[3-side]<=target-2) then
     sets[side]:=sets[side]+1;
     if sets[side]=need then
       if i<>length(games) then raise exception 'Court already final'; end if;
       return case when side=1 then 'won' else 'lost' end;
     end if;
     points:=array[0,0];
   end if;
 end loop;
 return null;
end;
$$;
revoke all on function private.native_school_winner(text,text) from public,anon,authenticated,service_role;

create function public.native_school_program(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'intent';
 target uuid:=(p_input->>'scope')::uuid;
 mutation boolean:=op in ('lineup','game','removeLine','finish','reopen');
 match_op boolean:=mutation or op in ('match','matchConsent');
 deny constant jsonb:='{"code":"unavailable"}';
 conflict constant jsonb:='{"code":"conflict"}';
 base jsonb;
 program private.native_school_offices;
 family private.native_school_families;
 fixture private.native_school_updates;
 meet private.native_school_meets;
 line private.native_school_lines;
 staff boolean;
 guardian boolean;
 shared boolean:=false;
 player_id uuid;
 partner_id uuid;
 own_code text;
 area integer;
 history text;
 outcome text;
 editable boolean;
 recent jsonb:='[]';
 detail jsonb;
 roster jsonb:='[]';
 courts jsonb;
 totals jsonb;
 season jsonb:='[]';
 personal jsonb;
begin
 base:=public.native_school_workspace(p_owner,case when match_op then
   jsonb_build_object('intent','overview','scope',target) else p_input end);
 if base->>'code' is distinct from 'ok' then return base; end if;
 staff:=base->>'role'='staff';
 guardian:=base->>'role'='guardian';
 if not staff then
   select * into family from private.native_school_families f where f.id=target and p_owner in(f.guardian,f.athlete);
   if not found then return deny; end if;
 end if;
 if mutation or op='matchConsent' then
   perform 1 from private.native_school_families f where f.office=coalesce(family.office,target)
    and f.ended_at is null and (staff or f.athlete=family.athlete) order by f.id for update;
   perform 1 from private.native_school_offices where id=coalesce(family.office,target) for update;
 end if;
 select * into program from private.native_school_offices o
  where o.id=coalesce(family.office,target) and not o.suspended and o.valid_until>now()
   and (not staff or o.official=p_owner) and private.native_age_matches(o.official,'adult');
 if not found then return deny; end if;
 if not staff then
   select * into family from private.native_active_families(program.id) f where f.id=target and p_owner in(f.guardian,f.athlete);
   if not found then return deny; end if;
 end if;
 if op='matchConsent' then
   if not guardian or jsonb_typeof(p_input->'enabled') is distinct from 'boolean' or
     (not program.can_run_matches and (p_input->>'enabled')::boolean) then return deny; end if;
   update private.native_school_families set share_matches=(p_input->>'enabled')::boolean
    where id=target returning * into family;
 elsif match_op and not program.can_run_matches then return deny;
 end if;
 if program.can_run_matches and not staff then
   select upper(left(m.handle::text,8)) into own_code from private.native_match_members(program.id) m
    where m.athlete=family.athlete;
   shared:=found;
 end if;
 if mutation or op='match' then
   select * into fixture from private.native_school_updates e where e.id=(p_input->>'post')::uuid
     and e.office=program.id and e.topic='match' and e.cancelled is null;
   if not found then return deny; end if;
   editable:=fixture.starts>=now()-interval '14 days';
   select * into meet from private.native_school_meets m where m.post=fixture.id;
   if not found then
     meet.post:=fixture.id; meet.revision:=0; meet.closed:=false;
   end if;
   if mutation then
     if not staff or not editable then return deny; end if;
     if (p_input->>'revision')::integer is distinct from meet.revision then return conflict; end if;
     if meet.closed<>(op='reopen') then return deny; end if;
     if op in ('game','removeLine') or (op='lineup' and p_input->>'line' is not null) then
       select * into line from private.native_school_lines l where l.post=fixture.id and l.id=(p_input->>'line')::uuid;
       if not found then return deny; end if;
     end if;
     if op='lineup' then
       area:=(p_input->>'court')::integer;
       if area is null or area not between 1 and 10 or coalesce(line.games,'')<>''
         or coalesce(p_input->>'squad','') not in ('varsity','jv') or coalesce(p_input->>'mode','') not in ('one','pro','best')
         then return deny; end if;
       select m.athlete into player_id from private.native_match_members(program.id) m where m.handle=(p_input->>'player')::uuid;
       if not found then return deny; end if;
       if p_input->>'partner' is not null then
         select m.athlete into partner_id from private.native_match_members(program.id) m where m.handle=(p_input->>'partner')::uuid;
         if not found or partner_id=player_id then return deny; end if;
       end if;
       if exists(select 1 from private.native_school_lines l where l.post=fixture.id and l.id is distinct from line.id
        and l.result is null and (l.court=area or player_id in(l.player,l.partner) or partner_id in(l.player,l.partner)))
        or (line.id is null and (select count(*) from private.native_school_lines where post=fixture.id)>=40)
        then return conflict; end if;
       insert into private.native_school_meets(post) values(fixture.id) on conflict do nothing;
       insert into private.native_school_lines(id,post,squad,court,mode,doubles,player,partner)
        values(coalesce(line.id,gen_random_uuid()),fixture.id,p_input->>'squad',area,p_input->>'mode',partner_id is not null,player_id,partner_id)
        on conflict(id) do update set squad=excluded.squad,court=excluded.court,mode=excluded.mode,
          doubles=excluded.doubles,player=excluded.player,partner=excluded.partner;
     elsif op='game' then
       if fixture.starts>now() or not exists(select 1 from private.native_match_members(program.id) where athlete=line.player)
        or (line.doubles and not exists(select 1 from private.native_match_members(program.id) where athlete=line.partner))
         then return deny; end if;
       if p_input->>'side'='undo' and length(line.games)>0 then
         if line.result is not null and exists(select 1 from private.native_school_lines l where l.post=fixture.id and l.result is null
           and (l.court=line.court or l.player in (line.player,line.partner) or l.partner in (line.player,line.partner))) then return conflict; end if;
         history:=left(line.games,-1);
       elsif p_input->>'side' in ('home','away') and line.result is null then
         history:=line.games||case when p_input->>'side'='home' then '0' else '1' end;
       else return deny; end if;
       outcome:=private.native_school_winner(line.mode,history);
       update private.native_school_lines set games=history,result=outcome where id=line.id;
     elsif op='removeLine' then
       if line.result is not null then return deny; end if;
       delete from private.native_school_lines where id=line.id;
     elsif op='finish' then
       if fixture.starts>now() or not exists(select 1 from private.native_school_lines where post=fixture.id)
        or exists(select 1 from private.native_school_lines where post=fixture.id and result is null) then return deny; end if;
     end if;
     update private.native_school_meets set revision=revision+1,closed=(op='finish') where post=fixture.id returning * into meet;
   end if;

   if staff and editable then
     select coalesce(jsonb_agg(jsonb_build_object('handle',m.handle,'hint',left(a.email,2)||'•••') order by m.handle),'[]')
      into roster from private.native_match_members(program.id) m join auth.users a on a.id=m.athlete;
   end if;
   -- Strip both handles from family results, including a doubles partner's.
   with eligible as materialized (select * from private.native_match_members(program.id))
   select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'squad',l.squad,'court',l.court,'doubles',l.doubles,
     'mode',l.mode,'games',l.games,'player',case when staff and editable then p.handle end,
     'partner',case when staff and editable then q.handle end) order by l.result is not null,l.court,l.id),'[]')
    into courts from private.native_school_lines l left join eligible p on p.athlete=l.player
     left join eligible q on q.athlete=l.partner
    where l.post=fixture.id and (staff or (shared and family.athlete in(l.player,l.partner)));
   select coalesce(jsonb_agg(jsonb_build_object('squad',squad,'won',won,'lost',lost,'open',pending) order by squad desc),'[]')
    into totals from (select squad,count(*) filter(where result='won') won,count(*) filter(where result='lost') lost,
      count(*) filter(where result is null) pending from private.native_school_lines where post=fixture.id group by squad) t;
   detail:=jsonb_build_object('post',fixture.id,'starts',fixture.starts,'started',fixture.starts<=now(),'closed',meet.closed,
    'editable',staff and editable,'revision',meet.revision,'totals',totals,'members',roster,'lines',courts);
 end if;
 if program.can_run_matches then
   select coalesce(jsonb_agg(jsonb_build_object('post',id,'starts',starts,'closed',closed) order by starts desc,id),'[]')
    into recent from (select e.id,e.starts,coalesce(m.closed,false) closed from private.native_school_updates e
     left join private.native_school_meets m on m.post=e.id where e.office=program.id and e.topic='match'
     and e.cancelled is null and e.starts<=now() order by e.starts desc,e.id limit 40) r;
   -- Count exactly one result per finalized match and squad. Reopening removes it.
   with results as materialized (
     select l.* from private.native_school_lines l join private.native_school_meets m on m.post=l.post
     join private.native_school_updates e on e.id=m.post
     where m.closed and e.office=program.id and e.cancelled is null
   ), by_squad as (
     select post,squad,sum(case result when 'won' then 1 else -1 end) margin from results group by post,squad
   ), records as (
     select squad,count(*) filter(where margin>0) won,count(*) filter(where margin<0) lost,
      count(*) filter(where margin=0) tied from by_squad group by squad
   )
   select (select coalesce(jsonb_agg(to_jsonb(r) order by squad desc),'[]') from records r),
    case when shared then (select jsonb_build_object('won',count(*) filter(where result='won'),
      'lost',count(*) filter(where result='lost')) from results where family.athlete in(player,partner)) end
    into season,personal;
 end if;
 return base||jsonb_build_object('matches',jsonb_build_object('enabled',program.can_run_matches,'shared',shared,
   'consent',case when guardian then family.share_matches end,'code',own_code,
   'season',season,'personal',personal,'recent',recent,'detail',detail));
end;
$$;
revoke all on function public.native_school_program(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_school_program(uuid,jsonb) to service_role;
commit;
