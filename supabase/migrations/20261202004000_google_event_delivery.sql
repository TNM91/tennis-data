begin;
set local lock_timeout='5s';
set local statement_timeout='20s';

-- License-test event delivery stays outside both existing purchase namespaces.
-- Test receipts never insert a public league, tournament, or division.
do $$ begin
 if exists(select 1 from pg_namespace where nspname='tenaceiq_google_events') then raise exception 'Review the existing Google event namespace'; end if;
 if not public.google_purchase_catalog_ready() or not public.account_erasure_catalog_ready() then raise exception 'Purchase and deletion audits must pass first'; end if;
end $$;
create schema tenaceiq_google_events;
revoke all on schema tenaceiq_google_events from public,anon,authenticated,service_role;

create table tenaceiq_google_events.checkouts(
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 account_id text not null,
 product_id text not null check(product_id in ('com.tenaceiq.app.league.publish','com.tenaceiq.app.tournament.publish')),
 target_id uuid not null,
 revision uuid not null,
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=16384),
 profile_id text not null unique default (replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','')) check(profile_id~'^[0-9a-f]{64}$'),
 environment text not null default 'Test' check(environment='Test'),
 state text not null default 'pending' check(state in ('pending','paid','refunded','cancelled')),
 cancel_key uuid not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(owner_id,id),
 constraint google_event_account_owner_fkey foreign key(owner_id,account_id) references tenaceiq_google.accounts(owner_id,account_id) on delete cascade
);
create unique index google_event_one_checkout on tenaceiq_google_events.checkouts(owner_id,product_id,target_id) where state<>'cancelled';
create table tenaceiq_google_events.purchases(
 token_hash text primary key check(token_hash~'^[0-9a-f]{64}$'),
 owner_id uuid not null references auth.users(id) on delete cascade,
 checkout_id uuid not null unique,
 active boolean not null,
 acknowledged boolean not null,
 consumed boolean not null,
 settled boolean not null default false,
 purchased_at timestamptz not null,
 checked_at timestamptz not null default clock_timestamp(),
 constraint google_event_purchase_checkout_fkey foreign key(owner_id,checkout_id) references tenaceiq_google_events.checkouts(owner_id,id) on delete cascade
);
create table tenaceiq_google_events.operations(
 operation_id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 checkout_id uuid not null,
 token_hash text not null check(token_hash~'^[0-9a-f]{64}$'),
 fingerprint text not null check(fingerprint~'^[0-9a-f]{64}$'),
 lease uuid not null default gen_random_uuid(),
 lease_until timestamptz not null default clock_timestamp()+interval '90 seconds',
 saved boolean not null default false,
 created_at timestamptz not null default clock_timestamp(),
 constraint google_event_operation_checkout_fkey foreign key(owner_id,checkout_id) references tenaceiq_google_events.checkouts(owner_id,id) on delete cascade
);
create index google_event_operations_checkout on tenaceiq_google_events.operations(checkout_id,lease_until);
create index google_event_operations_token on tenaceiq_google_events.operations(token_hash,lease_until);
create index google_event_operations_cleanup on tenaceiq_google_events.operations(owner_id,created_at);
alter table tenaceiq_google_events.checkouts enable row level security;
alter table tenaceiq_google_events.purchases enable row level security;
alter table tenaceiq_google_events.operations enable row level security;
revoke all on all tables in schema tenaceiq_google_events from public,anon,authenticated,service_role;

create function tenaceiq_google_events.receipt(p tenaceiq_google_events.purchases) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('ownerId',c.owner_id,'targetId',c.target_id,'productId',c.product_id,'accountId',c.account_id,
 'profileId',c.profile_id,'tokenHash',p.token_hash,'environment',c.environment,'delivered',true,'active',p.active,
 'consumed',p.consumed,'settled',p.settled)
 from tenaceiq_google_events.checkouts c where c.id=p.checkout_id and c.owner_id=p.owner_id;
$$;
revoke all on function tenaceiq_google_events.receipt(tenaceiq_google_events.purchases) from public,anon,authenticated,service_role;

create function public.google_event_checkout(p_owner uuid,p_product text,p_target uuid,p_action text,
 p_expected uuid default null,p_attempt uuid default null,p_cancel_key uuid default null) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare a tenaceiq_google.accounts;c tenaceiq_google_events.checkouts;snapshot jsonb;revision uuid;details jsonb;
begin
 if not public.google_event_catalog_ready() then return jsonb_build_object('ok',false,'status',503); end if;
 if p_owner is null or p_target is null or p_product is null or p_product not in ('com.tenaceiq.app.league.publish','com.tenaceiq.app.tournament.publish')
 or p_action is null or p_action not in ('status','prepare','cancel') or (p_action<>'status' and (p_attempt is null or p_cancel_key is null))
 or (p_action='prepare' and p_expected is null) then return jsonb_build_object('ok',false,'status',400); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-owner:'||p_owner::text,0));
 perform 1 from auth.users where id=p_owner for key share;
 if not found or not tenaceiq_google.owner_ready(p_owner) then return jsonb_build_object('ok',false,'status',403); end if;
 select * into a from tenaceiq_google.accounts where owner_id=p_owner;
 if not found or not a.test_enabled then return jsonb_build_object('ok',false,'status',403); end if;
 select * into c from tenaceiq_google_events.checkouts where owner_id=p_owner and product_id=p_product and target_id=p_target and state<>'cancelled' for update;
 if found then
  if p_action='cancel' and c.id=p_attempt and c.cancel_key=p_cancel_key and c.state='pending'
   and not exists(select 1 from tenaceiq_google_events.operations where checkout_id=c.id and lease_until>clock_timestamp())
   and not exists(select 1 from tenaceiq_google_events.purchases where checkout_id=c.id) then
   update tenaceiq_google_events.checkouts set state='cancelled' where id=c.id;
   return jsonb_build_object('ok',true,'state','ready');
  end if;
  return jsonb_build_object('ok',true,'state',c.state,'attemptId',c.id,'profileId',c.profile_id,'accountId',c.account_id,
   'ownerId',c.owner_id,'productId',c.product_id,'targetId',c.target_id,'environment',c.environment,'start',false,
   'settled',coalesce((select p.settled from tenaceiq_google_events.purchases p where p.checkout_id=c.id),false));
 end if;
 -- Lock the same validated organizer records that the website and iOS use.
 if p_product='com.tenaceiq.app.league.publish' then
  select draft,private.native_league_drafts.revision into details,revision from private.native_league_drafts where owner_id=p_owner and private.native_league_drafts.revision=p_target for update;
  snapshot:=jsonb_build_object('draft',details);
  if details is not null and ((details->>'weeks')::int not between 1 and 12 or
   (details->>'startsOn')::date+((details->>'weeks')::int*7-1)<(clock_timestamp() at time zone (details->>'timeZone'))::date) then return jsonb_build_object('ok',true,'state','setup'); end if;
 else
  select jsonb_build_object('draft',s.draft,'settings',s.settings),s.settings_revision,s.settings into snapshot,revision,details
   from private.native_tournament_setups s where s.owner_id=p_owner and s.id=p_target for update;
  if details is not null and (details->>'registrationClosesOn')::date<(clock_timestamp() at time zone (details->>'timeZone'))::date then return jsonb_build_object('ok',true,'state','setup'); end if;
 end if;
 if details is null or revision is null then return jsonb_build_object('ok',false,'status',409,'code','settings_changed'); end if;
 -- A cancellation tombstone prevents a delayed prepare from reopening payment.
 if p_action='cancel' then
  insert into tenaceiq_google_events.checkouts(id,owner_id,account_id,product_id,target_id,revision,snapshot,cancel_key,state)
   values(p_attempt,p_owner,a.account_id,p_product,p_target,revision,snapshot,p_cancel_key,'cancelled') on conflict(id) do nothing;
  if not exists(select 1 from tenaceiq_google_events.checkouts where id=p_attempt and owner_id=p_owner and product_id=p_product and target_id=p_target and cancel_key=p_cancel_key and state='cancelled') then return jsonb_build_object('ok',false,'status',409); end if;
  return jsonb_build_object('ok',true,'state','ready');
 end if;
 if p_action='status' then return jsonb_build_object('ok',true,'state','ready'); end if;
 if revision is distinct from p_expected then return jsonb_build_object('ok',false,'status',409,'code','settings_changed'); end if;
 insert into tenaceiq_google_events.checkouts(id,owner_id,account_id,product_id,target_id,revision,snapshot,cancel_key)
  values(p_attempt,p_owner,a.account_id,p_product,p_target,revision,snapshot,p_cancel_key) on conflict(id) do nothing returning * into c;
 if not found then
  if exists(select 1 from tenaceiq_google_events.checkouts where id=p_attempt and owner_id=p_owner and product_id=p_product and target_id=p_target and cancel_key=p_cancel_key and state='cancelled') then return jsonb_build_object('ok',true,'state','ready'); end if;
  return jsonb_build_object('ok',false,'status',409);
 end if;
 return jsonb_build_object('ok',true,'state',c.state,'attemptId',c.id,'profileId',c.profile_id,'accountId',c.account_id,
  'ownerId',c.owner_id,'productId',c.product_id,'targetId',c.target_id,'environment',c.environment,'start',true,'settled',false);
end $$;

create function public.google_event_claim(p_owner uuid,p_account text,p_product text,p_target uuid,p_operation uuid,p_token_hash text,p_fingerprint text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare a tenaceiq_google.accounts;c tenaceiq_google_events.checkouts;o tenaceiq_google_events.operations;
begin
 if not public.google_event_catalog_ready() then return jsonb_build_object('ok',false,'status',503); end if;
 if p_owner is null or p_target is null or p_operation is null or p_account is null or p_account!~'^[0-9a-f]{64}$'
 or p_token_hash is null or p_token_hash!~'^[0-9a-f]{64}$' or p_fingerprint is null or p_fingerprint!~'^[0-9a-f]{64}$' then return jsonb_build_object('ok',false,'status',400); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-owner:'||p_owner::text,0));
 perform pg_advisory_xact_lock(hashtextextended('google-token:'||p_token_hash,0));
 perform 1 from auth.users where id=p_owner for key share;
 if not found or not tenaceiq_google.owner_ready(p_owner) then return jsonb_build_object('ok',false,'status',403); end if;
 select * into a from tenaceiq_google.accounts where owner_id=p_owner for update;
 if not found or not a.test_enabled or a.account_id<>p_account then return jsonb_build_object('ok',false,'status',403); end if;
 if a.rate_window<clock_timestamp()-interval '15 minutes' then update tenaceiq_google.accounts set rate_count=0,rate_window=clock_timestamp() where owner_id=p_owner returning * into a; end if;
 if a.rate_count>=20 then return jsonb_build_object('ok',false,'status',429); end if;
 update tenaceiq_google.accounts set rate_count=rate_count+1 where owner_id=p_owner;
 select * into c from tenaceiq_google_events.checkouts where owner_id=p_owner and account_id=p_account and product_id=p_product and target_id=p_target and state<>'cancelled' for update;
 if not found then return jsonb_build_object('ok',false,'status',409); end if;
 if exists(select 1 from tenaceiq_google_events.purchases where (token_hash=p_token_hash and checkout_id<>c.id) or (checkout_id=c.id and token_hash<>p_token_hash))
 or exists(select 1 from tenaceiq_google_events.operations where lease_until>clock_timestamp() and (checkout_id=c.id or token_hash=p_token_hash)) then return jsonb_build_object('ok',false,'status',409); end if;
 select * into o from tenaceiq_google_events.operations where operation_id=p_operation for update;
 if found and (o.owner_id<>p_owner or o.checkout_id<>c.id or o.token_hash<>p_token_hash or o.fingerprint<>p_fingerprint) then return jsonb_build_object('ok',false,'status',409); end if;
 insert into tenaceiq_google_events.operations(operation_id,owner_id,checkout_id,token_hash,fingerprint)
 values(p_operation,p_owner,c.id,p_token_hash,p_fingerprint) on conflict(operation_id) do update
  set lease=gen_random_uuid(),lease_until=clock_timestamp()+interval '90 seconds',saved=false returning * into o;
 -- Keep transient retry bookkeeping bounded; durable receipts and cancellation
 -- tombstones remain intact for ownership and recovery.
 delete from tenaceiq_google_events.operations where operation_id in(select operation_id from tenaceiq_google_events.operations
  where owner_id=p_owner and created_at<clock_timestamp()-interval '1 day' and lease_until<=clock_timestamp() order by created_at limit 25);
 return jsonb_build_object('ok',true,'ownerId',p_owner,'targetId',c.target_id,'productId',c.product_id,'accountId',c.account_id,
  'profileId',c.profile_id,'tokenHash',p_token_hash,'environment',c.environment,'lease',o.lease,
  'delivered',exists(select 1 from tenaceiq_google_events.purchases where token_hash=p_token_hash and checkout_id=c.id));
end $$;

create function public.google_event_save(p_owner uuid,p_operation uuid,p_lease uuid,p_evidence jsonb) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare o tenaceiq_google_events.operations;c tenaceiq_google_events.checkouts;old tenaceiq_google_events.purchases;p tenaceiq_google_events.purchases;
begin
 if not public.google_event_catalog_ready() then return jsonb_build_object('ok',false,'status',503); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-owner:'||p_owner::text,0));
 select * into o from tenaceiq_google_events.operations where owner_id=p_owner and operation_id=p_operation;
 if not found then return jsonb_build_object('ok',false,'status',409); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-token:'||o.token_hash,0));
 perform 1 from auth.users where id=p_owner for key share;
 if not found or not tenaceiq_google.owner_ready(p_owner) or not exists(select 1 from tenaceiq_google.accounts where owner_id=p_owner and test_enabled) then return jsonb_build_object('ok',false,'status',403); end if;
 select * into o from tenaceiq_google_events.operations where owner_id=p_owner and operation_id=p_operation for update;
 if o.lease is distinct from p_lease or o.lease_until<=clock_timestamp() then return jsonb_build_object('ok',false,'status',409); end if;
 select * into c from tenaceiq_google_events.checkouts where id=o.checkout_id and owner_id=p_owner for update;
 if not found or c.state='cancelled' then return jsonb_build_object('ok',false,'status',409); end if;
 if p_evidence->>'tokenHash' is distinct from o.token_hash or p_evidence->>'accountId' is distinct from c.account_id
 or p_evidence->>'profileId' is distinct from c.profile_id or p_evidence->>'productId' is distinct from c.product_id
 or p_evidence->>'environment' is distinct from 'Test' or p_evidence->>'kind' is distinct from (case when c.product_id='com.tenaceiq.app.league.publish' then 'league' else 'tournament' end)
 or jsonb_typeof(p_evidence->'active') is distinct from 'boolean' or jsonb_typeof(p_evidence->'consumed') is distinct from 'boolean'
 or jsonb_typeof(p_evidence->'acknowledged') is distinct from 'boolean' or jsonb_typeof(p_evidence->'purchasedAt') is distinct from 'number'
 or coalesce(p_evidence->>'purchasedAt','')!~'^[0-9]{1,13}$' or jsonb_typeof(p_evidence->'expiresAt') is distinct from 'null'
 or jsonb_typeof(p_evidence->'linkedTokenHash') is distinct from 'null' or jsonb_typeof(p_evidence->'subscriptionState') is distinct from 'null'
 then return jsonb_build_object('ok',false,'status',400); end if;
 select * into old from tenaceiq_google_events.purchases where token_hash=o.token_hash for update;
 if found and (old.owner_id<>p_owner or old.checkout_id<>c.id) then return jsonb_build_object('ok',false,'status',409); end if;
 if (p_evidence->>'consumed')::boolean and (old.token_hash is null or not (p_evidence->>'acknowledged')::boolean) then return jsonb_build_object('ok',false,'status',409); end if;
 p.token_hash:=o.token_hash;p.owner_id:=p_owner;p.checkout_id:=c.id;
 p.purchased_at:=to_timestamp((p_evidence->>'purchasedAt')::double precision/1000);
 if p.purchased_at<c.created_at-interval '5 minutes' or p.purchased_at>clock_timestamp()+interval '5 minutes'
 or old.purchased_at is not null and p.purchased_at<>old.purchased_at then return jsonb_build_object('ok',false,'status',400); end if;
 -- A consumable refund is terminal. A stale provider read cannot revive it.
 p.active:=(p_evidence->>'active')::boolean and coalesce(old.active,true);
 p.acknowledged:=coalesce(old.acknowledged,false) or (p_evidence->>'acknowledged')::boolean;
 p.consumed:=coalesce(old.consumed,false) or (p_evidence->>'consumed')::boolean;
 p.settled:=false;p.checked_at:=clock_timestamp();
 insert into tenaceiq_google_events.purchases values(p.*) on conflict(token_hash) do update
 set active=excluded.active,acknowledged=excluded.acknowledged,consumed=excluded.consumed,settled=false,checked_at=excluded.checked_at returning * into p;
 update tenaceiq_google_events.checkouts set state=case when p.active then 'paid' else 'refunded' end where id=c.id;
 update tenaceiq_google_events.operations set saved=true where operation_id=p_operation;
 return jsonb_build_object('ok',true,'receipt',tenaceiq_google_events.receipt(p));
end $$;

create function public.google_event_settle(p_owner uuid,p_operation uuid,p_lease uuid,p_consumed boolean) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare o tenaceiq_google_events.operations;p tenaceiq_google_events.purchases;
begin
 if not public.google_event_catalog_ready() then return jsonb_build_object('ok',false,'status',503); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-owner:'||p_owner::text,0));
 select * into o from tenaceiq_google_events.operations where owner_id=p_owner and operation_id=p_operation for update;
 if not found or o.lease is distinct from p_lease or o.lease_until<=clock_timestamp() or not o.saved or p_consumed is null then return jsonb_build_object('ok',false,'status',409); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-token:'||o.token_hash,0));
 perform 1 from auth.users where id=p_owner for key share;
 if not found or not tenaceiq_google.owner_ready(p_owner) or not exists(select 1 from tenaceiq_google.accounts where owner_id=p_owner and test_enabled) then return jsonb_build_object('ok',false,'status',403); end if;
 select * into p from tenaceiq_google_events.purchases where token_hash=o.token_hash and owner_id=p_owner and checkout_id=o.checkout_id for update;
 if not found or p.active and not p_consumed then return jsonb_build_object('ok',false,'status',409); end if;
 update tenaceiq_google_events.purchases set settled=true,consumed=consumed or p_consumed,acknowledged=acknowledged or p_consumed where token_hash=o.token_hash returning * into p;
 update tenaceiq_google_events.operations set lease_until=clock_timestamp() where operation_id=p_operation;
 return jsonb_build_object('ok',true,'receipt',tenaceiq_google_events.receipt(p));
end $$;
create function public.google_event_release(p_owner uuid,p_operation uuid,p_lease uuid) returns void
language sql security definer set search_path='' as $$
 update tenaceiq_google_events.operations set lease_until=clock_timestamp() where owner_id=p_owner and operation_id=p_operation and lease=p_lease;
$$;

create function tenaceiq_google_events.lock_draft() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='native_league_drafts' then
  if old.revision is distinct from new.revision and exists(select 1 from tenaceiq_google_events.checkouts c
   where c.owner_id=old.owner_id and c.product_id='com.tenaceiq.app.league.publish' and
    (c.target_id=old.revision and c.state='pending' or c.target_id=new.revision and c.state<>'cancelled')) then
   raise exception 'google_event_checkout_pending' using errcode='23514';
  end if;
 elsif (old.settings_revision is distinct from new.settings_revision or old.settings is distinct from new.settings or old.draft is distinct from new.draft)
 and exists(select 1 from tenaceiq_google_events.checkouts c where c.owner_id=old.owner_id and c.product_id='com.tenaceiq.app.tournament.publish' and c.target_id=old.id and c.state='pending') then
  raise exception 'google_event_checkout_pending' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function tenaceiq_google_events.lock_draft() from public,anon,authenticated,service_role;
create trigger google_event_league_draft_guard before update on private.native_league_drafts for each row execute function tenaceiq_google_events.lock_draft();
create trigger google_event_tournament_draft_guard before update on private.native_tournament_setups for each row execute function tenaceiq_google_events.lock_draft();

create function public.google_event_catalog_ready() returns boolean
language sql stable security definer set search_path='' as $$
 with expected(t,c,d,n) as(values
 ('checkouts','id','uuid','NO'),('checkouts','owner_id','uuid','NO'),('checkouts','account_id','text','NO'),('checkouts','product_id','text','NO'),('checkouts','target_id','uuid','NO'),('checkouts','revision','uuid','NO'),('checkouts','snapshot','jsonb','NO'),('checkouts','profile_id','text','NO'),('checkouts','environment','text','NO'),('checkouts','state','text','NO'),('checkouts','cancel_key','uuid','NO'),('checkouts','created_at','timestamp with time zone','NO'),
 ('purchases','token_hash','text','NO'),('purchases','owner_id','uuid','NO'),('purchases','checkout_id','uuid','NO'),('purchases','active','boolean','NO'),('purchases','acknowledged','boolean','NO'),('purchases','consumed','boolean','NO'),('purchases','settled','boolean','NO'),('purchases','purchased_at','timestamp with time zone','NO'),('purchases','checked_at','timestamp with time zone','NO'),
 ('operations','operation_id','uuid','NO'),('operations','owner_id','uuid','NO'),('operations','checkout_id','uuid','NO'),('operations','token_hash','text','NO'),('operations','fingerprint','text','NO'),('operations','lease','uuid','NO'),('operations','lease_until','timestamp with time zone','NO'),('operations','saved','boolean','NO'),('operations','created_at','timestamp with time zone','NO')),
 actual as(select table_name t,column_name c,data_type d,is_nullable n from information_schema.columns where table_schema='tenaceiq_google_events')
 select public.google_purchase_catalog_ready()
 and not exists(select 1 from expected e full join actual a using(t,c) where e.d is distinct from a.d or e.n is distinct from a.n)
 and (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='tenaceiq_google_events' and c.relkind='r' and c.relrowsecurity and c.relpersistence='p')=3
 and not exists(select 1 from (values('anon'),('authenticated'),('service_role')) r(role) where has_schema_privilege(r.role,'tenaceiq_google_events','USAGE,CREATE'))
 and not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join (values('anon'),('authenticated'),('service_role')) r(role) where n.nspname='tenaceiq_google_events' and c.relkind='r' and has_table_privilege(r.role,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
 and (select count(*) from pg_constraint f join pg_class c on c.oid=f.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='tenaceiq_google_events' and f.contype='f' and f.confrelid='auth.users'::regclass and pg_get_constraintdef(f.oid)='FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE')=3
 and exists(select 1 from pg_constraint where conrelid='tenaceiq_google_events.checkouts'::regclass and conname='google_event_account_owner_fkey' and pg_get_constraintdef(oid)='FOREIGN KEY (owner_id, account_id) REFERENCES tenaceiq_google.accounts(owner_id, account_id) ON DELETE CASCADE')
 and exists(select 1 from pg_constraint where conrelid='tenaceiq_google_events.purchases'::regclass and conname='google_event_purchase_checkout_fkey' and pg_get_constraintdef(oid)='FOREIGN KEY (owner_id, checkout_id) REFERENCES tenaceiq_google_events.checkouts(owner_id, id) ON DELETE CASCADE')
 and exists(select 1 from pg_constraint where conrelid='tenaceiq_google_events.operations'::regclass and conname='google_event_operation_checkout_fkey' and pg_get_constraintdef(oid)='FOREIGN KEY (owner_id, checkout_id) REFERENCES tenaceiq_google_events.checkouts(owner_id, id) ON DELETE CASCADE')
 and not exists(select 1 from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='tenaceiq_google_events' and not t.tgisinternal)
 and (select count(*) from pg_trigger where not tgisinternal and tgfoid='tenaceiq_google_events.lock_draft()'::regprocedure and tgenabled='O' and tgrelid in ('private.native_league_drafts'::regclass,'private.native_tournament_setups'::regclass))=2
 and (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('google_event_checkout','google_event_claim','google_event_save','google_event_settle','google_event_release','google_event_catalog_ready'))=6
 and not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('google_event_checkout','google_event_claim','google_event_save','google_event_settle','google_event_release','google_event_catalog_ready') and (not p.prosecdef or not coalesce(p.proconfig@>array['search_path=""'],false) or not has_function_privilege('service_role',p.oid,'EXECUTE') or has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE')));
$$;
revoke all on function public.google_event_checkout(uuid,text,uuid,text,uuid,uuid,uuid),public.google_event_claim(uuid,text,text,uuid,uuid,text,text),public.google_event_save(uuid,uuid,uuid,jsonb),public.google_event_settle(uuid,uuid,uuid,boolean),public.google_event_release(uuid,uuid,uuid),public.google_event_catalog_ready() from public,anon,authenticated;
grant execute on function public.google_event_checkout(uuid,text,uuid,text,uuid,uuid,uuid),public.google_event_claim(uuid,text,text,uuid,uuid,text,text),public.google_event_save(uuid,uuid,uuid,jsonb),public.google_event_settle(uuid,uuid,uuid,boolean),public.google_event_release(uuid,uuid,uuid),public.google_event_catalog_ready() to service_role;

do $guard$
declare source text;definition text;wrapped text;
begin
 if not public.google_event_catalog_ready() then raise exception 'Google event catalog did not validate'; end if;
 select p.prosrc into source from pg_proc p join pg_language l on l.oid=p.prolang where p.oid='public.account_erasure_catalog_ready()'::regprocedure and p.prosecdef and l.lanname='sql' and p.prorettype='boolean'::regtype;
 if source is null or not public.account_erasure_catalog_ready() then raise exception 'Review the existing deletion audit'; end if;
 definition:=pg_get_functiondef('public.account_erasure_catalog_ready()'::regprocedure);
 if source='' or (length(definition)-length(replace(definition,source,'')))<>length(source) then raise exception 'Deletion audit source is ambiguous'; end if;
 wrapped:='select public.google_event_catalog_ready() and ('||regexp_replace(source,';\s*$','')||E'\n)';
 execute replace(definition,source,wrapped);
 if not public.account_erasure_catalog_ready() then raise exception 'Combined deletion audit did not validate'; end if;
end $guard$;
notify pgrst,'reload schema';
commit;
