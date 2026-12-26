begin;
set local lock_timeout = '5s';

-- A single, revocable seat for this fixture only. No team roles are modified.
create table private.native_team_lineup_editors (
  room_id uuid primary key references public.native_team_next_fixtures(room_id) on delete cascade,
  revision uuid not null,
  grant_id uuid not null,
  captain_id uuid not null,
  editor_id uuid,
  edit_version uuid,
  changed_courts integer[],
  check (captain_id <> editor_id),
  foreign key (room_id,captain_id) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade,
  foreign key (room_id,editor_id) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
alter table private.native_team_lineup_editors enable row level security;
revoke all on private.native_team_lineup_editors from public,anon,authenticated,service_role;

create function private.end_match_lineup_access() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='native_team_next_fixtures' then
    delete from private.native_team_lineup_editors where room_id=new.room_id;
  else
    delete from private.native_team_lineup_editors where room_id=new.conversation_id and new.profile_id in (captain_id,editor_id);
  end if;
  return new;
end
$$;
revoke all on function private.end_match_lineup_access() from public,anon,authenticated,service_role;
create trigger end_lineup_on_reschedule after update of revision,fixture on public.native_team_next_fixtures
  for each row when (old.revision is distinct from new.revision or new.fixture is null)
  execute function private.end_match_lineup_access();
create trigger end_lineup_on_removal after insert or update on public.team_room_member_removals
  for each row execute function private.end_match_lineup_access();

create function public.native_match_lineup_access(
 p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,p_revision uuid,p_change jsonb
) returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
  op text:=p_change->>'kind';
  permission private.native_team_lineup_editors%rowtype;
  fixture public.native_team_next_fixtures%rowtype;
  target uuid;
  lead boolean:=false;
  manager boolean:=false;
  managers uuid[];
  delegated boolean:=false;
  players uuid[];
  players_in_scope uuid[];
  names jsonb;
  version uuid;
  courts jsonb;
  changed integer[];
  plan jsonb;
begin
  if op is null or op not in ('read','set','save') or p_owner is null or p_revision is null then
    return '{"status":400}';
  end if;
  -- Serialize with the regular captain save, publish and fixture writers.
  if op <> 'read' then
    perform 1 from public.internal_conversations where id=p_room for update;
  end if;
  if not exists(select 1 from public.internal_conversations where id=p_room and status='open'
    and related_entity_type='team_room' and related_entity_id=concat_ws('__',
      btrim(regexp_replace(lower(p_team),'[^a-z0-9]+',' ','g')),
      btrim(regexp_replace(lower(p_league),'[^a-z0-9]+',' ','g')),
      btrim(regexp_replace(lower(p_flight),'[^a-z0-9]+',' ','g')))) then return '{"status":403}'; end if;
  select * into fixture from public.native_team_next_fixtures where room_id=p_room and revision=p_revision;
  if fixture.fixture is null then return '{"status":409}'; end if;
  select * into permission from private.native_team_lineup_editors where room_id=p_room and revision=p_revision;
  if op='set' then target:=(p_change->>'editor')::uuid; end if;
  if op='save' then
    courts:=p_change->'courts';
    version:=(p_change->>'version')::uuid;
    if version is null or version::text=p_change->>'expected' or jsonb_typeof(courts) is distinct from 'array'
      or jsonb_array_length(courts) not between 1 and 30 or exists(
        select from jsonb_array_elements(courts) c where jsonb_typeof(c->'players') is distinct from 'array'
        or jsonb_array_length(c->'players')<>case c->>'format' when 'singles' then 1 when 'doubles' then 2 else -1 end
      ) then return '{"status":400}'; end if;
    select array_agg(id::uuid) into players from jsonb_array_elements(courts) c,
      lateral jsonb_array_elements_text(c->'players') p(id);
    if cardinality(players)<>(select count(distinct id) from unnest(players) p(id)) then return '{"status":400}'; end if;
    perform 1 from public.profiles where id=any(players) order by id for key share;
  end if;

  -- Revalidate both ends of a grant, including on every delegated write.
  with eligible as (
    select l.profile_user_id id,coalesce(l.team_roles,array[l.team_role]) roles
    from public.team_profile_links l join public.internal_conversation_participants m
      on m.conversation_id=p_room and m.profile_id=l.profile_user_id
    where l.team_name=p_team and l.league_name=p_league and l.flight=p_flight
      and l.source_type in ('manual_invite','tiq_entry') and l.status='accepted' and l.archived_at is null
      and (l.profile_user_id in (p_owner,target,permission.captain_id,permission.editor_id) or l.profile_user_id=any(players)
        or (op='read' and coalesce(l.team_roles,array[l.team_role]) && array['captain','co_captain']))
      and not exists(select from public.team_room_member_removals r where r.conversation_id=p_room and r.profile_id=l.profile_user_id)
    for share of m,l
  )
  select array_agg(distinct id),array_agg(distinct id) filter (where roles && array['captain','co_captain']),
    coalesce(bool_or(id=p_owner and 'captain'=any(roles)),false),
    coalesce(bool_or(id=p_owner and roles && array['captain','co_captain']),false),
    coalesce(bool_or(id=permission.captain_id and 'captain'=any(roles)),false)
    into strict players_in_scope,managers,lead,manager,delegated from eligible;
  if players_in_scope is null or not p_owner=any(players_in_scope) then return '{"status":403}'; end if;
  delegated:=delegated and permission.editor_id is not null and permission.editor_id=any(players_in_scope)
    and not permission.editor_id=any(managers);
  if op='read' then
    if not manager and (not delegated or p_owner<>permission.editor_id) then return '{"status":200}'; end if;
    return jsonb_build_object('status',200,'access',jsonb_build_object(
      'mode',case when lead then 'lead' when manager then 'captain' else 'editor' end,
      'managers',case when lead then managers else '{}'::uuid[] end,
      'stamp',permission.grant_id,'editor',case when delegated then permission.editor_id end,
      'edited',case when delegated then permission.edit_version end,
      'changes',case when delegated then permission.changed_courts end));
  end if;
  if op='set' then
    if not lead or target=p_owner or (target is not null and not target=any(players_in_scope)) then return '{"status":403}'; end if;
    if target=any(managers) then return '{"status":409}'; end if;
    if permission.grant_id::text is distinct from p_change->>'stamp' then return '{"status":409}'; end if;
    insert into private.native_team_lineup_editors(room_id,revision,grant_id,captain_id,editor_id)
    values(p_room,p_revision,gen_random_uuid(),p_owner,target)
    on conflict(room_id) do update set revision=p_revision,grant_id=excluded.grant_id,
      captain_id=p_owner,editor_id=target,edit_version=null,changed_courts=null;
    return '{"status":200}';
  end if;
  if not delegated or manager or permission.editor_id<>p_owner or permission.grant_id::text is distinct from p_change->>'stamp'
    then return '{"status":403}'; end if;
  if fixture.lineup->>'version'=version::text and permission.edit_version=version and fixture.lineup->'courts'=courts then
    return '{"status":200}';
  end if;
  if fixture.lineup->>'version' is distinct from p_change->>'expected'
    or not players <@ players_in_scope or exists(select from public.native_team_fixture_replies
      where room_id=p_room and fixture_revision=p_revision and profile_id=any(players) and choice='out')
    then return '{"status":409}'; end if;
  select jsonb_object_agg(id::text,coalesce(nullif(left(btrim(regexp_replace(message_display_name,'[[:cntrl:]]','','g')),50),''),
    'Teammate '||upper(right(id::text,4)))) into names from public.profiles where id=any(players);
  if names is null or (select count(*) from jsonb_object_keys(names))<>cardinality(players) then return '{"status":409}'; end if;
  select array_agg(i+1 order by i) into changed from generate_series(0,
    greatest(jsonb_array_length(courts),jsonb_array_length(fixture.lineup->'courts'))-1) i
    where courts->i is distinct from fixture.lineup->'courts'->i;
  plan:=jsonb_build_object('version',version,'courts',courts,'names',names,'publication_intent',false);
  if fixture.lineup ? 'tactics' then plan:=plan||jsonb_build_object('tactics',fixture.lineup->'tactics'); end if;
  -- Never publish, change confirmations, send alerts or return the captain's tactics board.
  update public.native_team_next_fixtures set lineup=plan where room_id=p_room and revision=p_revision;
  update private.native_team_lineup_editors set edit_version=version,changed_courts=changed where room_id=p_room;
  return '{"status":200}';
end;
$$;
revoke all on function public.native_match_lineup_access(uuid,uuid,text,text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_match_lineup_access(uuid,uuid,text,text,text,uuid,jsonb) to service_role;
do $catalog$
begin
  if public.account_erasure_catalog_ready() is distinct from true then
    raise exception 'Check account erasure catalog before enabling match editors';
  end if;
end $catalog$;
notify pgrst,'reload schema';
commit;
