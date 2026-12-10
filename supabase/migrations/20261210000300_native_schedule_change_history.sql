begin;
set local lock_timeout='5s';
alter table private.native_league_match_operations add column schedule_reason_digest text;

-- Private, bounded revisions. Nothing is backfilled from confirmation digests.
create table private.native_schedule_change_contexts(
 division_id text not null references public.tiq_tournaments(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 digest text not null check(digest ~ '^[a-f0-9]{32}$'),
 body jsonb not null,
 primary key(division_id,digest)
);
create table private.native_schedule_changes(
 id bigint generated always as identity primary key,
 source text not null check(source in('league','tournament')),
 resource text not null,
 league_id text references public.tiq_leagues(id) on delete cascade,
 match_id uuid references public.tiq_league_schedule_items(id) on delete cascade,
 division_id text references public.tiq_tournaments(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null,
 changed_at timestamptz not null default clock_timestamp(),
 reason text not null default '' check(length(reason)<=200),
 before_snapshot jsonb not null, after_snapshot jsonb not null,
 before_binding text, after_binding text,
 before_context text, after_context text,
 check((source='league' and league_id is not null and match_id is not null and division_id is null) or
       (source='tournament' and division_id is not null and league_id is null and match_id is null)),
 foreign key(division_id,before_context) references private.native_schedule_change_contexts(division_id,digest) on delete cascade,
 foreign key(division_id,after_context) references private.native_schedule_change_contexts(division_id,digest) on delete cascade
);
create index native_schedule_changes_resource on private.native_schedule_changes(source,resource,id desc);
create index native_schedule_changes_division on private.native_schedule_changes(division_id) where division_id is not null;
create index native_schedule_changes_league on private.native_schedule_changes(league_id) where league_id is not null;
create table private.native_schedule_change_pending(
 transaction_id bigint not null, match_id uuid not null references public.tiq_league_schedule_items(id) on delete cascade,
 league_id text not null references public.tiq_leagues(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade, actor_id uuid references auth.users(id) on delete set null,
 changed_at timestamptz not null, reason text not null,
 snapshot jsonb not null, binding text not null,
 primary key(transaction_id,match_id)
);
alter table private.native_schedule_change_contexts enable row level security;
alter table private.native_schedule_changes enable row level security;
alter table private.native_schedule_change_pending enable row level security;
revoke all on private.native_schedule_change_contexts,private.native_schedule_changes,private.native_schedule_change_pending from public,anon,authenticated,service_role;
revoke all on sequence private.native_schedule_changes_id_seq from public,anon,authenticated,service_role;

create function private.native_schedule_change_reason(actor uuid,source text,scope text) returns text
language plpgsql stable set search_path='' as $$
declare context jsonb;
begin
 context:=nullif(current_setting('tenaceiq.schedule_change',true),'')::jsonb;
 if context->>'actor'=actor::text and context->>'source'=source and context->>'scope'=scope
  and length(context->>'reason')<=200 and (context->>'reason')!~'[[:cntrl:]]' then return btrim(context->>'reason');end if;
 return '';
exception when invalid_text_representation then return '';
end;$$;

create function private.native_league_history_snapshot(f public.tiq_league_schedule_items,court text,zone text) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('date',f.scheduled_date,'time',left(coalesce(f.scheduled_time::text,''),5),
  'endTime','','facility',coalesce(f.facility,''),'status',f.status,'court',coalesce(court,''),'zone',coalesce(nullif(zone,''),'America/Chicago'));
$$;

-- The fixture and its attestation are saved separately in the same transaction.
-- Capture the real predecessor immediately, then observe the final attested row
-- at commit. Multiple internal updates produce one committed change.
create function private.native_league_history_prepare() returns trigger
language plpgsql security definer set search_path='' as $$
declare l public.tiq_leagues; op private.native_league_match_operations;
begin
 select * into l from public.tiq_leagues where id=old.league_id and id like 'tiq-native-league-%';
 if not found or l.created_by_user_id is null then return new;end if;
 select * into op from private.native_league_match_operations where match_id=old.id and match_version=old.updated_at
  and match_digest=private.native_league_fixture_digest(old) order by request_id limit 1;
 if not found then return new;end if;
 insert into private.native_schedule_change_pending(transaction_id,match_id,league_id,owner_id,actor_id,changed_at,reason,snapshot,binding)
 values(txid_current(),old.id,l.id,l.created_by_user_id,new.updated_by_user_id,clock_timestamp(),
  private.native_schedule_change_reason(new.updated_by_user_id,'league',l.id),
  private.native_league_history_snapshot(old,op.court,l.schedule_time_zone),old.participant_a_id||'|'||old.participant_b_id)
 on conflict(transaction_id,match_id) do nothing;
 return new;
end;$$;

create function private.native_league_history_finish() returns trigger
language plpgsql security definer set search_path='' as $$
declare pending private.native_schedule_change_pending; f public.tiq_league_schedule_items;
 l public.tiq_leagues; op private.native_league_match_operations; snapshot jsonb;
begin
 delete from private.native_schedule_change_pending where transaction_id=txid_current() and match_id=new.id returning * into pending;
 if not found then return null;end if;
 select * into f from public.tiq_league_schedule_items where id=new.id;
 if not found or f.league_id<>pending.league_id then return null;end if;
 select * into l from public.tiq_leagues where id=f.league_id and created_by_user_id=pending.owner_id;
 if not found then return null;end if;
 select * into op from private.native_league_match_operations where match_id=f.id and match_version=f.updated_at
  and match_digest=private.native_league_fixture_digest(f) order by request_id limit 1;
 if not found then return null;end if;
 snapshot:=private.native_league_history_snapshot(f,op.court,l.schedule_time_zone);
 if snapshot=pending.snapshot and pending.binding=f.participant_a_id||'|'||f.participant_b_id then return null;end if;
 insert into private.native_schedule_changes(source,resource,league_id,match_id,owner_id,actor_id,changed_at,reason,before_snapshot,after_snapshot,before_binding,after_binding)
 values('league',f.id::text,l.id,f.id,pending.owner_id,pending.actor_id,pending.changed_at,pending.reason,pending.snapshot,snapshot,pending.binding,f.participant_a_id||'|'||f.participant_b_id);
 delete from private.native_schedule_changes where id in(select id from private.native_schedule_changes where source='league' and resource=f.id::text order by id desc offset 20);
 return null;
end;$$;
create trigger native_league_history_prepare before update on public.tiq_league_schedule_items for each row execute function private.native_league_history_prepare();
create constraint trigger native_league_history_finish after update on public.tiq_league_schedule_items deferrable initially deferred for each row execute function private.native_league_history_finish();

create function private.native_league_zone_history() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(nullif(old.schedule_time_zone,''),'America/Chicago')=coalesce(nullif(new.schedule_time_zone,''),'America/Chicago')
  or old.created_by_user_id is distinct from new.created_by_user_id or new.created_by_user_id is null or new.id not like 'tiq-native-league-%' then return new;end if;
 insert into private.native_schedule_changes(source,resource,league_id,match_id,owner_id,before_snapshot,after_snapshot,before_binding,after_binding)
 select 'league',f.id::text,new.id,f.id,new.created_by_user_id,
  private.native_league_history_snapshot(f,op.court,old.schedule_time_zone),private.native_league_history_snapshot(f,op.court,new.schedule_time_zone),
  f.participant_a_id||'|'||f.participant_b_id,f.participant_a_id||'|'||f.participant_b_id
 from public.tiq_league_schedule_items f join lateral(
  select o.court from private.native_league_match_operations o where o.match_id=f.id and o.match_version=f.updated_at
   and o.match_digest=private.native_league_fixture_digest(f) order by request_id limit 1
 ) op on true where f.league_id=new.id;
 delete from private.native_schedule_changes history using(
  select id,row_number() over(partition by resource order by id desc) position from private.native_schedule_changes where league_id=new.id
 ) ranked where history.id=ranked.id and ranked.position>20;
 return new;
end;$$;
create trigger native_league_zone_history after update on public.tiq_leagues for each row execute function private.native_league_zone_history();

-- Keep only the draw evidence needed to resolve sides; omit scores, notes and accounts.
create function private.native_schedule_draw_context(d public.tiq_tournaments) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('format',d.format,'entrants',d.entrants,'results',coalesce((select jsonb_object_agg(key,
  jsonb_strip_nulls(jsonb_build_object('winner',value->'winner','sideA',value->'sideA','sideB',value->'sideB')))
  from jsonb_each(case when jsonb_typeof(d.results)='object' then d.results else '{}'::jsonb end)),'{}'::jsonb));
$$;
create function private.native_tournament_history_snapshot(d public.tiq_tournaments,root public.tiq_tournaments,match text) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('date',coalesce(d.schedule->match->>'date',''),'time',coalesce(d.schedule->match->>'time',''),
  'endTime','','facility',concat_ws(' · ',nullif(coalesce(nullif(root.event_details->>'venueName',''),root.location_label),''),nullif(d.schedule->match->>'court','')),
  'court',coalesce(d.schedule->match->>'court',''),'zone',coalesce(nullif(root.event_details->>'timeZone',''),'America/Chicago'),
  'status',case when d.results ? match then 'completed' else d.status end);
$$;
create function private.native_tournament_history_capture(before_d public.tiq_tournaments,after_d public.tiq_tournaments,before_root public.tiq_tournaments,after_root public.tiq_tournaments) returns void
language plpgsql security definer set search_path='' as $$
declare before_context jsonb; after_context jsonb; before_digest text; after_digest text;
 before_slots jsonb:='{}'; after_slots jsonb:='{}'; old_slot jsonb; new_slot jsonb; key text;
begin
 if after_d.id not like 'tiq-native-division-%' or after_d.created_by_user_id is null or before_d.created_by_user_id is distinct from after_d.created_by_user_id or after_d.event_id is distinct from before_d.event_id then return;end if;
 before_context:=private.native_schedule_draw_context(before_d);after_context:=private.native_schedule_draw_context(after_d);
 before_digest:=md5(before_context::text);after_digest:=md5(after_context::text);
 for key in select jsonb_object_keys(case when jsonb_typeof(before_d.schedule)='object' then before_d.schedule else '{}'::jsonb end)
  union select jsonb_object_keys(case when jsonb_typeof(after_d.schedule)='object' then after_d.schedule else '{}'::jsonb end)
 loop
  if key!~'^r[1-9][0-9]?-m[1-9][0-9]?$' then continue;end if;
  old_slot:=private.native_tournament_history_snapshot(before_d,before_root,key);new_slot:=private.native_tournament_history_snapshot(after_d,after_root,key);
  -- A result changes the receipt status, but is not itself a schedule edit.
  if (old_slot-'status') is distinct from (new_slot-'status') or
   (old_slot->>'status') is distinct from (new_slot->>'status') and not (after_d.results ? key) then
   before_slots:=before_slots||jsonb_build_object(key,old_slot);after_slots:=after_slots||jsonb_build_object(key,new_slot);
  end if;
 end loop;
 if before_slots='{}'::jsonb and before_digest=after_digest then return;end if;
 insert into private.native_schedule_change_contexts(division_id,owner_id,digest,body) values(after_d.id,after_d.created_by_user_id,before_digest,before_context),(after_d.id,after_d.created_by_user_id,after_digest,after_context) on conflict do nothing;
 insert into private.native_schedule_changes(source,resource,division_id,owner_id,actor_id,reason,before_snapshot,after_snapshot,before_context,after_context)
 values('tournament',after_d.id,after_d.id,after_d.created_by_user_id,after_d.updated_by_user_id,
  private.native_schedule_change_reason(after_d.updated_by_user_id,'tournament',after_d.event_id),before_slots,after_slots,before_digest,after_digest);
 delete from private.native_schedule_changes where id in(select id from private.native_schedule_changes where source='tournament' and resource=after_d.id order by id desc offset 128);
 delete from private.native_schedule_change_contexts context where division_id=after_d.id and not exists(
  select 1 from private.native_schedule_changes history where history.division_id=context.division_id and (history.before_context=context.digest or history.after_context=context.digest));
end;$$;
create function private.native_tournament_history_trigger() returns trigger
language plpgsql security definer set search_path='' as $$
declare root public.tiq_tournaments; division public.tiq_tournaments;
begin
 if old.created_by_user_id is distinct from new.created_by_user_id then
  delete from private.native_schedule_change_contexts where division_id=new.id;
  return new;
 end if;
 if new.is_event then
  if (coalesce(nullif(old.event_details->>'venueName',''),old.location_label),coalesce(nullif(old.event_details->>'timeZone',''),'America/Chicago')) is distinct from
     (coalesce(nullif(new.event_details->>'venueName',''),new.location_label),coalesce(nullif(new.event_details->>'timeZone',''),'America/Chicago')) then
   for division in select * from public.tiq_tournaments where event_id=new.id and not is_event loop
    perform private.native_tournament_history_capture(division,division,old,new);
   end loop;
  end if;
 else
  select * into root from public.tiq_tournaments where id=new.event_id;
  if found then perform private.native_tournament_history_capture(old,new,root,root);end if;
 end if;
 return new;
end;$$;
create trigger native_tournament_history after update on public.tiq_tournaments for each row execute function private.native_tournament_history_trigger();

-- Delegate all access, paid workspace, participant and stale-revision checks to
-- the canonical receipt function. Raw draw evidence is service-only and must be
-- projected by the API; it is never a client response.
create function public.native_schedule_acknowledgement_changes(p_actor uuid,p_source text,p_resource text,p_action text default 'read',p_expected text default null,p_scope jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' set statement_timeout='10s' as $$
declare answer jsonb; stored private.native_schedule_acknowledgements; rows jsonb; contexts jsonb:='{}'; binding text; v_resource text;
begin
 if p_source not in('league','tournament') or p_resource like 'round:%' then return jsonb_build_object('code','invalid');end if;
 answer:=public.native_schedule_acknowledgement(p_actor,p_source,p_resource,p_action,p_expected,p_scope);
 if answer ? 'code' then return answer;end if;
 select * into stored from private.native_schedule_acknowledgements where owner_id=p_actor and source=p_source and native_schedule_acknowledgements.resource=p_resource;
 if p_source='league' then
  select participant_a_id||'|'||participant_b_id into binding from public.tiq_league_schedule_items where id=p_resource::uuid;
  v_resource:=p_resource;
  select coalesce(jsonb_agg(jsonb_build_object('id',history.id::text,'changedAt',history.changed_at,'reason',history.reason,'before',history.before_snapshot,'after',history.after_snapshot,
   'beforeLineage',md5(history.before_binding),'afterLineage',md5(history.after_binding),
   'beforeRevision',md5((history.before_snapshot||jsonb_build_object('source',p_source,'resource',p_resource,'binding',history.before_binding))::text),
   'afterRevision',md5((history.after_snapshot||jsonb_build_object('source',p_source,'resource',p_resource,'binding',history.after_binding))::text)) order by history.id desc),'[]') into rows
  from private.native_schedule_changes history where history.source=p_source and history.resource=p_resource
   and history.owner_id=(select created_by_user_id from public.tiq_leagues where id=history.league_id);
 else
  v_resource:=split_part(p_resource,':',1);binding:=(p_scope->'sides')::text;
  select coalesce(jsonb_agg(jsonb_build_object('id',history.id::text,'changedAt',history.changed_at,'reason',history.reason,
   'before',history.before_snapshot->split_part(p_resource,':',2),'after',history.after_snapshot->split_part(p_resource,':',2),
   'beforeContext',history.before_context,'afterContext',history.after_context,
   'beforeRevision',case when history.before_snapshot ? split_part(p_resource,':',2) then md5((history.before_snapshot->split_part(p_resource,':',2)||jsonb_build_object('source',p_source,'resource',p_resource,'binding',binding))::text) end,
   'afterRevision',case when history.after_snapshot ? split_part(p_resource,':',2) then md5((history.after_snapshot->split_part(p_resource,':',2)||jsonb_build_object('source',p_source,'resource',p_resource,'binding',binding))::text) end) order by history.id desc),'[]') into rows
  from private.native_schedule_changes history where history.source=p_source and history.resource=v_resource
   and history.owner_id=(select created_by_user_id from public.tiq_tournaments where id=v_resource);
  select coalesce(jsonb_object_agg(context.digest,context.body),'{}') into contexts from private.native_schedule_change_contexts context where context.division_id=v_resource;
 end if;
 if octet_length(contexts::text)>2000000 or octet_length(rows::text)>250000 then return answer||jsonb_build_object('_changes',jsonb_build_object('available',false));end if;
 return answer||jsonb_build_object('_changes',jsonb_build_object('available',true,'owner',p_actor,'source',p_source,'resource',p_resource,'revision',answer->>'revision',
  'ackRevision',stored.schedule_digest,'lineage',md5(binding),'sides',p_scope->'sides','records',rows,'contexts',contexts,'limited',jsonb_array_length(rows)>=case when p_source='league' then 20 else 128 end));
end;$$;

-- Optional notes are transaction-local. Existing clients keep their original
-- RPC signatures and replies, and every writer is captured by the triggers.
create function public.native_league_save_match_with_reason(p_actor uuid,p_league text,p_league_version timestamptz,p_request uuid,p_match uuid,p_match_version timestamptz,
 p_a uuid,p_b uuid,p_date date,p_time time,p_venue text,p_court text,p_duration integer,p_notify boolean,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare previous text:=current_setting('tenaceiq.schedule_change',true);answer jsonb; recorded text;
begin
 if p_reason is null or length(p_reason)>200 or p_reason~'[[:cntrl:]]' then return jsonb_build_object('code','invalid');end if;
 select coalesce(schedule_reason_digest,md5('')) into recorded from private.native_league_match_operations where request_id=p_request for update;
 if found and recorded<>md5(btrim(p_reason)) then return jsonb_build_object('code','stale');end if;
 perform set_config('tenaceiq.schedule_change',jsonb_build_object('actor',p_actor,'source','league','scope',p_league,'reason',btrim(p_reason))::text,true);
 answer:=public.native_first_party_save_league_match(p_actor,p_league,p_league_version,p_request,p_match,p_match_version,p_a,p_b,p_date,p_time,p_venue,p_court,p_duration,p_notify);
 if answer->>'code'='saved' then update private.native_league_match_operations set schedule_reason_digest=md5(btrim(p_reason)) where request_id=p_request;end if;
 perform set_config('tenaceiq.schedule_change',coalesce(previous,''),true);return answer;
exception when others then perform set_config('tenaceiq.schedule_change',coalesce(previous,''),true);raise;
end;$$;

create function public.native_schedule_delay_with_reason(p_actor uuid,p_source text,p_id text,p_version timestamptz,p_expected text,p_request uuid,p_data jsonb,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare previous text:=current_setting('tenaceiq.schedule_change',true);answer jsonb;scope_id text;
begin
 if p_reason is null or length(p_reason)>200 or p_reason~'[[:cntrl:]]' or p_source not in('league','tournament') then return jsonb_build_object('code','invalid');end if;
 if p_source='league' then scope_id:=p_id;
 else select event_id into scope_id from public.tiq_tournaments where id=p_data->'changes'->0->>'division' and created_by_user_id=p_actor;
 end if;
 perform set_config('tenaceiq.schedule_change',jsonb_build_object('actor',p_actor,'source',p_source,'scope',scope_id,'reason',btrim(p_reason))::text,true);
 if p_source='league' then answer:=public.native_league_weather_delay(p_actor,p_id,p_version,'delay',p_expected,p_request,p_data);
 else answer:=public.native_tournament_operations(p_actor,p_id::uuid,'delay',p_expected,p_request,p_data);
 end if;
 perform set_config('tenaceiq.schedule_change',coalesce(previous,''),true);return answer;
exception when others then perform set_config('tenaceiq.schedule_change',coalesce(previous,''),true);raise;
end;$$;
create function public.native_tournament_save_slot_with_reason(p_owner uuid,p_event uuid,p_expected text,p_division text,p_match text,p_slot jsonb,p_sides text[],p_rescheduled boolean,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare previous text:=current_setting('tenaceiq.schedule_change',true);answer jsonb; scope_id text;
begin
 if p_reason is null or length(p_reason)>200 or p_reason~'[[:cntrl:]]' then return jsonb_build_object('code','invalid');end if;
 select event_id into scope_id from public.tiq_tournaments where id=p_division and created_by_user_id=p_owner;
 perform set_config('tenaceiq.schedule_change',jsonb_build_object('actor',p_owner,'source','tournament','scope',scope_id,'reason',btrim(p_reason))::text,true);
 answer:=public.native_tournament_save_slot(p_owner,p_event,p_expected,p_division,p_match,p_slot,p_sides,p_rescheduled);
 perform set_config('tenaceiq.schedule_change',coalesce(previous,''),true);return answer;
exception when others then perform set_config('tenaceiq.schedule_change',coalesce(previous,''),true);raise;
end;$$;

revoke all on function private.native_schedule_change_reason(uuid,text,text),private.native_league_history_snapshot(public.tiq_league_schedule_items,text,text),
 private.native_league_history_prepare(),private.native_league_history_finish(),private.native_league_zone_history(),private.native_schedule_draw_context(public.tiq_tournaments),
 private.native_tournament_history_snapshot(public.tiq_tournaments,public.tiq_tournaments,text),private.native_tournament_history_capture(public.tiq_tournaments,public.tiq_tournaments,public.tiq_tournaments,public.tiq_tournaments),
 private.native_tournament_history_trigger() from public,anon,authenticated,service_role;
revoke all on function public.native_schedule_acknowledgement_changes(uuid,text,text,text,text,jsonb),
 public.native_league_save_match_with_reason(uuid,text,timestamptz,uuid,uuid,timestamptz,uuid,uuid,date,time,text,text,integer,boolean,text),
 public.native_tournament_save_slot_with_reason(uuid,uuid,text,text,text,jsonb,text[],boolean,text) from public,anon,authenticated,service_role;
revoke all on function public.native_schedule_delay_with_reason(uuid,text,text,timestamptz,text,uuid,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.native_schedule_acknowledgement_changes(uuid,text,text,text,text,jsonb),
 public.native_league_save_match_with_reason(uuid,text,timestamptz,uuid,uuid,timestamptz,uuid,uuid,date,time,text,text,integer,boolean,text),
 public.native_tournament_save_slot_with_reason(uuid,uuid,text,text,text,jsonb,text[],boolean,text) to service_role;
grant execute on function public.native_schedule_delay_with_reason(uuid,text,text,timestamptz,text,uuid,jsonb,text) to service_role;
notify pgrst,'reload schema';
commit;
