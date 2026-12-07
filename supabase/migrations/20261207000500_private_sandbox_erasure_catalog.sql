begin;
set local lock_timeout='5s';
set local statement_timeout='20s';

-- The two environment markers contain no account identifiers. Include their
-- exact metadata in the existing audit; preserve every FK and trigger check.
do $catalog$
declare source text; previous_columns text; next_columns text;
begin
  if (select count(*) from information_schema.columns
      where table_schema='public' and
        (table_name,column_name) in (('tiq_leagues','native_purchase_environment'),('tiq_tournaments','native_purchase_environment'))
        and data_type='text' and is_nullable='NO' and column_default='''Production''::text')<>2 then
    raise exception 'Review the Sandbox environment columns before updating the account deletion audit';
  end if;
  select pg_catalog.pg_get_functiondef(p.oid) into source
    from pg_catalog.pg_proc p join pg_catalog.pg_language l on l.oid=p.prolang
    where p.oid=to_regprocedure('public.account_erasure_catalog_ready()')
      and p.prosecdef and p.provolatile='s' and p.prorettype='boolean'::regtype and l.lanname='sql';
  if source is null then raise exception 'Review the existing account deletion audit function'; end if;

  select md5(string_agg(table_name||'|'||column_name||'|'||data_type||'|'||is_nullable,
      E'\n' order by table_name collate "C",column_name collate "C")) into previous_columns
    from information_schema.columns
    where table_schema='public' and table_name not in ('account_deletion_requests','native_email_auth_limits')
      and (table_name,column_name) not in (('tiq_leagues','native_purchase_environment'),('tiq_tournaments','native_purchase_environment'));
  select md5(string_agg(table_name||'|'||column_name||'|'||data_type||'|'||is_nullable,
      E'\n' order by table_name collate "C",column_name collate "C")) into next_columns
    from information_schema.columns
    where table_schema='public' and table_name not in ('account_deletion_requests','native_email_auth_limits');

  -- Any unrelated schema change makes the old digest differ. Never bless an
  -- unexpected schema by replacing the guard or bypassing its other checks.
  if previous_columns is null or next_columns is null or previous_columns=next_columns
      or length(source)-length(replace(source,previous_columns,''))<>length(previous_columns) then
    raise exception 'Review unexpected account deletion catalog changes';
  end if;
  execute replace(source,previous_columns,next_columns);
  if public.account_erasure_catalog_ready() is distinct from true then
    raise exception 'Account deletion audit did not validate with the reviewed Sandbox columns';
  end if;
end $catalog$;

notify pgrst,'reload schema';
commit;
