begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$ begin
 if not public.google_event_catalog_ready() or not public.account_erasure_catalog_ready() then raise exception 'Purchase and deletion audits must pass'; end if;
end $$;
create schema tenaceiq_google_lifecycle;
revoke all on schema tenaceiq_google_lifecycle from public,anon,authenticated,service_role;
create table tenaceiq_google_lifecycle.tokens(
 token_hash text primary key check(token_hash~'^[0-9a-f]{64}$'),
 owner_id uuid not null references auth.users(id) on delete cascade,
 account_id text not null, product_id text not null check(product_id in ('com.tenaceiq.app.pro.monthly','com.tenaceiq.app.league.publish','com.tenaceiq.app.tournament.publish')),
 target_id uuid,profile_id text,environment text not null check(environment in ('Test','Production')),
 cipher text not null check(octet_length(cipher)<=11060 and cipher~'^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]+$'),
 checked_at timestamptz not null,next_check_at timestamptz not null,
 expires_at timestamptz,lease uuid,lease_until timestamptz,failures integer not null default 0 check(failures between 0 and 20),urgent boolean not null default false,
 foreign key(owner_id,account_id) references tenaceiq_google.accounts(owner_id,account_id) on delete cascade,
 check((product_id='com.tenaceiq.app.pro.monthly' and target_id is null and profile_id is null) or (product_id<>'com.tenaceiq.app.pro.monthly' and target_id is not null and profile_id~'^[0-9a-f]{64}$'))
);
create index google_lifecycle_due on tenaceiq_google_lifecycle.tokens(next_check_at);
create index google_lifecycle_owner on tenaceiq_google_lifecycle.tokens(owner_id,checked_at);
create table tenaceiq_google_lifecycle.publications(
 checkout_id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,public_id text not null unique,
 foreign key(owner_id,checkout_id) references tenaceiq_google_events.checkouts(owner_id,id) on delete cascade
);
create table tenaceiq_google_lifecycle.refund_feed(
 id boolean primary key default true check(id),completed_until bigint not null default 0,
 window_start bigint,window_end bigint,page_token text check(octet_length(page_token)<=8192),
 lease uuid,lease_until timestamptz,next_check_at timestamptz not null default now(),failures integer not null default 0
);
insert into tenaceiq_google_lifecycle.refund_feed(id) values(true);
alter table tenaceiq_google_lifecycle.tokens enable row level security;
alter table tenaceiq_google_lifecycle.publications enable row level security;
alter table tenaceiq_google_lifecycle.refund_feed enable row level security;
revoke all on all tables in schema tenaceiq_google_lifecycle from public,anon,authenticated,service_role;
alter table tenaceiq_google_events.checkouts drop constraint checkouts_environment_check;
alter table tenaceiq_google_events.checkouts add constraint checkouts_environment_check check(environment in ('Test','Production'));

create function tenaceiq_google_lifecycle.publish_event(p_checkout uuid) returns void
language plpgsql set search_path='' as $$
declare c tenaceiq_google_events.checkouts;p tenaceiq_google_events.purchases;key text;draft jsonb;settings jsonb;first_day date;last_day date;
begin
 select * into c from tenaceiq_google_events.checkouts where id=p_checkout for update;
 if not found or c.environment<>'Production' or not tenaceiq_google.owner_ready(c.owner_id) then return; end if;
 select * into p from tenaceiq_google_events.purchases where checkout_id=c.id;
 if not found then return; end if;
 select public_id into key from tenaceiq_google_lifecycle.publications where checkout_id=c.id;
 if not p.active then
  if key is not null then
   if c.product_id='com.tenaceiq.app.league.publish' then update public.tiq_leagues set is_public=false where id=key and created_by_user_id=c.owner_id;
   else update public.tiq_tournaments set is_public=false where (id=key or event_id=key) and created_by_user_id=c.owner_id; end if;
  end if;
  return;
 end if;
 if key is not null then return; end if;
 if not p.settled or not p.consumed or not exists(select 1 from tenaceiq_google_lifecycle.tokens where token_hash=p.token_hash and owner_id=c.owner_id) then raise exception 'Google delivery must be persisted before publication'; end if;
 draft:=c.snapshot->'draft';settings:=c.snapshot->'settings';
 if c.product_id='com.tenaceiq.app.league.publish' then
  first_day:=(draft->>'startsOn')::date;last_day:=first_day+((draft->>'weeks')::int*7-1);
  key:='tiq-native-league-'||gen_random_uuid()::text;
  insert into public.tiq_leagues(id,league_name,league_format,season_label,season_status,location_label,starts_on,ends_on,schedule_time_zone,max_weeks,is_public,created_by_user_id,updated_by_user_id)
   values(key,draft->>'name',draft->>'format',to_char(first_day,'FMMonth YYYY'),case when last_day<(now() at time zone (draft->>'timeZone'))::date then 'completed' else 'active' end,draft->>'location',first_day,last_day,draft->>'timeZone',(draft->>'weeks')::int,true,c.owner_id,c.owner_id);
 else
  key:='tiq-native-event-'||gen_random_uuid()::text;
  insert into public.tiq_tournaments(id,name,format,entrant_type,status,starts_on,location_label,is_public,is_event,created_by_user_id,updated_by_user_id,event_details)
   values(key,draft->>'name','single_elimination','players','open',draft->>'date',draft->>'venue',true,true,c.owner_id,c.owner_id,jsonb_build_object('venueName',draft->>'venue','timeZone',settings->>'timeZone','registrationClosesOn',settings->>'registrationClosesOn'));
  insert into public.tiq_tournaments(id,event_id,name,format,entrant_type,status,starts_on,location_label,is_public,is_event,created_by_user_id,updated_by_user_id,event_details)
   select 'tiq-native-division-'||gen_random_uuid()::text,key,d->>'name',d->>'format',case when d->>'discipline'='doubles' then 'teams' else 'players' end,'open',draft->>'date',draft->>'venue',true,false,c.owner_id,c.owner_id,jsonb_build_object('venueName',draft->>'venue','timeZone',settings->>'timeZone','registrationClosesOn',settings->>'registrationClosesOn') from jsonb_array_elements(settings->'divisions') d;
 end if;
 insert into tenaceiq_google_lifecycle.publications(checkout_id,owner_id,public_id) values(c.id,c.owner_id,key);
end $$;
revoke all on function tenaceiq_google_lifecycle.publish_event(uuid) from public,anon,authenticated,service_role;

create or replace function public.google_purchase_prepare(p_owner uuid) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare a tenaceiq_google.accounts;profile jsonb;apple jsonb;google jsonb;
begin
 if not public.google_purchase_catalog_ready() then return jsonb_build_object('ok',false,'status',503); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-owner:'||p_owner::text,0));
 perform 1 from auth.users where id=p_owner for key share;
 if not found or not tenaceiq_google.owner_ready(p_owner) then return jsonb_build_object('ok',false,'status',403); end if;
 select * into a from tenaceiq_google.accounts where owner_id=p_owner;
 -- Account creation is restricted to the server and normal production readiness checks.
 if not found or not (a.test_enabled or a.production_enabled) then return jsonb_build_object('ok',false,'status',403); end if;
 select to_jsonb(p) into profile from public.profiles p where id=p_owner for update;
 apple:=public.apple_purchase_access(p_owner);
 google:=public.google_purchase_access(p_owner);
 if profile->>'role'='admin'
 or exists(select 1 from (values ('coach'),('captain')) tier(name)
   where (profile->>(tier.name||'_subscription_active'))::boolean is true
   and profile->>(tier.name||'_subscription_status') in ('active','trial','trialing')
   and ((profile->>(tier.name||'_access_expires_at')) is null or (profile->>(tier.name||'_access_expires_at'))::timestamptz>now()))
 or (profile->>'stripe_subscription_id' is not null and (profile->>'coach_subscription_status' in ('active','trial','trialing','past_due') or profile->>'captain_subscription_status' in ('active','trial','trialing','past_due')))
 or greatest((apple->>'captainExpiresAt')::timestamptz,(apple->>'proExpiresAt')::timestamptz)>now()
 or (google->>'purchaseBlocked')::boolean
 then return jsonb_build_object('ok',false,'status',409,'code','google_existing_access'); end if;
 return jsonb_build_object('ok',true,'productId','com.tenaceiq.app.pro.monthly','targetId',null,'accountId',a.account_id,'profileId',null);
end $$;

create or replace function public.google_purchase_claim(p_owner uuid,p_operation uuid,p_fingerprint text,p_token_hash text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare a tenaceiq_google.accounts;op tenaceiq_google.operations;
begin
 if not public.google_purchase_catalog_ready() then return jsonb_build_object('ok',false,'status',503); end if;
 if p_operation is null or p_fingerprint is null or p_fingerprint!~'^[0-9a-f]{64}$' or p_token_hash is null or p_token_hash!~'^[0-9a-f]{64}$' then return jsonb_build_object('ok',false,'status',400); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-owner:'||p_owner::text,0));
 perform pg_advisory_xact_lock(hashtextextended('google-token:'||p_token_hash,0));
 perform 1 from auth.users where id=p_owner for key share;
 if not found or not tenaceiq_google.owner_ready(p_owner) then return jsonb_build_object('ok',false,'status',403); end if;
 select * into a from tenaceiq_google.accounts where owner_id=p_owner for update;
 if not found or not (a.test_enabled or a.production_enabled) then return jsonb_build_object('ok',false,'status',403); end if;
 select * into op from tenaceiq_google.operations where operation_id=p_operation for update;
 if found and (op.owner_id<>p_owner or op.fingerprint<>p_fingerprint or op.token_hash<>p_token_hash) then return jsonb_build_object('ok',false,'status',409); end if;
 if exists(select 1 from tenaceiq_google.purchases where token_hash=p_token_hash and owner_id<>p_owner)
 or exists(select 1 from tenaceiq_google.operations where token_hash=p_token_hash and lease_until>clock_timestamp()) then return jsonb_build_object('ok',false,'status',409); end if;
 if a.rate_window>clock_timestamp()-interval '15 minutes' and a.rate_count>=20 then return jsonb_build_object('ok',false,'status',429); end if;
 update tenaceiq_google.accounts set rate_count=case when rate_window>clock_timestamp()-interval '15 minutes' then rate_count+1 else 1 end,
 rate_window=case when rate_window>clock_timestamp()-interval '15 minutes' then rate_window else clock_timestamp() end where owner_id=p_owner;
 insert into tenaceiq_google.operations(operation_id,owner_id,fingerprint,token_hash) values(p_operation,p_owner,p_fingerprint,p_token_hash)
 on conflict(operation_id) do update set lease=gen_random_uuid(),lease_until=clock_timestamp()+interval '90 seconds',saved=false returning * into op;
 delete from tenaceiq_google.operations where operation_id in(select operation_id from tenaceiq_google.operations where lease_until<clock_timestamp() and created_at<clock_timestamp()-interval '30 days' limit 25);
 return jsonb_build_object('ok',true,'lease',op.lease,'tokenHash',op.token_hash);
end $$;

create or replace function public.google_purchase_save(p_owner uuid,p_operation uuid,p_lease uuid,p_evidence jsonb) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare op tenaceiq_google.operations;a tenaceiq_google.accounts;old tenaceiq_google.purchases;p tenaceiq_google.purchases;linked text;
begin
 if not public.google_purchase_catalog_ready() then return jsonb_build_object('ok',false,'status',503); end if;
 select * into op from tenaceiq_google.operations where operation_id=p_operation and owner_id=p_owner;
 if not found then return jsonb_build_object('ok',false,'status',409); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-owner:'||p_owner::text,0));
 perform pg_advisory_xact_lock(hashtextextended('google-token:'||op.token_hash,0));
 perform 1 from auth.users where id=p_owner for key share;
 if not found or not tenaceiq_google.owner_ready(p_owner) then return jsonb_build_object('ok',false,'status',403); end if;
 select * into op from tenaceiq_google.operations where operation_id=p_operation and owner_id=p_owner for update;
 if not found or op.lease is distinct from p_lease or op.lease_until<=clock_timestamp() then return jsonb_build_object('ok',false,'status',409); end if;
 select * into a from tenaceiq_google.accounts where owner_id=p_owner;
 if not found or not (a.test_enabled or a.production_enabled) then return jsonb_build_object('ok',false,'status',403); end if;
 if p_evidence->>'tokenHash' is distinct from op.token_hash or p_evidence->>'productId' is distinct from 'com.tenaceiq.app.pro.monthly'
 or p_evidence->>'kind' is distinct from 'pro' or p_evidence->>'accountId' is distinct from a.account_id
 or coalesce(p_evidence->>'subscriptionState','') not in ('SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD','SUBSCRIPTION_STATE_CANCELED','SUBSCRIPTION_STATE_EXPIRED','SUBSCRIPTION_STATE_ON_HOLD','SUBSCRIPTION_STATE_PAUSED','SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED')
 or (p_evidence->>'environment' not in ('Test','Production') or p_evidence->>'environment' is null or (p_evidence->>'environment'='Test' and not a.test_enabled) or (p_evidence->>'environment'='Production' and not a.production_enabled)) or jsonb_typeof(p_evidence->'profileId') is distinct from 'null'
 or jsonb_typeof(p_evidence->'active') is distinct from 'boolean' or jsonb_typeof(p_evidence->'acknowledged') is distinct from 'boolean'
 or jsonb_typeof(p_evidence->'expiresAt') is distinct from 'number' or jsonb_typeof(p_evidence->'purchasedAt') is distinct from 'number'
 or jsonb_typeof(p_evidence->'consumed') is distinct from 'boolean' or (p_evidence->>'consumed')::boolean
 then return jsonb_build_object('ok',false,'status',400); end if;
 linked:=p_evidence->>'linkedTokenHash';
 if linked is not null and (linked!~'^[0-9a-f]{64}$' or linked=op.token_hash) then return jsonb_build_object('ok',false,'status',400); end if;
 select * into old from tenaceiq_google.purchases where token_hash=op.token_hash for update;
 if found and (old.owner_id<>p_owner or old.account_id<>a.account_id or old.environment is distinct from p_evidence->>'environment') then return jsonb_build_object('ok',false,'status',409); end if;
 if old.linked_token_hash is not null and linked is not null and linked<>old.linked_token_hash then return jsonb_build_object('ok',false,'status',409); end if;
 if linked is not null and not exists(select 1 from tenaceiq_google.purchases where token_hash=linked and owner_id=p_owner and account_id=a.account_id) then return jsonb_build_object('ok',false,'status',409); end if;
 p.token_hash:=op.token_hash;p.owner_id:=p_owner;p.account_id:=a.account_id;p.environment:=p_evidence->>'environment';p.product_id:='com.tenaceiq.app.pro.monthly';
 p.subscription_state:=p_evidence->>'subscriptionState';
 p.expires_at:=to_timestamp((p_evidence->>'expiresAt')::double precision/1000);p.purchased_at:=to_timestamp((p_evidence->>'purchasedAt')::double precision/1000);
 if p.purchased_at<'2000-01-01' or p.purchased_at>clock_timestamp()+interval '5 minutes' or p.expires_at<p.purchased_at then return jsonb_build_object('ok',false,'status',400); end if;
 p.active:=(p_evidence->>'active')::boolean;p.acknowledged:=coalesce(old.acknowledged,false) or (p_evidence->>'acknowledged')::boolean;p.settled:=coalesce(old.settled,false);
 p.linked_token_hash:=coalesce(linked,old.linked_token_hash);p.checked_at:=clock_timestamp();
 insert into tenaceiq_google.purchases values(p.*) on conflict(token_hash) do update set
 expires_at=excluded.expires_at,subscription_state=excluded.subscription_state,active=excluded.active,acknowledged=excluded.acknowledged,linked_token_hash=excluded.linked_token_hash,checked_at=excluded.checked_at returning * into p;
 update tenaceiq_google.operations set saved=true where operation_id=p_operation;
 return jsonb_build_object('ok',true,'saved',true,'ownerId',p_owner,'lease',p_lease,'receipt',tenaceiq_google.receipt(p));
end $$;

create or replace function public.google_event_checkout(p_owner uuid,p_product text,p_target uuid,p_action text,
 p_expected uuid default null,p_attempt uuid default null,p_cancel_key uuid default null) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare a tenaceiq_google.accounts;c tenaceiq_google_events.checkouts;snapshot jsonb;revision uuid;details jsonb;env text;
begin
 if not public.google_event_catalog_ready() then return jsonb_build_object('ok',false,'status',503); end if;
 if p_owner is null or p_target is null or p_product is null or p_product not in ('com.tenaceiq.app.league.publish','com.tenaceiq.app.tournament.publish')
 or p_action is null or p_action not in ('status','prepare','cancel') or (p_action<>'status' and (p_attempt is null or p_cancel_key is null))
 or (p_action='prepare' and p_expected is null) then return jsonb_build_object('ok',false,'status',400); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-owner:'||p_owner::text,0));
 perform 1 from auth.users where id=p_owner for key share;
 if not found or not tenaceiq_google.owner_ready(p_owner) then return jsonb_build_object('ok',false,'status',403); end if;
 select * into a from tenaceiq_google.accounts where owner_id=p_owner;
 if not found or not (a.test_enabled or a.production_enabled) then return jsonb_build_object('ok',false,'status',403); end if;
 env:=case when a.test_enabled then 'Test' else 'Production' end;
 select * into c from tenaceiq_google_events.checkouts where owner_id=p_owner and product_id=p_product and target_id=p_target and state<>'cancelled' for update;
 if found then
  if p_action='cancel' and c.id=p_attempt and c.cancel_key=p_cancel_key and c.state='pending'
   and not exists(select 1 from tenaceiq_google_events.operations where checkout_id=c.id and lease_until>clock_timestamp())
   and not exists(select 1 from tenaceiq_google_events.purchases where checkout_id=c.id) then
   update tenaceiq_google_events.checkouts set state='cancelled' where id=c.id;
   return jsonb_build_object('ok',true,'state','ready');
  end if;
  return jsonb_build_object('ok',true,'state',c.state,'attemptId',c.id,'profileId',c.profile_id,'accountId',c.account_id,
   'ownerId',c.owner_id,'productId',c.product_id,'targetId',c.target_id,'environment',c.environment,'publicId',(select public_id from tenaceiq_google_lifecycle.publications where checkout_id=c.id),'start',false,
   'settled',coalesce((select p.settled from tenaceiq_google_events.purchases p where p.checkout_id=c.id),false));
 end if;
 if p_product='com.tenaceiq.app.league.publish' then
  perform pg_advisory_xact_lock(hashtextextended('native-league-draft:'||p_owner::text,0));
  if exists(select 1 from private.native_league_purchases where owner_id=p_owner and draft_revision=p_target and state<>'cancelled') then return jsonb_build_object('ok',false,'status',409); end if;
 else
  perform pg_advisory_xact_lock(hashtextextended('native-tournament-setup:'||p_target::text,0));
  if exists(select 1 from private.native_tournament_purchases where owner_id=p_owner and event_id=p_target and status<>'cancelled') then return jsonb_build_object('ok',false,'status',409); end if;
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
  insert into tenaceiq_google_events.checkouts(id,owner_id,account_id,product_id,target_id,revision,snapshot,cancel_key,state,environment)
   values(p_attempt,p_owner,a.account_id,p_product,p_target,revision,snapshot,p_cancel_key,'cancelled',env) on conflict(id) do nothing;
  if not exists(select 1 from tenaceiq_google_events.checkouts where id=p_attempt and owner_id=p_owner and product_id=p_product and target_id=p_target and cancel_key=p_cancel_key and state='cancelled') then return jsonb_build_object('ok',false,'status',409); end if;
  return jsonb_build_object('ok',true,'state','ready');
 end if;
 if p_action='status' then return jsonb_build_object('ok',true,'state','ready'); end if;
 if revision is distinct from p_expected then return jsonb_build_object('ok',false,'status',409,'code','settings_changed'); end if;
 insert into tenaceiq_google_events.checkouts(id,owner_id,account_id,product_id,target_id,revision,snapshot,cancel_key,environment)
  values(p_attempt,p_owner,a.account_id,p_product,p_target,revision,snapshot,p_cancel_key,env) on conflict(id) do nothing returning * into c;
 if not found then
  if exists(select 1 from tenaceiq_google_events.checkouts where id=p_attempt and owner_id=p_owner and product_id=p_product and target_id=p_target and cancel_key=p_cancel_key and state='cancelled') then return jsonb_build_object('ok',true,'state','ready'); end if;
  return jsonb_build_object('ok',false,'status',409);
 end if;
 return jsonb_build_object('ok',true,'state',c.state,'attemptId',c.id,'profileId',c.profile_id,'accountId',c.account_id,
  'ownerId',c.owner_id,'productId',c.product_id,'targetId',c.target_id,'environment',c.environment,'start',true,'settled',false);
end $$;

create or replace function public.google_event_claim(p_owner uuid,p_account text,p_product text,p_target uuid,p_operation uuid,p_token_hash text,p_fingerprint text) returns jsonb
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
 if not found or not (a.test_enabled or a.production_enabled) or a.account_id<>p_account then return jsonb_build_object('ok',false,'status',403); end if;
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

create or replace function public.google_event_save(p_owner uuid,p_operation uuid,p_lease uuid,p_evidence jsonb) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare o tenaceiq_google_events.operations;c tenaceiq_google_events.checkouts;old tenaceiq_google_events.purchases;p tenaceiq_google_events.purchases;
begin
 if not public.google_event_catalog_ready() then return jsonb_build_object('ok',false,'status',503); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-owner:'||p_owner::text,0));
 select * into o from tenaceiq_google_events.operations where owner_id=p_owner and operation_id=p_operation;
 if not found then return jsonb_build_object('ok',false,'status',409); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-token:'||o.token_hash,0));
 perform 1 from auth.users where id=p_owner for key share;
 if not found or not tenaceiq_google.owner_ready(p_owner) or not exists(select 1 from tenaceiq_google.accounts where owner_id=p_owner and (test_enabled or production_enabled)) then return jsonb_build_object('ok',false,'status',403); end if;
 select * into o from tenaceiq_google_events.operations where owner_id=p_owner and operation_id=p_operation for update;
 if o.lease is distinct from p_lease or o.lease_until<=clock_timestamp() then return jsonb_build_object('ok',false,'status',409); end if;
 select * into c from tenaceiq_google_events.checkouts where id=o.checkout_id and owner_id=p_owner for update;
 if not found or c.state='cancelled' then return jsonb_build_object('ok',false,'status',409); end if;
 if p_evidence->>'tokenHash' is distinct from o.token_hash or p_evidence->>'accountId' is distinct from c.account_id
 or p_evidence->>'profileId' is distinct from c.profile_id or p_evidence->>'productId' is distinct from c.product_id
 or p_evidence->>'environment' is distinct from c.environment or p_evidence->>'kind' is distinct from (case when c.product_id='com.tenaceiq.app.league.publish' then 'league' else 'tournament' end)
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
 if not p.active then perform tenaceiq_google_lifecycle.publish_event(c.id); end if;
 update tenaceiq_google_events.operations set saved=true where operation_id=p_operation;
 return jsonb_build_object('ok',true,'receipt',tenaceiq_google_events.receipt(p));
end $$;

create or replace function public.google_event_settle(p_owner uuid,p_operation uuid,p_lease uuid,p_consumed boolean) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare o tenaceiq_google_events.operations;p tenaceiq_google_events.purchases;
begin
 if not public.google_event_catalog_ready() then return jsonb_build_object('ok',false,'status',503); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-owner:'||p_owner::text,0));
 select * into o from tenaceiq_google_events.operations where owner_id=p_owner and operation_id=p_operation for update;
 if not found or o.lease is distinct from p_lease or o.lease_until<=clock_timestamp() or not o.saved or p_consumed is null then return jsonb_build_object('ok',false,'status',409); end if;
 perform pg_advisory_xact_lock(hashtextextended('google-token:'||o.token_hash,0));
 perform 1 from auth.users where id=p_owner for key share;
 if not found or not tenaceiq_google.owner_ready(p_owner) or not exists(select 1 from tenaceiq_google.accounts where owner_id=p_owner and (test_enabled or production_enabled)) then return jsonb_build_object('ok',false,'status',403); end if;
 select * into p from tenaceiq_google_events.purchases where token_hash=o.token_hash and owner_id=p_owner and checkout_id=o.checkout_id for update;
 if not found or p.active and not p_consumed then return jsonb_build_object('ok',false,'status',409); end if;
 update tenaceiq_google_events.purchases set settled=true,consumed=consumed or p_consumed,acknowledged=acknowledged or p_consumed where token_hash=o.token_hash returning * into p;
 perform tenaceiq_google_lifecycle.publish_event(p.checkout_id);
 update tenaceiq_google_events.operations set lease_until=clock_timestamp() where operation_id=p_operation;
 return jsonb_build_object('ok',true,'receipt',tenaceiq_google_events.receipt(p));
end $$;

create or replace function tenaceiq_google_events.lock_draft() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='native_league_drafts' then
  if old.revision is distinct from new.revision and exists(select 1 from tenaceiq_google_events.checkouts c
   where c.owner_id=old.owner_id and c.product_id='com.tenaceiq.app.league.publish' and
    (c.target_id=old.revision and (c.state='pending' or c.environment='Production' and c.state in ('paid','refunded')) or c.target_id=new.revision and c.state<>'cancelled')) then
   raise exception 'google_event_checkout_pending' using errcode='23514';
  end if;
 elsif (old.settings_revision is distinct from new.settings_revision or old.settings is distinct from new.settings or old.draft is distinct from new.draft)
 and exists(select 1 from tenaceiq_google_events.checkouts c where c.owner_id=old.owner_id and c.product_id='com.tenaceiq.app.tournament.publish' and c.target_id=old.id and (c.state='pending' or c.environment='Production' and c.state in ('paid','refunded'))) then
  raise exception 'google_event_checkout_pending' using errcode='23514';
 end if;
 return new;
end $$;
create function public.google_lifecycle_open(p_owner uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not public.google_lifecycle_catalog_ready() or not tenaceiq_google.owner_ready(p_owner) then return null; end if;
 perform public.google_purchase_account(p_owner,true);
 update tenaceiq_google.accounts set production_enabled=true where owner_id=p_owner;
 return public.google_purchase_account(p_owner);
end $$;

create function public.google_lifecycle_remember(p_owner uuid,p_product text,p_target uuid,p_operation uuid,p_lease uuid,p_cipher text) returns boolean
language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare hash text;account text;env text;profile text;checked timestamptz;expiry timestamptz;next_check timestamptz;state text;active boolean;old tenaceiq_google_lifecycle.tokens;
begin
 if not tenaceiq_google.owner_ready(p_owner) or p_cipher is null or octet_length(p_cipher)>11060 or p_cipher!~'^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]+$' then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended('google-owner:'||p_owner::text,0));
 if p_product='com.tenaceiq.app.pro.monthly' and p_target is null then
  select p.token_hash,p.account_id,p.environment,p.checked_at,p.expires_at,p.subscription_state,p.active into hash,account,env,checked,expiry,state,active
   from tenaceiq_google.operations o join tenaceiq_google.purchases p on p.token_hash=o.token_hash and p.owner_id=o.owner_id
   where o.operation_id=p_operation and o.owner_id=p_owner and o.lease=p_lease and o.lease_until>clock_timestamp() and o.saved;
 else
  select p.token_hash,c.account_id,c.environment,c.profile_id,p.checked_at,p.active into hash,account,env,profile,checked,active
   from tenaceiq_google_events.operations o join tenaceiq_google_events.purchases p on p.token_hash=o.token_hash and p.owner_id=o.owner_id
   join tenaceiq_google_events.checkouts c on c.id=p.checkout_id
   where o.operation_id=p_operation and o.owner_id=p_owner and o.lease=p_lease and o.lease_until>clock_timestamp() and o.saved and c.product_id=p_product and c.target_id=p_target;
 end if;
 if hash is null or checked<clock_timestamp()-interval '90 seconds' then return false; end if;
 select * into old from tenaceiq_google_lifecycle.tokens where token_hash=hash for update;
 if found and (old.owner_id<>p_owner or old.account_id<>account or old.product_id<>p_product or old.environment<>env or old.target_id is distinct from p_target or old.profile_id is distinct from profile) then return false; end if;
 next_check:=least(checked+interval '6 hours',case when expiry>checked then expiry+interval '1 minute' else checked+interval '24 hours' end);
 if p_product<>'com.tenaceiq.app.pro.monthly' then next_check:=checked+interval '24 hours'; end if;
 if p_product<>'com.tenaceiq.app.pro.monthly' and not active or state in ('SUBSCRIPTION_STATE_EXPIRED','SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED') then next_check:='infinity'; end if;
 insert into tenaceiq_google_lifecycle.tokens(token_hash,owner_id,account_id,product_id,target_id,profile_id,environment,cipher,checked_at,next_check_at,expires_at)
  values(hash,p_owner,account,p_product,p_target,profile,env,p_cipher,checked,next_check,expiry)
 on conflict(token_hash) do update set cipher=excluded.cipher,checked_at=excluded.checked_at,next_check_at=excluded.next_check_at,expires_at=excluded.expires_at,failures=0,urgent=false;
 return true;
end $$;

create function public.google_lifecycle_claim(p_owner uuid default null,p_hash text default null) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='5s' as $$
declare t tenaceiq_google_lifecycle.tokens;
begin
 if p_hash is not null and p_hash!~'^[0-9a-f]{64}$' then return null; end if;
 delete from tenaceiq_google_lifecycle.tokens where token_hash in(select token_hash from tenaceiq_google_lifecycle.tokens where expires_at<now()-interval '60 days' limit 25);
 select s.* into t from tenaceiq_google_lifecycle.tokens s join tenaceiq_google.accounts a on a.owner_id=s.owner_id and a.account_id=s.account_id
 where (p_owner is null or s.owner_id=p_owner) and (p_hash is null or s.token_hash=p_hash)
 and (s.next_check_at<=clock_timestamp() or p_owner is not null and s.product_id='com.tenaceiq.app.pro.monthly' and s.next_check_at<'infinity' and s.checked_at<clock_timestamp()-interval '1 hour')
 and (s.failures=0 or s.next_check_at<=clock_timestamp())
 and (s.lease_until is null or s.lease_until<=clock_timestamp())
 and tenaceiq_google.owner_ready(s.owner_id)
 and ((s.environment='Test' and a.test_enabled) or (s.environment='Production' and a.production_enabled))
 order by s.urgent desc,s.next_check_at,s.token_hash limit 1 for update of s skip locked;
 if not found then return null; end if;
 update tenaceiq_google_lifecycle.tokens set lease=gen_random_uuid(),lease_until=clock_timestamp()+interval '90 seconds' where token_hash=t.token_hash returning * into t;
 return jsonb_build_object('ownerId',t.owner_id,'accountId',t.account_id,'productId',t.product_id,'targetId',t.target_id,'profileId',t.profile_id,'environment',t.environment,'tokenHash',t.token_hash,'cipher',t.cipher,'lease',t.lease);
end $$;

create function public.google_lifecycle_finish(p_hash text,p_lease uuid,p_success boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_success is null then return false; end if;
 update tenaceiq_google_lifecycle.tokens set lease=null,lease_until=null,
  failures=case when p_success then 0 else least(failures+1,20) end,
  next_check_at=case when p_success then next_check_at else clock_timestamp()+make_interval(secs=>least(900*power(2,least(failures,5))::int,21600)) end
 where token_hash=p_hash and lease=p_lease;
 return found;
end $$;

create function public.google_lifecycle_queue(p_hashes text[]) returns integer
language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
 if p_hashes is null or cardinality(p_hashes)>100 or exists(select 1 from unnest(p_hashes) h where h is null or h!~'^[0-9a-f]{64}$') then raise exception 'Invalid refund batch'; end if;
 update tenaceiq_google_lifecycle.tokens set urgent=true,next_check_at=least(next_check_at,clock_timestamp()) where token_hash=any(p_hashes) and tenaceiq_google.owner_ready(owner_id);
 get diagnostics changed=row_count;return changed;
end $$;

create function public.google_lifecycle_feed_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare f tenaceiq_google_lifecycle.refund_feed;ms bigint;
begin
 select * into f from tenaceiq_google_lifecycle.refund_feed where id and next_check_at<=clock_timestamp() and (lease_until is null or lease_until<=clock_timestamp()) for update skip locked;
 if not found then return null; end if;
 ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 update tenaceiq_google_lifecycle.refund_feed set lease=gen_random_uuid(),lease_until=clock_timestamp()+interval '90 seconds',
  window_start=case when page_token is null then greatest(completed_until-300000,ms-2591940000) else window_start end,
  window_end=case when page_token is null then ms-60000 else window_end end where id returning * into f;
 return jsonb_build_object('lease',f.lease,'start',f.window_start,'end',f.window_end,'pageToken',f.page_token);
end $$;

create function public.google_lifecycle_feed_finish(p_lease uuid,p_next text,p_success boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_success is null or octet_length(p_next)>8192 or p_next='' then return false; end if;
 update tenaceiq_google_lifecycle.refund_feed set
  completed_until=case when p_success and p_next is null then window_end else completed_until end,
  page_token=case when p_success then p_next else page_token end,
  window_start=case when p_success and p_next is null then null else window_start end,
  window_end=case when p_success and p_next is null then null else window_end end,
  next_check_at=case when p_success and p_next is not null then clock_timestamp() when p_success then clock_timestamp()+interval '15 minutes' else clock_timestamp()+interval '15 minutes' end,
  failures=case when p_success then 0 else failures+1 end,lease=null,lease_until=null
 where id and lease=p_lease and lease_until>clock_timestamp();
 return found;
end $$;

create or replace function public.google_purchase_access(p_owner uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('ownerId',p_owner,'proExpiresAt',max(p.expires_at) filter(where p.active and p.expires_at>now()
  and (p.environment='Test' or p.settled and p.checked_at>now()-interval '7 hours' and exists(select 1 from tenaceiq_google_lifecycle.tokens t where t.token_hash=p.token_hash and t.owner_id=p_owner))),
 'purchaseBlocked',coalesce(bool_or((p.active and p.expires_at>now()) or p.subscription_state in ('SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD','SUBSCRIPTION_STATE_ON_HOLD','SUBSCRIPTION_STATE_PAUSED')),false))
 from tenaceiq_google.purchases p join tenaceiq_google.accounts a on a.owner_id=p.owner_id and a.account_id=p.account_id
 where p.owner_id=p_owner and ((p.environment='Test' and a.test_enabled) or (p.environment='Production' and a.production_enabled))
 and tenaceiq_google.owner_ready(p_owner) and not exists(select 1 from tenaceiq_google.purchases successor where successor.linked_token_hash=p.token_hash);
$$;

create or replace function public.native_store_purchase_access(p_owner uuid,p_include_apple boolean default true,p_include_google boolean default true) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare apple jsonb:='{}';g timestamptz;
begin
 if p_include_apple then apple:=public.apple_purchase_access(p_owner); end if;
 if p_include_google then g:=(public.google_purchase_access(p_owner)->>'proExpiresAt')::timestamptz; end if;
 return jsonb_build_object('ownerId',p_owner,'playerExpiresAt',greatest((apple->>'playerExpiresAt')::timestamptz,g),
  'captainExpiresAt',greatest((apple->>'captainExpiresAt')::timestamptz,g),'proExpiresAt',greatest((apple->>'proExpiresAt')::timestamptz,g),
  'googleRefreshRequired',p_include_google and exists(select 1 from tenaceiq_google_lifecycle.tokens where owner_id=p_owner and product_id='com.tenaceiq.app.pro.monthly' and (next_check_at<=now() or checked_at<now()-interval '1 hour')));
end $$;

create or replace function tenaceiq_google_events.receipt(p tenaceiq_google_events.purchases) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('ownerId',c.owner_id,'targetId',c.target_id,'productId',c.product_id,'accountId',c.account_id,'profileId',c.profile_id,'tokenHash',p.token_hash,'environment',c.environment,'delivered',true,'active',p.active,'consumed',p.consumed,'settled',p.settled)
 ||case when c.environment='Production' then jsonb_build_object('publicId',(select public_id from tenaceiq_google_lifecycle.publications where checkout_id=c.id)) else '{}'::jsonb end
 from tenaceiq_google_events.checkouts c where c.id=p.checkout_id and c.owner_id=p.owner_id;
$$;

create function tenaceiq_google_lifecycle.prevent_duplicate_checkout() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='native_league_purchases' then
  if exists(select 1 from tenaceiq_google_events.checkouts where owner_id=new.owner_id and target_id=new.draft_revision and product_id='com.tenaceiq.app.league.publish' and state<>'cancelled') then raise exception 'google_event_checkout_pending' using errcode='23514'; end if;
 else
  if exists(select 1 from tenaceiq_google_events.checkouts where owner_id=new.owner_id and target_id=new.event_id and product_id='com.tenaceiq.app.tournament.publish' and state<>'cancelled') then raise exception 'google_event_checkout_pending' using errcode='23514'; end if;
 end if;return new;
end $$;
revoke all on function tenaceiq_google_lifecycle.prevent_duplicate_checkout() from public,anon,authenticated,service_role;
create trigger google_league_duplicate_checkout before insert on private.native_league_purchases for each row execute function tenaceiq_google_lifecycle.prevent_duplicate_checkout();
create trigger google_tournament_duplicate_checkout before insert on private.native_tournament_purchases for each row execute function tenaceiq_google_lifecycle.prevent_duplicate_checkout();

create function public.google_lifecycle_catalog_ready() returns boolean
language sql stable security definer set search_path='' as $$
 with expected(t,c,d,n) as(values
 ('tokens','token_hash','text','NO'),('tokens','owner_id','uuid','NO'),('tokens','account_id','text','NO'),('tokens','product_id','text','NO'),('tokens','target_id','uuid','YES'),('tokens','profile_id','text','YES'),('tokens','environment','text','NO'),('tokens','cipher','text','NO'),('tokens','checked_at','timestamp with time zone','NO'),('tokens','next_check_at','timestamp with time zone','NO'),('tokens','expires_at','timestamp with time zone','YES'),('tokens','lease','uuid','YES'),('tokens','lease_until','timestamp with time zone','YES'),('tokens','failures','integer','NO'),('tokens','urgent','boolean','NO'),
 ('publications','checkout_id','uuid','NO'),('publications','owner_id','uuid','NO'),('publications','public_id','text','NO'),
 ('refund_feed','id','boolean','NO'),('refund_feed','completed_until','bigint','NO'),('refund_feed','window_start','bigint','YES'),('refund_feed','window_end','bigint','YES'),('refund_feed','page_token','text','YES'),('refund_feed','lease','uuid','YES'),('refund_feed','lease_until','timestamp with time zone','YES'),('refund_feed','next_check_at','timestamp with time zone','NO'),('refund_feed','failures','integer','NO')),
 actual as(select table_name t,column_name c,data_type d,is_nullable n from information_schema.columns where table_schema='tenaceiq_google_lifecycle')
 select public.google_event_catalog_ready()
 and not exists(select 1 from expected e full join actual a using(t,c) where e.d is distinct from a.d or e.n is distinct from a.n)
 and (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='tenaceiq_google_lifecycle' and c.relkind='r' and c.relpersistence='p' and c.relrowsecurity)=3
 and not exists(select 1 from (values('anon'),('authenticated'),('service_role')) r(role) where has_schema_privilege(r.role,'tenaceiq_google_lifecycle','USAGE,CREATE'))
 and not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join (values('anon'),('authenticated'),('service_role')) r(role) where n.nspname='tenaceiq_google_lifecycle' and c.relkind='r' and has_table_privilege(r.role,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
 and (select count(*) from pg_constraint f join pg_class c on c.oid=f.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='tenaceiq_google_lifecycle' and f.contype='f' and f.confrelid='auth.users'::regclass and pg_get_constraintdef(f.oid)='FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE')=2
 and exists(select 1 from pg_constraint where conrelid='tenaceiq_google_lifecycle.tokens'::regclass and pg_get_constraintdef(oid)='FOREIGN KEY (owner_id, account_id) REFERENCES tenaceiq_google.accounts(owner_id, account_id) ON DELETE CASCADE')
 and exists(select 1 from pg_constraint where conrelid='tenaceiq_google_lifecycle.publications'::regclass and pg_get_constraintdef(oid)='FOREIGN KEY (owner_id, checkout_id) REFERENCES tenaceiq_google_events.checkouts(owner_id, id) ON DELETE CASCADE')
 and (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('google_lifecycle_open','google_lifecycle_remember','google_lifecycle_claim','google_lifecycle_finish','google_lifecycle_queue','google_lifecycle_feed_claim','google_lifecycle_feed_finish','google_lifecycle_catalog_ready'))=8
 and not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'google_lifecycle_%' and (not p.prosecdef or not coalesce(p.proconfig@>array['search_path=""'],false) or not has_function_privilege('service_role',p.oid,'EXECUTE') or has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE')));
$$;
revoke all on function public.google_lifecycle_open(uuid),public.google_lifecycle_remember(uuid,text,uuid,uuid,uuid,text),public.google_lifecycle_claim(uuid,text),public.google_lifecycle_finish(text,uuid,boolean),public.google_lifecycle_queue(text[]),public.google_lifecycle_feed_claim(),public.google_lifecycle_feed_finish(uuid,text,boolean),public.google_lifecycle_catalog_ready() from public,anon,authenticated;
grant execute on function public.google_lifecycle_open(uuid),public.google_lifecycle_remember(uuid,text,uuid,uuid,uuid,text),public.google_lifecycle_claim(uuid,text),public.google_lifecycle_finish(text,uuid,boolean),public.google_lifecycle_queue(text[]),public.google_lifecycle_feed_claim(),public.google_lifecycle_feed_finish(uuid,text,boolean),public.google_lifecycle_catalog_ready() to service_role;
do $guard$
declare source text;definition text;wrapped text;
begin
 if not public.google_lifecycle_catalog_ready() then raise exception 'Google lifecycle audit failed'; end if;
 select prosrc into source from pg_proc where oid='public.account_erasure_catalog_ready()'::regprocedure;
 if source is null or not public.account_erasure_catalog_ready() then raise exception 'Deletion audit failed'; end if;
 definition:=pg_get_functiondef('public.account_erasure_catalog_ready()'::regprocedure);
 if source='' or (length(definition)-length(replace(definition,source,'')))<>length(source) then raise exception 'Deletion audit source is ambiguous'; end if;
 wrapped:='select public.google_lifecycle_catalog_ready() and ('||regexp_replace(source,';\s*$','')||E'\n)';
 execute replace(definition,source,wrapped);
 if not public.account_erasure_catalog_ready() then raise exception 'Combined deletion audit failed'; end if;
end $guard$;
notify pgrst,'reload schema';
commit;
