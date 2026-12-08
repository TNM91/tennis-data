-- Division validation must load the environment it already checks. Keep the
-- existing organizer checks and the restricted parent-metadata projection.
begin;
set local lock_timeout='5s';
set local statement_timeout='10s';

do $parent_environment$
declare
  source text;
  marker text := E'event_details, is_public\n      into parent';
  replacement text := E'event_details, is_public, native_purchase_environment\n      into parent';
  environment_guard text := 'if new.native_purchase_environment is distinct from parent.native_purchase_environment then';
begin
  source := replace(pg_get_functiondef('public.validate_tournament_event_division()'::regprocedure),chr(13),'');
  if length(source)-length(replace(source,marker,'')) <> length(marker)
    or length(source)-length(replace(source,environment_guard,'')) <> length(environment_guard) then
    raise exception 'Tournament parent validation changed; review before updating its metadata projection';
  end if;
  execute replace(source,marker,replacement);
  source := replace(pg_get_functiondef('public.validate_tournament_event_division()'::regprocedure),chr(13),'');
  if position(replacement in source)=0 or position(environment_guard in source)=0 then
    raise exception 'Tournament parent environment validation was not preserved';
  end if;
end $parent_environment$;

commit;
