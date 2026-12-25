-- Read-only checks for the full 1.1 rehearsal, after 20261224002000.
-- This reads catalogs and readiness flags only. Any exception stops the release.
do $verify$
declare
  signature text;
  proc_id regprocedure;
  relation text;
  config jsonb := public.native_account_lifecycle_config();
begin
  if (config @> '{"queueReady":true,"version":2,"deletionReviewDays":7,"fulfillment":"automated"}') is distinct from true then
    raise exception 'Account lifecycle is not ready';
  end if;
  foreach signature in array array[
    'native_open_chat_reports()','native_player_message_safety(uuid,uuid,uuid,text,boolean)',
    'native_family_access(uuid,text,jsonb)','native_eligible_recipients(uuid[])',
    'native_prior_chat_safety(uuid,text,uuid)','native_school_dashboard(uuid,jsonb)',
    'native_school_workspace(uuid,jsonb)','native_school_program(uuid,jsonb)',
    'native_school_season(uuid,jsonb)','native_school_week(uuid,jsonb)',
    'native_school_lineup(uuid,jsonb)','native_tiq_evidence(uuid)',
    'native_tiq_private_progress(uuid,text,uuid,jsonb)'
  ] loop
    proc_id := to_regprocedure('public.'||signature);
    if proc_id is null or not has_function_privilege('service_role',proc_id,'execute')
        or has_function_privilege('anon',proc_id,'execute')
        or has_function_privilege('authenticated',proc_id,'execute') then
      raise exception 'Missing or incorrectly exposed function %',signature;
    end if;
  end loop;
  if not has_function_privilege('authenticated','public.native_social_eligible()','execute')
      or not has_function_privilege('authenticated','public.native_adult_eligible()','execute')
      or has_function_privilege('anon','public.native_adult_eligible()','execute')
      or has_function_privilege('authenticated','private.native_communication_allowed(uuid)','execute')
      or has_function_privilege('anon','public.native_social_eligible()','execute')
      or not has_table_privilege('service_role','public.team_chat_reports','select') then
    raise exception 'Social access or report review permissions do not match';
  end if;
  foreach relation in array array[
    'native_age_decisions','native_school_offices','native_school_families','native_safety_cutoff',
    'native_school_updates','native_school_answers','native_school_receipts','native_school_plans',
    'native_school_reps','native_school_meets','native_school_lines','native_school_lineup_ok',
    'native_school_squads','native_school_court_notices','native_tiq_private_progress'
  ] loop
    if to_regclass('private.'||relation) is null
       or has_table_privilege('authenticated','private.'||relation,'select,insert,update,delete')
       or has_table_privilege('anon','private.'||relation,'select,insert,update,delete') then
      raise exception 'Private table missing or directly accessible %',relation;
    end if;
  end loop;
  if exists(
    select 1 from (values
      ('public.internal_messages','native_age_on_messages'),
      ('public.internal_notifications','native_age_on_notifications'),
      ('private.native_league_scorecards','native_tiq_bind_courts')
    ) required(target,name)
    where not exists(select 1 from pg_trigger t where t.tgrelid=to_regclass(required.target)
      and t.tgname=required.name and t.tgenabled in ('O','A'))
  ) then raise exception 'Missing or disabled delivery or score trigger'; end if;
end $verify$;
