begin;
set local lock_timeout='5s';

-- Legacy website writes can sync a league result into player match history.
-- Sandbox results must pass through the scoped native tools instead.
create function public.native_league_client_write_allowed(target text)
returns boolean language sql stable security definer set search_path='' as $$
  select not exists(select 1 from public.tiq_leagues where id=target and native_purchase_environment='Sandbox');
$$;
revoke all on function public.native_league_client_write_allowed(text) from public,anon,authenticated,service_role;
grant execute on function public.native_league_client_write_allowed(text) to authenticated;

do $policies$
declare table_name text; condition text;
begin
  foreach table_name in array array['tiq_team_league_match_events','tiq_individual_league_results','tiq_league_schedule_items','tiq_team_league_match_lines'] loop
    condition:=case when table_name='tiq_team_league_match_lines' then
      'public.native_league_client_write_allowed((select league_id from public.tiq_team_league_match_events event where event.id=tiq_team_league_match_lines.event_id))'
      else 'public.native_league_client_write_allowed(league_id)' end;
    execute format('create policy "Sandbox writes use scoped tools" on public.%I as restrictive for insert to authenticated with check (%s)',table_name,condition);
    execute format('create policy "Sandbox updates use scoped tools" on public.%I as restrictive for update to authenticated using (%s) with check (%s)',table_name,condition,condition);
    execute format('create policy "Sandbox deletion uses scoped tools" on public.%I as restrictive for delete to authenticated using (%s)',table_name,condition);
  end loop;
end;
$policies$;

-- Deliver already recorded paid Sandbox checkouts through the same completion
-- functions. Never create a Production event or replace an existing workspace.
-- Changed tournament settings and account deletion continue to fail closed.
do $recovery$
declare item record; result jsonb; recovered integer:=0; skipped integer:=0;
begin
  for item in select * from private.native_league_purchases where environment='Sandbox' and state='paid'
    and public_id is null and transaction_id is not null and signed_at is not null
    order by owner_id,draft_revision loop
    result:=public.complete_native_league_purchase(item.owner_id,item.draft_revision,item.token,'Sandbox',
      item.transaction_id,item.signed_at,false);
    if result->>'privateId' is not null then recovered:=recovered+1; else skipped:=skipped+1; end if;
  end loop;
  for item in select * from private.native_tournament_purchases where environment='Sandbox' and status='paid'
    and public_id is null and transaction_id is not null and signed_at is not null
    order by owner_id,event_id loop
    result:=public.complete_native_tournament_purchase(item.owner_id,item.token,'Sandbox',
      item.transaction_id,item.signed_at,false,item.event_id);
    if result->>'privateId' is not null then recovered:=recovered+1; else skipped:=skipped+1; end if;
  end loop;
  raise notice 'Private Sandbox checkouts recovered: %, requiring follow-up: %',recovered,skipped;
end;
$recovery$;

notify pgrst,'reload schema';
commit;
