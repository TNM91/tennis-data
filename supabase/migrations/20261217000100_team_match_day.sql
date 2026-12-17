begin;
set local lock_timeout='5s';

-- One row per court. No player identifiers or display names in the score ledger.
create table private.team_live_courts(
 room_id uuid references public.native_team_next_fixtures on delete cascade,
 court int check(court between 1 and 30), stamp uuid not null,
 phase text not null check(phase in ('ready','warming','playing','finished')),
 score text, won boolean, primary key(room_id,court),
 check ((phase='finished')=(score is not null) and (score is null)=(won is null))
);
create table private.team_cover(
 room_id uuid references public.native_team_next_fixtures on delete cascade,
 player uuid references public.profiles on delete cascade,
 reserve uuid references public.profiles on delete cascade,
 sender uuid references public.profiles on delete cascade,
 stamp uuid not null, alerts uuid[] not null default '{}',
 primary key(room_id,player), unique(room_id,reserve),
 foreign key(room_id,player) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade,
 foreign key(room_id,reserve) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
alter table private.team_live_courts enable row level security;
alter table private.team_cover enable row level security;
revoke all on private.team_live_courts,private.team_cover from public,anon,authenticated,service_role;

create function private.clear_team_match_day() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.revision is distinct from old.revision or new.fixture is null or
   new.published_lineup->>'version' is distinct from old.published_lineup->>'version' then
   delete from private.team_live_courts where room_id=new.room_id;
   delete from private.team_cover where room_id=new.room_id;
 end if;
 return new;
end $$;
revoke all on function private.clear_team_match_day() from public,anon,authenticated,service_role;
create trigger clear_team_match_day after update of revision,fixture,published_lineup on public.native_team_next_fixtures
 for each row execute function private.clear_team_match_day();

create function private.team_day_reserves(actor uuid,r uuid,t text,l text,f text,rev uuid,plan jsonb)
returns table(id uuid,name text) language sql stable set search_path='' as $$
 select m.id,m.name from private.native_team_reminder_members(actor,r,t,l,f) m
 join public.native_team_fixture_replies a on a.profile_id=m.id and a.room_id=r and a.fixture_revision=rev
 where a.choice='in' and not (plan->'names' ? m.id::text)
$$;
revoke all on function private.team_day_reserves(uuid,uuid,text,text,text,uuid,jsonb) from public,anon,authenticated,service_role;

create function public.native_team_match_day(p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,
 p_captain boolean,p_revision uuid,p_version uuid,p_change jsonb,p_href text)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 act text:=p_change->>'kind'; token uuid:=(p_change->>'expected')::uuid;
 pos integer:=(p_change->>'court')::integer; who uuid:=(p_change->>'player')::uuid;
 sub uuid:=(p_change->>'reserve')::uuid; phase_name text:=p_change->>'phase';
 step_id uuid:=gen_random_uuid(); base jsonb; plan jsonb; seat integer; label text; candidate text;
 c private.team_live_courts%rowtype; req private.team_cover%rowtype; slot public.native_team_next_fixtures%rowtype;
 cap boolean; scores jsonb; players jsonb; wins int; total int; code int; saved jsonb; audience uuid[];
 conflict constant jsonb:='{"status":409}'; denied constant jsonb:='{"status":403}';
begin
 if act is null or act not in ('read','withdraw','return','offer','cancel','accept','decline','stage','post') or
   p_revision is null or p_version is null then return '{"status":400}'; end if;
 if act<>'read' then perform 1 from public.internal_conversations where id=p_room for update; end if;
 base:=public.native_team_court_check_in(p_owner,p_room,p_team,p_league,p_flight,p_captain,p_revision,p_version);
 if base->>'status'='409' and act in ('read','post') and exists(
  select 1 from public.native_team_fixture_history h where h.room_id=p_room and h.fixture_id=p_revision
   and h.result_revision is not null and h.lineup->>'version'=p_version::text
 ) then return jsonb_build_object('status',200,'posted',true); end if;
 if base->>'status'<>'200' then return base; end if;
 cap:=base->'snapshot'->'arrivals' ? 'team';
 if act in ('stage','offer','cancel','post') and not cap then return denied; end if;
 select * into slot from public.native_team_next_fixtures where room_id=p_room;
 plan:=slot.published_lineup;
 if plan->>'version' is distinct from p_version::text or slot.revision<>p_revision then return conflict; end if;
 total:=jsonb_array_length(plan->'courts');
 if act not in ('post','read') then
   if pos is null or pos<1 or pos>total then return conflict; end if;
   select * into c from private.team_live_courts where room_id=p_room and court=pos;
   if act='stage' then
     if phase_name in ('playing','finished') and (slot.fixture->>'date')::date > (now() at time zone (slot.fixture->>'timeZone'))::date then return conflict; end if;
     if c.stamp is distinct from token or phase_name is null or phase_name not in ('ready','warming','playing','finished')
       or (p_change->>'score' is distinct from 'L-DEFAULT' and exists(select 1 from private.team_cover x where x.room_id=p_room and plan->'courts'->(pos-1)->'players' ? x.player::text))
       then return conflict; end if;
     if p_change->>'score'='L-DEFAULT' then
       delete from private.team_cover x where x.room_id=p_room and plan->'courts'->(pos-1)->'players' ? x.player::text;
     end if;
     insert into private.team_live_courts values(p_room,pos,step_id,phase_name,p_change->>'score',(p_change->>'won')::boolean)
      on conflict(room_id,court) do update set stamp=excluded.stamp,phase=excluded.phase,score=excluded.score,won=excluded.won;
   else
     if c.phase in ('playing','finished') or who is null then return conflict; end if;
     select n-1 into seat from jsonb_array_elements_text(plan->'courts'->(pos-1)->'players') with ordinality a(pid,n)
      where pid=who::text;
     if seat is null then return conflict; end if;
     select * into req from private.team_cover where room_id=p_room and player=who;
     if req.stamp is distinct from token then return conflict; end if;
     label:='Court '||pos;
     if act='withdraw' then
       if who<>p_owner or req.player is not null then return denied; end if;
       insert into private.team_cover(room_id,player,stamp) values(p_room,who,step_id);
       insert into public.native_team_fixture_replies(room_id,profile_id,fixture_revision,operation_id,choice)
        values(p_room,who,p_revision,step_id,'out') on conflict(room_id,profile_id) do update
        set fixture_revision=p_revision,operation_id=step_id,choice='out';
       delete from private.native_team_court_check_ins where room_id=p_room and profile_id=who;
     elsif act='return' then
       if who<>p_owner or req.player is null then return denied; end if;
       delete from private.team_cover where room_id=p_room and player=who;
       update public.native_team_fixture_replies set operation_id=step_id,choice='in'
        where room_id=p_room and profile_id=who and fixture_revision=p_revision;
     elsif act='offer' then
       if slot.lineup->>'version' is distinct from p_version::text then return conflict; end if;
       if req.player is null or req.reserve is not null or sub is null or
          exists(select 1 from private.team_cover where room_id=p_room and reserve=sub) or
          not exists(select 1 from private.team_day_reserves(p_owner,p_room,p_team,p_league,p_flight,p_revision,plan) where id=sub)
          then return conflict; end if;
       update private.team_cover set reserve=sub,sender=p_owner,stamp=step_id where room_id=p_room and player=who;
     elsif act in ('decline','cancel') then
       if req.reserve is null or (act='decline' and req.reserve<>p_owner) then return denied; end if;
       update private.team_cover set reserve=null,sender=null,stamp=step_id,alerts='{}' where room_id=p_room and player=who;
     elsif act='accept' then
       if req.reserve is distinct from p_owner then return denied; end if;
       if slot.lineup->>'version' is distinct from p_version::text then return conflict; end if;
       if not exists(select 1 from public.team_profile_links l where l.profile_user_id=req.sender and l.team_name=p_team
         and l.league_name=p_league and l.flight=p_flight and l.status='accepted' and l.archived_at is null
         and l.source_type in ('manual_invite','tiq_entry') and (case when cardinality(l.team_roles)>0 then l.team_roles
         else array[l.team_role] end) && array['captain','co_captain']::text[]
         and exists(select 1 from public.internal_conversation_participants where conversation_id=p_room and profile_id=req.sender)
         and not exists(select 1 from public.team_room_member_removals where conversation_id=p_room and profile_id=req.sender))
         then return conflict; end if;
       select left(name,50) into candidate from private.team_day_reserves(req.sender,p_room,p_team,p_league,p_flight,p_revision,plan)
        where id=p_owner;
       if candidate is null then return conflict; end if;
       plan:=jsonb_set(plan,array['courts',(pos-1)::text,'players',seat::text],to_jsonb(p_owner::text))
        ||jsonb_build_object('version',step_id,'names',((plan->'names')-who::text)||jsonb_build_object(p_owner,candidate));
       -- The publication triggers invalidate old links. Carry only unaffected rows across the change.
       select jsonb_build_object('courts',(select jsonb_agg(x) from private.team_live_courts x where room_id=p_room and court<>pos),
        'arrivals',(select jsonb_agg(x) from private.native_team_court_check_ins x where room_id=p_room and profile_id<>who),
        'open',(select jsonb_agg(x) from private.team_cover x where room_id=p_room and player<>who)) into saved;
       update public.native_team_next_fixtures set lineup=plan||'{"publication_intent":true}'::jsonb,published_lineup=plan where room_id=p_room;
       insert into private.team_live_courts select * from jsonb_populate_recordset(null::private.team_live_courts,nullif(saved->'courts','null'));
       insert into private.native_team_court_check_ins
        select room_id,profile_id,fixture_revision,step_id,operation_id,choice,'{}'::uuid[]
        from jsonb_populate_recordset(null::private.native_team_court_check_ins,nullif(saved->'arrivals','null'));
       insert into private.team_cover(room_id,player,reserve,sender,stamp,alerts)
        select room_id,player,reserve,sender,stamp,alerts from jsonb_populate_recordset(null::private.team_cover,nullif(saved->'open','null'));
       update public.internal_notifications n set href=replace(n.href,'&lineupVersion='||p_version::text,'&lineupVersion='||step_id::text)
        where n.conversation_id=p_room and exists(select 1 from private.team_cover r where r.room_id=p_room and n.id=any(r.alerts));
       update public.native_team_lineup_replies set lineup_version=step_id where room_id=p_room and profile_id<>who;
       delete from public.native_team_lineup_replies where room_id=p_room and profile_id=who;
       insert into public.native_team_lineup_replies(room_id,profile_id,fixture_revision,lineup_version,operation_id,choice)
        values(p_room,p_owner,p_revision,step_id,gen_random_uuid(),'confirmed');
       return jsonb_build_object('status',200,'accepted',true);
     end if;
     if act in ('offer','withdraw','decline') then
       with sent as (
        insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id)
        select m.id,p_owner,'schedule',case when act='offer' then 'Can you cover '||label||'?' else label||' needs a substitute' end,
          case when act='offer' then 'Review the match and accept or decline privately.'
           when act='decline' then 'The substitute declined. Choose another teammate.'
           else 'A player can no longer play. Review available teammates.' end,p_href,p_room
        from private.native_team_reminder_members(p_owner,p_room,p_team,p_league,p_flight) m
        where case when act='offer' then m.id=sub else exists(
          select 1 from public.team_profile_links l where l.profile_user_id=m.id and l.team_name=p_team
           and l.league_name=p_league and l.flight=p_flight and l.status='accepted' and l.archived_at is null
           and l.source_type in ('manual_invite','tiq_entry') and (case when cardinality(l.team_roles)>0 then l.team_roles
           else array[l.team_role] end) && array['captain','co_captain']::text[]) end
        returning id
       ) select coalesce(array_agg(id),'{}') into audience from sent;
       update private.team_cover set alerts=audience where room_id=p_room and player=who;
     end if;
   end if;
 elsif act='post' then
   if slot.lineup->>'version' is distinct from p_version::text
    or (slot.fixture->>'date')::date > (now() at time zone (slot.fixture->>'timeZone'))::date
    or coalesce(nullif(slot.fixture->>'time',''),'00:00')::time > (now() at time zone (slot.fixture->>'timeZone'))::time
    or exists(select from private.team_cover where room_id=p_room) then return conflict; end if;
   select jsonb_agg(score order by court),count(*) filter(where won),
    jsonb_agg(case when score in ('W-DEFAULT','L-DEFAULT') then '[]'::jsonb else plan->'courts'->(court-1)->'players' end order by court)
    into scores,wins,players from private.team_live_courts where room_id=p_room and phase='finished';
   if total<1 or jsonb_array_length(scores) is distinct from total or scores is distinct from p_change->'scores' then return conflict; end if;
   code:=public.save_native_team_result_with_players(p_owner,p_room,p_team,p_league,p_flight,p_revision,null,step_id,wins,total-wins,true,scores,players);
   return jsonb_build_object('status',code,'posted',code=200);
 end if;

 return jsonb_build_object('status',200,'day',jsonb_build_object(
  'captain',cap,'draft',cap and slot.lineup->>'version' is distinct from p_version::text,
  'progress',coalesce((select jsonb_agg(jsonb_build_object('court',court,'stamp',stamp,'phase',phase,'score',score,'won',won)
    order by court) from private.team_live_courts where room_id=p_room),'[]'),
  'requests',coalesce((select jsonb_agg(jsonb_build_object('player',r.player,'stamp',r.stamp,'offered',r.reserve=p_owner,
    'pending',r.reserve is not null,'name',case when cap then coalesce(nullif(left(btrim(pr.message_display_name),50),''),'Teammate') end))
    from private.team_cover r left join public.profiles pr on pr.id=r.reserve
    where r.room_id=p_room and (cap or r.player=p_owner or r.reserve=p_owner)),'[]'),
  'reserves',case when cap and exists(select from private.team_cover where room_id=p_room and reserve is null) then
    coalesce((select jsonb_agg(m order by m.name,m.id) from private.team_day_reserves(p_owner,p_room,p_team,p_league,p_flight,p_revision,plan) m
      where not exists(select from private.team_cover where room_id=p_room and reserve=m.id)),'[]') else '[]'::jsonb end
 ));
end $$;
revoke all on function public.native_team_match_day(uuid,uuid,text,text,text,boolean,uuid,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.native_team_match_day(uuid,uuid,text,text,text,boolean,uuid,uuid,jsonb,text) to service_role;

create function private.team_cover_updates() returns table (
 id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,conversation_id uuid,
 schedule_event_id uuid,read_at timestamptz,created_at timestamptz
) language sql stable security definer set search_path='' as $$
 select n.id,n.recipient_profile_id,n.notification_type,n.title,n.body,n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from public.internal_notifications n
 join private.team_cover c on c.room_id=n.conversation_id and n.id=any(c.alerts)
 join public.native_team_next_fixtures f on f.room_id=c.room_id
 join public.internal_conversations r on r.id=c.room_id and r.status='open' and r.related_entity_type='team_room'
 where n.recipient_profile_id=(select auth.uid()) and n.notification_type='schedule'
  and (f.fixture->>'date')::date >= (now() at time zone (f.fixture->>'timeZone'))::date
  and exists(select from public.team_profile_links l where l.profile_user_id=n.recipient_profile_id and l.status='accepted'
   and l.archived_at is null and l.source_type in ('manual_invite','tiq_entry')
   and r.related_entity_id=concat_ws('__',btrim(regexp_replace(lower(l.team_name),'[^a-z0-9]+',' ','g')),
    btrim(regexp_replace(lower(l.league_name),'[^a-z0-9]+',' ','g')),btrim(regexp_replace(lower(l.flight),'[^a-z0-9]+',' ','g')))
   and (c.reserve=n.recipient_profile_id or (c.reserve is null and (case when cardinality(l.team_roles)>0 then l.team_roles
      else array[l.team_role] end) && array['captain','co_captain']::text[]))
   and exists(select from private.native_team_reminder_members(n.actor_user_id,c.room_id,l.team_name,l.league_name,l.flight) m
      where m.id=n.recipient_profile_id))
$$;
revoke all on function private.team_cover_updates() from public,anon,authenticated;
grant execute on function private.team_cover_updates() to authenticated;
do $$
declare definition text:=rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass),';'||chr(10)||' ');
begin
 execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
  ||definition||' union all select * from private.team_cover_updates()';
 if not public.account_erasure_catalog_ready() then raise exception 'Check account erasure catalog'; end if;
end $$;
notify pgrst,'reload schema';
commit;
