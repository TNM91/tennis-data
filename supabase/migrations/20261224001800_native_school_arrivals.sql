begin;

-- Match Day check-in is independent of the score, RSVP and lineup receipt.
-- Track only current state. Never collect location, notes or a travel history.
alter table private.native_school_lines
 add column player_arrival text not null default 'pending' check(player_arrival in ('pending','here','late','out')),
 add column partner_arrival text not null default 'pending' check(partner_arrival in ('pending','here','late','out')),
 add column player_mark uuid not null default gen_random_uuid(),
 add column partner_mark uuid not null default gen_random_uuid();

-- Invalidate old screens on a move. Preserve the unchanged doubles partner.
create function private.native_reset_arrivals() returns trigger language plpgsql set search_path='' as $$
begin
 if new.player is distinct from old.player or new.games<>'' then new.player_arrival:='pending'; end if;
 if new.partner is distinct from old.partner or new.games<>'' then new.partner_arrival:='pending'; end if;
 new.player_mark:=gen_random_uuid();
 new.partner_mark:=gen_random_uuid();
 return new;
end;
$$;
revoke all on function private.native_reset_arrivals() from public,anon,authenticated,service_role;
create trigger native_reset_arrivals before update of player,partner,doubles,squad,mode,court,games on private.native_school_lines
 for each row when (old.games='' or new.games='') execute function private.native_reset_arrivals();

create function private.native_forget_arrival() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update private.native_school_lines l set
   player_arrival=case when l.player=old.athlete then 'pending' else l.player_arrival end,
   partner_arrival=case when l.partner=old.athlete then 'pending' else l.partner_arrival end,
   player_mark=case when l.player=old.athlete then gen_random_uuid() else l.player_mark end,
   partner_mark=case when l.partner=old.athlete then gen_random_uuid() else l.partner_mark end
 from private.native_school_updates e where e.id=l.post and e.office=old.office
  and old.athlete in(l.player,l.partner) and l.games='';
 return null;
end;
$$;
revoke all on function private.native_forget_arrival() from public,anon,authenticated,service_role;
create trigger native_forget_arrival after update of share_matches,ended_at on private.native_school_families
 for each row when ((old.share_matches and not new.share_matches) or (old.ended_at is null and new.ended_at is not null))
 execute function private.native_forget_arrival();

alter function public.native_school_lineup(uuid,jsonb) rename to native_school_court_core;
alter function public.native_school_court_core(uuid,jsonb) set schema private;
revoke all on function private.native_school_court_core(uuid,jsonb) from public,anon,authenticated,service_role;
create function public.native_school_lineup(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'intent';
 target uuid:=(p_input->>'scope')::uuid;
 fixture uuid:=(p_input->>'post')::uuid;
 deny constant jsonb:='{"code":"unavailable"}';
 conflict constant jsonb:='{"code":"conflict"}';
 program uuid;
 student uuid;
 base jsonb;
 staff boolean;
 stamp uuid;
 choice text:=p_input->>'status';
 items jsonb;
begin
 if p_owner is null or target is null then return deny; end if;
 if op in ('arrival','substitute') then
   select id into program from private.native_school_offices where id=target and official=p_owner;
   if not found and op='arrival' then
     select office,athlete into program,student from private.native_school_families where id=target and guardian=p_owner;
   end if;
   if program is null or fixture is null then return deny; end if;
   perform 1 from private.native_school_families f where f.office=program and f.ended_at is null
    and (student is null or f.athlete=student) order by f.id for update;
   perform 1 from private.native_school_offices where id=program for update;
   stamp:=(p_input->>'mark')::uuid;
   -- Never replace a player using an out-of-date check-in.
   if op='substitute' and exists(
    select 1 from private.native_school_lines l join private.native_school_updates e on l.post=e.id
    where e.office=program and e.id=fixture and l.id=(p_input->>'line')::uuid
     and (stamp is not null or e.starts<=clock_timestamp()+interval '2 hours')
     and stamp is distinct from case when p_input->>'seat'='partner' then l.partner_mark else l.player_mark end
     and exists(select 1 from private.native_match_members(program) m where m.athlete=
       case when p_input->>'seat'='partner' then l.partner else l.player end)
   ) then return conflict; end if;
 end if;
 base:=private.native_school_court_core(p_owner,case when op='arrival' then
    jsonb_build_object('intent','match','scope',target,'post',fixture) else p_input end);
 if base->>'code' is distinct from 'ok' then return base; end if;
 if base#>>'{matches,detail,post}' is null then
   if op='arrival' then return deny; end if;
   return base;
 end if;
 staff:=base->>'role'='staff';
 if staff then
   program:=target;
 elsif base#>>'{matches,shared}'='true' then
   select f.office,f.athlete into program,student from private.native_school_families f
    where f.id=target and p_owner in(f.guardian,f.athlete);
 else
   if op='arrival' then return deny; end if;
   return base;
 end if;
 if not exists(select 1 from private.native_school_updates e join private.native_school_meets x on x.post=e.id
     where e.office=program and e.id=fixture and not x.closed and e.cancelled is null and e.topic='match'
     and e.starts between clock_timestamp()-interval '6 hours' and clock_timestamp()+interval '2 hours') then
   if op='arrival' then return conflict; end if;
   return base;
 end if;
 if op='arrival' then
   if stamp is null or choice is null or choice not in ('pending','here','late','out') or
     (staff and base#>>'{matches,detail,editable}' is distinct from 'true') or
     (not staff and (base->>'role'<>'guardian' or student is null)) then return deny; end if;
   -- The stamp addresses exactly one current player on an unscored court.
   update private.native_school_lines l set
     player_arrival=case when stamp=l.player_mark then choice else l.player_arrival end,
     partner_arrival=case when stamp=l.partner_mark then choice else l.partner_arrival end,
     player_mark=case when stamp=l.player_mark then gen_random_uuid() else l.player_mark end,
     partner_mark=case when stamp=l.partner_mark then gen_random_uuid() else l.partner_mark end
   where l.post=fixture and l.id=(p_input->>'line')::uuid and l.games='' and exists(
    select 1 from private.native_match_members(program) m where (staff or m.athlete=student)
      and ((m.athlete=l.player and stamp=l.player_mark) or (m.athlete=l.partner and stamp=l.partner_mark)));
   if not found then return conflict; end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('line',l.id,'status',v.state,
    'seat',case when staff then v.seat else 'self' end,
    'mark',case when base->>'role'<>'athlete' then v.mark end) order by l.court,v.seat desc),'[]')
 into items from private.native_school_lines l
 cross join lateral (values ('player',l.player,l.player_arrival,l.player_mark),
    ('partner',l.partner,l.partner_arrival,l.partner_mark)) v(seat,athlete,state,mark)
 join private.native_match_members(program) m on m.athlete=v.athlete
 where l.post=fixture and l.games='' and (staff or m.athlete=student);
 return base||jsonb_build_object('arrivals',items);
end;
$$;
revoke all on function public.native_school_lineup(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_school_lineup(uuid,jsonb) to service_role;
commit;
