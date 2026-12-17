begin;
set local lock_timeout = '5s';

create table private.native_team_court_check_ins (
  room_id uuid not null references public.native_team_next_fixtures(room_id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  fixture_revision uuid not null,
  lineup_version uuid not null,
  operation_id uuid not null,
  choice text not null check (choice in ('on_my_way', 'here', 'running_late')),
  notification_ids uuid[] not null default '{}',
  primary key (room_id, profile_id),
  foreign key (room_id, profile_id) references public.internal_conversation_participants(conversation_id, profile_id) on delete cascade
);
alter table private.native_team_court_check_ins enable row level security;
revoke all on private.native_team_court_check_ins from public, anon, authenticated, service_role;

create function private.clear_native_team_court_check_ins() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.revision is distinct from old.revision or new.published_lineup->>'version' is distinct from old.published_lineup->>'version' then
    delete from private.native_team_court_check_ins where room_id = new.room_id;
  end if;
  return new;
end;
$$;
revoke all on function private.clear_native_team_court_check_ins() from public, anon, authenticated, service_role;
create trigger native_team_court_check_in_match_change after update of revision, published_lineup on public.native_team_next_fixtures
for each row execute function private.clear_native_team_court_check_ins();

create function public.native_team_court_check_in(
  p_owner uuid, p_room uuid, p_team text, p_league text, p_flight text, p_captain boolean,
  p_revision uuid default null, p_version uuid default null, p_operation uuid default null,
  p_expected uuid default null, p_choice text default null, p_href text default null
) returns jsonb language plpgsql security definer set search_path = '' set lock_timeout = '3s' as $$
declare
  slot public.native_team_next_fixtures%rowtype;
  prior private.native_team_court_check_ins%rowtype;
  captain boolean;
  alerts uuid[] := '{}';
  own jsonb;
  team jsonb;
  court_label text;
begin
  if p_owner is null or p_room is null or p_team is null or p_league is null or p_flight is null
    or (p_revision is null) <> (p_version is null)
    or (p_operation is null and (p_expected is not null or p_choice is not null or p_href is not null))
    or (p_operation is not null and (p_revision is null or p_operation = p_expected or p_choice is null
      or p_choice not in ('on_my_way','here','running_late') or p_href is null or length(p_href) > 1800
      or p_href not like '/team-room?team=%&league=%&flight=%&room=' || p_room::text || '&checkIn=' || p_revision::text
        || '&lineupVersion=' || p_version::text || '&player=' || p_owner::text)) then
    return jsonb_build_object('status', 400);
  end if;
  if p_operation is not null then
    -- Serialize check-ins with publication, schedule writes, and other check-ins.
    perform 1 from public.internal_conversations where id = p_room for update;
  end if;
  select coalesce(p_captain and bool_or((case when cardinality(link.team_roles)>0 then link.team_roles
    else array[link.team_role] end) && array['captain','co_captain']::text[]), false) into captain
  from public.internal_conversations room
  join public.internal_conversation_participants participant on participant.conversation_id=room.id and participant.profile_id=p_owner
  join public.team_profile_links link on link.profile_user_id=p_owner and link.team_name=p_team and link.league_name=p_league
    and link.flight=p_flight and link.status='accepted' and link.archived_at is null and link.source_type in ('manual_invite','tiq_entry')
  where room.id=p_room and room.status='open' and room.related_entity_type='team_room'
    and room.related_entity_id=concat_ws('__', btrim(regexp_replace(lower(p_team),'[^a-z0-9]+',' ','g')),
      btrim(regexp_replace(lower(p_league),'[^a-z0-9]+',' ','g')), btrim(regexp_replace(lower(p_flight),'[^a-z0-9]+',' ','g')))
    and not exists (select 1 from public.team_room_member_removals r where r.conversation_id=p_room and r.profile_id=p_owner)
  having count(*) > 0;
  if not found then return jsonb_build_object('status', 403); end if;

  select * into slot from public.native_team_next_fixtures where room_id=p_room;
  -- Keep the same day available after the scheduled start in the venue time zone.
  if slot.fixture is null or slot.published_lineup is null
      or (slot.fixture->>'date')::date < (now() at time zone (slot.fixture->>'timeZone'))::date then
    if p_revision is not null then return jsonb_build_object('status', 409); end if;
    return jsonb_build_object('status', 200, 'snapshot', null);
  end if;
  if p_revision is not null and (slot.revision <> p_revision or slot.published_lineup->>'version' is distinct from p_version::text) then
    return jsonb_build_object('status', 409);
  end if;

  if p_operation is not null then
    select (case court->>'format' when 'singles' then 'Singles ' else 'Doubles ' end) ||
      (select count(*) from jsonb_array_elements(slot.published_lineup->'courts') with ordinality as other(item, idx)
       where other.idx <= row.idx and other.item->>'format'=row.court->>'format')
    into court_label from jsonb_array_elements(slot.published_lineup->'courts') with ordinality as row(court, idx)
    where row.court->'players' ? p_owner::text;
    if court_label is null then return jsonb_build_object('status', 409); end if;
    select * into prior from private.native_team_court_check_ins where room_id=p_room and profile_id=p_owner
      and fixture_revision=p_revision and lineup_version=p_version;
    if prior.operation_id = p_operation then
      if prior.choice <> p_choice then return jsonb_build_object('status', 409); end if;
    else
      if prior.operation_id is distinct from p_expected then return jsonb_build_object('status', 409); end if;
      if p_choice = 'running_late' then
        if prior.choice = 'running_late' then
          alerts := prior.notification_ids;
        else
          with sent as (
            insert into public.internal_notifications (recipient_profile_id, actor_user_id, notification_type, title, body, href, conversation_id)
            select recipient.id, p_owner, 'schedule', 'Player running late', (slot.published_lineup->'names'->>p_owner::text)
              || ' is running late for ' || court_label || '.', p_href, p_room
            from private.native_team_reminder_members(p_owner,p_room,p_team,p_league,p_flight) recipient
            where exists (select 1 from public.team_profile_links link where link.profile_user_id=recipient.id
              and link.team_name=p_team and link.league_name=p_league and link.flight=p_flight and link.status='accepted'
              and link.archived_at is null and link.source_type in ('manual_invite','tiq_entry')
              and (case when cardinality(link.team_roles)>0 then link.team_roles else array[link.team_role] end)
                && array['captain','co_captain']::text[])
            returning id
          ) select coalesce(array_agg(id), '{}') into alerts from sent;
        end if;
      end if;
      insert into private.native_team_court_check_ins (room_id,profile_id,fixture_revision,lineup_version,operation_id,choice,notification_ids)
      values (p_room,p_owner,p_revision,p_version,p_operation,p_choice,alerts)
      on conflict (room_id,profile_id) do update set fixture_revision=excluded.fixture_revision,
        lineup_version=excluded.lineup_version,operation_id=excluded.operation_id,choice=excluded.choice,notification_ids=excluded.notification_ids;
    end if;
  end if;

  select jsonb_build_object('id',operation_id,'status',choice) into own
    from private.native_team_court_check_ins where room_id=p_room and profile_id=p_owner
      and fixture_revision=slot.revision and lineup_version::text=slot.published_lineup->>'version';
  if captain then
    select coalesce(jsonb_agg(jsonb_build_object('player', c.profile_id, 'status', c.choice) order by c.profile_id), '[]'::jsonb) into team
    from private.native_team_court_check_ins c
    where c.room_id=p_room and c.fixture_revision=slot.revision and c.lineup_version::text=slot.published_lineup->>'version'
      and (slot.published_lineup->'names') ? c.profile_id::text
      and exists (select 1 from public.team_profile_links link where link.profile_user_id=c.profile_id and link.team_name=p_team
        and link.league_name=p_league and link.flight=p_flight and link.status='accepted' and link.archived_at is null
        and link.source_type in ('manual_invite','tiq_entry'))
      and not exists (select 1 from public.team_room_member_removals r where r.conversation_id=p_room and r.profile_id=c.profile_id);
  end if;
  return jsonb_build_object('status',200,'snapshot',jsonb_build_object('revision',slot.revision,'match',slot.fixture,'lineup',slot.published_lineup,
    'arrivals',jsonb_build_object('own',own) || case when captain then jsonb_build_object('team',team) else '{}'::jsonb end));
end;
$$;
revoke all on function public.native_team_court_check_in(uuid,uuid,text,text,text,boolean,uuid,uuid,uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.native_team_court_check_in(uuid,uuid,text,text,text,boolean,uuid,uuid,uuid,uuid,text,text) to service_role;

create function private.native_team_court_check_in_updates() returns table (
  id uuid, recipient_profile_id uuid, notification_type text, title text, body text, href text,
  conversation_id uuid, schedule_event_id uuid, read_at timestamptz, created_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select n.id,n.recipient_profile_id,n.notification_type,n.title,n.body,n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
  from public.internal_notifications n
  join private.native_team_court_check_ins c on c.room_id=n.conversation_id and n.id=any(c.notification_ids)
    and c.profile_id=n.actor_user_id and c.choice='running_late'
  join public.native_team_next_fixtures slot on slot.room_id=c.room_id and slot.revision=c.fixture_revision
    and slot.published_lineup->>'version'=c.lineup_version::text
  join public.internal_conversations room on room.id=c.room_id and room.status='open' and room.related_entity_type='team_room'
  join public.internal_conversation_participants m on m.conversation_id=c.room_id and m.profile_id=n.recipient_profile_id
  where n.recipient_profile_id=(select auth.uid()) and n.notification_type='schedule'
    and (slot.fixture->>'date')::date >= (now() at time zone (slot.fixture->>'timeZone'))::date
    and exists (select 1 from public.team_profile_links l where l.profile_user_id=n.recipient_profile_id and l.status='accepted'
      and l.archived_at is null and l.source_type in ('manual_invite','tiq_entry')
      and room.related_entity_id=concat_ws('__', btrim(regexp_replace(lower(l.team_name),'[^a-z0-9]+',' ','g')),
        btrim(regexp_replace(lower(l.league_name),'[^a-z0-9]+',' ','g')), btrim(regexp_replace(lower(l.flight),'[^a-z0-9]+',' ','g')))
      and (case when cardinality(l.team_roles)>0 then l.team_roles else array[l.team_role] end) && array['captain','co_captain']::text[])
    and exists (select 1 from public.team_profile_links l where l.profile_user_id=c.profile_id and l.status='accepted'
      and l.archived_at is null and l.source_type in ('manual_invite','tiq_entry')
      and room.related_entity_id=concat_ws('__', btrim(regexp_replace(lower(l.team_name),'[^a-z0-9]+',' ','g')),
        btrim(regexp_replace(lower(l.league_name),'[^a-z0-9]+',' ','g')), btrim(regexp_replace(lower(l.flight),'[^a-z0-9]+',' ','g'))))
    and not exists (select 1 from public.team_room_member_removals r where r.conversation_id=room.id and r.profile_id in (n.recipient_profile_id,c.profile_id))
    and not exists (select 1 from public.team_chat_blocks b where (b.owner_user_id=n.recipient_profile_id and b.blocked_user_id=c.profile_id)
      or (b.owner_user_id=c.profile_id and b.blocked_user_id=n.recipient_profile_id));
$$;
revoke all on function private.native_team_court_check_in_updates() from public, anon, authenticated;
grant execute on function private.native_team_court_check_in_updates() to authenticated;

do $$
declare definition text := rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass), ';' || chr(10) || ' ');
begin
  execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
    || definition || ' union all select * from private.native_team_court_check_in_updates()';
  if not public.account_erasure_catalog_ready() then raise exception 'Check-in erasure catalog did not validate'; end if;
end;
$$;
notify pgrst, 'reload schema';
commit;
