begin;
set local lock_timeout='5s';

-- These service-only routines read assignments, assessments and coach links
-- as their owner. Keep their existing checks, grants, timeouts, personal
-- history and revoke paths. Strengthen only the cross-account predicates.
-- Abort the entire migration if an expected predicate is missing or ambiguous.
do $migration$
declare
  change record;
  definition text;
  predicate text;
  strengthened text;
begin
  for change in select * from (values
    ('public.native_coach_assessments(uuid,text)'::regprocedure,
      'saved.coach_id, saved.player_id','saved.coach_id,saved.player_id'),
    ('public.share_native_coach_assessment(uuid,text,timestamptz,uuid,jsonb)'::regprocedure,
      'p_owner, link.player_user_id','p_owner,link.player_user_id'),
    ('public.native_tiq_assessment_history(uuid,jsonb,text)'::regprocedure,
      'p_owner,l.player_user_id','p_owner,l.player_user_id'),
    ('public.native_tiq_assessment_history(uuid,jsonb,text)'::regprocedure,
      'p_owner,link.coach_user_id','link.coach_user_id,p_owner'),
    ('public.native_tiq_assessment_history(uuid,jsonb,text)'::regprocedure,
      'p_owner,s.coach_id','s.coach_id,p_owner'),
    ('public.write_native_tiq_assessment(uuid,jsonb)'::regprocedure,
      'p_owner,l.coach_user_id','l.coach_user_id,p_owner'),
    ('public.write_native_tiq_growth(uuid,jsonb)'::regprocedure,
      'p_owner,l.coach_user_id','l.coach_user_id,p_owner')
  ) as edits(routine,original_args,coach_player_args)
  loop
    definition:=pg_catalog.pg_get_functiondef(change.routine);
    predicate:='private.native_player_chat_unblocked('||change.original_args||')';
    if cardinality(string_to_array(definition,predicate))<>2
       or position('public.native_private_coaching_allowed('||change.coach_player_args||')' in definition)>0 then
      raise exception 'Check the coaching access predicate in %',change.routine;
    end if;
    strengthened:=predicate||' and public.native_private_coaching_allowed('||change.coach_player_args||')';
    execute replace(definition,predicate,strengthened);
  end loop;

  -- Filter before limiting or aggregating. Never count a private check-in
  -- that is hidden from this coach. Keep independent, unlinked lesson plans.
  definition:=pg_catalog.pg_get_functiondef('public.native_coach_growth_overview(uuid,date)'::regprocedure);
  predicate:='from public.coach_player_links where coach_user_id=p_owner';
  if cardinality(string_to_array(definition,predicate))<>2
     or position('public.native_private_coaching_allowed(' in definition)>0 then
    raise exception 'Check the coaching priorities roster';
  end if;
  execute replace(definition,predicate,predicate||$filter$
      and (player_user_id is null or (status in ('active','needs_assignment','review_notes')
        and public.native_private_coaching_allowed(p_owner,player_user_id)))$filter$);
end;
$migration$;

commit;
