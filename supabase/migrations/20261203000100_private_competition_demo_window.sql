begin;
set local lock_timeout = '5s';

-- Private operator-created examples must remain available throughout store review.
-- Keep the existing owner/member checks, private-only namespace, payment guards,
-- and expiry enforcement. This only raises the maximum configured lifetime.
do $guard$
declare old_name text; matches integer;
begin
  select count(*), min(conname) into matches, old_name
  from pg_constraint
  where conrelid = 'private.native_tournament_rehearsals'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%expires_at > created_at%'
    and pg_get_constraintdef(oid) like '%7 days%';
  if matches <> 1 then raise exception 'Private tournament expiry constraint changed'; end if;
  execute format('alter table private.native_tournament_rehearsals drop constraint %I', old_name);
end $guard$;

alter table private.native_tournament_rehearsals
  add constraint native_tournament_demo_expiry_window
  check (expires_at > created_at and expires_at <= created_at + interval '90 days');

commit;
