-- Tournament readers use column grants so legacy contact JSON stays private.
-- Extend that existing read surface to the immutable workspace environment.
begin;
set local lock_timeout='5s';
set local statement_timeout='10s';

do $read_guard$
declare reader text;
begin
  if not exists(select 1 from pg_class where oid='public.tiq_tournaments'::regclass and relrowsecurity) then
    raise exception 'Tournament row security must remain enabled';
  end if;
  foreach reader in array array['anon','authenticated'] loop
    if has_table_privilege(reader,'public.tiq_tournaments','SELECT')
      or has_column_privilege(reader,'public.tiq_tournaments','contacts','SELECT') then
      raise exception 'Review the existing tournament contact restrictions before extending metadata reads';
    end if;
  end loop;
end $read_guard$;

grant select(native_purchase_environment) on public.tiq_tournaments to anon,authenticated;

commit;
