-- Read-only check for the family extension. Run together with verify-coaching-release.sql.
-- Return only readiness flags. No student, guardian or instructor records are read.
with endpoints(signature,backend) as (
 values
 ('public.native_family_access(uuid,text,jsonb)',true),
 ('public.native_school_setup(uuid,jsonb)',true),
 ('public.native_lesson_setup(uuid,jsonb)',true),
 ('public.native_family_center(uuid,jsonb)',true),
 ('private.native_family_access(uuid,text,jsonb)',false),
 ('private.native_school_setup(uuid,jsonb)',false),
 ('private.family_feedback(uuid)',false),
 ('private.guard_lesson_scope()',false),
 ('private.apply_lesson_consent()',false),
 ('private.lesson_events_only()',false),
 ('private.note_coach_feedback()',false),
 ('private.stop_blocked_lessons()',false)
), guards(relation,guard,handler) as (
 values
 ('private.native_school_offices','protect_appointment','guard_lesson_scope'),
 ('private.native_school_families','protect_lesson_link','guard_lesson_scope'),
 ('private.native_school_families','bind_lesson_consent','apply_lesson_consent'),
 ('private.native_school_reps','record_coach_feedback','note_coach_feedback'),
 ('private.native_school_updates','protect_lesson_events','lesson_events_only'),
 ('public.team_chat_blocks','stop_blocked_lessons','stop_blocked_lessons')
), stores(relation) as (
 values ('private.family_feedback_receipts'), ('private.team_questions'), ('private.team_choices')
), checks as (
 select
  not exists(select from endpoints e left join pg_proc p on p.oid=to_regprocedure(e.signature)
   where p.oid is null or (e.backend and not p.prosecdef)
   or has_function_privilege('service_role',p.oid,'execute') is distinct from e.backend
   or has_function_privilege('anon',p.oid,'execute')
   or has_function_privilege('authenticated',p.oid,'execute')) as permissions_ok,
  not exists(select from guards g where not exists(
   select from pg_trigger t where t.tgrelid=to_regclass(g.relation) and t.tgname=g.guard
    and t.tgfoid=to_regprocedure('private.'||g.handler||'()')
    and not t.tgisinternal and t.tgenabled='O')) as protections_ok,
  not exists(select from stores cross join (values ('anon'),('authenticated'),('service_role')) r(role_name)
    where to_regclass(relation) is null
     or has_table_privilege(role_name,to_regclass(relation),'select,insert,update,delete,truncate,references,trigger')
     or has_any_column_privilege(role_name,to_regclass(relation),'select,insert,update,references')) as records_private,
  public.account_erasure_catalog_ready() is true
   and (public.native_account_lifecycle_config()->>'queueReady') is not distinct from 'true' as erasure_ok
)
select *,permissions_ok and protections_ok and records_private and erasure_ok as family_ready from checks;
