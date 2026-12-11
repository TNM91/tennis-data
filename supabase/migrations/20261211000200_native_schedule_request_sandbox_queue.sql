begin;
set local lock_timeout='5s';

-- Match the canonical round-readiness gate. An owned private test league
-- still needs its verified, active Sandbox purchase; it stays out of discovery.
do $patch$
declare
 source text;
 marker text:='created_by_user_id=p_actor and is_public and season_status=''active''';
 replacement text:='created_by_user_id=p_actor and (is_public or private.native_sandbox_competition_owner(''league'',id,p_actor)) and season_status=''active''';
begin
 if to_regprocedure('private.native_sandbox_competition_owner(text,text,uuid)') is null then
  raise exception 'Canonical Sandbox ownership predicate is missing';
 end if;
 source:=replace(pg_get_functiondef('public.native_schedule_requests(uuid,text,text,text,jsonb,jsonb)'::regprocedure),chr(13),'');
 if length(source)-length(replace(source,marker,''))<>length(marker) then
  raise exception 'Schedule request queue source changed; review before applying';
 end if;
 execute replace(source,marker,replacement);
 if not has_function_privilege('service_role','public.native_schedule_requests(uuid,text,text,text,jsonb,jsonb)','EXECUTE')
  or has_function_privilege('anon','public.native_schedule_requests(uuid,text,text,text,jsonb,jsonb)','EXECUTE')
  or has_function_privilege('authenticated','public.native_schedule_requests(uuid,text,text,text,jsonb,jsonb)','EXECUTE') then
  raise exception 'Schedule request permissions changed';
 end if;
end;
$patch$;

notify pgrst,'reload schema';
commit;
