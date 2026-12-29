begin;
set local lock_timeout='5s';
-- Apply after the owner-only API is live and verified. No roster data moves.
-- Keep the columns required for player assignments, chats and calendars.
revoke select on public.coach_player_links from public,anon,authenticated;
revoke select(notes,player_email,player_phone) on public.coach_player_links from public,anon,authenticated;
grant select(id,coach_user_id,player_user_id,player_id,player_name,identity_slug,
             level_label,status,created_at,updated_at,contact_preference,setup_status)
 on public.coach_player_links to authenticated;
do $$
begin
 if exists(select from unnest(array['notes','player_email','player_phone']) c
   where has_column_privilege('authenticated','public.coach_player_links',c,'SELECT')
      or has_column_privilege('anon','public.coach_player_links',c,'SELECT'))
   or not has_function_privilege('authenticated','public.coach_owned_roster()','EXECUTE')
   or not public.account_erasure_catalog_ready() then
  raise exception 'Unexpected coach roster permissions';
 end if;
end $$;
notify pgrst,'reload schema';
commit;
