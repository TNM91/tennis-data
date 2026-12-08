begin;
set local lock_timeout='5s';
set local statement_timeout='30s';

do $$ begin
 if not public.google_lifecycle_catalog_ready() or not public.account_erasure_catalog_ready() then
  raise exception 'Review Google lifecycle and account-erasure readiness before organizer activation';
 end if;
end $$;

-- Google's receipt remains Test. Sandbox is the shared workspace-isolation
-- marker, never a forged Apple receipt or a Production purchase.
create function private.native_google_competition_owner(kind text,target text,actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select actor is not null and tenaceiq_google.owner_ready(actor) and exists(
  select 1 from tenaceiq_google_events.checkouts c
  join tenaceiq_google_events.purchases p on p.checkout_id=c.id and p.owner_id=c.owner_id
  join tenaceiq_google_lifecycle.publications w on w.checkout_id=c.id and w.owner_id=c.owner_id
  join tenaceiq_google.accounts a on a.owner_id=c.owner_id and a.account_id=c.account_id
  where c.owner_id=actor and c.environment='Test' and a.test_enabled and c.state='paid'
    and p.active and p.settled and p.consumed
    and ((kind='league' and c.product_id='com.tenaceiq.app.league.publish' and exists(
      select 1 from public.tiq_leagues l where l.id=target and l.id=w.public_id
        and l.created_by_user_id=actor and l.native_purchase_environment='Sandbox' and not l.is_public))
    or (kind='tournament' and c.product_id='com.tenaceiq.app.tournament.publish' and exists(
      select 1 from public.tiq_tournaments item join public.tiq_tournaments root
        on root.id=coalesce(item.event_id,item.id) and root.is_event and root.event_id is null
      where item.id=target and root.id=w.public_id and item.created_by_user_id=actor and root.created_by_user_id=actor
        and item.native_purchase_environment='Sandbox' and root.native_purchase_environment='Sandbox'
        and not item.is_public and not root.is_public)))
 );
$$;
revoke all on function private.native_google_competition_owner(text,text,uuid) from public,anon,authenticated,service_role;

-- Organizer mutations and refund settlement serialize on the existing owner
-- lock before taking event locks. Reads remain account-bound and side-effect free.
create function private.lock_google_competition(actor uuid,kind text,target text)
returns boolean language plpgsql set search_path='' as $$
declare checkout uuid;
begin
 select c.id into checkout from tenaceiq_google_events.checkouts c
 join tenaceiq_google_lifecycle.publications w on w.checkout_id=c.id and w.owner_id=c.owner_id
 where c.owner_id=actor and w.public_id=target
   and c.product_id=case kind when 'league' then 'com.tenaceiq.app.league.publish' when 'tournament' then 'com.tenaceiq.app.tournament.publish' end;
 if checkout is null then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended('google-owner:'||actor::text,0));
 perform 1 from tenaceiq_google_events.checkouts where id=checkout for share;
 perform 1 from tenaceiq_google_events.purchases where checkout_id=checkout for share;
 return private.native_google_competition_owner(kind,target,actor);
end $$;
revoke all on function private.lock_google_competition(uuid,text,text) from public,anon,authenticated,service_role;

create function private.native_google_tournament_workspace(actor uuid,target uuid,locked boolean default false)
returns text language plpgsql set search_path='' as $$
declare resource text;
begin
 if locked then perform pg_advisory_xact_lock(hashtextextended('google-owner:'||actor::text,0)); end if;
 select w.public_id into resource from tenaceiq_google_events.checkouts c
 join tenaceiq_google_events.purchases p on p.checkout_id=c.id and p.owner_id=c.owner_id
 join tenaceiq_google_lifecycle.publications w on w.checkout_id=c.id and w.owner_id=c.owner_id
 join tenaceiq_google.accounts a on a.owner_id=c.owner_id and a.account_id=c.account_id
 where c.owner_id=actor and c.target_id=target and c.product_id='com.tenaceiq.app.tournament.publish'
   and c.state='paid' and p.active and p.settled and p.consumed and tenaceiq_google.owner_ready(actor)
   and ((c.environment='Test' and a.test_enabled) or (c.environment='Production' and a.production_enabled));
 if resource is not null and locked then perform private.lock_google_competition(actor,'tournament',resource); end if;
 return resource;
end $$;
revoke all on function private.native_google_tournament_workspace(uuid,uuid,boolean) from public,anon,authenticated,service_role;

create function pg_temp.patch_google_workspace(source text,marker text,replacement text,expected integer default 1)
returns text language plpgsql as $$
begin
 source:=replace(source,chr(13),'');marker:=replace(marker,chr(13),'');replacement:=replace(replacement,chr(13),'');
 if marker='' or length(source)-length(replace(source,marker,''))<>length(marker)*expected then
  raise exception 'Google workspace source changed; review: %',marker;
 end if;
 return replace(source,marker,replacement);
end $$;

do $patch$
declare source text; signature text;
begin
 source:=pg_get_functiondef('private.native_sandbox_competition_owner(text,text,uuid)'::regprocedure);
 source:=pg_temp.patch_google_workspace(source,'and case p_kind','and (private.native_google_competition_owner(p_kind,p_id,p_owner) or case p_kind');
 execute pg_temp.patch_google_workspace(source,'else false end;','else false end);');

 source:=pg_get_functiondef('tenaceiq_google_lifecycle.publish_event(uuid)'::regprocedure);
 source:=pg_temp.patch_google_workspace(source,'not found or c.environment<>''Production'' or','not found or');
 source:=pg_temp.patch_google_workspace(source,'draft:=c.snapshot->''draft'';settings:=c.snapshot->''settings'';',
 $sql$draft:=c.snapshot->'draft';settings:=c.snapshot->'settings';
 if c.environment='Test' and ((c.product_id='com.tenaceiq.app.league.publish' and not exists(
   select 1 from private.native_league_drafts d where d.owner_id=c.owner_id and d.revision=c.target_id and d.draft=c.snapshot->'draft'))
  or (c.product_id='com.tenaceiq.app.tournament.publish' and not exists(
   select 1 from private.native_tournament_setups s where s.owner_id=c.owner_id and s.id=c.target_id and s.draft=c.snapshot->'draft' and s.settings=c.snapshot->'settings')))
 then return; end if;$sql$);
 source:=pg_temp.patch_google_workspace(source,'is_public,created_by_user_id,updated_by_user_id)',
   'is_public,created_by_user_id,updated_by_user_id,native_purchase_environment)');
 source:=pg_temp.patch_google_workspace(source,'true,c.owner_id,c.owner_id);',
   'c.environment=''Production'',c.owner_id,c.owner_id,case when c.environment=''Test'' then ''Sandbox'' else ''Production'' end);');
 source:=pg_temp.patch_google_workspace(source,'is_public,is_event,created_by_user_id,updated_by_user_id,event_details)',
   'is_public,is_event,created_by_user_id,updated_by_user_id,event_details,native_purchase_environment)',2);
 source:=pg_temp.patch_google_workspace(source,'true,true,c.owner_id','c.environment=''Production'',true,c.owner_id');
 source:=pg_temp.patch_google_workspace(source,'true,false,c.owner_id','c.environment=''Production'',false,c.owner_id');
 source:=pg_temp.patch_google_workspace(source,'settings->>''registrationClosesOn''));',
   'settings->>''registrationClosesOn''),case when c.environment=''Test'' then ''Sandbox'' else ''Production'' end);');
 source:=pg_temp.patch_google_workspace(source,'settings->>''registrationClosesOn'') from jsonb_array_elements',
   'settings->>''registrationClosesOn''),case when c.environment=''Test'' then ''Sandbox'' else ''Production'' end from jsonb_array_elements');
 execute source;

 -- A completed league can be followed by a new revision/season. Keep pending
 -- delivery locked and never allow edits to the revision bound to a receipt.
 source:=pg_get_functiondef('tenaceiq_google_events.lock_draft()'::regprocedure);
 source:=pg_temp.patch_google_workspace(source,
  '(c.target_id=old.revision and (c.state=''pending'' or c.environment=''Production'' and c.state in (''paid'',''refunded'')) or c.target_id=new.revision and c.state<>''cancelled'')',
  '(c.target_id=old.revision and (c.state=''pending'' or c.state=''paid'' and not exists(select 1 from tenaceiq_google_events.purchases p where p.checkout_id=c.id and p.settled and p.consumed)) or c.target_id=new.revision and c.state<>''cancelled'')');
 execute pg_temp.patch_google_workspace(source,'c.environment=''Production'' and c.state in (''paid'',''refunded'')','c.state in (''paid'',''refunded'')');

 -- Additive privateId keeps installed Test clients' publicId empty.
 source:=pg_get_functiondef('public.google_event_checkout(uuid,text,uuid,text,uuid,uuid,uuid)'::regprocedure);
 execute pg_temp.patch_google_workspace(source,'''publicId'',(select public_id from tenaceiq_google_lifecycle.publications where checkout_id=c.id)',
   '''publicId'',case when c.environment=''Production'' then (select public_id from tenaceiq_google_lifecycle.publications where checkout_id=c.id) end,''privateId'',case when c.environment=''Test'' then (select public_id from tenaceiq_google_lifecycle.publications where checkout_id=c.id) end');
 source:=pg_get_functiondef('tenaceiq_google_events.receipt(tenaceiq_google_events.purchases)'::regprocedure);
 execute pg_temp.patch_google_workspace(source,'else ''{}''::jsonb end',
   'else jsonb_build_object(''privateId'',(select public_id from tenaceiq_google_lifecycle.publications where checkout_id=c.id)) end');

 source:=pg_get_functiondef('public.native_tournament_setup(uuid,uuid)'::regprocedure);
 source:=pg_temp.patch_google_workspace(source,'published.id = payment.public_id',
   'published.id = coalesce(payment.public_id,private.native_google_tournament_workspace(p_owner,p_event))');
 execute pg_temp.patch_google_workspace(source,'payment.environment=''Sandbox'' and published.id is not null',
   'published.native_purchase_environment=''Sandbox'' and published.id is not null');

 foreach signature in array array[
  'public.native_tournament_draw_plan(uuid,uuid,text,text,text,text,jsonb)',
  'public.native_tournament_save_result(uuid,uuid,text,text,text,jsonb,boolean)',
  'public.native_tournament_operations(uuid,uuid,text,text,uuid,jsonb)'
 ] loop
  source:=pg_get_functiondef(signature::regprocedure);
  execute pg_temp.patch_google_workspace(source,'if event_key is null then',
    'if event_key is null then event_key:=private.native_google_tournament_workspace(p_owner,p_event,true); end if;'||chr(10)||'  if event_key is null then');
 end loop;
 source:=pg_get_functiondef('public.native_tournament_title(uuid,uuid,text,text,text,text,uuid)'::regprocedure);
 execute pg_temp.patch_google_workspace(source,'  perform 1 from public.tiq_tournaments where id = root',
   '  if root is null then root:=private.native_google_tournament_workspace(p_owner,p_event,true); end if;'||chr(10)||'  perform 1 from public.tiq_tournaments where id = root');

 source:=pg_get_functiondef('public.native_sandbox_add_sample_entries(uuid,text,text)'::regprocedure);
 source:=pg_temp.patch_google_workspace(source,
  'and environment=''Sandbox'' and state=''paid'' for share;'||chr(10)||'    if not found then',
  'and environment=''Sandbox'' and state=''paid'' for share;'||chr(10)||'    if not found and not private.lock_google_competition(p_actor,p_kind,p_id) then');
 execute pg_temp.patch_google_workspace(source,
  'and environment=''Sandbox'' and status=''paid'' for share;'||chr(10)||'    if not found then',
  'and environment=''Sandbox'' and status=''paid'' for share;'||chr(10)||'    if not found and not private.lock_google_competition(p_actor,p_kind,p_id) then');

 -- These existing league mutations take their event locks after the shared
 -- Google owner lock, matching canonical refund/settlement order.
 foreach signature in array array[
  'public.native_first_party_save_league_match(uuid,text,timestamptz,uuid,uuid,timestamptz,uuid,uuid,date,time,text,text,integer,boolean)',
  'private.native_first_party_league_decision(uuid,text,text,timestamptz,uuid,timestamptz,text,text,text)',
  'public.native_league_save_score(uuid,text,timestamptz,uuid,timestamptz,uuid,uuid,text,jsonb,text,boolean,uuid,uuid)',
  'public.native_league_weather_delay(uuid,text,timestamptz,text,text,uuid,jsonb)'
 ] loop
  source:=pg_get_functiondef(signature::regprocedure);
  if source !~* E'\nbegin\n' then raise exception 'Review Google organizer lock insertion: %',signature; end if;
  execute regexp_replace(source,E'\nbegin\n',E'\nbegin\n  perform private.lock_google_competition(p_actor,''league'',p_league);\n','i');
 end loop;
end $patch$;

drop function pg_temp.patch_google_workspace(text,text,text,integer);

-- Recover settled legacy Test purchases only with retained canonical proof.
-- A changed/deleted setup is skipped rather than overwritten or fabricated.
do $recover$
declare item record; recovered integer:=0; skipped integer:=0;
begin
 for item in select c.id from tenaceiq_google_events.checkouts c
 join tenaceiq_google_events.purchases p on p.checkout_id=c.id and p.owner_id=c.owner_id
 where c.environment='Test' and c.state='paid' and p.active and p.settled and p.consumed
   and tenaceiq_google.owner_ready(c.owner_id) order by c.owner_id,c.id
 loop
  if exists(select 1 from tenaceiq_google_lifecycle.tokens t
    join tenaceiq_google_events.purchases p on p.token_hash=t.token_hash and p.owner_id=t.owner_id where p.checkout_id=item.id) then
   perform tenaceiq_google_lifecycle.publish_event(item.id);
  end if;
  if exists(select 1 from tenaceiq_google_lifecycle.publications where checkout_id=item.id) then recovered:=recovered+1;
  else skipped:=skipped+1; end if;
 end loop;
 raise notice 'Google private workspaces recovered: %, requiring follow-up: %',recovered,skipped;
end $recover$;
do $$ begin
 if not public.google_lifecycle_catalog_ready() or not public.account_erasure_catalog_ready() then
  raise exception 'Organizer activation must preserve Google lifecycle and account-erasure readiness';
 end if;
end $$;
notify pgrst,'reload schema';
commit;
