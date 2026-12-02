begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

-- Legacy license-test receipts predate encrypted token recovery. Once their
-- last known term ends, Play Billing still prevents a duplicate subscription.
-- Production and retained receipts continue to require canonical reconciliation.
create or replace function public.google_purchase_access(p_owner uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('ownerId',p_owner,'proExpiresAt',max(p.expires_at) filter(where p.active and p.expires_at>now()
  and (p.environment='Test' or p.settled and p.checked_at>now()-interval '7 hours' and exists(select 1 from tenaceiq_google_lifecycle.tokens t where t.token_hash=p.token_hash and t.owner_id=p_owner))),
 'purchaseBlocked',coalesce(bool_or((p.active and p.expires_at>now())
  or p.subscription_state in ('SUBSCRIPTION_STATE_ON_HOLD','SUBSCRIPTION_STATE_PAUSED')
  or p.subscription_state in ('SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD')
   and (p.environment='Production' or exists(select 1 from tenaceiq_google_lifecycle.tokens t where t.token_hash=p.token_hash and t.owner_id=p_owner))),false))
 from tenaceiq_google.purchases p join tenaceiq_google.accounts a on a.owner_id=p.owner_id and a.account_id=p.account_id
 where p.owner_id=p_owner and ((p.environment='Test' and a.test_enabled) or (p.environment='Production' and a.production_enabled))
 and tenaceiq_google.owner_ready(p_owner) and not exists(select 1 from tenaceiq_google.purchases successor where successor.linked_token_hash=p.token_hash);
$$;

do $$ begin
 if not public.google_lifecycle_catalog_ready() or not public.account_erasure_catalog_ready() then raise exception 'Purchase and deletion audits must pass'; end if;
end $$;
notify pgrst,'reload schema';
commit;
