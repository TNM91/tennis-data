begin;
set local lock_timeout='5s';

-- Keep the existing participant, schedule, receipt and paid-owner checks. The
-- Google workspace lookup and lock are the ones used by the operations desk.
do $repair$
declare definition text; body text;
 marker text:=E'for share of purchase;\n  if not found then return jsonb_build_object(''code'',''missing'');end if;';
 replacement text:=$updated$for share of purchase;
  if not found then
   if not exists(
    select 1 from tenaceiq_google_events.checkouts checkout
    join tenaceiq_google_lifecycle.publications binding
     on binding.checkout_id=checkout.id and binding.owner_id=checkout.owner_id
    join public.tiq_tournaments paid_root
     on paid_root.id=binding.public_id and paid_root.created_by_user_id=checkout.owner_id
    where checkout.owner_id=d.created_by_user_id and binding.public_id=d.event_id
     and paid_root.is_event and paid_root.event_id is null
     and checkout.product_id='com.tenaceiq.app.tournament.publish'
     and private.native_google_tournament_workspace(checkout.owner_id,checkout.target_id,true)=d.event_id
   ) then return jsonb_build_object('code','missing');end if;
  end if;$updated$;
begin
 replacement:=replace(replacement,chr(13),'');
 select replace(prosrc,chr(13),'') into body from pg_proc
  where oid='public.native_schedule_acknowledgement(uuid,text,text,text,text,jsonb)'::regprocedure;
 if md5(body) is distinct from 'c6e9e66119b53ce4e0580a5b6889001b' then
  raise exception 'Schedule confirmation source changed; review before applying';
 end if;
 if to_regprocedure('private.native_google_tournament_workspace(uuid,uuid,boolean)') is null then
  raise exception 'Verified Google competition ownership is required';
 end if;
 definition:=replace(pg_get_functiondef('public.native_schedule_acknowledgement(uuid,text,text,text,text,jsonb)'::regprocedure),chr(13),'');
 if length(definition)-length(replace(definition,marker,''))<>length(marker) then
  raise exception 'Tournament payment guard changed; review before applying';
 end if;
 execute replace(definition,marker,replacement);
 if has_function_privilege('anon','public.native_schedule_acknowledgement(uuid,text,text,text,text,jsonb)','EXECUTE')
  or has_function_privilege('authenticated','public.native_schedule_acknowledgement(uuid,text,text,text,text,jsonb)','EXECUTE')
  or not has_function_privilege('service_role','public.native_schedule_acknowledgement(uuid,text,text,text,text,jsonb)','EXECUTE') then
  raise exception 'Schedule confirmation permissions changed';
 end if;
end;
$repair$;
commit;
