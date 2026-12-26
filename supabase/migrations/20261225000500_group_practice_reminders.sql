begin;
set local lock_timeout='5s';

-- Keep the existing two-hour Updates reminder. A disabled reminder still represents
-- a confirmed place, so never turn it into a waitlist ticket or delete the RSVP.
alter table private.group_practice_alerts add column lead_minutes smallint not null default 120
  check (lead_minutes in (0,30,60,120,1440));
create index group_practice_push_due on private.group_practice_alerts(due_at,id)
  where due_at is not null and read_at is null;

-- Only registrations from builds that handle the practice deep link qualify.
-- A legacy re-registration or an account switch clears this capability.
alter table private.native_hit_push_devices add column practice_enabled boolean not null default false;
create function private.clear_practice_device() returns trigger
language plpgsql set search_path='' as $$
begin
  new.practice_enabled:=false;
  return new;
end;
$$;
revoke all on function private.clear_practice_device() from public,anon,authenticated,service_role;
create trigger reset_practice_device before update of profile_id,enabled,device_token on private.native_hit_push_devices
  for each row execute function private.clear_practice_device();

create function public.bind_native_practice_push(p_installation uuid,p_secret_hash text,p_profile uuid,p_token text,
  p_enabled boolean,p_coach_activity boolean,p_android boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare accepted boolean;
begin
  if p_android then
    accepted:=public.bind_native_android_activity_push(p_installation,p_secret_hash,p_profile,p_token,p_enabled,p_coach_activity);
  else
    accepted:=public.bind_native_hit_push(p_installation,p_secret_hash,p_profile,p_token,p_enabled,p_coach_activity);
  end if;
  if accepted and p_enabled then
    update private.native_hit_push_devices set practice_enabled=true
      where installation_id=p_installation and profile_id=p_profile and secret_hash=p_secret_hash and enabled;
  end if;
  return accepted;
end;
$$;

create or replace function private.sync_group_practice_alerts() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  event private.native_group_practices;
  who uuid;
begin
  if tg_table_name='native_group_practices' then
    event:=new;
    if event.cancelled_at is not null then
      delete from private.group_practice_alerts where practice_id=event.id;
      return null;
    end if;
    if event.starts_at is distinct from old.starts_at then
      update private.group_practice_alerts set id=gen_random_uuid(),read_at=null,
        due_at=greatest(now(),event.starts_at-make_interval(mins=>lead_minutes))
        where practice_id=event.id and kind='reminder' and lead_minutes>0;
    end if;
  elsif tg_table_name='group_practice_alerts' then
    if old.kind='wait' and old.ends_at>now() then perform private.reflow_group_practice(old.practice_id); end if;
    return null;
  else
    who:=coalesce(new.player_id,old.player_id);
    select * into event from private.native_group_practices where id=coalesce(new.practice_id,old.practice_id)
      and cancelled_at is null and starts_at>now();
    if not found then return null; end if;
    if tg_op<>'DELETE' and new.response='in' then
      insert into private.group_practice_alerts as prior(practice_id,room_id,player,kind,due_at)
        values(event.id,event.room_id,who,'reminder',greatest(now(),event.starts_at-interval '2 hours'))
        on conflict(practice_id,player) do update set id=excluded.id,kind='reminder',due_at=excluded.due_at,
          ends_at=null,read_at=null,lead_minutes=120 where prior.kind='wait';
    else
      delete from private.group_practice_alerts where practice_id=event.id and player=who;
    end if;
  end if;
  perform private.reflow_group_practice(event.id);
  return null;
end;
$$;

create or replace function private.group_practice_queue(p_id uuid,p_viewer uuid) returns jsonb
language sql stable set search_path='' as $$
  with queue as (
    select a.*,row_number() over(order by a.joined_at,a.id) as place
    from private.group_practice_alerts a join private.native_group_practices e on e.id=a.practice_id
    where a.practice_id=p_id and a.kind='wait' and (a.ends_at is null or a.ends_at>now())
      and private.native_player_chat_account(a.player) and private.native_player_chat_unblocked(a.player,e.created_by)
  )
  select jsonb_build_object('waiting',count(*),'held',count(*) filter(where due_at<=now()),
    'mine',(select jsonb_build_object('ticket',q.id,'position',q.place,'until',case when q.due_at<=now() then q.ends_at end,
      'notice',case when p.muted or not coalesce(prefs.schedule_alerts_enabled,true) then 'paused'
        when exists(select from private.native_hit_push_devices d where d.profile_id=p_viewer and d.enabled
          and d.practice_enabled and d.expires_at>now()) then 'phone' else 'updates' end)
      from queue q join public.internal_conversation_participants p on p.conversation_id=q.room_id and p.profile_id=q.player
      left join public.internal_notification_preferences prefs on prefs.profile_id=q.player where q.player=p_viewer)) ||
    coalesce((select jsonb_build_object('reminder',jsonb_build_object(
      'minutes',a.lead_minutes,'version',a.id,
      'muted',p.muted or not coalesce(prefs.schedule_alerts_enabled,true),
      'phone',exists(select from private.native_hit_push_devices d
        where d.profile_id=p_viewer and d.enabled and d.practice_enabled and d.expires_at>now())))
      from private.group_practice_alerts a
      join public.internal_conversation_participants p on p.conversation_id=a.room_id and p.profile_id=a.player
      left join public.internal_notification_preferences prefs on prefs.profile_id=a.player
      where a.practice_id=p_id and a.player=p_viewer and a.kind='reminder'),'{}'::jsonb)
    from queue;
$$;

create function public.native_group_practice_reminder(
  p_owner uuid,p_room uuid,p_id uuid,p_revision uuid,p_version uuid,p_minutes integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  chat public.internal_conversations;
  event private.native_group_practices;
  prior private.group_practice_alerts;
begin
  if p_minutes is null or p_minutes not in (0,30,60,120,1440) then return jsonb_build_object('code','invalid'); end if;
  select * into chat from public.internal_conversations where id=p_room for update;
  if not found or chat.related_entity_type is distinct from 'player_group' or p_owner is null or
     not private.native_player_chat_account(p_owner) or not private.native_player_chat_visible(chat,p_owner)
    then return jsonb_build_object('code','forbidden'); end if;
  select * into event from private.native_group_practices where id=p_id and room_id=p_room
    and revision=p_revision and starts_at>now() and cancelled_at is null;
  if not found or not private.native_player_chat_account(event.created_by)
      or not private.native_player_chat_unblocked(p_owner,event.created_by)
    then return jsonb_build_object('code','stale'); end if;
  select * into prior from private.group_practice_alerts a where a.practice_id=p_id and a.room_id=p_room
    and a.player=p_owner and a.kind='reminder' and exists(
      select from private.native_group_practice_rsvps r where r.practice_id=a.practice_id
        and r.player_id=a.player and r.response='in') for update;
  if not found then return jsonb_build_object('code','stale'); end if;
  if prior.lead_minutes=p_minutes then return jsonb_build_object('code','ok'); end if;
  if prior.id is distinct from p_version then return jsonb_build_object('code','stale'); end if;
  update private.group_practice_alerts set lead_minutes=p_minutes,id=gen_random_uuid(),read_at=null,
    due_at=case when p_minutes>0 then greatest(now(),event.starts_at-make_interval(mins=>p_minutes)) end
    where id=prior.id;
  return jsonb_build_object('code','ok');
end;
$$;

-- One receipt per device and alert. Claiming an offer rotates the alert ID.
-- A withdrawn hold can reopen later with the same queue ticket.
create table private.group_practice_delivery(
  practice_id uuid not null, player uuid not null, reminder_id uuid not null,
  installation_id uuid not null references private.native_hit_push_devices(installation_id) on delete cascade,
  attempt_id uuid not null, attempts smallint not null, retry_at timestamptz not null, complete boolean not null,
  primary key(practice_id,player,installation_id),
  foreign key(practice_id,player) references private.group_practice_alerts(practice_id,player) on delete cascade
);
create index group_practice_delivery_installation on private.group_practice_delivery(installation_id);
create index group_practice_delivery_attempt on private.group_practice_delivery(attempt_id);
alter table private.group_practice_delivery enable row level security;
revoke all on private.group_practice_delivery from public,anon,authenticated,service_role;

create function private.reset_practice_offer_delivery() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from private.group_practice_delivery
    where practice_id=old.practice_id and player=old.player and reminder_id=old.id;
  return null;
end;
$$;
revoke all on function private.reset_practice_offer_delivery() from public,anon,authenticated,service_role;
create trigger reset_practice_offer_delivery after update of due_at on private.group_practice_alerts
  for each row when (old.kind='wait' and old.due_at is not null and old.due_at is distinct from new.due_at)
  execute function private.reset_practice_offer_delivery();

create view private.due_group_practice_devices as
  select a.id as reminder_id,a.practice_id,a.player,a.room_id,a.due_at,e.starts_at,
    d.installation_id,d.device_token,d.updated_at,a.ends_at as offer_until
  from private.group_practice_alerts a
  join private.native_group_practices e on e.id=a.practice_id and e.room_id=a.room_id
  left join private.native_group_practice_rsvps r on r.practice_id=a.practice_id and r.player_id=a.player and r.response='in'
  join private.native_hit_push_devices d on d.profile_id=a.player
  join public.internal_conversations c on c.id=a.room_id
  join public.internal_conversation_participants p on p.conversation_id=a.room_id and p.profile_id=a.player
  left join public.internal_notification_preferences prefs on prefs.profile_id=a.player
  where a.read_at is null and (
    (a.kind='reminder' and a.lead_minutes>0 and a.ends_at is null and r.player_id is not null)
    or (a.kind='wait' and a.ends_at>now() and a.ends_at<=e.starts_at and r.player_id is null))
    and a.due_at between now()-interval '45 minutes' and now() and e.starts_at>now() and e.cancelled_at is null
    and d.practice_enabled and d.enabled and d.expires_at>now() and not p.muted and coalesce(prefs.schedule_alerts_enabled,true)
    and c.related_entity_type='player_group' and c.status='open' and private.native_player_chat_visible(c,a.player)
    and private.native_player_chat_account(a.player) and private.native_player_chat_account(e.created_by)
    and private.native_player_chat_unblocked(a.player,e.created_by);
revoke all on private.due_group_practice_devices from public,anon,authenticated,service_role;

-- A targeted post-response check only claims active offers for that practice.
-- The regular reminder tick also picks up later offers and bounded retries.
create function public.claim_group_practice_push(p_practice uuid default null)
returns table(reminder_id uuid,attempt_id uuid,installation_id uuid,profile_id uuid,device_token text,
  updated_at timestamptz,room_id uuid,practice_id uuid,starts_at timestamptz,offer_until timestamptz)
language sql volatile security definer set search_path='' as $$
  with due as materialized (
    select v.* from private.due_group_practice_devices v
    join private.group_practice_alerts a on a.id=v.reminder_id
    left join private.group_practice_delivery d on d.reminder_id=v.reminder_id and d.installation_id=v.installation_id
      and d.player=v.player and d.practice_id=v.practice_id
    where (p_practice is null or (v.practice_id=p_practice and v.offer_until is not null))
      and (d.reminder_id is null or (not d.complete and d.attempts<3 and d.retry_at<=now()))
    order by v.offer_until nulls last,v.due_at,v.reminder_id,v.installation_id limit 12 for update of a skip locked
  ), claimed as (
    insert into private.group_practice_delivery as d(practice_id,player,reminder_id,installation_id,attempt_id,attempts,retry_at,complete)
      select v.practice_id,v.player,v.reminder_id,v.installation_id,gen_random_uuid(),1,now()+interval '10 minutes',false from due v
    on conflict(practice_id,player,installation_id) do update set
      attempts=case when d.reminder_id=excluded.reminder_id then d.attempts+1 else 1 end,
      reminder_id=excluded.reminder_id,attempt_id=excluded.attempt_id,retry_at=excluded.retry_at,complete=false
      where d.reminder_id<>excluded.reminder_id or (not d.complete and d.attempts<3 and d.retry_at<=now())
    returning d.reminder_id,d.attempt_id,d.installation_id
  )
  select v.reminder_id,c.attempt_id,v.installation_id,v.player,v.device_token,v.updated_at,v.room_id,v.practice_id,v.starts_at,v.offer_until
  from claimed c join due v on v.reminder_id=c.reminder_id and v.installation_id=c.installation_id;
$$;

create function public.group_practice_push_current(p_reminders uuid[],p_attempts uuid[],p_device_versions timestamptz[])
returns table(attempt_id uuid) language sql stable security definer set search_path='' as $$
  select d.attempt_id from unnest(p_reminders,p_attempts,p_device_versions) t(reminder,attempt,version)
  join private.group_practice_delivery d on d.attempt_id=t.attempt and d.reminder_id=t.reminder and not d.complete
  join private.due_group_practice_devices v on v.reminder_id=d.reminder_id
    and v.installation_id=d.installation_id and v.updated_at=t.version and v.player=d.player;
$$;

create function public.finish_group_practice_push(p_reminder uuid,p_installation uuid,p_attempt uuid,p_expired_at timestamptz)
returns void language sql security definer set search_path='' as $$
  with finished as (
    update private.group_practice_delivery d set complete=true
    where d.reminder_id=p_reminder and d.installation_id=p_installation and d.attempt_id=p_attempt and not d.complete
    returning d.installation_id,d.player
  )
  update private.native_hit_push_devices device set enabled=false,updated_at=now()
    from finished where device.installation_id=finished.installation_id and device.profile_id=finished.player and device.updated_at=p_expired_at;
$$;

revoke all on function public.bind_native_practice_push(uuid,text,uuid,text,boolean,boolean,boolean),
  public.native_group_practice_reminder(uuid,uuid,uuid,uuid,uuid,integer),public.claim_group_practice_push(uuid),
  public.group_practice_push_current(uuid[],uuid[],timestamptz[]),public.finish_group_practice_push(uuid,uuid,uuid,timestamptz)
  from public,anon,authenticated,service_role;
grant execute on function public.bind_native_practice_push(uuid,text,uuid,text,boolean,boolean,boolean),
  public.native_group_practice_reminder(uuid,uuid,uuid,uuid,uuid,integer),public.claim_group_practice_push(uuid),
  public.group_practice_push_current(uuid[],uuid[],timestamptz[]),public.finish_group_practice_push(uuid,uuid,uuid,timestamptz)
  to service_role;
notify pgrst,'reload schema';
commit;
