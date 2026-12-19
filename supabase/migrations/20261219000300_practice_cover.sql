begin;
set local lock_timeout='3s';
create table private.practice_cover(
 id uuid primary key default gen_random_uuid(),
 practice uuid not null references public.internal_schedule_events on delete cascade,
 absent uuid not null, round_no int not null, court int not null,
 foreign key(absent,round_no) references private.practice_courts(person,round_no) on delete cascade,
 reserve uuid not null references public.captain_practice_invitees on delete cascade,
 recipient uuid not null, captain uuid not null, revision timestamptz not null,
 expires timestamptz not null default (now()+interval '5 minutes'),
 status text not null default 'pending' check(status in ('pending','accepted','declined','void')),
 expiry_read_at timestamptz, superseded boolean not null default false,
 reply_alert uuid unique references public.internal_notifications on delete set null,
 alert uuid unique references public.internal_notifications on delete set null,
 unique(practice,round_no,reserve)
);
alter table private.practice_cover enable row level security;
revoke all on private.practice_cover from public,anon,authenticated;

-- A corrected attendance mark or reply permanently retires a pending offer.
create function private.retire_practice_cover() returns trigger language plpgsql security definer set search_path='' as $$
declare person uuid;
begin
 if tg_table_name='native_practice_attendance' then person:=old.invitee_id; else person:=old.id; end if;
 update private.practice_cover set status='void' where (reserve=person or absent=person) and status in ('pending','accepted');
 return null;
end $$;
revoke all on function private.retire_practice_cover() from public,anon,authenticated;
create trigger retire_cover_mark after update on public.native_practice_attendance for each row
 when(old.present is distinct from new.present) execute function private.retire_practice_cover();
create trigger retire_cover_clear after delete on public.native_practice_attendance for each row execute function private.retire_practice_cover();
create trigger retire_cover_reply after update on public.captain_practice_invitees for each row
 when(old.response_status is distinct from new.response_status or old.profile_id is distinct from new.profile_id)
 execute function private.retire_practice_cover();

create view private.practice_cover_current as
 select o.*,x.room_id,x.team_name,
 case when o.status='pending' and o.expires<=now() then 'expired' else o.status end outcome
 from private.practice_cover o
 join private.practice_alert_context x on x.person=o.reserve and x.practice=o.practice and x.event_stamp=o.revision
  and x.player=o.recipient and x.captain=o.captain
 join public.internal_schedule_events e on e.id=o.practice
 join private.practice_courts c on c.person=o.absent and c.event_id=o.practice and c.revision=o.revision and c.round_no=o.round_no and c.court=o.court
 left join private.practice_live l on l.event_id=o.practice and l.revision=o.revision
 join public.native_practice_attendance a on a.invitee_id=o.absent and not a.present
 join public.native_practice_attendance b on b.invitee_id=o.reserve and b.present
 where o.status<>'void' and e.scheduled_date=(now() at time zone 'America/Chicago')::date
 and not exists(select 1 from private.practice_arrivals ar join public.captain_practice_invitees i on i.id=ar.person
  where ar.person=o.absent and ar.event_stamp=o.revision and ar.reply_stamp=i.updated_at and ar.state='here')
 and o.round_no=coalesce((l.state->>'round')::int,1)
 and exists(select 1 from private.practice_in_order(o.practice) q where q.person=o.absent and (q.confirmed or q.place<=x.capacity))
 and exists(select 1 from private.practice_in_order(o.practice) q where q.person=o.reserve and not q.confirmed and q.place>x.capacity)
 and exists(select 1 from public.internal_conversation_participants m where m.conversation_id=x.room_id and m.profile_id=x.player and not m.muted)
 and not exists(select 1 from public.internal_notification_preferences where profile_id=x.player and not schedule_alerts_enabled);
revoke all on private.practice_cover_current from public,anon,authenticated;

create function private.practice_cover_next(p_event uuid,p_round int) returns uuid
language sql stable set search_path='' as $$
  select q.person from private.practice_in_order(p_event) q
   join public.captain_practice_invitees i on i.id=q.person
   join public.captain_practice_invites v on v.id=i.invite_id
   left join public.native_practice_attendance a on a.invitee_id=i.id
   where q.place>v.capacity and not q.confirmed and a.present is distinct from false
   and not exists(select 1 from private.practice_cover o where o.practice=p_event and o.round_no=p_round and o.reserve=q.person)
   order by q.place limit 1;
$$;
revoke all on function private.practice_cover_next(uuid,int) from public,anon,authenticated;

create function public.practice_cover_action(p_user uuid,p_event uuid,p_action text,p_offer uuid,p_reserve uuid,p_absent uuid,p_round int,p_court int,p_stamp timestamptz)
 returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 e public.internal_schedule_events;
 item record;
 target uuid;
 candidate text;
 notice uuid;
 result jsonb;
begin
 select * into e from public.internal_schedule_events where id=p_event and event_type='captain_practice' for update;
 if not found or p_user is null then return null; end if;
 if p_action='readiness' then
  -- Calendar gets counts only. Check the organizing captain independently of notification preferences.
  if e.created_by_user_id is distinct from p_user or e.status not in ('proposed','confirmed')
   or e.scheduled_date<>(now() at time zone 'America/Chicago')::date
   or (nullif(e.metadata->>'practiceEndTime','') is not null and (now() at time zone 'America/Chicago')::time >= (e.metadata->>'practiceEndTime')::time)
   or exists(select 1 from private.practice_live where event_id=p_event and revision=e.updated_at and state->>'finished'='true')
   or not exists(
    select 1 from public.native_private_teams t
    join public.internal_conversations c on c.id=t.room_id and c.related_entity_type='team_room' and c.status='open'
    join public.internal_conversation_participants m on m.conversation_id=t.room_id and m.profile_id=p_user
    join public.team_profile_links l on l.profile_user_id=p_user and l.team_name=t.team_name and l.flight=t.flight
     and l.league_name='Private team '||t.room_id::text and l.status='accepted' and l.archived_at is null and l.source_type='manual_invite'
    where e.metadata->>'teamName'=t.team_name and e.metadata->>'flight'=t.flight and e.metadata->>'leagueName'=l.league_name
     and not exists(select 1 from public.team_room_member_removals where conversation_id=t.room_id and profile_id=p_user)
    having count(*)=1 and bool_and(coalesce(nullif(l.team_roles,'{}'),array[l.team_role]) && array['captain','co_captain']::text[])
   ) then return null; end if;
  with roster as (
   select q.person,q.confirmed or v.capacity is null or q.place<=v.capacity as playing,a.present
   from private.practice_in_order(p_event) q
   join public.captain_practice_invitees i on i.id=q.person
   join public.captain_practice_invites v on v.id=i.invite_id and v.event_id=p_event
   left join public.native_practice_attendance a on a.invitee_id=q.person
  ), counts as (
   select count(*) filter(where playing) as signed,count(*) filter(where not playing) as waiting,
    count(*) filter(where playing and present) as here,count(*) filter(where playing and not present) as absent
   from roster
  ), offers as (
   select count(*) filter(where outcome='accepted') as covered,count(*) filter(where outcome='pending') as pending
   from private.practice_cover_current where practice=p_event
  )
  select jsonb_build_object('signed',signed,'here',here,'waiting',waiting,'absent',absent,
   'open',case when v.capacity is not null then greatest(0,v.capacity-signed) end,
   'covered',covered,'pending',pending,'round',coalesce((l.state->>'round')::int,1))
   into result from counts cross join offers cross join public.captain_practice_invites v
   left join private.practice_live l on l.event_id=v.event_id and l.revision=e.updated_at
   where v.event_id=p_event and v.created_by_user_id=p_user;
  return result;
 end if;
 if p_action in ('read','accept','decline') then
  select * into item from private.practice_cover_current where id=p_offer and practice=p_event and recipient=p_user;
  if not found then return null; end if;
  if p_action<>'read' and item.outcome='pending' then
   item.outcome:=case when p_action='accept' then 'accepted' else 'declined' end;
   insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id,schedule_event_id)
    values(item.captain,p_user,'schedule',case when item.outcome='accepted' then 'Cover accepted' else 'Cover declined' end,
     'Review the practice court.','/team-room?practiceCoverReply='||p_event::text||'&room='||item.room_id::text||'&offer='||p_offer::text,item.room_id,p_event)
    returning id into notice;
   update private.practice_cover set status=item.outcome,reply_alert=notice where id=p_offer;
   update public.internal_notifications set read_at=coalesce(read_at,now()) where id=item.alert;
  end if;
  return jsonb_build_object('status',item.outcome,'team',item.team_name,'court',item.court,'round',item.round_no,'expires',item.expires);
 end if;
 if p_action in ('reply','next') then
  select c.*,i.player_name into item from private.practice_cover_current c
   join public.captain_practice_invitees i on i.id=c.reserve
   where c.id=p_offer and c.practice=p_event and c.captain=p_user and not c.superseded
    and (c.outcome='expired' or (c.reply_alert is not null and c.outcome in ('accepted','declined')));
  if not found then return null; end if;
  if item.outcome in ('declined','expired') and not exists(select 1 from private.practice_cover_current
    where practice=p_event and (outcome='pending' or (absent=item.absent and outcome='accepted'))) then
   target:=private.practice_cover_next(p_event,item.round_no);
   select x.player_name into candidate from private.practice_alert_context x
    join public.native_practice_attendance m on m.invitee_id=x.person and m.present
    join public.internal_conversation_participants t on t.conversation_id=x.room_id and t.profile_id=x.player and not t.muted
    where x.person=target and x.practice=p_event
     and not exists(select 1 from public.internal_notification_preferences where profile_id=x.player and not schedule_alerts_enabled);
  end if;
  if p_action='next' then
   if candidate is null or target is distinct from p_reserve then return null; end if;
   -- Reuse normal offer validation while holding the event lock. Never substitute a different reserve.
   result:=public.practice_cover_action(p_user,p_event,'offer',null,target,item.absent,item.round_no,item.court,item.revision);
   if result is null then return null; end if;
   return jsonb_build_object('status','sent','player',candidate,'court',item.court,'round',item.round_no,'team',item.team_name);
  end if;
  return jsonb_build_object('status',item.outcome,'player',item.player_name,'court',item.court,'round',item.round_no,'team',item.team_name,
   'next',case when candidate is not null then jsonb_build_object('id',target,'name',candidate) end);
 end if;
 if e.created_by_user_id is distinct from p_user or e.updated_at is distinct from p_stamp
  or not exists(select 1 from private.practice_alert_context where practice=p_event and captain=p_user) then return null; end if;
 if p_action='offer' then
  if exists(select 1 from private.practice_cover_current where practice=p_event and (outcome='pending' or (absent=p_absent and outcome='accepted'))) then return null; end if;
  target:=private.practice_cover_next(p_event,p_round);
  if target is distinct from p_reserve or target is null then return null; end if;
  insert into private.practice_cover(practice,absent,round_no,court,reserve,recipient,captain,revision)
   select p_event,p_absent,p_round,p_court,p_reserve,x.player,p_user,p_stamp from private.practice_alert_context x
   join private.practice_courts c on c.event_id=x.practice and c.person=p_absent and c.round_no=p_round and c.court=p_court
   where x.person=p_reserve and x.practice=p_event returning id into p_offer;
  if not found then return null; end if;
  select * into item from private.practice_cover_current where id=p_offer;
  if not found then delete from private.practice_cover where id=p_offer; return null; end if;
  insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id,schedule_event_id)
   values(item.recipient,p_user,'schedule','Practice cover','Can you cover this round?','/team-room?practiceCover='||p_event::text||'&room='||item.room_id::text||'&offer='||p_offer::text,item.room_id,p_event) returning id into notice;
  update private.practice_cover set reply_alert=null,superseded=true
   where practice=p_event and absent=p_absent and round_no=p_round and id<>p_offer and not superseded;
  update private.practice_cover set alert=notice where id=p_offer;
 elsif p_action is distinct from 'list' then return null;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('reserve',o.reserve,'absent',o.absent,'court',o.court,'status',coalesce(x.outcome,'void'))),'[]')
 into result from private.practice_cover o left join private.practice_cover_current x on x.id=o.id
 where o.practice=p_event and o.round_no=p_round and o.revision=p_stamp;
 return result;
end $$;
revoke all on function public.practice_cover_action(uuid,uuid,text,uuid,uuid,uuid,int,int,timestamptz) from public,anon,authenticated;
grant execute on function public.practice_cover_action(uuid,uuid,text,uuid,uuid,uuid,int,int,timestamptz) to service_role;
create function private.practice_cover_updates()
returns table(id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,
 conversation_id uuid,schedule_event_id uuid,read_at timestamptz,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select n.id,n.recipient_profile_id,'schedule',n.title,'Court '||x.court||' · Round '||x.round_no||
 case when x.outcome='accepted' then ' · Accepted' else ' · Reply within five minutes.' end,
 n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from private.practice_cover_current x join public.internal_notifications n on n.id=x.alert and n.recipient_profile_id=x.recipient
 where x.recipient=(select auth.uid()) and x.outcome in ('pending','accepted')
 union all
 select n.id,n.recipient_profile_id,'schedule',n.title,i.player_name||' · Court '||x.court||' · Round '||x.round_no,
 n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from private.practice_cover_current x join public.internal_notifications n on n.id=x.reply_alert and n.recipient_profile_id=x.captain
 join public.captain_practice_invitees i on i.id=x.reserve
 where x.captain=(select auth.uid()) and x.outcome in ('accepted','declined')
 union all
 -- The deadline is the notification timestamp. No job or pre-expiry inbox row.
 select x.id,x.captain,'schedule','Cover offer expired',i.player_name||' · Court '||x.court||' · Round '||x.round_no,
 '/team-room?practiceCoverReply='||x.practice::text||'&room='||x.room_id::text||'&offer='||x.id::text,
 x.room_id,x.practice,x.expiry_read_at,x.expires
 from private.practice_cover_current x join public.captain_practice_invitees i on i.id=x.reserve
 where x.captain=(select auth.uid()) and x.outcome='expired' and not x.superseded
$$;
revoke all on function private.practice_cover_updates() from public,anon,authenticated;
grant execute on function private.practice_cover_updates() to authenticated;
do $$
declare definition text:=rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass),';'||chr(10)||' ');
begin
 execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '||definition||' union all select * from private.practice_cover_updates()';
end $$;
create function private.mark_cover_expiry_read(p_ids uuid[])
returns void language sql security definer set search_path='' as $$
 update private.practice_cover o set expiry_read_at=now()
 where o.id=any(p_ids) and o.captain=(select auth.uid()) and o.expiry_read_at is null
 and exists(select 1 from private.practice_cover_current x where x.id=o.id and x.outcome='expired' and not x.superseded);
$$;
revoke all on function private.mark_cover_expiry_read(uuid[]) from public,anon,authenticated,service_role;
grant execute on function private.mark_cover_expiry_read(uuid[]) to authenticated;

-- Preserve chat reminder and ordinary notification read receipts in mixed batches.
create or replace function public.native_first_party_mark_updates_read(p_ids uuid[])
returns table (id uuid, recipient_profile_id uuid, read_at timestamptz)
language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare
  owner_id uuid := auth.uid();
  requested integer := cardinality(p_ids);
begin
  if owner_id is null or p_ids is null or requested not between 1 and 100
    or requested <> (select count(distinct item) from unnest(p_ids) as ids(item)) then
    raise exception 'Invalid update IDs' using errcode = '22023';
  end if;

  if requested <> (select count(*) from public.native_first_party_updates visible where visible.id = any(p_ids)) then
    raise exception 'Updates changed. Refresh before trying again.' using errcode = 'P0001';
  end if;

  update public.internal_notifications n
  set read_at = now()
  where n.recipient_profile_id = owner_id and n.read_at is null and n.id = any(p_ids)
    and exists (select 1 from public.native_first_party_updates visible where visible.id = n.id);

  perform private.mark_native_chat_hit_reminders_read(p_ids);
  perform private.mark_cover_expiry_read(p_ids);

  return query
    select visible.id, visible.recipient_profile_id, visible.read_at
    from public.native_first_party_updates visible
    where visible.id = any(p_ids) and visible.read_at is not null;
  if (select count(*) from public.native_first_party_updates visible where visible.id = any(p_ids) and visible.read_at is not null) <> requested then
    raise exception 'Updates changed. Refresh before trying again.' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.native_first_party_mark_updates_read(uuid[]) from public,anon,authenticated;
grant execute on function public.native_first_party_mark_updates_read(uuid[]) to authenticated;

notify pgrst,'reload schema';
commit;
