begin;
set local lock_timeout='5s';

-- One publication only. Never create or modify a recurring match alert plan.
create function public.publish_team_lineup_with_alerts(
 p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,
 p_revision uuid,p_expected uuid,p_version uuid,p_courts jsonb,
 p_keep_tactics boolean,p_tactics jsonb,p_publish boolean,p_href text
) returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 prior jsonb; published jsonb; result jsonb; member record; plan private.team_alert_plan;
begin
 if p_publish is not true or p_href is null then return '{"status":400}'; end if;
 perform 1 from public.internal_conversations where id=p_room for update;
 select published_lineup into prior from public.native_team_next_fixtures
  where room_id=p_room and revision=p_revision;
 result:=public.save_native_team_match_plan(p_owner,p_room,p_team,p_league,p_flight,
  p_revision,p_expected,p_version,p_courts,p_keep_tactics,p_tactics,true);
 published:=result->'sharedLineup';
 if result->>'status' is distinct from '200' or prior is null or prior->>'version'=p_version::text
  or published->>'version' is distinct from p_version::text then return result; end if;
 -- The existing change trigger already handled matches with automatic alerts enabled.
 if exists(select from private.team_alert_plan where room=p_room and revision=p_revision and changes)
  then return result; end if;
 plan.room:=p_room; plan.actor:=p_owner; plan.revision:=p_revision;
 for member in select id from private.native_team_reminder_members(p_owner,p_room,p_team,p_league,p_flight) loop
  if private.team_slot(prior,member.id) is distinct from private.team_slot(published,member.id) then
   perform private.team_alert_send(plan,member.id,'change-'||p_version::text,
    p_href||'&lineupVersion='||p_version::text,'Your lineup changed',p_team||' · Review the latest match details.');
  end if;
 end loop;
 return result;
end $$;
revoke all on function public.publish_team_lineup_with_alerts(uuid,uuid,text,text,text,uuid,uuid,uuid,jsonb,boolean,jsonb,boolean,text) from public,anon,authenticated;
grant execute on function public.publish_team_lineup_with_alerts(uuid,uuid,text,text,text,uuid,uuid,uuid,jsonb,boolean,jsonb,boolean,text) to service_role;
notify pgrst,'reload schema';
commit;
