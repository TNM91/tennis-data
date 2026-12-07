begin;
set local lock_timeout = '5s';

create function private.native_competition_available(kind text,target text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case kind when 'league' then exists (
    select 1 from public.tiq_leagues item where item.id=target and (item.is_public or
      private.native_sandbox_competition_owner(kind,item.id,item.created_by_user_id))
  ) when 'tournament' then exists (
    select 1 from public.tiq_tournaments item where item.id=target and (item.is_public or
      private.native_sandbox_competition_owner(kind,item.id,item.created_by_user_id))
  ) else false end;
$$;
revoke all on function private.native_competition_available(text,text) from public,anon,authenticated,service_role;

-- Existing actor and fixture checks remain in place. These private predicates
-- also require a paid purchase when the row is an owned Sandbox competition.
create or replace function private.native_testflight_score_league(l public.tiq_leagues,actor uuid)
returns boolean language sql stable set search_path = '' as $$
  select private.native_sandbox_competition_owner('league',l.id,actor) or coalesce(
    l.id='tiq-testflight-scores-'||actor::text and l.created_by_user_id=actor and not l.is_public
      and l.league_format='team' and l.season_status='active',false);
$$;
revoke all on function private.native_testflight_score_league(public.tiq_leagues,uuid) from public,anon,authenticated,service_role;
create or replace function private.native_published_league_owner(l public.tiq_leagues,actor uuid)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(private.native_published_league_id(l.id) and l.created_by_user_id=actor and
    (l.is_public or private.native_sandbox_competition_owner('league',l.id,actor)),false);
$$;
revoke all on function private.native_published_league_owner(public.tiq_leagues,uuid) from public,anon,authenticated,service_role;

create function pg_temp.patch_sandbox_tools(source text,marker text,replacement text,expected integer default 1)
returns text language plpgsql as $$
begin
  source:=replace(source,chr(13),'');marker:=replace(marker,chr(13),'');replacement:=replace(replacement,chr(13),'');
  if marker='' or length(source)-length(replace(source,marker,''))<>length(marker)*expected then
    raise exception 'Sandbox organizer source changed (%; expected % matches); review: %',
      split_part(source,E'\n',1),expected,marker;
  end if;
  return replace(source,marker,replacement);
end;
$$;

do $patch$
declare source text; signature text;
begin
  foreach signature in array array[
    'private.native_published_league_fixture(public.tiq_leagues,public.tiq_league_schedule_items)',
    'public.native_first_party_league_matches(text,timestamptz)',
    'public.native_league_approved_results(text,timestamptz)',
    'public.native_individual_league_approved_results(text,timestamptz)'
  ] loop
    source:=pg_get_functiondef(signature::regprocedure);
    execute pg_temp.patch_sandbox_tools(source,'l.is_public', 'private.native_competition_available(''league'',l.id)');
  end loop;
  -- Paired rehearsals also check public visibility for each individual fixture.
  -- Extend only the league lookup; keep that per-fixture player scope intact.
  source:=pg_get_functiondef('public.native_individual_league_match_day(text,timestamptz,uuid[],uuid,boolean)'::regprocedure);
  execute pg_temp.patch_sandbox_tools(source,
    '(l.is_public or private.native_league_entry_rehearsal_open(p_league,p_actor) or private.native_league_rehearsal_player(p_league,p_actor))',
    '(private.native_competition_available(''league'',l.id) or private.native_league_entry_rehearsal_open(p_league,p_actor) or private.native_league_rehearsal_player(p_league,p_actor))');
  source:=pg_get_functiondef('public.native_first_party_save_league_match(uuid,text,timestamptz,uuid,uuid,timestamptz,uuid,uuid,date,time,text,text,integer,boolean)'::regprocedure);
  source:=pg_temp.patch_sandbox_tools(source,
    '(is_public or private.native_league_entry_rehearsal_open(p_league,p_actor) or (p_match is not null and private.native_testflight_score_league(tiq_leagues,p_actor)))',
    '(is_public or private.native_league_entry_rehearsal_open(p_league,p_actor) or private.native_published_league_owner(tiq_leagues,p_actor) or (p_match is not null and private.native_testflight_score_league(tiq_leagues,p_actor)))');
  execute pg_temp.patch_sandbox_tools(source,'(not l.is_public and previous.status',
    '(not l.is_public and not private.native_published_league_owner(l,p_actor) and previous.status');
  foreach signature in array array[
    'public.native_league_score_review(uuid,text,timestamptz,uuid,boolean,uuid,uuid)',
    'public.native_league_save_score(uuid,text,timestamptz,uuid,timestamptz,uuid,uuid,text,jsonb,text,boolean,uuid,uuid)'
  ] loop
    source:=pg_get_functiondef(signature::regprocedure);
    execute pg_temp.patch_sandbox_tools(source,'(is_public and private.native_published_league_id(id))',
      '(private.native_competition_available(''league'',id) and private.native_published_league_id(id))');
  end loop;
  source:=pg_get_functiondef('public.native_league_weather_delay(uuid,text,timestamptz,text,text,uuid,jsonb)'::regprocedure);
  execute pg_temp.patch_sandbox_tools(source,'and is_public and season_status',
    'and private.native_competition_available(''league'',id) and season_status');
  source:=pg_get_functiondef('private.native_league_registration_open(text)'::regprocedure);
  execute pg_temp.patch_sandbox_tools(source,'and is_public and season_status',
    'and private.native_competition_available(''league'',id) and season_status');
  source:=pg_get_functiondef('public.native_first_party_league_entry(uuid,text,text,timestamptz,jsonb)'::regprocedure);
  source:=pg_temp.patch_sandbox_tools(source,'  if p_format is null', $sql$  if exists (
    select 1 from public.tiq_leagues l where l.id=p_league and l.native_purchase_environment='Sandbox'
      and not private.native_sandbox_competition_owner('league',l.id,p_actor)
  ) then return false; end if;
  if p_format is null$sql$);
  execute pg_temp.patch_sandbox_tools(source,
    '(is_public and (id not like ''tiq-native-league-%'' or private.native_league_registration_open(id)))',
    '(private.native_competition_available(''league'',id) and (id not like ''tiq-native-league-%'' or private.native_league_registration_open(id)))');
  source:=pg_get_functiondef('private.native_first_party_league_decision(uuid,text,text,timestamptz,uuid,timestamptz,text,text,text)'::regprocedure);
  execute pg_temp.patch_sandbox_tools(source,
    '(is_public and (id not like ''tiq-native-league-%'' or private.native_league_registration_open(id)))',
    '(private.native_competition_available(''league'',id) and (id not like ''tiq-native-league-%'' or private.native_league_registration_open(id)))');
  source:=pg_get_functiondef('public.native_first_party_league_decision(uuid,text,text,timestamptz,uuid,timestamptz,text,text,text)'::regprocedure);
  execute pg_temp.patch_sandbox_tools(source,'where league.id = p_league and (recipient <> p_actor',
    'where league.id = p_league and league.native_purchase_environment = ''Production'' and (recipient <> p_actor');
  source:=pg_get_functiondef('public.native_schedule_acknowledgement(uuid,text,text,text,text,jsonb)'::regprocedure);
  source:=pg_temp.patch_sandbox_tools(source,'created_by_user_id=p_actor and is_public',
    'created_by_user_id=p_actor and (is_public or private.native_sandbox_competition_owner(''league'',id,p_actor))');
  source:=pg_temp.patch_sandbox_tools(source,'id=f.league_id and is_public',
    'id=f.league_id and (is_public or private.native_sandbox_competition_owner(''league'',id,p_actor))');
  -- Tournament branches follow the two league branches in the function body.
  source:=pg_temp.patch_sandbox_tools(source,'and id like ''tiq-native-division-%'' and is_public',
    'and id like ''tiq-native-division-%'' and (is_public or private.native_sandbox_competition_owner(''tournament'',id,p_actor))');
  source:=pg_temp.patch_sandbox_tools(source,'id=d.event_id and is_public',
    'id=d.event_id and (is_public or private.native_sandbox_competition_owner(''tournament'',id,p_actor))');
  execute pg_temp.patch_sandbox_tools(source,'purchase.environment=''Production'' and purchase.status=''paid''',
    '(purchase.environment=''Production'' or purchase.owner_id=p_actor) and purchase.status=''paid''');

  -- The payment-to-workspace binding is unique across environments. Historical
  -- paid Sandbox rows without an activated workspace are not competing bindings.
  source:=pg_get_functiondef('public.native_tournament_setup(uuid,uuid)'::regprocedure);
  source:=pg_temp.patch_sandbox_tools(source,'payment.environment = ''Production'' and payment.status = ''paid''',
    'payment.public_id is not null and payment.status = ''paid''');
  source:=pg_temp.patch_sandbox_tools(source,'published.id = payment.public_id and published.is_public',
    'published.id = payment.public_id and private.native_competition_available(''tournament'',published.id)');
  execute pg_temp.patch_sandbox_tools(source,'  from private.native_tournament_setups setup',
    $sql$  || case when payment.environment='Sandbox' and published.id is not null then '{"testMode":true}'::jsonb else '{}'::jsonb end
  from private.native_tournament_setups setup$sql$);
  source:=pg_get_functiondef('private.native_tournament_plan_data(text)'::regprocedure);
  source:=pg_temp.patch_sandbox_tools(source,'root.is_public or exists',
    'private.native_competition_available(''tournament'',root.id) or exists');
  execute pg_temp.patch_sandbox_tools(source,'  from public.tiq_tournaments root where',
    $sql$  || case when root.native_purchase_environment='Sandbox' then '{"testMode":true}'::jsonb else '{}'::jsonb end
  from public.tiq_tournaments root where$sql$);
  source:=pg_get_functiondef('public.native_tournament_draw_plan(uuid,uuid,text,text,text,text,jsonb)'::regprocedure);
  source:=pg_temp.patch_sandbox_tools(source,'environment = ''Production'' and status = ''paid''',
    'public_id is not null and status = ''paid''',2);
  source:=pg_temp.patch_sandbox_tools(source,'id = event_key and is_public and is_event',
    'id = event_key and private.native_competition_available(''tournament'',id) and is_event');
  source:=pg_temp.patch_sandbox_tools(source,'id = event_key and is_public = (not alert_rehearsal) and is_event',
    'id = event_key and (is_public = (not alert_rehearsal) or (not alert_rehearsal and private.native_competition_available(''tournament'',id))) and is_event');
  source:=pg_temp.patch_sandbox_tools(source,'and is_public = (not alert_rehearsal) and not is_event',
    'and (is_public = (not alert_rehearsal) or (not alert_rehearsal and private.native_competition_available(''tournament'',id))) and not is_event');
  -- The existing parent/child visibility comparison already includes every
  -- division of a private Sandbox event. Preserve the walkthrough boundary.
  execute pg_temp.patch_sandbox_tools(source,'item.event_id = root.id and item.is_public = root.is_public',
    'item.event_id = root.id and item.is_public = root.is_public');
  source:=pg_get_functiondef('public.native_tournament_save_result(uuid,uuid,text,text,text,jsonb,boolean)'::regprocedure);
  source:=pg_temp.patch_sandbox_tools(source,'environment = ''Production'' and status = ''paid''',
    'public_id is not null and status = ''paid''');
  source:=pg_temp.patch_sandbox_tools(source,'and is_public = (not walkthrough) and is_event',
    'and (is_public = (not walkthrough) or (not walkthrough and private.native_competition_available(''tournament'',id))) and is_event');
  source:=pg_temp.patch_sandbox_tools(source,'and is_public = (not walkthrough) and not is_event',
    'and (is_public = (not walkthrough) or (not walkthrough and private.native_competition_available(''tournament'',id))) and not is_event');
  execute pg_temp.patch_sandbox_tools(source,'item.event_id = event_key and item.is_public = (not walkthrough)',
    'item.event_id = event_key and (item.is_public = (not walkthrough) or (not walkthrough and private.native_competition_available(''tournament'',item.id)))');
  -- Slot writes reuse the draw planner; its existing private-event branch skips
  -- all account alerts. Keep that branch intact.
  source:=pg_get_functiondef('private.guard_native_tournament_entry()'::regprocedure);
  execute pg_temp.patch_sandbox_tools(source,'status = ''open'' and (is_public or (',
    'status = ''open'' and (is_public or private.native_sandbox_competition_owner(''tournament'',id,auth.uid()) or (');
  source:=pg_get_functiondef('public.native_tournament_entry_context(text,text)'::regprocedure);
  source:=pg_temp.patch_sandbox_tools(source,'and (is_public or walkthrough or (first_party',
    'and (is_public or walkthrough or (first_party and private.native_sandbox_competition_owner(''tournament'',id,auth.uid())) or (first_party');
  execute pg_temp.patch_sandbox_tools(source,'id=p_parent and (is_public or walkthrough) and is_event',
    'id=p_parent and (is_public or walkthrough or (first_party and private.native_sandbox_competition_owner(''tournament'',id,auth.uid()))) and is_event');
  source:=pg_get_functiondef('private.native_event_operations_data(text)'::regprocedure);
  execute pg_temp.patch_sandbox_tools(source,'d.is_public','private.native_competition_available(''tournament'',d.id)',3);
  source:=pg_get_functiondef('public.native_tournament_operations(uuid,uuid,text,text,uuid,jsonb)'::regprocedure);
  source:=pg_temp.patch_sandbox_tools(source,'environment=''Production'' and status=''paid''','public_id is not null and status=''paid''');
  source:=pg_temp.patch_sandbox_tools(source,'and is_public', 'and private.native_competition_available(''tournament'',id)',4);
  source:=pg_temp.patch_sandbox_tools(source,$sql$if p_data->'intent'->'notify'='true'::jsonb then$sql$,
    $sql$if root.native_purchase_environment='Production' and p_data->'intent'->'notify'='true'::jsonb then$sql$);
  execute pg_temp.patch_sandbox_tools(source,'if entry.submitted_by_user_id is not null and',
    'if root.native_purchase_environment=''Production'' and entry.submitted_by_user_id is not null and');

  -- Sandbox awards stay in their private event. The existing account trophy
  -- query and partner-claim function exclude them from real player profiles.
  source:=pg_get_functiondef('public.native_tournament_title(uuid,uuid,text,text,text,text,uuid)'::regprocedure);
  source:=pg_temp.patch_sandbox_tools(source,'environment = ''Production'' and status = ''paid''','public_id is not null and status = ''paid''');
  source:=pg_temp.patch_sandbox_tools(source,'is_public = (not test_event)',
    '(is_public = (not test_event) or (not test_event and private.native_competition_available(''tournament'',id)))',2);
  execute pg_temp.patch_sandbox_tools(source,$sql$and (not test_event or entry.submitted_by_user_id = test_winner)$sql$,
    $sql$and (not test_event or entry.submitted_by_user_id = test_winner)
      and (division.native_purchase_environment<>'Sandbox' or entry.submitted_by_user_id=p_owner)$sql$);
end;
$patch$;
drop function pg_temp.patch_sandbox_tools(text,text,text,integer);

notify pgrst,'reload schema';
commit;
