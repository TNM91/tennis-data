-- Only checks definitions and synthetic clock values. Does not read any family record.
with controls as (
 select count(*)=2 and bool_and(p.prosecdef
  and has_function_privilege('service_role',p.oid,'EXECUTE')
  and not has_function_privilege('anon',p.oid,'EXECUTE')
  and not has_function_privilege('authenticated',p.oid,'EXECUTE')
  and p.proconfig @> array['search_path=""']) as server_only
 from pg_proc p where p.oid in (
  to_regprocedure('public.guardian_alert_controls(uuid,uuid,text,text,uuid,jsonb)'),
  to_regprocedure('public.claim_guardian_alert(uuid,jsonb)'))
), permissions as (
 select not exists(select from unnest(array['anon','authenticated','service_role']) n(role_name)
  where has_function_privilege(role_name,'private.guardian_quiet(jsonb)','EXECUTE')
  or has_any_column_privilege(role_name,'private.guardian_devices','SELECT,INSERT,UPDATE,REFERENCES')
  or has_column_privilege(role_name,'private.native_hit_push_devices','guardian_test_at','SELECT,INSERT,UPDATE,REFERENCES')) as private_only
), columns_ready as (
 select exists(select from pg_attribute where attrelid='private.guardian_devices'::regclass and attname='choices'
   and attnotnull and atthasdef and atttypid='jsonb'::regtype and not attisdropped)
 and exists(select from pg_attribute where attrelid='private.native_hit_push_devices'::regclass and attname='guardian_test_at'
   and not attnotnull and atttypid='timestamptz'::regtype and not attisdropped) as storage_ready
), zones as (
 select zone, (extract(hour from wall)*60+extract(minute from wall))::int as minute
 from (select zone,now() at time zone zone as wall from unnest(array['America/Chicago','UTC']) t(zone)) q
), clocks as (
 select bool_and(private.guardian_quiet(jsonb_build_object('zone',zone,'start',minute,'end',(minute+1)%1440))
 and not private.guardian_quiet(jsonb_build_object('zone',zone,'start',(minute+1439)%1440,'end',minute))
 and private.guardian_quiet(jsonb_build_object('zone',zone,'start',1260,'end',420))=(minute>=1260 or minute<420)) as quiet_ok
 from zones
)
select server_only,private_only,storage_ready,quiet_ok,
 server_only and private_only and storage_ready and quiet_ok as controls_ready
from controls,permissions,columns_ready,clocks;
