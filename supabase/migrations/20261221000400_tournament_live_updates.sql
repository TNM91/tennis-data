-- Keep the existing authorization, sandbox, revision and replay checks intact.
begin;
set local lock_timeout='5s';
alter table private.native_tournament_schedule_notices
 add column delay_minutes integer check (delay_minutes between 1 and 1440),
 add column previous_court text;

create function pg_temp.tournament_live_replace(src text,needle text,replacement text)
returns text language plpgsql as $$
begin
 if cardinality(string_to_array(src,needle)) <> 2 then
  raise exception 'Expected one tournament schedule fragment: %',needle;
 end if;
 return replace(src,needle,replacement);
end $$;

do $patch$
declare src text;
begin
 -- One alert per affected account and match, even across divisions.
 src:=pg_get_functiondef('public.native_tournament_operations(uuid,uuid,text,text,uuid,jsonb)'::regprocedure);
 src:=pg_temp.tournament_live_replace(src,
  $s$select distinct on(e.submitted_by_user_id) e.id as entry_id$s$,
  $s$select distinct on(e.submitted_by_user_id,c->>'division',c->>'match') e.id as entry_id$s$);
 src:=pg_temp.tournament_live_replace(src,
  $s$order by e.submitted_by_user_id,e.id,c->>'division',c->>'match'$s$,
  $s$order by e.submitted_by_user_id,c->>'division',c->>'match',e.id$s$);
 src:=pg_temp.tournament_live_replace(src,'entry_id,slot,rescheduled)','entry_id,slot,rescheduled,delay_minutes)');
 src:=pg_temp.tournament_live_replace(src,'recipient.entry_id,recipient.slot,true);','recipient.entry_id,recipient.slot,true,minutes);');
 execute src;

 -- Only a successful revision-checked save can generate a court change.
 src:=pg_get_functiondef('public.native_tournament_save_slot(uuid,uuid,text,text,text,jsonb,text[],boolean)'::regprocedure);
 src:=pg_temp.tournament_live_replace(src,'saved jsonb;','saved jsonb; prior_court text;');
 src:=pg_temp.tournament_live_replace(src,'saved := public.native_tournament_draw_plan(',
  $s$select schedule->p_match->>'court' into prior_court from public.tiq_tournaments where id=p_division;
  saved := public.native_tournament_draw_plan($s$);
 src:=pg_temp.tournament_live_replace(src,'and e.submitted_by_user_id <> p_owner',
  $s$and e.submitted_by_user_id <> p_owner
      and not exists (select 1 from public.internal_notification_preferences pref
        where pref.profile_id=e.submitted_by_user_id and not pref.schedule_alerts_enabled)$s$);
 src:=pg_temp.tournament_live_replace(src,'entry_id,slot,rescheduled)','entry_id,slot,rescheduled,previous_court)');
 src:=pg_temp.tournament_live_replace(src,'recipients.id,p_slot,p_rescheduled',
  $s$recipients.id,p_slot,p_rescheduled,case when prior_court <> (p_slot->>'court') then prior_court end$s$);
 execute src;

 -- Personal details stay in the authenticated, current-assignment projection.
 src:=pg_get_functiondef('private.native_tournament_schedule_updates()'::regprocedure);
 src:=pg_temp.tournament_live_replace(src,'when notice.rescheduled then',
  $s$when notice.delay_minutes is not null then 'Your match · ' || notice.delay_minutes::text || ' min delay'
         when notice.previous_court is not null then 'Your court changed'
         when notice.rescheduled then$s$);
 src:=pg_temp.tournament_live_replace(src,
  $s$|| ') · ' || (notice.slot->>'court') end$s$,
  $s$|| ') · ' || coalesce(notice.previous_court || ' → ','') || (notice.slot->>'court') end$s$);
 execute src;
end $patch$;
drop function pg_temp.tournament_live_replace(text,text,text);
commit;
