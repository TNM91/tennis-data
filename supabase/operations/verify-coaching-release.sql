-- Read-only for the 479/480 rollout. Check the installed schema before
-- device tests. No identities, message data or function bodies are returned.
with required(signature) as (
 values
 ('native_partner_chat_state(uuid,uuid)'), ('native_partner_practice(uuid,uuid,uuid,jsonb)'),
 ('native_partner_day_state(uuid,uuid)'), ('native_partner_session(uuid,uuid,uuid,jsonb)'),
 ('bind_native_partner_push(uuid,text,uuid,text,boolean,boolean,boolean)'),
 ('claim_partner_practice_push()'), ('partner_practice_push_current(uuid[],uuid[],timestamptz[])'),
 ('finish_partner_practice_push(uuid,uuid,uuid,timestamptz)'),
 ('native_private_coaching_allowed(uuid,uuid)'), ('native_active_coach_pairs(uuid,text)'),
 ('native_coach_calendar_assignments(uuid,text[])'), ('native_school_drills(uuid,jsonb)'),
 ('native_guardian_activity(uuid,jsonb)'), ('native_school_safety(uuid,text,integer,uuid)'),
 ('native_school_setup(uuid,jsonb)'), ('native_school_alerts(text,uuid)'),
 ('native_prior_chat_safety(uuid,text,uuid)')
), insights(signature,args) as (
 values
 ('native_coach_assessments(uuid,text)','saved.coach_id,saved.player_id'),
 ('share_native_coach_assessment(uuid,text,timestamptz,uuid,jsonb)','p_owner,link.player_user_id'),
 ('native_tiq_assessment_history(uuid,jsonb,text)','p_owner,l.player_user_id'),
 ('native_tiq_assessment_history(uuid,jsonb,text)','link.coach_user_id,p_owner'),
 ('native_tiq_assessment_history(uuid,jsonb,text)','s.coach_id,p_owner'),
 ('write_native_tiq_assessment(uuid,jsonb)','l.coach_user_id,p_owner'),
 ('write_native_tiq_growth(uuid,jsonb)','l.coach_user_id,p_owner'),
 ('native_coach_growth_overview(uuid,date)','p_owner,player_user_id')
), services as (
 select to_regprocedure('public.'||signature) as id from
 (select signature from required union select signature from insights) all_services
), policies(relation,policy) as (
 values
 ('coach_player_links','private_coach_link_reads'),
 ('coach_assignments','private_coach_assignment_access'),
 ('internal_conversations','private_coach_room_access'),
 ('internal_conversation_participants','private_coach_member_access'),
 ('internal_messages','private_coach_message_access'),
 ('internal_notifications','private_coach_notice_access')
), guards(relation,guard) as (
 values
 ('private.native_hit_push_devices','reset_partner_device'),
 ('private.partner_practice_players','reset_partner_attempts'),
 ('public.coach_student_invites','guard_private_invite_acceptance'),
 ('public.coach_player_links','guard_private_player_connection'),
 ('public.coach_assignments','private_coach_assignment_write'),
 ('public.internal_messages','private_coach_message_write'),
 ('public.internal_conversation_participants','private_coach_participant_write'),
 ('public.internal_notifications','private_coach_notice_write'),
 ('private.native_school_reps','reset_school_drill'),
 ('private.native_school_families','reset_school_drill_permission'),
 ('private.native_school_reps','clear_drill_declines'),
 ('private.native_school_offices','keep_school_identity')
), objects as (
 select to_regprocedure('public.native_school_concerns(uuid,uuid)') as retired,
 to_regclass('private.native_active_coach_pairs') as pairs
), checks as (
 select public.account_erasure_catalog_ready() as erasure_ok,
 public.native_account_lifecycle_config()->>'queueReady'='true' as queue_ok,
 has_schema_privilege('service_role','private','usage')
 and has_table_privilege('service_role','public.coach_player_links','select')
 and has_table_privilege('service_role','public.coach_assignments','select')
 and has_table_privilege('service_role',pairs,'select')
 and not has_table_privilege('authenticated',pairs,'select')
 and not has_table_privilege('anon',pairs,'select') as feeds_ok,
 not has_function_privilege('service_role',retired,'execute')
 and not has_function_privilege('authenticated',retired,'execute')
 and not has_function_privilege('anon',retired,'execute') as retired_ok,
 exists(select from pg_attribute where attrelid=to_regclass('private.native_safety_cutoff')
   and attname='coach_before_at' and attnotnull and not attisdropped)
 and position('coach_before_at' in pg_get_functiondef(to_regprocedure('public.native_prior_chat_safety(uuid,text,uuid)')))>0 as history_ok,
 (select count(*) from services where has_function_privilege('service_role',id,'execute')
   and not has_function_privilege('anon',id,'execute')
   and not has_function_privilege('authenticated',id,'execute')) as server_of_23,
 (select count(*) from insights where position('public.native_private_coaching_allowed('||args||')'
   in pg_get_functiondef(to_regprocedure('public.'||signature)))>0) as insights_of_8,
 (select count(*) from policies join pg_class c on c.oid=to_regclass('public.'||relation)
   join pg_policy p on p.polrelid=c.oid and p.polname=policy
   where c.relrowsecurity and not p.polpermissive) as rls_of_6,
 (select count(*) from guards join pg_trigger t on t.tgrelid=to_regclass(relation)
   and t.tgname=guard where not t.tgisinternal and t.tgenabled='O') as guards_of_12
 from objects
)
select coalesce(erasure_ok and queue_ok and feeds_ok and retired_ok and history_ok
 and server_of_23=23 and insights_of_8=8 and rls_of_6=6 and guards_of_12=12,false)
 as ready_for_devices, checks.* from checks;
