begin;
set local lock_timeout = '5s';

-- Purchase management uses the actual StoreKit environment. Workspace access
-- retains its existing rules, and a sandbox record never becomes a production record.
create function public.apple_purchase_access_for_environment(p_owner uuid, p_environment text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when p_environment in ('Sandbox','Production') then jsonb_build_object(
    'ownerId', p_owner,
    'playerExpiresAt', max(m.expires_at),
    'captainExpiresAt', max(m.expires_at) filter (
      where m.product_id in ('com.tenaceiq.app.captain.monthly','com.tenaceiq.app.pro.monthly')
    ),
    'proExpiresAt', max(m.expires_at) filter (where m.product_id='com.tenaceiq.app.pro.monthly')
  ) else null end
  from tenaceiq_private.apple_memberships m
  join tenaceiq_private.apple_purchase_accounts a
    on a.owner_id=m.owner_id and a.account_token=m.account_token
  where m.owner_id=p_owner and m.environment=p_environment and m.status=1
    and not m.revoked and not m.upgraded and m.expires_at>now()
    and (m.environment='Production' or a.sandbox_enabled)
    and not exists (
      select 1 from public.account_deletion_requests where account_id=p_owner and automatic_consent
    );
$$;
revoke all on function public.apple_purchase_access_for_environment(uuid,text) from public,anon,authenticated;
grant execute on function public.apple_purchase_access_for_environment(uuid,text) to service_role;

-- Called by the server only after signature, current Apple status, SKU, group,
-- environment and exact app-account-token ownership have been verified.
-- Client environment hints and checkout preparation never call this function.
create function public.apple_purchase_confirm_sandbox(p_owner uuid,p_token uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_owner is null or p_token is null then return false; end if;
  perform 1 from auth.users where id=p_owner for key share;
  if not found or exists (
    select 1 from public.account_deletion_requests where account_id=p_owner and automatic_consent
  ) then return false; end if;
  update tenaceiq_private.apple_purchase_accounts set sandbox_enabled=true
    where owner_id=p_owner and account_token=p_token;
  return found;
end;
$$;
revoke all on function public.apple_purchase_confirm_sandbox(uuid,uuid) from public,anon,authenticated;
grant execute on function public.apple_purchase_confirm_sandbox(uuid,uuid) to service_role;

notify pgrst,'reload schema';
commit;
