begin;
set local lock_timeout = '5s';

-- A private checkout may be prepared by any verified owner in StoreKit's sandbox.
-- This neither grants membership nor publishes a season. The separate completion
-- path still requires the server's Apple-verified transaction and matching token.
do $patch$
declare
  source text := pg_get_functiondef('public.native_league_checkout(uuid,uuid,text,text,uuid,uuid)'::regprocedure);
  restriction constant text := ' or (p_environment = ''Sandbox'' and (public.apple_purchase_account(p_owner)->>''sandboxEnabled'') is distinct from ''true'')';
begin
  if position(restriction in source)=0 then
    raise exception 'League checkout source changed; inspect before changing sandbox preparation';
  end if;
  execute replace(source,restriction,'');
end $patch$;

notify pgrst,'reload schema';
commit;
