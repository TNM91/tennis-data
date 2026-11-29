begin;
set local lock_timeout = '5s';
set local statement_timeout = '20s';

do $guard$
begin
  if not public.account_erasure_catalog_ready() then
    raise exception 'Review the account deletion catalog before expanding practice drills';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.player_calendar_items'::regclass
      and conname = 'player_calendar_practice_focus_check' and contype = 'c' and convalidated
  ) then
    raise exception 'Review the existing private practice constraint before expanding drills';
  end if;
end $guard$;

-- Expand only the existing private drill ID allowlist. No columns, policies,
-- grants or account deletion catalog markers change.
alter table public.player_calendar_items
  drop constraint player_calendar_practice_focus_check,
  add constraint player_calendar_practice_focus_check check (
    practice_focus is null or (
      jsonb_typeof(practice_focus) = 'object'
      and practice_focus - array['cardId', 'target'] = '{}'::jsonb
      and practice_focus->>'cardId' in (
        'serve-target-ladder', 'return-depth-lane', 'crosscourt-consistency', 'doubles-return-first-move',
        'serve-target-call', 'wall-rally-rhythm', 'split-step-rhythm', 'volley-ready-split', '30-30-pressure-game'
      )
      and jsonb_typeof(practice_focus->'target') = 'string'
      and char_length(practice_focus->>'target') between 1 and 160
      and btrim(practice_focus->>'target') <> ''
      and practice_focus->>'target' !~ '[[:cntrl:]]'
    ) is true
  );

do $guard$
begin
  if not public.account_erasure_catalog_ready() then
    raise exception 'Account deletion catalog changed while expanding practice drills';
  end if;
end $guard$;

notify pgrst, 'reload schema';
commit;
