begin;
set local lock_timeout = '5s';

-- A verified Sandbox transaction creates a real, private test competition.
-- Its environment is immutable; it can never become a public competition.
alter table public.tiq_leagues add column native_purchase_environment text not null default 'Production'
  check (native_purchase_environment in ('Sandbox','Production')),
  add constraint native_sandbox_leagues_are_private check (native_purchase_environment <> 'Sandbox' or not is_public);
alter table public.tiq_tournaments add column native_purchase_environment text not null default 'Production'
  check (native_purchase_environment in ('Sandbox','Production')),
  add constraint native_sandbox_tournaments_are_private check (native_purchase_environment <> 'Sandbox' or not is_public);

create function private.keep_native_purchase_environment()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.native_purchase_environment is distinct from old.native_purchase_environment then
    raise exception 'native_purchase_environment_is_immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.keep_native_purchase_environment() from public,anon,authenticated,service_role;
create trigger keep_native_league_purchase_environment before update of native_purchase_environment on public.tiq_leagues
  for each row execute function private.keep_native_purchase_environment();
create trigger keep_native_tournament_purchase_environment before update of native_purchase_environment on public.tiq_tournaments
  for each row execute function private.keep_native_purchase_environment();

-- Earlier league checkout prohibited any Sandbox workspace ID. Remove just
-- that constraint, failing closed if the deployed table differs from expected.
do $$
declare guard_name text; guard_count integer;
begin
  select count(*),min(conname) into guard_count,guard_name from pg_constraint
  where conrelid = 'private.native_league_purchases'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%environment%Production%public_id IS NULL%';
  if guard_count <> 1 then raise exception 'Review the Sandbox league purchase constraint'; end if;
  execute format('alter table private.native_league_purchases drop constraint %I',guard_name);
end;
$$;

-- A saved setup has one workspace. A different store environment requires a
-- separate setup, preventing ambiguous ownership after a live/test checkout race.
create unique index native_tournament_one_workspace
  on private.native_tournament_purchases(owner_id,event_id) where public_id is not null;
create unique index native_tournament_workspace_id
  on private.native_tournament_purchases(public_id) where public_id is not null;
create unique index native_league_one_workspace
  on private.native_league_purchases(owner_id,draft_revision) where public_id is not null;

-- Preserve the checkout contract expected by installed builds. New clients can
-- open privateId, while old clients still receive publicId:null in Sandbox.
create function private.native_league_checkout_json(purchase private.native_league_purchases)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('state',purchase.state,'token',purchase.token,
    'publicId',case when purchase.environment='Production' then purchase.public_id end)
    ||case when purchase.environment='Sandbox' and purchase.public_id is not null
      then jsonb_build_object('privateId',purchase.public_id) else '{}'::jsonb end;
$$;
revoke all on function private.native_league_checkout_json(private.native_league_purchases) from public,anon,authenticated,service_role;
create or replace function private.native_tournament_checkout_json(purchase private.native_tournament_purchases)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('state',purchase.status,'token',purchase.token,
    'publicId',case when purchase.environment='Production' then purchase.public_id end)
    ||case when purchase.environment='Sandbox' and purchase.public_id is not null
      then jsonb_build_object('privateId',purchase.public_id) else '{}'::jsonb end;
$$;

create function private.native_sandbox_competition_owner(p_kind text,p_id text,p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_owner is not null and not exists (
    select 1 from public.account_deletion_requests where account_id = p_owner and automatic_consent
  ) and case p_kind
    when 'league' then exists (
      select 1 from public.tiq_leagues league join private.native_league_purchases purchase
        on purchase.public_id = league.id and purchase.owner_id = league.created_by_user_id
      where league.id = p_id and league.created_by_user_id = p_owner and not league.is_public
        and league.native_purchase_environment = 'Sandbox' and purchase.environment = 'Sandbox' and purchase.state = 'paid'
    )
    when 'tournament' then exists (
      select 1 from public.tiq_tournaments item join public.tiq_tournaments root
        on root.id = coalesce(item.event_id,item.id) and root.is_event and root.event_id is null
      join private.native_tournament_purchases purchase
        on purchase.public_id = root.id and purchase.owner_id = root.created_by_user_id
      where item.id = p_id and item.created_by_user_id = p_owner and root.created_by_user_id = p_owner
        and not item.is_public and not root.is_public
        and item.native_purchase_environment = 'Sandbox' and root.native_purchase_environment = 'Sandbox'
        and purchase.environment = 'Sandbox' and purchase.status = 'paid'
    )
    else false end;
$$;
revoke all on function private.native_sandbox_competition_owner(text,text,uuid) from public,anon,authenticated,service_role;

-- The RLS entry point always binds the caller. It cannot inspect another
-- account's test competitions by supplying that account's identifier.
create function public.can_read_native_sandbox_competition(p_kind text,p_id text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.native_sandbox_competition_owner(p_kind,p_id,auth.uid());
$$;
revoke all on function public.can_read_native_sandbox_competition(text,text) from public,anon,authenticated,service_role;
grant execute on function public.can_read_native_sandbox_competition(text,text) to anon,authenticated;
create policy "Sandbox leagues require a paid owner" on public.tiq_leagues as restrictive for select to anon,authenticated
  using (native_purchase_environment <> 'Sandbox' or public.can_read_native_sandbox_competition('league',id));
create policy "Sandbox tournaments require a paid owner" on public.tiq_tournaments as restrictive for select to anon,authenticated
  using (native_purchase_environment <> 'Sandbox' or public.can_read_native_sandbox_competition('tournament',id));

-- Patch the current functions, preserving all verification ownership, replay,
-- cancellation, stale-revision and account-deletion checks. Abort on drift.
create function pg_temp.patch_private_sandbox(source text,marker text,replacement text,expected integer default 1)
returns text language plpgsql as $$
begin
  source := replace(source,chr(13),''); marker := replace(marker,chr(13),''); replacement := replace(replacement,chr(13),'');
  if marker = '' or length(source)-length(replace(source,marker,'')) <> length(marker)*expected then
    raise exception 'Private Sandbox patch requires review: %',marker;
  end if;
  return replace(source,marker,replacement);
end;
$$;

do $patch$
declare source text;
begin
  source := pg_get_functiondef('public.validate_tournament_event_division()'::regprocedure);
  execute pg_temp.patch_private_sandbox(source,'    new.starts_on := parent.starts_on;',
    $sql$    if new.native_purchase_environment is distinct from parent.native_purchase_environment then
      raise exception 'A division must use its event purchase environment' using errcode = '23514';
    end if;
    new.starts_on := parent.starts_on;$sql$);
  source := pg_get_functiondef('public.complete_native_tournament_purchase(uuid,uuid,text,text,timestamptz,boolean,uuid)'::regprocedure);
  source := pg_temp.patch_private_sandbox(source,
    'if not p_revoked and event_key is null and p_environment = ''Production'' then',
    $sql$if not p_revoked and event_key is null then
    if setup.settings_revision is distinct from purchase.settings_revision or exists (
      select 1 from private.native_tournament_purchases other where other.owner_id = purchase.owner_id
        and other.event_id = purchase.event_id and other.token <> purchase.token and other.public_id is not null
    ) then return jsonb_build_object('code','conflict'); end if;$sql$);
  source := pg_temp.patch_private_sandbox(source,'-- A sandbox receipt verifies checkout without placing a test event in the public directory.',
    '-- Verified Sandbox transactions activate a private workspace; Production transactions publish.');
  source := pg_temp.patch_private_sandbox(source,'is_event,created_by_user_id,updated_by_user_id,event_details)',
    'is_event,created_by_user_id,updated_by_user_id,event_details,native_purchase_environment)',2);
  source := pg_temp.patch_private_sandbox(source,$sql$setup.draft->>'venue',true,true,purchase.owner_id,purchase.owner_id,details)$sql$,
    $sql$setup.draft->>'venue',p_environment = 'Production',true,purchase.owner_id,purchase.owner_id,details,p_environment)$sql$);
  source := pg_temp.patch_private_sandbox(source,$sql$'open',setup.draft->>'date',setup.draft->>'venue',true,false,purchase.owner_id,purchase.owner_id,details$sql$,
    $sql$'open',setup.draft->>'date',setup.draft->>'venue',p_environment = 'Production',false,purchase.owner_id,purchase.owner_id,details,p_environment$sql$);
  source := pg_temp.patch_private_sandbox(source,'set is_public = not p_revoked where id = event_key and is_public = p_revoked;',
    $sql$set is_public = (p_environment = 'Production' and not p_revoked) where id = event_key;$sql$);
  execute source;

  source := pg_get_functiondef('public.complete_native_league_purchase(uuid,uuid,uuid,text,text,timestamptz,boolean)'::regprocedure);
  source := pg_temp.patch_private_sandbox(source,
    $sql$or (p_signed_at = purchase.signed_at and p_revoked and purchase.state = 'paid') then$sql$,
    $sql$or (p_signed_at = purchase.signed_at and p_revoked and purchase.state = 'paid')
     or (p_signed_at = purchase.signed_at and not p_revoked and purchase.state = 'paid' and purchase.public_id is null) then$sql$);
  source := pg_temp.patch_private_sandbox(source,$sql$if purchase.environment = 'Production' and league_id is null and not p_revoked then$sql$,
    $sql$if league_id is null and not p_revoked then
      if exists (select 1 from private.native_league_purchases other where other.owner_id = purchase.owner_id
        and other.draft_revision = purchase.draft_revision and other.token <> purchase.token and other.public_id is not null)
      then return jsonb_build_object('code','conflict'); end if;$sql$);
  source := pg_temp.patch_private_sandbox(source,'max_weeks, is_public, created_by_user_id, updated_by_user_id)',
    'max_weeks, is_public, created_by_user_id, updated_by_user_id, native_purchase_environment)');
  source := pg_temp.patch_private_sandbox(source,'true, purchase.owner_id, purchase.owner_id);',
    $sql$purchase.environment = 'Production', purchase.owner_id, purchase.owner_id, purchase.environment);$sql$);
  source := pg_temp.patch_private_sandbox(source,'set is_public = not p_revoked',$sql$set is_public = (purchase.environment = 'Production' and not p_revoked)$sql$);
  source := pg_temp.patch_private_sandbox(source,'where id = league_id and is_public = p_revoked;', 'where id = league_id;');
  execute source;

  -- Do not invite another charge against an already activated setup in a
  -- different environment. Existing purchase reconciliation still works.
  source := pg_get_functiondef('public.native_tournament_checkout(uuid,uuid,text,text,uuid,uuid,uuid)'::regprocedure);
  execute pg_temp.patch_private_sandbox(source,'if setup.settings_revision is null',
    $sql$if p_action = 'prepare' and exists (
    select 1 from private.native_tournament_purchases payment where payment.owner_id = p_owner and payment.event_id = p_event
      and payment.environment <> p_environment and (payment.status = 'pending' or payment.public_id is not null)
  ) then return jsonb_build_object('code','conflict'); end if;
  if setup.settings_revision is null$sql$);
  source := pg_get_functiondef('public.native_league_checkout(uuid,uuid,text,text,uuid,uuid)'::regprocedure);
  execute pg_temp.patch_private_sandbox(source,'select draft into details from private.native_league_drafts',
    $sql$if p_action = 'prepare' and exists (
    select 1 from private.native_league_purchases payment where payment.owner_id = p_owner and payment.draft_revision = p_draft
      and payment.environment <> p_environment and (payment.state = 'pending' or payment.public_id is not null)
  ) then return jsonb_build_object('code','conflict'); end if;
  select draft into details from private.native_league_drafts$sql$);

  source := pg_get_functiondef('private.lock_tournament_settings_during_checkout()'::regprocedure);
  execute pg_temp.patch_private_sandbox(source,$sql$or payment.environment = 'Production' and payment.status in ('paid','refunded')$sql$,
    $sql$or payment.public_id is not null and payment.status in ('paid','refunded')$sql$);
  source:=pg_get_functiondef('public.native_league_checkout(uuid,uuid,text,text,uuid,uuid)'::regprocedure);
  execute pg_temp.patch_private_sandbox(source,
    $sql$jsonb_build_object('state', purchase.state, 'token', purchase.token, 'publicId', purchase.public_id)$sql$,
    'private.native_league_checkout_json(purchase)');
  source:=pg_get_functiondef('public.complete_native_league_purchase(uuid,uuid,uuid,text,text,timestamptz,boolean)'::regprocedure);
  execute pg_temp.patch_private_sandbox(source,
    $sql$jsonb_build_object('state', purchase.state, 'token', purchase.token, 'publicId', purchase.public_id)$sql$,
    'private.native_league_checkout_json(purchase)');
end;
$patch$;
drop function pg_temp.patch_private_sandbox(text,text,text,integer);

notify pgrst,'reload schema';
commit;
