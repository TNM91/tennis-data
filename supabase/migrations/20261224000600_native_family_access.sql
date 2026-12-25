begin;

-- Private, owner-bound decisions. Never use profile JSON, payment or chat roles as age signals.
create table private.native_age_decisions (
  member uuid primary key references auth.users(id) on delete cascade,
  band text not null check (band in ('unknown','under13','teen','adult')),
  recorded_at timestamptz not null default now(),
  review_required boolean not null default false
);
-- Provisioned by operations only after independent school and staff checks.
-- A school appointment is for one season and may be disabled immediately.
create table private.native_school_offices (
  id uuid primary key default gen_random_uuid(),
  official uuid not null references auth.users(id) on delete cascade,
  school text not null check (length(btrim(school)) between 2 and 96),
  valid_until timestamptz not null,
  suspended boolean not null default false
);
create table private.native_school_families (
  id uuid primary key default gen_random_uuid(),
  office uuid not null references private.native_school_offices on delete cascade,
  athlete uuid not null references auth.users(id) on delete cascade,
  guardian uuid not null references auth.users(id) on delete cascade,
  requested_at timestamptz not null default now(),
  athlete_at timestamptz,
  guardian_at timestamptz,
  ended_at timestamptz,
  check(athlete<>guardian and (guardian_at is null or athlete_at is not null))
);
create unique index native_school_one_request on private.native_school_families(office,athlete,guardian) where ended_at is null;
create index native_school_by_athlete on private.native_school_families(athlete) where ended_at is null;
create index native_school_by_guardian on private.native_school_families(guardian) where ended_at is null;
revoke all on private.native_age_decisions,private.native_school_offices,private.native_school_families
 from public,anon,authenticated,service_role;

create function private.native_age_matches(member_id uuid, expected text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.native_age_decisions a join auth.users u on u.id=a.member
   where a.member=member_id and a.band=expected and not a.review_required and u.email_confirmed_at is not null
     and not exists(select 1 from public.account_deletion_requests d where d.account_id=a.member and d.status<>'completed'));
$$;
revoke all on function private.native_age_matches(uuid,text) from public,anon,authenticated;

-- During coexistence only members who have never entered the new privacy
-- flow retain the old communication contract. An unfinished screen is a
-- restriction. Switching clients, deleting app data or sending an old
-- request cannot clear it. This does not establish adult status for Schools
-- or TiQ. Remove the legacy branch after all supported apps can screen.
create function private.native_communication_allowed(member_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select private.native_age_matches(member_id,'adult') or (
   not exists(select 1 from private.native_age_decisions where member=member_id)
   and exists(select 1 from auth.users where id=member_id and email_confirmed_at is not null)
   and not exists(select 1 from public.account_deletion_requests where account_id=member_id and status<>'completed')
 )
$$;
revoke all on function private.native_communication_allowed(uuid) from public,anon,authenticated,service_role;
create function public.native_adult_eligible() returns boolean
language sql stable security definer set search_path='' as $$
 select private.native_age_matches(auth.uid(),'adult');
$$;
revoke all on function public.native_adult_eligible() from public,anon;
grant execute on function public.native_adult_eligible() to authenticated;

create function public.native_social_eligible() returns boolean
language sql stable security definer set search_path='' as $$
 select private.native_communication_allowed(auth.uid());
$$;
revoke all on function public.native_social_eligible() from public,anon;
grant execute on function public.native_social_eligible() to authenticated;

-- The API derives p_owner from a verified access token. Collect no dates of birth.
create function public.native_family_access(p_owner uuid,p_action text,p_input jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  band_now text;
  decision text;
  office_row private.native_school_offices;
  link_row private.native_school_families;
  athlete_id uuid;
  guardian_id uuid;
  denied constant jsonb:='{"code":"unavailable"}';
  result jsonb;
begin
  if p_owner is null or not exists(select 1 from auth.users where id=p_owner and email_confirmed_at is not null)
    or p_action is null or p_action not in ('read','screen','declare','request','approve','end') then return denied; end if;

  if p_action='screen' then
    insert into private.native_age_decisions(member,band) values(p_owner,'unknown') on conflict do nothing;
    p_action:='read';
  elsif p_action='declare' then
    decision:=p_input->>'band';
    if decision is null or decision not in ('under13','teen','adult') then return denied; end if;
    -- No self-upgrade, including concurrent submissions, new devices and lost acknowledgements.
    insert into private.native_age_decisions(member,band,review_required)
      values(p_owner,decision,decision='under13') on conflict(member) do update
        set band=excluded.band,recorded_at=now(),review_required=excluded.review_required
        where native_age_decisions.band='unknown' and not native_age_decisions.review_required;
  end if;
  select case when review_required and band<>'under13' then 'review' else band end into band_now
    from private.native_age_decisions where member=p_owner;
  band_now:=coalesce(band_now,'unknown');
  if exists(select 1 from public.account_deletion_requests d where d.account_id=p_owner and d.status<>'completed')
    then band_now:='review'; end if;
  if p_action='declare' and band_now<>decision then return denied; end if;
  if band_now not in ('adult','teen') then
    if p_action not in ('read','declare') then return denied; end if;
    return jsonb_build_object('code','ok','band',band_now,'offices','[]'::jsonb,'links','[]'::jsonb);
  end if;

  if p_action='request' then
    select * into office_row from private.native_school_offices
      where id=(p_input->>'office')::uuid and official=p_owner and not suspended and valid_until>now() for update;
    if not found or band_now<>'adult' or (p_input->'checked') is distinct from 'true'::jsonb then return denied; end if;
    if (select count(*) from private.native_school_families where office=office_row.id and requested_at>now()-interval '1 day')>=300
      then return denied; end if;
    select id into athlete_id from auth.users where lower(email)=lower(trim(p_input->>'athlete')) and email_confirmed_at is not null;
    select id into guardian_id from auth.users where lower(email)=lower(trim(p_input->>'guardian')) and email_confirmed_at is not null;
    if p_owner in (athlete_id,guardian_id) or not private.native_age_matches(athlete_id,'teen')
       or not private.native_age_matches(guardian_id,'adult') then return denied; end if;
    update private.native_school_families set ended_at=now()
      where office=office_row.id and athlete=athlete_id and guardian=guardian_id and ended_at is null
        and guardian_at is null and requested_at<=now()-interval '7 days';
    insert into private.native_school_families(office,athlete,guardian)
      values(office_row.id,athlete_id,guardian_id) on conflict do nothing;
  elsif p_action in ('approve','end') then
    select * into link_row from private.native_school_families where id=(p_input->>'id')::uuid for update;
    if not found then return denied; end if;
    select * into office_row from private.native_school_offices where id=link_row.office for share;
    if not found or p_owner not in (link_row.athlete,link_row.guardian,office_row.official)
      or (p_owner=link_row.guardian and link_row.athlete_at is null) then return denied; end if;
    if p_action='end' then
      update private.native_school_families set ended_at=now() where id=link_row.id and ended_at is null;
    else
      if link_row.ended_at is not null or office_row.suspended or office_row.valid_until<=now()
        or link_row.requested_at<=now()-interval '7 days' or p_owner=office_row.official
        or not private.native_age_matches(office_row.official,'adult')
        or not private.native_age_matches(link_row.athlete,'teen')
        or not private.native_age_matches(link_row.guardian,'adult') then return denied; end if;
      if p_owner=link_row.athlete then
        update private.native_school_families set athlete_at=coalesce(athlete_at,now()) where id=link_row.id;
      else
        update private.native_school_families set guardian_at=coalesce(guardian_at,now()) where id=link_row.id;
      end if;
    end if;
  end if;

  -- Return only the actor's own links and masked account hints, never a roster.
  with offices as (
    select * from private.native_school_offices where not suspended and valid_until>now()
      and private.native_age_matches(official,'adult')
  ), visible as (
    select f.*,o.school,o.official,o.valid_until,
      case when f.athlete=p_owner then 'athlete' when f.guardian=p_owner then 'guardian' else 'office' end as role
    from private.native_school_families f join offices o on o.id=f.office
    where f.ended_at is null and (f.guardian_at is not null or f.requested_at>now()-interval '7 days')
      and (f.athlete=p_owner or o.official=p_owner or (f.guardian=p_owner and f.athlete_at is not null))
      and private.native_age_matches(f.athlete,'teen') and private.native_age_matches(f.guardian,'adult')
  )
  select jsonb_build_object('code','ok','band',band_now,
    'offices',coalesce((select jsonb_agg(jsonb_build_object('id',id,'school',school) order by school,id)
      from offices where official=p_owner),'[]'::jsonb),
    'links',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'school',v.school,'role',v.role,
      'status',case when v.guardian_at is not null then 'linked' when v.athlete_at is null then 'athlete' else 'guardian' end,
      'expires',case when v.guardian_at is null then least(v.valid_until,v.requested_at+interval '7 days') else v.valid_until end,
      'athlete',left(a.email,2)||'•••@'||split_part(a.email,'@',2),
      'guardian',left(g.email,2)||'•••@'||split_part(g.email,'@',2)) order by v.requested_at desc,v.id)
      from visible v join auth.users a on a.id=v.athlete join auth.users g on g.id=v.guardian),'[]'::jsonb))
    into result;
  return result;
end;
$$;
revoke all on function public.native_family_access(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.native_family_access(uuid,text,jsonb) to service_role;

commit;
