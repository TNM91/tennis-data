begin;
set local lock_timeout = '5s';

-- A roster record occupies a place before its app invitation is accepted.
-- Never use a name, sort filter, reply time or the student's own teams to pick it.
create index if not exists coach_first_student_order
  on public.coach_player_links (coach_user_id,created_at,id) where status <> 'paused';

create function public.native_coach_slot() returns jsonb
language sql stable security invoker set search_path='' as $$
  with roster as (
    select id,status,created_at from public.coach_player_links
    where coach_user_id=auth.uid()
    order by (status='paused'),created_at,id limit 2
  )
  select case when public.native_adult_eligible() then jsonb_build_object(
    'id',(select id from roster order by (status='paused'),created_at,id limit 1),
    'paused',coalesce((select status='paused' from roster order by (status='paused'),created_at,id limit 1),false),
    'more',(select count(*)>1 from roster)
  ) end
$$;
revoke all on function public.native_coach_slot() from public,anon,service_role;
grant execute on function public.native_coach_slot() to authenticated;

-- Scope database writes too, including simultaneous creation on two devices.
-- Service-owned account erasure and player check-ins are not roster additions.
create function private.guard_coach_capacity() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid;
  link_id text;
  first_id text;
  is_roster boolean := tg_table_name='coach_player_links';
begin
  if tg_table_name='native_coach_assessments' then
    owner_id:=new.coach_id;
    link_id:=new.student_link_id;
  else
    owner_id:=new.coach_user_id;
    if is_roster then link_id:=new.id; else link_id:=new.student_link_id; end if;
  end if;
  if is_roster and tg_op='UPDATE' then
    if auth.uid() is not null and (old.id<>new.id or old.coach_user_id<>owner_id or old.created_at<>new.created_at) then
      raise exception 'Roster identity changed' using errcode='42501';
    end if;
    if new.status='paused' and (tg_op='UPDATE' and old.status<>'paused') then return new; end if;
  end if;
  if auth.uid() is distinct from owner_id then
    if tg_table_name='coach_assignments' then return new; end if;
    if is_roster then
      if tg_op='INSERT' or new.player_user_id is null or old.player_user_id is not distinct from new.player_user_id then return new; end if;
    elsif tg_table_name='coach_student_invites' then
      if new.status<>'accepted' then return new; end if;
    end if;
  end if;
  if tg_table_name='coach_student_invites' then
    if new.status in ('revoked','expired') then return new; end if;
  end if;

  -- Match member entitlements including combined grants and store subscriptions.
  if exists(select from public.profiles p where p.id=owner_id and (
    (p.coach_subscription_active and (p.coach_access_expires_at is null or p.coach_access_expires_at>now()))
    or (p.captain_subscription_active and (p.captain_access_expires_at is null or p.captain_access_expires_at>now())
        and (p.tiq_team_league_entry_enabled or p.tiq_individual_league_creator_enabled)
        and (p.league_access_expires_at is null or p.league_access_expires_at>now()))
  )) or (public.native_store_purchase_access(owner_id)->>'proExpiresAt')::timestamptz>now()
  then return new; end if;

  perform pg_advisory_xact_lock(hashtextextended('coach-capacity:'||owner_id::text,0));
  select l.id into first_id from public.coach_player_links l
  where l.coach_user_id=owner_id and l.status<>'paused'
    and (l.player_user_id is null or public.native_private_coaching_allowed(owner_id,l.player_user_id))
  order by l.created_at,l.id limit 1;
  if private.native_age_matches(owner_id,'adult') is not true or
     (is_roster and first_id is not null and first_id<>link_id) or
     (not is_roster and (first_id is null or first_id is distinct from link_id))
  then raise exception 'One active student on Free' using errcode='PT402'; end if;
  return new;
end $$;
revoke all on function private.guard_coach_capacity() from public,anon,authenticated,service_role;
create trigger enforce_studio_capacity before insert or update on public.coach_player_links
 for each row execute function private.guard_coach_capacity();
create trigger enforce_studio_assignment before insert or update on public.coach_assignments
 for each row execute function private.guard_coach_capacity();
create trigger enforce_studio_invite before insert or update on public.coach_student_invites
 for each row execute function private.guard_coach_capacity();
create trigger enforce_studio_assessment before insert on private.native_coach_assessments
 for each row execute function private.guard_coach_capacity();
notify pgrst,'reload schema';
commit;
