begin;
set local lock_timeout='5s';
create table private.native_tiq_private_progress (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 revision uuid not null default gen_random_uuid(),
 saved_at timestamptz not null default now(),
 items jsonb not null check (jsonb_typeof(items)='object' and octet_length(items::text)<=147456)
);
alter table private.native_tiq_private_progress enable row level security;
revoke all on private.native_tiq_private_progress from public,anon,authenticated,service_role;

-- Only the authenticated owner supplied by the service may sync. No
-- coach or shared-report path. A stale preview cannot replace a copy.
create function public.native_tiq_private_progress(p_owner uuid,p_kind text,p_expected uuid,p_items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v private.native_tiq_private_progress;
begin
 if p_owner is null then raise exception 'Missing owner'; end if;
 if p_kind='read' then
  select * into v from private.native_tiq_private_progress where owner_id=p_owner;
 elsif p_kind='remove' then
  delete from private.native_tiq_private_progress where owner_id=p_owner and revision=p_expected;
  if not found then return '{"status":409}'::jsonb; end if;
 elsif p_kind='save' then
  if p_expected is null then
   insert into private.native_tiq_private_progress(owner_id,items) values (p_owner,p_items)
    on conflict(owner_id) do nothing returning * into v;
  else
   update private.native_tiq_private_progress set revision=gen_random_uuid(),saved_at=clock_timestamp(),items=p_items
    where owner_id=p_owner and revision=p_expected returning * into v;
  end if;
  if v.revision is null then return '{"status":409}'::jsonb; end if;
 else raise exception 'Invalid operation';
 end if;
 return jsonb_build_object('status',200,'copy',case when v.revision is not null then
  jsonb_build_object('revision',v.revision,'savedAt',v.saved_at,'items',v.items) end);
end;
$$;
revoke all on function public.native_tiq_private_progress(uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_tiq_private_progress(uuid,text,uuid,jsonb) to service_role;
commit;
