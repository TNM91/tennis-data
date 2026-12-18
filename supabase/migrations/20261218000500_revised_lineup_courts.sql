begin;
set local lock_timeout='5s';

-- One-based positions in the current publication. No player history is retained.
create function private.record_revised_courts() returns trigger
language plpgsql security definer set search_path='' as $$
declare revised jsonb;
begin
 if new.published_lineup is null then return new; end if;
 new.published_lineup:=new.published_lineup-'revisedCourts';
 if old.revision=new.revision and old.published_lineup is not null then
  if old.published_lineup->>'version'=new.published_lineup->>'version' then
   revised:=old.published_lineup->'revisedCourts';
  else
  select jsonb_agg(idx order by idx) into revised
  from jsonb_array_elements(new.published_lineup->'courts') with ordinality x(court,idx)
  where exists (
   select 1 from jsonb_array_elements_text(court->'players') p(id)
   where private.team_slot(old.published_lineup,p.id::uuid)
    is distinct from private.team_slot(new.published_lineup,p.id::uuid)
  );
  end if;
 end if;
 if revised is not null then
  new.published_lineup:=new.published_lineup||jsonb_build_object('revisedCourts',revised);
 end if;
 return new;
end $$;
revoke all on function private.record_revised_courts() from public,anon,authenticated,service_role;
create trigger record_revised_courts before update of published_lineup,revision on public.native_team_next_fixtures
 for each row execute function private.record_revised_courts();
do $$ begin
 if not public.account_erasure_catalog_ready() then raise exception 'Check account erasure catalog'; end if;
end $$;
notify pgrst,'reload schema';
commit;
