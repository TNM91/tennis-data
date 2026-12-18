begin;
set local lock_timeout='5s';
alter table public.native_team_next_fixtures add column revised_courts integer[];

-- One-based positions in the current publication. No player history is retained.
create function private.record_revised_courts() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.revision is distinct from new.revision or new.published_lineup is null or old.published_lineup is null then
  new.revised_courts:=null;
 elsif old.published_lineup is distinct from new.published_lineup then
  select array_agg(idx::integer order by idx) into new.revised_courts
  from jsonb_array_elements(new.published_lineup->'courts') with ordinality x(court,idx)
  where exists (
   select 1 from jsonb_array_elements_text(court->'players') p(id)
   where private.team_slot(old.published_lineup,p.id::uuid)
    is distinct from private.team_slot(new.published_lineup,p.id::uuid)
  );
 end if;
 return new;
end $$;
revoke all on function private.record_revised_courts() from public,anon,authenticated,service_role;
create trigger record_revised_courts before update on public.native_team_next_fixtures
 for each row execute function private.record_revised_courts();
notify pgrst,'reload schema';
commit;
