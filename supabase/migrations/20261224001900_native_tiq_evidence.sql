begin;
set local lock_timeout='5s';

-- An approved team score has no player identities. Bind only the court
-- revisions that exist at approval. Never infer historical players by name.
alter table private.native_league_scorecards add column tiq_courts jsonb;
create function private.native_tiq_bind_courts() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 new.tiq_courts:=null;
 if new.state='approved' and new.official_id is not null then
   select jsonb_object_agg(r.court_number::text,encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex')) into new.tiq_courts
   from public.native_captain_court_results r where r.fixture_id=new.match_id
    -- Native leagues submit via the team entry, without room parameters.
    and ((new.room_a is null and new.room_b is null) or (r.room_a=new.room_a and r.room_b=new.room_b));
 end if;
 return new;
end;
$$;
revoke all on function private.native_tiq_bind_courts() from public,anon,authenticated,service_role;
create trigger native_tiq_bind_courts before update of state on private.native_league_scorecards
 for each row when (old.state is distinct from new.state) execute function private.native_tiq_bind_courts();

-- Service-only input to a private estimate. Identity keys stay on the server.
-- Restrict the comparison pool to adult play in the member's current public
-- first-party leagues. Bound the window and avoid writes or scheduled work.
create function public.native_tiq_evidence(p_owner uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 with mine as (
  select league_id from public.tiq_player_league_entries
    where created_by_user_id=p_owner and entry_status='active' and nullif(player_id,'') is null
  union
  select league_id from public.native_captain_court_results
    where p_owner in(a1,a2,b1,b2) and match_date between current_date-364 and current_date
 ), eligible as materialized (
  select l.id from mine join public.tiq_leagues l on l.id=mine.league_id
   where private.native_age_matches(p_owner,'adult') and l.is_public
    and l.id like 'tiq-native-league-%' and private.native_published_league_id(l.id)
   order by l.updated_at desc,l.id limit 12
 ), fixtures as materialized (
  select f.id,f.league_id,f.scheduled_date from eligible l
   join public.tiq_league_schedule_items f on f.league_id=l.id
   join private.native_league_scorecards c on c.match_id=f.id
   where f.scheduled_date between current_date-364 and current_date and c.state='approved'
    and c.reviewed_by is not null and c.submitted_by is not null and c.reviewed_by<>c.submitted_by
    and f.status in ('confirmed','coordinator_set','completed')
    and c.fixture_digest=private.native_league_fixture_digest(f)
   order by f.scheduled_date desc,f.id limit 501
 ), courts as (
  select f.id as fixture,f.scheduled_date as day,1 as court,'singles' as format,
    array[a.submitter] as a,array[b.submitter] as b,c.lines->0->>'winner' as winner,c.lines->0->>'score' as score
  from fixtures x join public.tiq_league_schedule_items f on f.id=x.id
   join public.tiq_leagues l on l.id=f.league_id
   join private.native_league_scorecards c on c.match_id=x.id
   join lateral private.native_league_schedule_roster(l.id,'individual') a on a.id::text=f.participant_a_id
   join lateral private.native_league_schedule_roster(l.id,'individual') b on b.id::text=f.participant_b_id
  where l.league_format='individual' and f.league_format='individual'
    and a.submitter<>b.submitter and a.name=f.participant_a_name and b.name=f.participant_b_name
    and c.submitted_by in(a.submitter,b.submitter) and jsonb_array_length(c.lines)=1
    and c.lines->0->>'format'='singles' and coalesce(c.lines->0->>'outcome','played')='played'
    and private.native_individual_official_score(l,f,c) is not null
  union all
  select x.id,x.scheduled_date,r.court_number,r.format,array_remove(array[r.a1,r.a2],null),
    array_remove(array[r.b1,r.b2],null),r.winner,r.score
  from fixtures x join public.tiq_league_schedule_items f on f.id=x.id
   join public.tiq_leagues l on l.id=x.league_id
   join private.native_league_scorecards c on c.match_id=x.id
   join public.tiq_team_league_match_events e on e.id=c.official_id and e.schedule_item_id=x.id and e.league_id=x.league_id
   join public.native_captain_court_results r on r.fixture_id=x.id and r.league_id=x.league_id and r.match_date=x.scheduled_date
   join public.tiq_team_league_match_lines n on n.event_id=e.id and n.line_number=r.court_number
  where l.league_format='team' and f.league_format='team' and r.posted_by is not null
    and ((c.room_a is null and c.room_b is null) or (r.room_a=c.room_a and r.room_b=c.room_b))
    and c.tiq_courts->>(r.court_number::text)=encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex')
    and n.match_type=r.format and n.winner_side=r.winner
    and coalesce(c.lines->(r.court_number-1)->>'outcome','played')='played'
    and regexp_replace(n.score,'[,[:space:]]+',' ','g')=regexp_replace(r.score,'[,[:space:]]+',' ','g')
    and c.result_digest=encode(sha256(convert_to(private.native_league_score_result(e)::text,'UTF8')),'hex')
 ), safe as (
  select * from courts where not exists(
   select 1 from unnest(a||b) as member(id) where not private.native_age_matches(member.id,'adult'))
  order by day desc,fixture,court limit 1001
 )
 select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(s)) from safe s),'[]'::jsonb),
  'limited',(select count(*)>500 from fixtures) or (select count(*)>1000 from safe) or (select count(*)=12 from eligible));
$$;
revoke all on function public.native_tiq_evidence(uuid) from public,anon,authenticated;
grant execute on function public.native_tiq_evidence(uuid) to service_role;
commit;
