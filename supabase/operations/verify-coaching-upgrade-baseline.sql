-- Read only. Check the 478 starting point before the combined rehearsal.
-- Return aggregate checks only, never account details or function bodies.
with policies(relation) as (
 values ('coach_player_links'),('coach_assignments'),('internal_conversations'),
 ('internal_conversation_participants'),('internal_messages'),('internal_notifications')
), predicates(routine,needle) as (
 values
 ('native_coach_assessments(uuid,text)','private.native_player_chat_unblocked(saved.coach_id, saved.player_id)'),
 ('share_native_coach_assessment(uuid,text,timestamptz,uuid,jsonb)','private.native_player_chat_unblocked(p_owner, link.player_user_id)'),
 ('native_tiq_assessment_history(uuid,jsonb,text)','private.native_player_chat_unblocked(p_owner,l.player_user_id)'),
 ('native_tiq_assessment_history(uuid,jsonb,text)','private.native_player_chat_unblocked(p_owner,link.coach_user_id)'),
 ('native_tiq_assessment_history(uuid,jsonb,text)','private.native_player_chat_unblocked(p_owner,s.coach_id)'),
 ('write_native_tiq_assessment(uuid,jsonb)','private.native_player_chat_unblocked(p_owner,l.coach_user_id)'),
 ('write_native_tiq_growth(uuid,jsonb)','private.native_player_chat_unblocked(p_owner,l.coach_user_id)'),
 ('native_coach_growth_overview(uuid,date)','from public.coach_player_links where coach_user_id=p_owner')
), src as (
 select to_regprocedure('public.'||routine) as id, needle from predicates
), checks as (
 select (select max(version) from supabase_migrations.schema_migrations) as latest,
 public.account_erasure_catalog_ready() as erasure_ok,
 public.native_account_lifecycle_config()->>'queueReady'='true' as queue_ok,
 has_schema_privilege('service_role','private','usage') as schema_ok,
 exists(select from private.native_school_offices) as mapping_needed,
 to_regprocedure('public.native_private_coaching_allowed(uuid,uuid)') is null
 and exists(select from private.native_safety_cutoff where singleton and before_at<=now())
 and not exists(select from pg_attribute where attrelid='private.native_safety_cutoff'::regclass and attname='coach_before_at' and not attisdropped)
 and has_function_privilege('service_role','public.native_prior_chat_safety(uuid,text,uuid)','execute')
 and not has_function_privilege('anon','public.native_prior_chat_safety(uuid,text,uuid)','execute')
 and not has_function_privilege('authenticated','public.native_prior_chat_safety(uuid,text,uuid)','execute')
 and to_regclass('private.partner_practices') is null
 and to_regclass('private.verified_schools') is null as pending,
 (select count(*) from policies p join pg_class c on c.oid=to_regclass('public.'||relation)
 where c.relrowsecurity) as rls_of_6,
 count(*) filter(where cardinality(string_to_array(pg_get_functiondef(id),needle))=2) as expected_of_8,
 count(distinct id) filter(where has_function_privilege('service_role',id,'execute')
 and not has_function_privilege('anon',id,'execute')
 and not has_function_privilege('authenticated',id,'execute')) as server_of_6,
 has_table_privilege('service_role','public.coach_player_links','select')
 and has_table_privilege('service_role','public.coach_assignments','select') as feeds_ok
 from src
)
select coalesce(latest='20261227000200' and erasure_ok and queue_ok and schema_ok
 and not mapping_needed and pending and rls_of_6=6 and expected_of_8=8
 and server_of_6=6 and feeds_ok,false) as ready_for_rehearsal, checks.*
from checks;
