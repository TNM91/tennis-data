begin;
set local lock_timeout='5s';
create table private.native_schedule_acknowledgements(
 owner_id uuid not null references auth.users(id) on delete cascade,
 source text not null check(source in('practice','league','tournament')),
 resource text not null check(length(resource) between 1 and 160),
 schedule_digest text not null check(schedule_digest ~ '^[a-f0-9]{32}$'),
 acknowledged_at timestamptz not null default clock_timestamp(),
 primary key(owner_id,source,resource)
);
alter table private.native_schedule_acknowledgements enable row level security;
revoke all on private.native_schedule_acknowledgements from public,anon,authenticated,service_role;
create index native_schedule_acknowledgements_resource on private.native_schedule_acknowledgements(source,resource);

create function private.native_practice_ack_member(p_actor uuid,p_room uuid,p_team text,p_league text,p_flight text) returns boolean
language sql stable set search_path='' as $$
 select p_actor is not null and 1=(select count(*) from public.team_profile_links l where l.profile_user_id=p_actor
  and l.normalized_team_name=btrim(regexp_replace(lower(p_team),'[^a-z0-9]+',' ','g')) and l.league_name=p_league and l.flight=p_flight and l.status='accepted' and l.archived_at is null)
  and exists(select 1 from public.internal_conversation_participants p where p.conversation_id=p_room and p.profile_id=p_actor)
  and not exists(select 1 from public.team_room_member_removals r where r.conversation_id=p_room and r.profile_id=p_actor)
  and not exists(select 1 from public.account_deletion_requests d where d.account_id=p_actor and d.automatic_consent);
$$;
revoke all on function private.native_practice_ack_member(uuid,uuid,text,text,text) from public,anon,authenticated,service_role;

create function public.native_schedule_acknowledgement(p_actor uuid,p_source text,p_resource text,p_action text default 'read',p_expected text default null,p_scope jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=''
set lock_timeout='3s' set statement_timeout='10s' as $$
declare e public.internal_schedule_events; room public.internal_conversations; inv public.captain_practice_invites;
 self public.captain_practice_invitees; f public.tiq_league_schedule_items; l public.tiq_leagues;
 d public.tiq_tournaments; root public.tiq_tournaments; stored private.native_schedule_acknowledgements;
 snapshot jsonb; eligible jsonb:='[]'; groups jsonb:='[]'; result jsonb; round_rows jsonb:='[]'; row record;
 v_team text; v_league text; v_flight text; scope_id text; title text; binding text:=''; digest text; manager boolean:=false; can_ack boolean:=false; is_open boolean:=false; count_rows integer;
begin
 if p_actor is null or p_source is null or p_source not in('practice','league','tournament') or p_resource is null or length(p_resource) not between 1 and 160
  or p_action is null or p_action not in('read','ack') or jsonb_typeof(p_scope) is distinct from 'object' or octet_length(p_scope::text)>4096 then return jsonb_build_object('code','invalid'); end if;
 perform 1 from auth.users where id=p_actor for key share;
 if not found or not exists(select 1 from public.profiles where id=p_actor) or exists(select 1 from public.account_deletion_requests where account_id=p_actor and automatic_consent) then return jsonb_build_object('code','missing'); end if;
 if p_source='practice' then
  if p_resource!~'^[a-f0-9-]{36}$' then return jsonb_build_object('code','invalid'); end if;
  select * into e from public.internal_schedule_events where id=p_resource::uuid and event_type='captain_practice';
  if not found then return jsonb_build_object('code','missing'); end if;
  v_team:=e.metadata->>'teamName';v_league:=e.metadata->>'leagueName';v_flight:=e.metadata->>'flight';
  scope_id:=concat_ws('__',btrim(regexp_replace(lower(v_team),'[^a-z0-9]+',' ','g')),btrim(regexp_replace(lower(v_league),'[^a-z0-9]+',' ','g')),btrim(regexp_replace(lower(v_flight),'[^a-z0-9]+',' ','g')));
  select * into room from public.internal_conversations where related_entity_type='team_room' and related_entity_id=scope_id for share;
  if room.id is null or room.status='closed' or v_league is distinct from 'Private team '||room.id::text or not private.native_practice_ack_member(p_actor,room.id,v_team,v_league,v_flight) then return jsonb_build_object('code','forbidden'); end if;
  select * into e from public.internal_schedule_events where id=p_resource::uuid for update;
  if e.metadata->>'teamName' is distinct from v_team or e.metadata->>'leagueName' is distinct from v_league or e.metadata->>'flight' is distinct from v_flight then return jsonb_build_object('code','stale');end if;
  select * into inv from public.captain_practice_invites where event_id=e.id and created_by_user_id=e.created_by_user_id;
  if not found then return jsonb_build_object('code','missing'); end if;
  if (select count(*) from public.captain_practice_invitees where event_id=e.id and invite_id=inv.id and profile_id=p_actor)>1 then return jsonb_build_object('code','forbidden'); end if;
  select * into self from public.captain_practice_invitees where event_id=e.id and invite_id=inv.id and profile_id=p_actor for share;
  manager:=e.created_by_user_id=p_actor and exists(select 1 from public.team_profile_links link where link.profile_user_id=p_actor and link.normalized_team_name=btrim(regexp_replace(lower(v_team),'[^a-z0-9]+',' ','g')) and link.league_name=v_league and link.flight=v_flight and link.status='accepted' and link.archived_at is null and (case when cardinality(link.team_roles)>0 then link.team_roles else array[link.team_role] end)&&array['captain','co_captain']);
  can_ack:=self.id is not null;
  if not manager and not can_ack then return jsonb_build_object('code','forbidden'); end if;
  title:=e.title;binding:=coalesce(self.id::text,'');
  snapshot:=jsonb_build_object('date',e.scheduled_date,'time',left(coalesce(e.scheduled_time::text,''),5),'endTime',coalesce(e.metadata->>'practiceEndTime',''),'facility',coalesce(e.facility,''),'status',e.status);
  is_open:=e.status in('proposed','confirmed');
  if manager then
   if (select count(*) from public.captain_practice_invitees where event_id=e.id and invite_id=inv.id)>250 then return jsonb_build_object('code','unavailable'); end if;
   select coalesce(jsonb_agg(jsonb_build_object('name',p.player_name,'binding',p.id::text,'accounts',
    case when private.native_practice_ack_member(p.profile_id,room.id,v_team,v_league,v_flight) then jsonb_build_array(p.profile_id::text) else '[]'::jsonb end) order by p.player_name,p.id),'[]'::jsonb)
    into eligible from public.captain_practice_invitees p where p.event_id=e.id and p.invite_id=inv.id;
  end if;
 elsif p_source='league' then
  if p_resource like 'round:%' then
   if p_action<>'read' then return jsonb_build_object('code','invalid'); end if;
   select * into l from public.tiq_leagues where id=substr(p_resource,7) and created_by_user_id=p_actor and is_public and season_status='active' and id like 'tiq-native-league-%' for update;
   if not found then return jsonb_build_object('code','forbidden'); end if;
   count_rows:=0;
   for row in select fixture.id from public.tiq_league_schedule_items fixture join private.native_league_match_operations op on op.match_id=fixture.id and op.match_version=fixture.updated_at and op.match_digest=private.native_league_fixture_digest(fixture)
    where fixture.league_id=l.id and fixture.status in('confirmed','coordinator_set') and fixture.scheduled_date>=(clock_timestamp() at time zone coalesce(nullif(l.schedule_time_zone,''),'America/Chicago'))::date order by fixture.scheduled_date,fixture.scheduled_time,fixture.id limit 26
   loop
    count_rows:=count_rows+1;if count_rows>25 then exit;end if;
    result:=public.native_schedule_acknowledgement(p_actor,'league',row.id::text);
    if result ? 'code' then return result;end if;
    round_rows:=round_rows||jsonb_build_array(result);
   end loop;
   return jsonb_build_object('owner',p_actor,'source',p_source,'resource',p_resource,'title',l.league_name,'round',round_rows,'more',count_rows>25);
  end if;
  if p_resource!~'^[a-f0-9-]{36}$' then return jsonb_build_object('code','invalid'); end if;
  select * into f from public.tiq_league_schedule_items where id=p_resource::uuid;
  if not found then return jsonb_build_object('code','missing');end if;
  select * into l from public.tiq_leagues where id=f.league_id and is_public and id like 'tiq-native-league-%' for update;
  if not found then return jsonb_build_object('code','missing');end if;
  select * into f from public.tiq_league_schedule_items where id=p_resource::uuid for update;
  if not exists(select 1 from private.native_league_match_operations op where op.match_id=f.id and op.match_version=f.updated_at and op.match_digest=private.native_league_fixture_digest(f)) then return jsonb_build_object('code','missing');end if;
  manager:=l.created_by_user_id=p_actor;
  can_ack:=exists(select 1 from private.native_league_schedule_recipients(l.id,l.league_format,array[f.participant_a_id::uuid,f.participant_b_id::uuid]) where recipient=p_actor);
  if not manager and not can_ack then return jsonb_build_object('code','forbidden');end if;
  title:=f.participant_a_name||' vs '||f.participant_b_name;binding:=f.participant_a_id||'|'||f.participant_b_id;
  snapshot:=jsonb_build_object('date',f.scheduled_date,'time',left(coalesce(f.scheduled_time::text,''),5),'endTime','','facility',coalesce(f.facility,''),'status',f.status,'zone',coalesce(nullif(l.schedule_time_zone,''),'America/Chicago'),
   'court',coalesce((select op.court from private.native_league_match_operations op where op.match_id=f.id and op.match_version=f.updated_at and op.match_digest=private.native_league_fixture_digest(f)),''));
  is_open:=l.season_status='active' and f.status in('confirmed','coordinator_set') and btrim(snapshot->>'court')<>'';
  if manager then
   select jsonb_agg(jsonb_build_object('name',s.name,'binding',binding,'accounts',coalesce((select jsonb_agg(recipient::text) from private.native_league_schedule_recipients(l.id,l.league_format,array[s.id::uuid]) r where not exists(select 1 from public.account_deletion_requests deletion where deletion.account_id=r.recipient and deletion.automatic_consent)),'[]'::jsonb))) into eligible
    from(values(f.participant_a_id,f.participant_a_name),(f.participant_b_id,f.participant_b_name)) s(id,name);
  end if;
 else
  select * into d from public.tiq_tournaments where id=split_part(p_resource,':',1) and id like 'tiq-native-division-%' and is_public and not is_event;
  if not found or split_part(p_resource,':',2)!~'^r[1-9][0-9]?-m[1-9][0-9]?$' or split_part(p_resource,':',3)<>'' then return jsonb_build_object('code','missing');end if;
  perform 1 from private.native_tournament_purchases purchase join public.tiq_tournaments paid_root on paid_root.id=purchase.public_id
   where purchase.public_id=d.event_id and purchase.environment='Production' and purchase.status='paid'
    and purchase.owner_id=paid_root.created_by_user_id and d.created_by_user_id=paid_root.created_by_user_id for share of purchase;
  if not found then return jsonb_build_object('code','missing');end if;
  select * into root from public.tiq_tournaments where id=d.event_id and is_public and is_event for update;
  if not found then return jsonb_build_object('code','missing');end if;
  select * into d from public.tiq_tournaments where id=d.id for update;
  if d.updated_at is distinct from (p_scope->>'version')::timestamptz or jsonb_typeof(p_scope->'sides') is distinct from 'array' or jsonb_array_length(p_scope->'sides')<>2 then return jsonb_build_object('code','stale');end if;
  manager:=root.created_by_user_id=p_actor and d.created_by_user_id=p_actor;
  can_ack:=exists(select 1 from public.tiq_tournament_entries entry where entry.tournament_id=d.id and entry.submitted_by_user_id=p_actor and entry.status='approved' and entry.native_registration->>'version'='1' and entry.player_name=any(d.entrants) and (p_scope->'sides') ? entry.player_name);
  if not manager and not can_ack then return jsonb_build_object('code','forbidden');end if;
  title:=(p_scope->'sides'->>0)||' vs '||(p_scope->'sides'->>1);binding:=(p_scope->'sides')::text;
  snapshot:=jsonb_build_object('date',coalesce(d.schedule->split_part(p_resource,':',2)->>'date',''),'time',coalesce(d.schedule->split_part(p_resource,':',2)->>'time',''),'endTime','','facility',concat_ws(' · ',nullif(coalesce(nullif(root.event_details->>'venueName',''),root.location_label),''),nullif(d.schedule->split_part(p_resource,':',2)->>'court','')),'court',coalesce(d.schedule->split_part(p_resource,':',2)->>'court',''),'zone',coalesce(nullif(root.event_details->>'timeZone',''),'America/Chicago'),'status',case when d.results ? split_part(p_resource,':',2) then 'completed' else d.status end);
  is_open:=root.status<>'completed' and d.status='scheduled' and not (d.results ? split_part(p_resource,':',2)) and btrim(snapshot->>'court')<>'';
  if manager then
   select jsonb_agg(jsonb_build_object('name',side,'binding',binding,'accounts',coalesce((select jsonb_agg(entry.submitted_by_user_id::text) from public.tiq_tournament_entries entry join public.profiles profile on profile.id=entry.submitted_by_user_id
    where entry.tournament_id=d.id and entry.status='approved' and entry.native_registration->>'version'='1' and entry.player_name=side and entry.player_name=any(d.entrants)
    and not exists(select 1 from public.account_deletion_requests deletion where deletion.account_id=entry.submitted_by_user_id and deletion.automatic_consent)),'[]'::jsonb))) into eligible from jsonb_array_elements_text(p_scope->'sides') side;
  end if;
 end if;
 is_open:=is_open and coalesce(snapshot->>'date','')~'^\d{4}-\d{2}-\d{2}$' and coalesce(snapshot->>'time','')~'^([01]\d|2[0-3]):[0-5]\d$' and btrim(coalesce(snapshot->>'facility',''))<>'';
 digest:=md5((snapshot||jsonb_build_object('source',p_source,'resource',p_resource,'binding',binding))::text);
 if p_action='ack' then
  if not can_ack then return jsonb_build_object('code','forbidden');end if;
  if not is_open then return jsonb_build_object('code','closed');end if;
  if p_expected is distinct from digest then return jsonb_build_object('code','stale');end if;
  insert into private.native_schedule_acknowledgements(owner_id,source,resource,schedule_digest) values(p_actor,p_source,p_resource,digest)
   on conflict(owner_id,source,resource) do update set schedule_digest=excluded.schedule_digest,acknowledged_at=clock_timestamp()
   where native_schedule_acknowledgements.schedule_digest<>excluded.schedule_digest;
 end if;
 select * into stored from private.native_schedule_acknowledgements where owner_id=p_actor and source=p_source and resource=p_resource;
 if manager then
  select coalesce(jsonb_agg(jsonb_build_object('name',item->>'name','linked',jsonb_array_length(item->'accounts')>0,'acknowledged',exists(select 1 from private.native_schedule_acknowledgements ack
   where ack.source=p_source and ack.resource=p_resource and (item->'accounts') ? ack.owner_id::text
    and ack.schedule_digest=md5((snapshot||jsonb_build_object('source',p_source,'resource',p_resource,'binding',item->>'binding'))::text)))),'[]'::jsonb) into groups from jsonb_array_elements(eligible) item;
 end if;
 return jsonb_build_object('owner',p_actor,'source',p_source,'resource',p_resource,'title',title,'revision',digest,'snapshot',snapshot,'open',is_open,'canAcknowledge',can_ack,'manager',manager,
  'acknowledged',coalesce(stored.schedule_digest=digest,false),'previouslyAcknowledged',stored.owner_id is not null,'acknowledgedAt',stored.acknowledged_at,'groups',groups);
exception when invalid_text_representation or invalid_datetime_format then return jsonb_build_object('code','invalid');
end;
$$;
revoke all on function public.native_schedule_acknowledgement(uuid,text,text,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.native_schedule_acknowledgement(uuid,text,text,text,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
