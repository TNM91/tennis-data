begin;
set local lock_timeout = '5s';

create table private.native_team_assignment_reminders (
  room_id uuid not null references public.internal_conversations(id) on delete cascade,
  revision uuid not null,
  lineup_version uuid not null,
  request_id uuid not null,
  actor_id uuid references public.profiles(id) on delete set null,
  team text not null,
  league text not null,
  flight text not null,
  href text not null,
  notification_ids uuid[] not null check (cardinality(notification_ids) between 1 and 100),
  primary key (room_id, revision, lineup_version)
);
alter table private.native_team_assignment_reminders enable row level security;
revoke all on private.native_team_assignment_reminders from public, anon, authenticated, service_role;

create function private.native_team_reminder_members(
  p_owner uuid, p_room uuid, p_team text, p_league text, p_flight text
) returns table (id uuid, name text)
language sql stable security invoker set search_path = ''
as $$
  with roster as (
    select member.profile_id, member.muted
    from public.internal_conversation_participants member
    where member.conversation_id = p_room
    order by member.profile_id <> p_owner, member.profile_id
    limit 100
  )
  select roster.profile_id, coalesce(nullif(left(btrim(regexp_replace(profile.message_display_name, '[[:cntrl:]]', '', 'g')), 100), ''),
    'Teammate ' || upper(right(roster.profile_id::text, 4)))
  from roster
  join public.profiles profile on profile.id = roster.profile_id
  left join public.internal_notification_preferences prefs on prefs.profile_id = roster.profile_id
  where roster.profile_id <> p_owner and not roster.muted and coalesce(prefs.schedule_alerts_enabled, true)
    and exists (
      select 1 from public.team_profile_links link where link.profile_user_id = roster.profile_id
        and link.team_name = p_team and link.league_name = p_league and link.flight = p_flight
        and link.status = 'accepted' and link.archived_at is null and link.source_type in ('manual_invite', 'tiq_entry')
    )
    and not exists (
      select 1 from public.team_room_member_removals removal where removal.conversation_id = p_room and removal.profile_id = roster.profile_id
    )
    and not exists (
      select 1 from public.team_chat_blocks block
      where (block.owner_user_id = roster.profile_id and block.blocked_user_id = p_owner)
         or (block.owner_user_id = p_owner and block.blocked_user_id = roster.profile_id)
    );
$$;
revoke all on function private.native_team_reminder_members(uuid,uuid,text,text,text) from public, anon, authenticated, service_role;

create or replace function private.native_team_match_reminder_members(
  p_owner uuid, p_room uuid, p_team text, p_league text, p_flight text, p_revision uuid
) returns table (id uuid, name text)
language sql stable security invoker set search_path = ''
as $$
  select member.id, member.name
  from private.native_team_reminder_members(p_owner,p_room,p_team,p_league,p_flight) member
  where not exists (
    select 1 from public.native_team_fixture_replies reply
    where reply.room_id = p_room and reply.fixture_revision = p_revision and reply.profile_id = member.id
  );
$$;

create function private.native_team_assignment_reminder_members(
  p_owner uuid, p_room uuid, p_team text, p_league text, p_flight text, p_revision uuid, p_lineup_version uuid, p_players jsonb
) returns table (id uuid, name text)
language sql stable security invoker set search_path = ''
as $$
  select member.id, member.name
  from private.native_team_reminder_members(p_owner,p_room,p_team,p_league,p_flight) member
  where p_players ? member.id::text
    and not exists (
      select 1 from public.native_team_fixture_replies reply
      where reply.room_id = p_room and reply.fixture_revision = p_revision and reply.profile_id = member.id and reply.choice = 'out'
    )
    and not exists (
      select 1 from public.native_team_lineup_replies reply
      where reply.room_id = p_room and reply.fixture_revision = p_revision
        and reply.lineup_version = p_lineup_version and reply.profile_id = member.id
    );
$$;
revoke all on function private.native_team_assignment_reminder_members(uuid,uuid,text,text,text,uuid,uuid,jsonb)
  from public, anon, authenticated, service_role;

create function public.native_team_assignment_reminder(
  p_owner uuid, p_room uuid, p_team text, p_league text, p_flight text, p_revision uuid,
  p_lineup_version uuid, p_href text, p_request uuid default null, p_recipients uuid[] default null
) returns jsonb
language plpgsql security definer set search_path = '' set lock_timeout = '3s'
as $$
declare
  slot public.native_team_next_fixtures%rowtype;
  previous private.native_team_assignment_reminders%rowtype;
  saved uuid[];
begin
  if p_owner is null or p_room is null or p_revision is null or p_lineup_version is null
    or p_team is null or p_league is null or p_flight is null
    or length(btrim(p_team)) not between 1 and 160 or length(btrim(p_league)) not between 1 and 160
    or length(p_flight) > 120 or p_href is null or length(p_href) > 1800
    or p_href not like '/team-room?team=%&league=%&flight=%&matchReminder=' || p_revision::text || '&lineupVersion=' || p_lineup_version::text
    or (p_request is null and p_recipients is not null)
    or (p_request is not null and (
      coalesce(cardinality(p_recipients), 0) not between 1 and 100
      or cardinality(p_recipients) <> (select count(distinct id) from unnest(p_recipients) ids(id))
    )) then return jsonb_build_object('status', 400); end if;

  -- Fixture edits, publication and player replies lock this same room.
  if p_request is not null then
    perform 1 from public.internal_conversations where id = p_room for update;
  end if;
  if not exists (
    select 1 from public.internal_conversations room
    join public.internal_conversation_participants member on member.conversation_id = room.id and member.profile_id = p_owner
    join public.team_profile_links link on link.profile_user_id = member.profile_id
    where room.id = p_room and room.status = 'open' and room.related_entity_type = 'team_room'
      and room.related_entity_id = concat_ws('__', btrim(regexp_replace(lower(p_team), '[^a-z0-9]+', ' ', 'g')),
        btrim(regexp_replace(lower(p_league), '[^a-z0-9]+', ' ', 'g')), btrim(regexp_replace(lower(p_flight), '[^a-z0-9]+', ' ', 'g')))
      and link.team_name = p_team and link.league_name = p_league and link.flight = p_flight
      and link.status = 'accepted' and link.archived_at is null and link.source_type in ('manual_invite', 'tiq_entry')
      and (case when cardinality(link.team_roles) > 0 then link.team_roles else array[link.team_role] end)
        && array['captain', 'co_captain']::text[]
      and not exists (
        select 1 from public.team_room_member_removals removal
        where removal.conversation_id = room.id and removal.profile_id = p_owner
      )
  ) then return jsonb_build_object('status', 403); end if;

  select * into previous from private.native_team_assignment_reminders
  where room_id = p_room and revision = p_revision and lineup_version = p_lineup_version;
  if p_request is not null and previous.request_id = p_request and previous.actor_id = p_owner
    and previous.href = p_href then
    return jsonb_build_object('status', 200, 'count', cardinality(previous.notification_ids));
  end if;

  select * into slot from public.native_team_next_fixtures where room_id = p_room and revision = p_revision;
  if slot.fixture is null or slot.published_lineup->>'version' is distinct from p_lineup_version::text
    or coalesce(slot.fixture->>'timeZone', '') = '' or slot.fixture->>'date' is null
    or (case when coalesce(slot.fixture->>'time','') = '' then
      (slot.fixture->>'date')::date < (now() at time zone (slot.fixture->>'timeZone'))::date
    else ((slot.fixture->>'date')::date + (slot.fixture->>'time')::time) at time zone (slot.fixture->>'timeZone') < now()
    end) then return jsonb_build_object('status', 409); end if;

  if p_request is null then
    return jsonb_build_object('status', 200, 'alreadySent', previous.request_id is not null, 'recipients',
      case when previous.request_id is not null then '[]'::jsonb else (
        select coalesce(jsonb_agg(jsonb_build_object('id', recipient.id, 'name', recipient.name)
          order by recipient.name, recipient.id), '[]'::jsonb)
        from private.native_team_assignment_reminder_members(p_owner,p_room,p_team,p_league,p_flight,
          p_revision,p_lineup_version,slot.published_lineup->'names') recipient
      ) end);
  end if;
  if previous.request_id is not null then return jsonb_build_object('status', 409); end if;

  with notifications as (
    insert into public.internal_notifications (
      recipient_profile_id, actor_user_id, notification_type, title, body, href, conversation_id
    )
    select recipient.id, p_owner, 'schedule', 'Court assignment reminder',
      'Review your court for the match vs ' || (slot.fixture->>'opponent') || ' on ' ||
        to_char((slot.fixture->>'date')::date, 'FMMonth FMDD') || '.',
      p_href, p_room
    from private.native_team_assignment_reminder_members(p_owner,p_room,p_team,p_league,p_flight,
      p_revision,p_lineup_version,slot.published_lineup->'names') recipient
    where recipient.id = any(p_recipients)
    returning id
  )
  select array_agg(id) into saved from notifications;
  if saved is null then return jsonb_build_object('status', 409); end if;
  insert into private.native_team_assignment_reminders
    values (p_room,p_revision,p_lineup_version,p_request,p_owner,p_team,p_league,p_flight,p_href,saved);
  return jsonb_build_object('status', 200, 'count', cardinality(saved));
end;
$$;
revoke all on function public.native_team_assignment_reminder(uuid,uuid,text,text,text,uuid,uuid,text,uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.native_team_assignment_reminder(uuid,uuid,text,text,text,uuid,uuid,text,uuid,uuid[]) to service_role;

create function private.native_team_assignment_reminder_updates()
returns table (
  id uuid, recipient_profile_id uuid, notification_type text, title text, body text, href text,
  conversation_id uuid, schedule_event_id uuid, read_at timestamptz, created_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select n.id, n.recipient_profile_id, n.notification_type, n.title, n.body, n.href,
    n.conversation_id, n.schedule_event_id, n.read_at, n.created_at
  from public.internal_notifications n
  join public.native_team_next_fixtures fixture on fixture.room_id = n.conversation_id and fixture.fixture is not null
  join private.native_team_assignment_reminders sent on sent.room_id = fixture.room_id and sent.revision = fixture.revision
    and n.id = any(sent.notification_ids) and n.href = sent.href and n.actor_user_id = sent.actor_id
  join public.internal_conversations room on room.id = sent.room_id and room.status = 'open' and room.related_entity_type = 'team_room'
  join public.internal_conversation_participants member on member.conversation_id = room.id and member.profile_id = n.recipient_profile_id
  where n.recipient_profile_id = (select auth.uid()) and n.notification_type = 'schedule'
    and exists (
      select 1 from public.team_profile_links link where link.profile_user_id = n.recipient_profile_id
        and link.team_name = sent.team and link.league_name = sent.league and link.flight = sent.flight
        and link.status = 'accepted' and link.archived_at is null and link.source_type in ('manual_invite', 'tiq_entry')
    )
    and not exists (
      select 1 from public.team_room_member_removals removal where removal.conversation_id = room.id and removal.profile_id = n.recipient_profile_id
    )
    and not exists (
      select 1 from public.team_chat_blocks block
      where (block.owner_user_id = n.recipient_profile_id and block.blocked_user_id = n.actor_user_id)
         or (block.owner_user_id = n.actor_user_id and block.blocked_user_id = n.recipient_profile_id)
    );
$$;
revoke all on function private.native_team_assignment_reminder_updates() from public, anon, authenticated;
grant execute on function private.native_team_assignment_reminder_updates() to authenticated;

do $$
declare definition text := rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass), ';' || chr(10) || ' ');
begin
  execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
    || definition || ' union all select * from private.native_team_assignment_reminder_updates()';
end;
$$;
notify pgrst, 'reload schema';
commit;
