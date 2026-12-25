begin;
create or replace function public.read_team_season_feed(p_hash text) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('team',f.team,'fixtures',coalesce((
    select jsonb_agg(jsonb_build_object('id',d.id,'match',d.fixture) order by d.fixture->>'date') from (
      select id,fixture from public.team_season_dates where room_id=f.room_id and match_date>=current_date-1
      union all
      select revision,fixture from public.native_team_next_fixtures where room_id=f.room_id and fixture is not null
        and (fixture->>'date')::date>=current_date-1
    ) d),'[]'))
  from private.season_feeds f join public.internal_conversations c on c.id=f.room_id
  where f.token_hash=p_hash and private.native_communication_allowed(f.owner_id) and c.status='open' and c.related_entity_type='team_room'
    and c.related_entity_id=concat_ws('__',btrim(regexp_replace(lower(f.team),'[^a-z0-9]+',' ','g')),
      btrim(regexp_replace(lower(f.league),'[^a-z0-9]+',' ','g')),btrim(regexp_replace(lower(f.flight),'[^a-z0-9]+',' ','g')))
    and exists(select from private.season_members(f.room_id,f.team,f.league,f.flight) where id=f.owner_id)
$$;
commit;
