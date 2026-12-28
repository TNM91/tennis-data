// Produce SQL only. No database client, environment variables or apply mode.
// Run from the repository root. A host must execute the entire file as one query.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

export const upgrades=[
 '0300_partner_practice_replies','0400_partner_practice_day','0500_private_coach_connections',
 '0600_existing_private_coaching','0700_private_coach_insights','0800_supervised_school_drills',
 '0900_school_guardian_activity','1000_school_safety_dashboard','1100_verified_school_ids',
 '1150_school_setup','1200_school_safety_escalation','1300_prior_coaching_safety'
].map(name=>'2026122700'+name)

export function coachingRehearsal(){
 const changes=upgrades.map(name=>{
  const sql=readFileSync('supabase/migrations/'+name+'.sql','utf8').trim().replaceAll('\r\n','\n')
  if(!sql.startsWith('begin;')||!sql.endsWith('commit;')||sql.match(/^(begin|commit|rollback);/gmi)?.length!==2
    ||/\$(?:rehearse480|change480)\$/i.test(sql))throw Error('Unexpected transaction structure in '+name)
  return `  -- ${name}
  execute $change480$${sql.slice(6,-7).trim()}$change480$;
  if public.account_erasure_catalog_ready() is distinct from true
    or public.native_account_lifecycle_config()->>'queueReady' is distinct from 'true'
    then raise exception 'Account readiness failed after ${name}'; end if;`
 }).join('\n')
 return `-- TIQ_480_REHEARSAL_ONLY. No migration history writes. An inner rollback
-- undoes even a successful rehearsal before the outer transaction rolls back.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
do $rehearse480$
declare
 baseline text:='20261227000200';
 prior regprocedure:='public.native_prior_chat_safety(uuid,text,uuid)'::regprocedure;
 prior_before text:=pg_get_functiondef(prior);
 guard_before text:=pg_get_functiondef('public.account_erasure_catalog_ready()'::regprocedure);
 updates_before text:=pg_get_viewdef('public.native_first_party_updates'::regclass);
 services text[]:=array[
  'native_partner_chat_state','native_partner_practice','native_partner_day_state','native_partner_session',
  'bind_native_partner_push','claim_partner_practice_push','finish_partner_practice_push','partner_practice_push_current',
  'native_private_coaching_allowed','native_active_coach_pairs','native_coach_calendar_assignments',
  'native_school_drills','native_guardian_activity','native_school_safety','native_school_setup','native_school_alerts'];
begin
 if (select max(version) from supabase_migrations.schema_migrations) is distinct from baseline
  or public.account_erasure_catalog_ready() is distinct from true
  or public.native_account_lifecycle_config()->>'queueReady' is distinct from 'true'
  or not has_schema_privilege('service_role','private','usage')
  or not exists(select from private.native_safety_cutoff where singleton and before_at<=now())
  or exists(select from pg_attribute where attrelid='private.native_safety_cutoff'::regclass and attname='coach_before_at' and not attisdropped)
  or exists(select from pg_proc where pronamespace='public'::regnamespace and proname=any(services))
 then raise exception 'Unexpected starting schema or account readiness. Stop and verify the 478 baseline.'; end if;
 if exists(select from private.native_school_offices)
 then raise exception 'Existing school offices need verified IDs before activation. Stop for mapping.'; end if;
 begin
${changes}
  if (select count(distinct proname) from pg_proc where pronamespace='public'::regnamespace and proname=any(services))<>cardinality(services)
   or exists(select from pg_proc where pronamespace='public'::regnamespace and proname=any(services)
     and (not has_function_privilege('service_role',oid,'execute')
       or has_function_privilege('authenticated',oid,'execute') or has_function_privilege('anon',oid,'execute')))
   or has_function_privilege('service_role','public.native_school_concerns(uuid,uuid)','execute')
   or has_function_privilege('anon',prior,'execute') or has_function_privilege('authenticated',prior,'execute')
   or not has_function_privilege('service_role',prior,'execute')
   or not exists(select from private.native_safety_cutoff where singleton and coach_before_at=now())
   or prior_before is not distinct from pg_get_functiondef(prior)
   or has_table_privilege('authenticated','private.native_active_coach_pairs','select')
   or has_table_privilege('anon','private.native_active_coach_pairs','select')
   or not has_table_privilege('service_role','private.native_active_coach_pairs','select')
  then raise exception 'Unexpected service or client privileges'; end if;
  if (select count(*) from pg_policy where polname in
    ('private_coach_link_reads','private_coach_assignment_access','private_coach_room_access',
     'private_coach_member_access','private_coach_message_access','private_coach_notice_access') and not polpermissive)<>6
   or (select count(*) from pg_trigger where tgenabled='O' and tgname in
    ('reset_partner_device','reset_partner_attempts','guard_private_invite_acceptance','guard_private_player_connection',
     'private_coach_assignment_write','private_coach_message_write','private_coach_participant_write',
     'private_coach_notice_write','reset_school_drill','reset_school_drill_permission','clear_drill_declines','keep_school_identity'))<>12
   or public.native_private_coaching_allowed(null,null) is distinct from false
   or guard_before is distinct from pg_get_functiondef('public.account_erasure_catalog_ready()'::regprocedure)
   or updates_before is distinct from pg_get_viewdef('public.native_first_party_updates'::regclass)
  then raise exception 'Unexpected coaching protections or changed account guard'; end if;
  raise exception using errcode='ZX480',message='rehearsal passed';
 exception when sqlstate 'ZX480' then
  if sqlerrm<>'rehearsal passed' then raise; end if;
 end;
 if (select max(version) from supabase_migrations.schema_migrations) is distinct from baseline
  or exists(select from pg_proc where pronamespace='public'::regnamespace and proname=any(services))
  or to_regclass('private.partner_practices') is not null
  or to_regclass('private.native_active_coach_pairs') is not null
  or to_regclass('private.verified_schools') is not null
  or prior_before is distinct from pg_get_functiondef(prior)
  or exists(select from pg_attribute where attrelid='private.native_safety_cutoff'::regclass and attname='coach_before_at' and not attisdropped)
  or guard_before is distinct from pg_get_functiondef('public.account_erasure_catalog_ready()'::regprocedure)
  or updates_before is distinct from pg_get_viewdef('public.native_first_party_updates'::regclass)
  or public.account_erasure_catalog_ready() is distinct from true
  or public.native_account_lifecycle_config()->>'queueReady' is distinct from 'true'
 then raise exception 'Rollback verification failed'; end if;
end $rehearse480$;
rollback;
select 'TIQ_480_ROLLED_BACK' as outcome,max(version) as latest,
 public.account_erasure_catalog_ready() as erasure_ready,
 public.native_account_lifecycle_config()->>'queueReady' as queue_ready
from supabase_migrations.schema_migrations;`
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(coachingRehearsal())
