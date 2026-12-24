begin;
set local lock_timeout='5s';

-- In-app Alerts only. A scheduled row becomes visible at the two-hour mark
-- without a polling job. A match never creates a message or a league result.
create table private.player_exhibition_alerts (
  id uuid primary key default gen_random_uuid(),
  exhibition_id uuid not null,
  room_id uuid not null,
  player uuid not null,
  kind text not null check(kind in ('reminder','opening','request')),
  due_at timestamptz not null default now(),
  read_at timestamptz,
  requested_at timestamptz,
  opening_id uuid,
  check ((kind='request')=(opening_id is not null)),
  unique(exhibition_id,player,kind),
  foreign key (exhibition_id,room_id) references private.player_exhibitions(id,room_id) on delete cascade,
  foreign key (room_id,player) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
create index exhibition_alerts_due on private.player_exhibition_alerts(player,due_at desc);
create index exhibition_alerts_room on private.player_exhibition_alerts(room_id,player);
alter table private.player_exhibition_alerts enable row level security;
revoke all on private.player_exhibition_alerts from public,anon,authenticated,service_role;

create function private.sync_player_exhibition_alerts()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  game private.player_exhibitions;
  joining boolean := tg_op<>'DELETE' and new.playing;
begin
  if tg_op='UPDATE' and old.playing=new.playing then return null; end if;
  if tg_op='DELETE' and not old.playing then return null; end if;
  if not joining and (tg_op='INSERT' or not old.playing) then return null; end if;
  select * into game from private.player_exhibitions
    where id=coalesce(new.exhibition_id,old.exhibition_id) and not cancelled and starts_at>now();
  if not found then return null; end if;

  if joining then
    insert into private.player_exhibition_alerts(exhibition_id,room_id,player,kind,due_at)
      values(game.id,game.room_id,new.player,'reminder',greatest(now(),game.starts_at-interval '2 hours'))
      on conflict do nothing;
    if (select count(*) from private.player_exhibition_entries where exhibition_id=game.id and playing)>=game.spots then
      delete from private.player_exhibition_alerts where exhibition_id=game.id and kind='opening';
    end if;
  else
    delete from private.player_exhibition_alerts where exhibition_id=game.id and player=old.player and kind='reminder';
    -- A decline without a previous commitment is not a vacancy. Coalesce
    -- departures until the court fills. A new vacancy gets a new request key.
    insert into private.player_exhibition_alerts(exhibition_id,room_id,player,kind,read_at)
      values(game.id,game.room_id,game.host,'opening',case when old.player=game.host then now() end)
      on conflict do nothing;
  end if;
  return null;
end $$;
revoke all on function private.sync_player_exhibition_alerts() from public,anon,authenticated,service_role;
create trigger player_exhibition_alerts_sync after insert or update of playing or delete on private.player_exhibition_entries
  for each row execute function private.sync_player_exhibition_alerts();

insert into private.player_exhibition_alerts(exhibition_id,room_id,player,kind,due_at)
select g.id,g.room_id,e.player,'reminder',greatest(now(),g.starts_at-interval '2 hours')
from private.player_exhibitions g join private.player_exhibition_entries e on e.exhibition_id=g.id
where e.playing and not g.cancelled and g.starts_at>now()
on conflict do nothing;

create function private.exhibition_alert_allowed(g private.player_exhibitions,viewer uuid)
returns boolean language sql stable set search_path='' as $$
  select not g.cancelled and g.starts_at>now()
    and private.native_player_chat_account(viewer) and private.native_player_chat_account(g.host)
    and private.native_player_chat_unblocked(viewer,g.host)
    and exists(select from public.internal_conversation_participants p
      join public.internal_conversations c on c.id=p.conversation_id
      where p.conversation_id=g.room_id and p.profile_id=viewer and not p.muted
        and c.related_entity_type='player_group' and c.status='open')
    and not exists(select from public.internal_notification_preferences pref
      where pref.profile_id=viewer and pref.schedule_alerts_enabled is false)
    and not exists(select from private.player_exhibition_entries e where e.exhibition_id=g.id and e.playing
      and not private.native_player_chat_unblocked(viewer,e.player))
$$;
revoke all on function private.exhibition_alert_allowed(private.player_exhibitions,uuid) from public,anon,authenticated,service_role;

-- Match replies, departures and requests share the conversation lock.
-- A host never learns which players declined, muted the group or blocked someone.
create function public.native_request_exhibition_sub(p_owner uuid,p_room uuid,p_id uuid,p_opening uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare chat public.internal_conversations; game private.player_exhibitions; opening private.player_exhibition_alerts;
begin
  select * into chat from public.internal_conversations where id=p_room for update;
  if not found or chat.related_entity_type is distinct from 'player_group'
    or chat.created_by_user_id is distinct from p_owner or not private.native_player_chat_account(p_owner)
    or not private.native_player_chat_visible(chat,p_owner) then return jsonb_build_object('code','forbidden'); end if;
  select * into game from private.player_exhibitions where id=p_id and room_id=p_room and host=p_owner
    and not cancelled and starts_at>now();
  if not found or (select count(*) from private.player_exhibition_entries where exhibition_id=p_id and playing)>=game.spots then
    return jsonb_build_object('code','stale');
  end if;
  select * into opening from private.player_exhibition_alerts
    where id=p_opening and exhibition_id=p_id and player=p_owner and kind='opening';
  if not found then return jsonb_build_object('code','stale'); end if;
  if opening.requested_at is not null then return jsonb_build_object('code','ok'); end if;

  insert into private.player_exhibition_alerts(exhibition_id,room_id,player,kind,opening_id)
  select p_id,p_room,m.profile_id,'request',opening.id from public.internal_conversation_participants m
    where m.conversation_id=p_room and m.profile_id<>p_owner
      and not exists(select from private.player_exhibition_entries e where e.exhibition_id=p_id and e.player=m.profile_id)
      and private.exhibition_alert_allowed(game,m.profile_id)
    on conflict do nothing;
  if not found then return jsonb_build_object('code','none'); end if;
  update private.player_exhibition_alerts set requested_at=now(),read_at=coalesce(read_at,now()) where id=opening.id;
  insert into public.team_chat_signals as signal(conversation_id) values(p_room)
    on conflict(conversation_id) do update set revision=signal.revision+1,changed_at=clock_timestamp();
  return jsonb_build_object('code','ok');
end $$;
revoke all on function public.native_request_exhibition_sub(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.native_request_exhibition_sub(uuid,uuid,uuid,uuid) to service_role;

create function private.player_exhibition_updates()
returns table(id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,
  conversation_id uuid,schedule_event_id uuid,read_at timestamptz,created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select a.id,a.player,'schedule',
    case a.kind when 'opening' then 'Exhibition spot opened' when 'request' then 'Sub needed' else 'Exhibition coming up' end,
    c.subject||' · '||case g.spots when 2 then 'Singles' else 'Doubles' end||' · '||
      to_char(g.starts_at at time zone 'America/Chicago','Dy Mon FMDD, FMHH12:MI AM')||' CT · '||
      (select count(*) from private.player_exhibition_entries e where e.exhibition_id=g.id and e.playing)||' of '||g.spots||' in',
    '/chats?room='||g.room_id||'&exhibition='||g.id,g.room_id,g.id,a.read_at,a.due_at
  from private.player_exhibition_alerts a
  join private.player_exhibitions g on g.id=a.exhibition_id
  join public.internal_conversations c on c.id=g.room_id
  left join private.player_exhibition_entries mine on mine.exhibition_id=g.id and mine.player=a.player
  where a.player=(select auth.uid()) and a.due_at<=now() and g.starts_at>now() and not g.cancelled
    and private.exhibition_alert_allowed(g,a.player)
    and case a.kind
      when 'reminder' then mine.playing
      when 'opening' then g.host=a.player and a.requested_at is null
      when 'request' then mine.player is null and exists(
        select from private.player_exhibition_alerts o where o.id=a.opening_id and o.exhibition_id=g.id and o.kind='opening')
    end
$$;
revoke all on function private.player_exhibition_updates() from public,anon,authenticated,service_role;
grant execute on function private.player_exhibition_updates() to authenticated;

do $view$
declare definition text := rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass), ';' || chr(10) || ' ');
begin
  execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
    || definition || ' union all select * from private.player_exhibition_updates()';
end $view$;

create function private.mark_exhibition_alerts_read(p_ids uuid[])
returns void language sql security definer set search_path='' as $$
  update private.player_exhibition_alerts a set read_at=now()
    where a.player=(select auth.uid()) and a.read_at is null and a.id=any(p_ids)
      and a.id in (select v.id from private.player_exhibition_updates() v)
$$;
revoke all on function private.mark_exhibition_alerts_read(uuid[]) from public,anon,authenticated,service_role;
grant execute on function private.mark_exhibition_alerts_read(uuid[]) to authenticated;

-- Read alongside the ordinary chat in one snapshot. Only expose the viewer's
-- own recent results, with the record for that exact singles or doubles matchup.
create or replace function public.native_chat_with_exhibitions(p_owner uuid,p_room uuid,p_before_at timestamptz,p_before_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  snapshot jsonb := public.native_player_chat_room_with_practice(p_owner,p_room,p_before_at,p_before_id);
  cards jsonb;
begin
  if snapshot->>'code' is distinct from 'ok' or snapshot#>>'{room,group}' is distinct from 'true' or
    p_before_at is not null or p_before_id is not null then return snapshot; end if;
  with games as (
    select g.*,o.id as opening,o.requested_at,mine.playing,mine.score,mine.partner,mine.won,
      array(select e.player from private.player_exhibition_entries e where e.exhibition_id=g.id and e.playing order by e.player) as roster
    from private.player_exhibitions g left join private.player_exhibition_entries mine on mine.exhibition_id=g.id and mine.player=p_owner
    left join private.player_exhibition_alerts o on o.exhibition_id=g.id and o.player=p_owner and o.kind='opening'
    where g.room_id=p_room and not g.cancelled and (g.starts_at>now() or mine.playing)
      and private.native_player_chat_account(g.host) and private.native_player_chat_unblocked(p_owner,g.host)
  ), visible as (
    select *,count(*) filter(where won) over matchup wins,count(*) filter(where not won) over matchup losses
    from games where starts_at>now() or (cardinality(roster)=spots and not exists(select 1 from unnest(roster) u
      where not private.native_player_chat_account(u) or not private.native_player_chat_unblocked(p_owner,u)))
    window matchup as (partition by roster,partner)
    order by starts_at desc,id limit 6
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',g.id,'startsAt',g.starts_at,'upcoming',g.starts_at>now(),'clubId',g.club,'spots',g.spots,
    'opening',case when g.starts_at>now() and g.host=p_owner then g.opening end,
    'requested',g.starts_at>now() and g.host=p_owner and g.requested_at is not null,
    'playing',g.playing,'count',cardinality(g.roster),'players',(
      select coalesce(jsonb_agg(jsonb_build_object('id',e.player,'name',private.native_player_chat_name(e.player)) order by e.replied_at,e.player),'[]'::jsonb)
      from private.player_exhibition_entries e where e.exhibition_id=g.id and e.playing
        and private.native_player_chat_account(e.player) and private.native_player_chat_unblocked(p_owner,e.player)),
    'result',case when g.score is not null then jsonb_build_object('score',g.score,'partner',g.partner,'wins',g.wins,'losses',g.losses) end
  ) order by g.starts_at desc,g.id),'[]'::jsonb) into cards from visible g;
  return jsonb_set(snapshot,'{room,exhibitions}',cards);
end;
$$;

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
  perform private.mark_exhibition_alerts_read(p_ids);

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
