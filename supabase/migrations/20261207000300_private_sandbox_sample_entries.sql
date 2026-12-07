begin;
set local lock_timeout='5s';

create table private.native_sandbox_sample_entries(
  kind text not null check(kind in('league','tournament')),
  competition_id text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  primary key(kind,competition_id)
);
alter table private.native_sandbox_sample_entries enable row level security;
revoke all on private.native_sandbox_sample_entries from public,anon,authenticated,service_role;

-- An explicit, repeatable organizer action for every paid Sandbox workspace.
-- Fictional entrants never create accounts, send alerts, or touch public events.
create function public.native_sandbox_add_sample_entries(p_actor uuid,p_kind text,p_id text)
returns jsonb language plpgsql security definer set search_path=''
set lock_timeout='3s' set statement_timeout='10s' as $$
declare l public.tiq_leagues; root public.tiq_tournaments; d public.tiq_tournaments;
  previous_sub text:=current_setting('request.jwt.claim.sub',true);
  one_name text; two_name text; opponent_one text; opponent_two text; applicant_one text; applicant_two text;
begin
  if p_actor is null or p_kind is null or p_kind not in('league','tournament') or p_id is null
    then return jsonb_build_object('code','invalid'); end if;
  if not private.native_sandbox_competition_owner(p_kind,p_id,p_actor)
    then return jsonb_build_object('code','missing'); end if;
  -- Lock payment before the competition, matching refunds and organizer writes.
  if p_kind='league' then
    perform 1 from private.native_league_purchases where owner_id=p_actor and public_id=p_id
      and environment='Sandbox' and state='paid' for share;
    if not found then return jsonb_build_object('code','missing'); end if;
    select * into l from public.tiq_leagues where id=p_id and created_by_user_id=p_actor
      and native_purchase_environment='Sandbox' and not is_public for update;
    if not found then return jsonb_build_object('code','missing'); end if;
  else
    perform 1 from private.native_tournament_purchases where owner_id=p_actor and public_id=p_id
      and environment='Sandbox' and status='paid' for share;
    if not found then return jsonb_build_object('code','missing'); end if;
    select * into root from public.tiq_tournaments where id=p_id and created_by_user_id=p_actor
      and is_event and event_id is null and native_purchase_environment='Sandbox' and not is_public for update;
    if not found then return jsonb_build_object('code','missing'); end if;
  end if;
  if exists(select 1 from private.native_sandbox_sample_entries where kind=p_kind and competition_id=p_id and owner_id=p_actor)
    then return jsonb_build_object('seeded',true); end if;
  if p_kind='league' then
    if l.season_status<>'active' or exists(select 1 from public.tiq_team_league_entries where league_id=p_id)
      or exists(select 1 from public.tiq_player_league_entries where league_id=p_id)
      or exists(select 1 from public.tiq_league_schedule_items where league_id=p_id)
      then return jsonb_build_object('code','not_empty'); end if;
    if l.league_format='team' then
      insert into public.tiq_team_league_entries(league_id,team_name,entry_status,created_by_user_id,updated_by_user_id)
        values(p_id,'Sample Aces','active',null,p_actor),(p_id,'Sample Rallies','active',null,p_actor),
          (p_id,'Sample Your Team','pending',p_actor,p_actor);
    else
      insert into public.tiq_player_league_entries(league_id,player_name,entry_status,created_by_user_id,updated_by_user_id,
        eligibility_status,eligibility_rating_source,eligibility_age_division_source,eligibility_mixed_pair_role_source)
        values(p_id,'Sample Avery','active',null,p_actor,'needs_confirmation','unknown','unknown','unknown'),
          (p_id,'Sample Casey','active',null,p_actor,'needs_confirmation','unknown','unknown','unknown'),
          (p_id,'Sample Your Player','pending',p_actor,p_actor,'needs_confirmation','unknown','unknown','unknown');
    end if;
  else
    if root.status<>'open' or not exists(select 1 from public.tiq_tournaments where event_id=p_id)
      or exists(select 1 from public.tiq_tournaments where event_id=p_id and
      (status<>'open' or cardinality(entrants)<>0 or schedule<>'{}'::jsonb or results<>'{}'::jsonb))
      or exists(select 1 from public.tiq_event_registrations where event_id=p_id)
      or exists(select 1 from public.tiq_tournament_entries entry join public.tiq_tournaments division
        on division.id=entry.tournament_id where division.event_id=p_id)
      then return jsonb_build_object('code','not_empty'); end if;
    perform set_config('request.jwt.claim.sub',p_actor::text,true);
    for d in select * from public.tiq_tournaments where event_id=p_id
      and native_purchase_environment='Sandbox' and not is_public and not is_event order by id for update loop
      one_name:='Sample Avery'; opponent_one:='Sample Casey'; applicant_one:='Sample Jordan';
      two_name:=case when d.entrant_type='teams' then 'Sample Robin' else '' end;
      opponent_two:=case when d.entrant_type='teams' then 'Sample Drew' else '' end;
      applicant_two:=case when d.entrant_type='teams' then 'Sample Quinn' else '' end;
      perform public.save_tiq_event_registration(root.id,jsonb_build_object('tournament_id',d.id,
        'player_one',one_name,'player_two',two_name,'status','confirmed','fee_cents',0,'paid_cents',0,'note','Fictional sample entry for this private test.'));
      perform public.save_tiq_event_registration(root.id,jsonb_build_object('tournament_id',d.id,
        'player_one',opponent_one,'player_two',opponent_two,'status','confirmed','fee_cents',0,'paid_cents',0,'note','Fictional sample entry for this private test.'));
      insert into public.tiq_tournament_entries(tournament_id,player_name,status,submitted_by_user_id,native_registration,
        eligibility_status,eligibility_rating_source,eligibility_age_division_source,eligibility_mixed_pair_role_source)
      values(d.id,applicant_one||case when applicant_two<>'' then ' / '||applicant_two else '' end,'pending',p_actor,
        jsonb_build_object('version',1,'one',applicant_one,'two',applicant_two,'rating',4,
          'partnerRating',case when applicant_two<>'' then 4 end,'attested',true,'partnerAttested',applicant_two<>'','sample',true),
        'needs_confirmation','self','unknown','unknown');
    end loop;
    perform set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
  end if;
  insert into private.native_sandbox_sample_entries(kind,competition_id,owner_id) values(p_kind,p_id,p_actor);
  return jsonb_build_object('seeded',true);
exception when others then
  perform set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
  raise;
end;
$$;
revoke all on function public.native_sandbox_add_sample_entries(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.native_sandbox_add_sample_entries(uuid,text,text) to service_role;

notify pgrst,'reload schema';
commit;
