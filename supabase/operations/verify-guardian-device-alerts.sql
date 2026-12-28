-- Read-only schema and privilege checks. No device, family or account data.
with routines(signature) as (values
 ('public.native_guardian_device(uuid,uuid,text,text,uuid)'),
 ('public.claim_guardian_alert(uuid,jsonb)'),
 ('public.expire_guardian_device(uuid,uuid,timestamptz)')
), endpoints as (
 select count(*)=3 and bool_and(p.prosecdef and
  has_function_privilege('service_role',p.oid,'EXECUTE') and
  not has_function_privilege('anon',p.oid,'EXECUTE') and
  not has_function_privilege('authenticated',p.oid,'EXECUTE')) ok
 from routines r join pg_proc p on p.oid=to_regprocedure(r.signature)
), storage as (
 select count(*)=2 and bool_and(c.relrowsecurity and not exists(
  select from unnest(array['anon','authenticated','service_role']) as roles(actor)
  where has_any_column_privilege(actor,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
     or has_table_privilege(actor,c.oid,'DELETE,TRUNCATE,TRIGGER')
 )) ok
 from pg_class c where c.relnamespace='private'::regnamespace and c.relkind='r'
  and c.relname in ('guardian_dispatched','guardian_devices')
), resets as (
 select count(*)=2 and bool_and(t.tgenabled in ('O','A')) ok
 from pg_trigger t where t.tgfoid=to_regprocedure('private.clear_guardian_devices()') and
  ((t.tgname='guardian_registration_reset' and t.tgrelid=to_regclass('private.native_hit_push_devices'))
   or (t.tgname='guardian_link_reset' and t.tgrelid=to_regclass('private.native_school_families')))
)
select endpoints.ok as server_only,storage.ok as private_tables,resets.ok as revocations_enabled,
 endpoints.ok and storage.ok and resets.ok as guardian_alerts_ready
from endpoints,storage,resets;
