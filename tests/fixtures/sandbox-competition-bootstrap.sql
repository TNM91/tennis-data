create schema private;
grant usage on schema private,auth to authenticated;
create table public.native_captain_court_results(fixture_id uuid);
create view public.native_first_party_updates with(security_invoker=true) as
  select id,recipient_profile_id,notification_type,title,body,href,conversation_id,schedule_event_id,read_at,created_at from public.internal_notifications where false;
grant select on public.native_first_party_updates,public.internal_notifications,public.profiles to authenticated;
create function public.has_current_league_access(uuid) returns boolean language sql stable as $$select false$$;
create function public.has_current_full_court_access(uuid) returns boolean language sql stable as $$select false$$;
alter table public.tiq_leagues add constraint tiq_leagues_team_vs_individual_check check
  (season_status='draft' or cardinality(teams)>0 or cardinality(players)>0);
alter table public.tiq_tournament_arrivals add primary key(tournament_id,entrant_name);
alter table public.tiq_event_court_statuses add primary key(tournament_id,match_id);
-- Match the real publication default (20260506232000); the schema-only snapshot uses zero.
alter table public.tiq_leagues alter column max_match_events set default 120;
