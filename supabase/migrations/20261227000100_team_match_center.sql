begin;
set local lock_timeout='5s';

-- Items belong to one published lineup. No names, addresses or scores in alerts.
create table private.team_day_items(
 room_id uuid references public.native_team_next_fixtures on delete cascade,
 court integer not null check(court between 0 and 30),
 topic text check(topic in ('report','number','notice','games')),
 stamp uuid unique not null default gen_random_uuid(),
 author uuid not null references public.profiles on delete cascade,
 payload jsonb not null,
 team text not null, league text not null, flight text not null,
 alerts uuid[] not null default '{}',
 primary key(room_id,court,topic),
 check ((court=0)=(topic='notice')),
 foreign key(room_id,author) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
create table private.team_day_seen(
 stamp uuid references private.team_day_items(stamp) on delete cascade,
 player uuid references public.profiles on delete cascade,
 primary key(stamp,player)
);
alter table private.team_day_items enable row level security;
alter table private.team_day_seen enable row level security;
revoke all on private.team_day_items,private.team_day_seen from public,anon,authenticated,service_role;

-- A legacy captain edit also invalidates the previous proposal and running score.
-- Never guess the clincher for matches with pre-upgrade scores.
alter table private.team_live_courts add column decided_at timestamptz;
create function private.invalidate_day_items() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='team_live_courts' then
  delete from private.team_day_items where room_id=new.room_id and court=new.court and topic in ('report','games');
  new.decided_at:=case when new.phase='finished' then
    case when tg_op='UPDATE' and old.phase='finished' then old.decided_at else clock_timestamp() end end;
 elsif tg_table_name='team_cover' then
  delete from private.team_day_items i using public.native_team_next_fixtures f
    where i.room_id=new.room_id and f.room_id=i.room_id and i.topic='report'
     and f.published_lineup->'courts'->(i.court-1)->'players' ? new.player::text;
 else
  delete from private.team_day_items where room_id=new.room_id;
 end if;
 return new;
end $$;
revoke all on function private.invalidate_day_items() from public,anon,authenticated,service_role;
create trigger day_item_progress before insert or update on private.team_live_courts
 for each row execute function private.invalidate_day_items();
create trigger day_item_withdrawal after insert on private.team_cover
 for each row execute function private.invalidate_day_items();
create trigger day_item_lineup after update of revision,fixture,published_lineup on public.native_team_next_fixtures
 for each row when(new.fixture is null or new.revision is distinct from old.revision
  or new.published_lineup->>'version' is distinct from old.published_lineup->>'version')
 execute function private.invalidate_day_items();

create function public.native_team_match_day_v3(p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,
 p_captain boolean,p_revision uuid,p_version uuid,p_change jsonb,p_href text)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 act text:=p_change->>'kind'; pos int:=(p_change->>'court')::int; token uuid:=(p_change->>'expected')::uuid;
 item text:=case act when 'report' then 'report' when 'approve' then 'report' when 'returnScore' then 'report'
   when 'assign' then 'number' when 'games' then 'games' when 'announce' then 'notice' when 'ack' then 'notice' end;
 result jsonb; plan jsonb; seats jsonb; cap boolean; payload jsonb; title text; alert_to uuid; msg_ids uuid[];
 old_item private.team_day_items%rowtype; progress private.team_live_courts%rowtype; info jsonb;
 slot public.native_team_next_fixtures%rowtype; step jsonb; new_stamp uuid; decision jsonb;
 conflict constant jsonb:='{"status":409}'; denied constant jsonb:='{"status":403}';
begin
 if act<>'read' then perform from public.internal_conversations where id=p_room for update; end if;
 -- An older screen cannot replace a report sent just before a captain's manual edit.
 if act='stage' and exists(select from private.team_day_items i where i.room_id=p_room and i.court=pos
    and i.topic='report' and i.payload->>'returned'='false') then return conflict; end if;
 result:=public.native_team_match_day_v2(p_owner,p_room,p_team,p_league,p_flight,p_captain,p_revision,p_version,
   case when item is null then p_change else '{"kind":"read"}'::jsonb end,p_href);
 if not(result ? 'day') then
  if item is not null and result->>'posted'='true' then return conflict; end if;
  return result;
 end if;
 cap:=coalesce(result->'day'->>'captain'='true',false);
 select * into slot from public.native_team_next_fixtures where room_id=p_room and revision=p_revision
   and published_lineup->>'version'=p_version::text for share;
 if not found then return conflict; end if;
 plan:=slot.published_lineup;
 if item is not null then
  if not private.native_communication_allowed(p_owner) then return denied; end if;
  if act not in ('report','ack') and not cap then return denied; end if;
  if pos is null or pos<0 or (pos=0)<>(item='notice') or pos>jsonb_array_length(plan->'courts') then return conflict; end if;
  seats:=plan->'courts'->(pos-1)->'players';
  select * into old_item from private.team_day_items where room_id=p_room and court=pos and topic=item;
  select * into progress from private.team_live_courts where room_id=p_room and court=pos;
  if act='report' and not coalesce(seats ? p_owner::text,false) then return denied; end if;
  if old_item.stamp is distinct from token or (act in ('approve','returnScore','ack') and token is null)
   or progress.phase='finished' then return conflict; end if;
  if act in ('games','report') and (progress.stamp is distinct from (p_change->>'prior')::uuid
    or (slot.fixture->>'date')::date > (now() at time zone (slot.fixture->>'timeZone'))::date
    or exists(select from private.team_cover where room_id=p_room and seats ? player::text)) then return conflict; end if;

  if act='report' then
   if token is not null and (old_item.author<>p_owner or old_item.payload->>'returned'<>'true') then return conflict; end if;
   if length(p_change->>'score') not between 5 and 64 or p_change->>'score' in ('W-DEFAULT','L-DEFAULT')
      or jsonb_typeof(p_change->'won') is distinct from 'boolean' or p_change->>'score' is null then return conflict; end if;
   payload:=jsonb_build_object('score',p_change->>'score','won',p_change->'won','returned',false);
   title:='Court score to review';
  elsif act in ('approve','returnScore') then
   if old_item.payload->>'returned' is distinct from 'false' then return conflict; end if;
   if act='approve' then
    -- The player cannot supply another score or winner during approval.
    step:=jsonb_build_object('kind','stage','court',pos,'expected',progress.stamp,'phase','finished',
        'score',old_item.payload->>'score','won',old_item.payload->'won');
    result:=public.native_team_match_day_v2(p_owner,p_room,p_team,p_league,p_flight,p_captain,p_revision,p_version,step,p_href);
    if not(result ? 'day') then return result; end if;
   else
    payload:=old_item.payload||'{"returned":true}'; title:='Check your court score'; alert_to:=old_item.author;
   end if;
  elsif act='games' then
   if progress.phase is distinct from 'playing' or exists(select from private.team_day_items where room_id=p_room and court=pos and topic='report')
     or not coalesce(p_change->>'score' ~ '^[0-7]-[0-7](, [0-7]-[0-7]){0,2}$',false) then return conflict; end if;
   payload:=jsonb_build_object('score',p_change->>'score');
  elsif act='assign' then
   if p_change->>'number' is not null and ((p_change->>'number')::int not between 1 and 999 or exists(
     select from private.team_day_items i left join private.team_live_courts c using(room_id,court)
     where i.room_id=p_room and i.topic='number' and i.court<>pos and i.payload->'number'=p_change->'number'
       and c.phase is distinct from 'finished')) then return conflict; end if;
   if old_item.payload->'number' is not distinct from p_change->'number' then return conflict; end if;
   payload:=jsonb_build_object('number',p_change->'number'); title:='Court assignment updated';
  elsif act='announce' then
   payload:=coalesce(old_item.payload,'{}')||(p_change->'update');
   if payload->>'reason' in ('weather','postponed') then payload:=payload||jsonb_build_object('paused',payload->>'reason');
   elsif payload->>'reason'='resume' then payload:=payload-'paused';
   elsif payload->>'reason' not in ('time','venue') or payload->>'reason' is null then return conflict; end if;
   if payload=old_item.payload then return conflict; end if;
   if payload->>'reason'='venue' then
    -- Keep tombstones so a captain looking at the previous venue cannot silently restore its assignments.
    update private.team_day_items set payload='{"number":null}',stamp=gen_random_uuid(),alerts='{}'
     where room_id=p_room and topic='number';
   end if;
   title:='Match Day update';
  elsif act='ack' then
   if not(plan->'names' ? p_owner::text) then return denied; end if;
   insert into private.team_day_seen values(token,p_owner) on conflict do nothing;
  end if;
  if payload is not null then
   delete from private.team_day_items where stamp=token;
   insert into private.team_day_items(room_id,court,topic,author,payload,team,league,flight)
    values(p_room,pos,item,case when act='returnScore' then old_item.author else p_owner end,payload,p_team,p_league,p_flight)
    returning stamp into new_stamp;
   if act='announce' and plan->'names' ? p_owner::text then insert into private.team_day_seen values(new_stamp,p_owner); end if;
   if title is not null then
    with sent as (
     insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id)
     select m.id,p_owner,'schedule',title,'Open Match Day for the latest details.',
      case when act='report' then p_href else replace(p_href,'&player='||p_owner::text,'&player='||m.id::text) end,p_room
     from private.native_team_reminder_members(p_owner,p_room,p_team,p_league,p_flight) m
     where private.native_communication_allowed(m.id) and case act
      when 'report' then exists(select from private.season_captains(p_room,p_team,p_league,p_flight,p_owner) c where c.id=m.id and c.alerts)
      when 'returnScore' then m.id=alert_to
      when 'announce' then plan->'names' ? m.id::text
      when 'assign' then seats ? m.id::text else false end
     returning id
    ) select coalesce(array_agg(id),'{}') into msg_ids from sent;
    update private.team_day_items set alerts=msg_ids where stamp=new_stamp;
   end if;
  end if;
 end if;
 select jsonb_build_object(
   'reports',coalesce(jsonb_agg(payload_fields||jsonb_build_object('player',author) order by court)
     filter(where topic='report' and (cap or author=p_owner)),'[]'),
   'locations',coalesce(jsonb_agg(payload_fields order by court) filter(where topic='number'),'[]'),
   'games',coalesce(jsonb_agg(payload_fields order by court) filter(where topic='games'),'[]')
 ) into info from (select i.*,i.payload||jsonb_build_object('court',court,'stamp',stamp) payload_fields
   from private.team_day_items i where room_id=p_room) q;
 select i.payload||jsonb_build_object('stamp',i.stamp,
   'mine',exists(select from private.team_day_seen s where s.stamp=i.stamp and player=p_owner),
   'seen',case when cap then coalesce((select jsonb_agg(player order by player) from private.team_day_seen s where s.stamp=i.stamp),'[]') end)
   into payload from private.team_day_items i where room_id=p_room and topic='notice';
 select coalesce(jsonb_agg(court order by decided_at,court),'[]') into decision
  from private.team_live_courts where room_id=p_room and phase='finished' and decided_at is not null;
 info:=info||jsonb_build_object('notice',payload,'decisions',decision);
 if cap then
  info:=info||jsonb_build_object('late',coalesce((select jsonb_agg(profile_id order by profile_id) from private.native_team_court_check_ins
    where room_id=p_room and fixture_revision=p_revision and lineup_version=p_version and choice='running_late'
     and plan->'names' ? profile_id::text),'[]'));
 end if;
 return jsonb_set(result,'{day,board}',info);
end $$;
revoke all on function public.native_team_match_day_v3(uuid,uuid,text,text,text,boolean,uuid,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.native_team_match_day_v3(uuid,uuid,text,text,text,boolean,uuid,uuid,jsonb,text) to service_role;

create function private.team_board_updates() returns table (
 id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,conversation_id uuid,
 schedule_event_id uuid,read_at timestamptz,created_at timestamptz
) language sql stable security definer set search_path='' as $$
 select n.id,n.recipient_profile_id,n.notification_type,n.title,n.body,n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from public.internal_notifications n
 join private.team_day_items i on i.room_id=n.conversation_id and n.id=any(i.alerts)
 join public.internal_conversations r on r.id=i.room_id and r.status='open' and r.related_entity_type='team_room'
 where n.recipient_profile_id=(select auth.uid()) and n.notification_type='schedule'
  and n.href like '/team-room?%&live=1'
  and private.native_communication_allowed(n.recipient_profile_id)
  and private.native_communication_allowed(n.actor_user_id)
  and exists(select from private.native_team_reminder_members(n.actor_user_id,i.room_id,i.team,i.league,i.flight) where id=n.recipient_profile_id)
  and exists(select from private.season_captains(i.room_id,i.team,i.league,i.flight,n.actor_user_id) c where
    c.id=case when n.title='Court score to review' then n.recipient_profile_id else n.actor_user_id end)
  and not exists(select from private.team_day_seen where stamp=i.stamp and player=n.recipient_profile_id)
$$;
revoke all on function private.team_board_updates() from public,anon,authenticated;
grant execute on function private.team_board_updates() to authenticated;
do $$
declare definition text:=rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass),';'||chr(10)||' ');
begin
 execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
  ||definition||' union all select * from private.team_board_updates()';
 if not public.account_erasure_catalog_ready() then raise exception 'Check account erasure catalog'; end if;
end $$;
notify pgrst,'reload schema';
commit;
