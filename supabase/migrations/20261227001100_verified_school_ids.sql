begin;
set local lock_timeout='5s';

-- Operations verifies the institution and assigns one permanent ID to all
-- its teams and seasons. Never infer membership from a name or email suffix.
create table private.verified_schools(
 school_id text primary key check (school_id ~ '^[A-Z0-9][A-Z0-9-]{2,15}$'),
 name text not null check (name=btrim(name) and length(name) between 2 and 96),
 verified_at timestamptz not null default now()
);
revoke all on private.verified_schools from public,anon,authenticated,service_role;

alter table private.native_school_offices add column school_id text references private.verified_schools;
create index school_office_identity on private.native_school_offices(school_id,official);

-- Historical offices can be matched once by an operator. Preserve their
-- affiliation when a season ends. A different official gets a new office.
create function private.school_office_identity_guard() returns trigger
language plpgsql set search_path='' as $$
begin
 if (tg_op='INSERT' and new.school_id is null) or
    (tg_op='UPDATE' and (new.official is distinct from old.official or
        (old.school_id is not null and new.school_id is distinct from old.school_id))) then
   raise exception 'A new school or official requires a new verified office';
 end if;
 return new;
end;
$$;
revoke all on function private.school_office_identity_guard() from public,anon,authenticated,service_role;
create trigger keep_school_identity before insert or update of school_id,official on private.native_school_offices
 for each row execute function private.school_office_identity_guard();

-- Stop here to verify and map each existing office before activation.
commit;
