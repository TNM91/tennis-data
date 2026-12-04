begin;
set local lock_timeout='5s';

-- Receipts contain no roster or notes. Account deletion removes them by FK.
create table private.native_event_operation_receipts (
 owner_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 event_id text not null references public.tiq_tournaments(id) on delete cascade,
 intent_digest text not null,
 saved_at timestamptz not null default clock_timestamp(),
 primary key(owner_id,request_id)
);
alter table private.native_event_operation_receipts enable row level security;
revoke all on private.native_event_operation_receipts from public,anon,authenticated,service_role;

create function private.native_event_operations_data(target text) returns jsonb
language plpgsql stable set search_path='' as $$
declare plan jsonb; arrivals jsonb; calls jsonb; entries jsonb; data jsonb;
begin
 plan:=private.native_tournament_plan_data(target);
 if plan is null then return null; end if;
 select coalesce(jsonb_agg(jsonb_build_object('division',a.tournament_id,'name',a.entrant_name,'checkedIn',a.checked_in)
  order by a.tournament_id,a.entrant_name),'[]'::jsonb) into arrivals
 from public.tiq_tournament_arrivals a join public.tiq_tournaments d on d.id=a.tournament_id
 where d.event_id=target and d.is_public and a.entrant_name=any(d.entrants);
 select coalesce(jsonb_agg(jsonb_build_object('division',c.tournament_id,'match',c.match_id,'status',c.status,
  'a',c.side_a,'b',c.side_b,'slot',c.slot,'version',c.updated_at) order by c.tournament_id,c.match_id),'[]'::jsonb) into calls
 from public.tiq_event_court_statuses c where c.event_id=target;
 select coalesce(jsonb_agg(row_data order by division_id,record_id),'[]'::jsonb) into entries from (
  select r.tournament_id as division_id,r.id as record_id,jsonb_build_object('id',r.id,'entryId',e.id,
   'division',r.tournament_id,'one',r.player_one,'two',r.player_two,'name',r.entrant_name,
   'status',r.status,'note',r.note,'version',r.updated_at,'paired',d.entrant_type='teams') as row_data
  from public.tiq_event_registrations r join public.tiq_tournaments d on d.id=r.tournament_id
  left join public.tiq_tournament_entries e on e.tournament_id=r.tournament_id and e.native_registration->>'registrationId'=r.id::text
  where r.event_id=target and d.event_id=target and d.is_public
  union all
  select e.tournament_id,e.id,jsonb_build_object('id',e.id,'entryId',e.id,'division',e.tournament_id,
   'one',e.native_registration->>'one','two',coalesce(e.native_registration->>'two',''),'name',e.player_name,
   'status','pending','note','','version',e.updated_at,'paired',d.entrant_type='teams')
  from public.tiq_tournament_entries e join public.tiq_tournaments d on d.id=e.tournament_id
  where d.event_id=target and d.is_public and e.status='pending' and e.native_registration->>'version'='1'
   and not exists(select 1 from public.tiq_event_registrations r where r.id::text=e.native_registration->>'registrationId' and r.tournament_id=e.tournament_id)
 ) q;
 if jsonb_array_length(entries)>1024 or jsonb_array_length(calls)>8000 or jsonb_array_length(arrivals)>1024 then
  raise exception 'Event desk exceeds its supported size';
 end if;
 data:=jsonb_build_object('plan',plan||jsonb_build_object('revision',md5(plan::text)),
  'arrivals',arrivals,'calls',calls,'entries',entries);
 return data||jsonb_build_object('revision',md5(data::text),'delayRevision',md5(jsonb_build_object('plan',plan,'calls',calls)::text));
end;
$$;
revoke all on function private.native_event_operations_data(text) from public,anon,authenticated,service_role;

-- Website arrival writes join the same event lock as the native court desk.
create function private.lock_native_event_arrival() returns trigger language plpgsql security definer set search_path='' as $$
declare parent text;
begin
 select event_id into parent from public.tiq_tournaments where id=new.tournament_id and id like 'tiq-native-division-%';
 if parent is not null then perform 1 from public.tiq_tournaments where id=parent for update; end if;
 return new;
end;
$$;
revoke all on function private.lock_native_event_arrival() from public,anon,authenticated,service_role;
create trigger lock_native_event_arrival before insert or update on public.tiq_tournament_arrivals
 for each row execute function private.lock_native_event_arrival();

-- Keep original self-attestations in native_registration, and show the current
-- organizer-maintained entry with an explicit source label after a partner edit.
create or replace function public.native_tournament_entry_receipt(item public.tiq_tournament_entries) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',item.id,'name',coalesce(r.entrant_name,item.player_name),'status',item.status,'updatedAt',item.updated_at,
 'one',coalesce(r.player_one,case when item.native_registration->>'version'='1' then item.native_registration->>'one' else item.player_name end),
 'two',coalesce(r.player_two,item.native_registration->>'two',''),'rating',item.native_registration->'rating',
 'partnerRating',case when r.player_two is not null and r.player_two is distinct from coalesce(item.native_registration->>'two','') then item.native_registration->'deskPartnerRating' else item.native_registration->'partnerRating' end,
 'note',coalesce(item.native_registration->>'decisionNote',''),'legacy',coalesce(item.native_registration->>'version','')<>'1',
 'inDraw',exists(select 1 from public.tiq_tournaments t where t.id=item.tournament_id and coalesce(r.entrant_name,item.player_name)=any(t.entrants)),
 'deskStatus',r.status,'deskAdjusted',coalesce((item.native_registration->>'deskAdjusted')::boolean,false))
 from (select 1) base left join public.tiq_event_registrations r on r.tournament_id=item.tournament_id and r.id::text=item.native_registration->>'registrationId';
$$;
revoke all on function public.native_tournament_entry_receipt(public.tiq_tournament_entries) from public,anon,authenticated,service_role;

create function private.sync_native_entry_desk_state() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.tiq_tournament_entries e set player_name=new.entrant_name,
  status=case when new.status='confirmed' then 'approved' else 'declined' end,
  native_registration=e.native_registration||jsonb_build_object('deskStatus',new.status,'deskAdjusted',coalesce(e.native_registration->>'two','') is distinct from new.player_two),
  updated_at=clock_timestamp()
 where e.tournament_id=new.tournament_id and e.native_registration->>'version'='1' and e.native_registration->>'registrationId'=new.id::text;
 return new;
end;
$$;
revoke all on function private.sync_native_entry_desk_state() from public,anon,authenticated,service_role;
create trigger sync_native_entry_desk_state after update on public.tiq_event_registrations
 for each row execute function private.sync_native_entry_desk_state();

create function public.native_tournament_operations(p_owner uuid,p_event uuid,p_action text default 'read',
 p_expected text default null,p_request uuid default null,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=''
set lock_timeout='3s' set statement_timeout='10s' as $$
declare root public.tiq_tournaments; division public.tiq_tournaments; registration public.tiq_event_registrations;
 entry public.tiq_tournament_entries; data jsonb; saved jsonb; payload jsonb; event_key text; intent_digest text;
 receipt private.native_event_operation_receipts; previous_sub text:=current_setting('request.jwt.claim.sub',true);
 change jsonb; current_slot jsonb; shifted timestamp; minutes integer; recipient record; notice_id uuid;
begin
 if p_owner is null or p_event is null or p_action is null or p_action not in ('read','arrival','court','registration','delay')
  or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>65536 then
  return jsonb_build_object('code','invalid');
 end if;
 perform 1 from auth.users where id=p_owner for key share;
 if not found or exists(select 1 from public.account_deletion_requests where account_id=p_owner and automatic_consent) then
  return jsonb_build_object('code','missing');
 end if;
 select public_id into event_key from private.native_tournament_purchases
  where owner_id=p_owner and event_id=p_event and environment='Production' and status='paid' for share;
 if event_key is null then return jsonb_build_object('code','missing'); end if;
 select * into root from public.tiq_tournaments where id=event_key and is_public and is_event
  and event_id is null and created_by_user_id=p_owner for update;
 if not found then return jsonb_build_object('code','missing'); end if;
 perform 1 from public.tiq_tournaments where event_id=root.id and is_public order by id for update;
 data:=private.native_event_operations_data(root.id);
 if p_request is not null then select * into receipt from private.native_event_operation_receipts where owner_id=p_owner and request_id=p_request; end if;
 if p_action='read' then
  return data||jsonb_build_object('receipt',case when receipt.event_id=root.id then p_request else null end);
 end if;
 if p_request is null or p_expected is null or jsonb_typeof(p_data->'intent') is distinct from 'object' then return jsonb_build_object('code','invalid'); end if;
 intent_digest:=md5(jsonb_build_array(p_owner,p_event,p_action,p_expected,p_data->'intent')::text);
 if receipt.request_id is not null then
  if receipt.event_id<>root.id or receipt.intent_digest<>intent_digest then return jsonb_build_object('code','stale'); end if;
  return data||jsonb_build_object('receipt',p_request);
 end if;
 if (case when p_action='delay' then data->>'delayRevision' else data->>'revision' end) is distinct from p_expected then return jsonb_build_object('code','stale'); end if;
 if root.status='completed' then return jsonb_build_object('code','closed'); end if;
 select * into division from public.tiq_tournaments where id=p_data->>'division' and event_id=root.id
  and created_by_user_id=p_owner and is_public and not is_event for update;
 if not found then return jsonb_build_object('code','missing'); end if;
 if division.status='completed' then return jsonb_build_object('code','closed'); end if;
 begin
  perform set_config('request.jwt.claim.sub',p_owner::text,true);
  if p_action='arrival' then
   if not coalesce(p_data->>'name'=any(division.entrants),false) or jsonb_typeof(p_data->'checkedIn') is distinct from 'boolean' then
    perform set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
    return jsonb_build_object('code','invalid');
   end if;
   if p_data->'checkedIn'='false'::jsonb and exists(select 1 from public.tiq_event_court_statuses c
    join public.tiq_tournaments d on d.id=c.tournament_id where c.event_id=root.id and c.status in ('called','on_court')
    and p_data->>'name' in(c.side_a,c.side_b) and coalesce(d.results->c.match_id->>'winner','')=''
    and c.slot=coalesce(d.schedule->c.match_id->>'date','')||'|'||coalesce(d.schedule->c.match_id->>'time','')||'|'||coalesce(d.schedule->c.match_id->>'court','')) then
    perform set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
    return jsonb_build_object('code','active');
   end if;
   insert into public.tiq_tournament_arrivals(tournament_id,entrant_name,checked_in)
    values(division.id,p_data->>'name',(p_data->>'checkedIn')::boolean)
    on conflict(tournament_id,entrant_name) do update set checked_in=excluded.checked_in;
  elsif p_action='court' then
   perform public.save_tiq_event_court_status(root.id,division.id,p_data->>'match',p_data->>'status',p_data->>'a',p_data->>'b',p_data->>'slot',(p_data->>'version')::timestamptz);
  elsif p_action='delay' then
   if jsonb_typeof(p_data->'changes') is distinct from 'array' or jsonb_array_length(p_data->'changes') not between 1 and 50
    or coalesce(p_data->'intent'->>'minutes','')!~'^[0-9]{1,4}$' or jsonb_typeof(p_data->'intent'->'notify') is distinct from 'boolean' then raise exception 'Invalid delay'; end if;
   minutes:=(p_data->'intent'->>'minutes')::integer;
   if minutes not between 1 and 1440 then raise exception 'Invalid delay'; end if;
   if (select count(distinct jsonb_build_array(c->>'division',c->>'match')) from jsonb_array_elements(p_data->'changes') c)<>jsonb_array_length(p_data->'changes') then raise exception 'Duplicate matches'; end if;
   for change in select value from jsonb_array_elements(p_data->'changes') loop
    select * into division from public.tiq_tournaments where id=change->>'division' and event_id=root.id and created_by_user_id=p_owner and is_public and status='scheduled';
    if not found or division.results ? (change->>'match') then raise exception 'Match is closed'; end if;
    current_slot:=division.schedule->(change->>'match');
    if current_slot is null then raise exception 'Assignment changed'; end if;
    if exists(select 1 from public.tiq_event_court_statuses c where c.tournament_id=division.id and c.match_id=change->>'match'
     and c.status in('called','on_court') and c.slot=(current_slot->>'date')||'|'||(current_slot->>'time')||'|'||(current_slot->>'court')) then raise exception 'Return the match to its queue before delaying it'; end if;
    shifted:=(current_slot->>'date')::date+(current_slot->>'time')::time+make_interval(mins=>minutes);
    if change->'slot' is distinct from jsonb_build_object('date',to_char(shifted,'YYYY-MM-DD'),'time',to_char(shifted,'HH24:MI'),'court',current_slot->>'court') then raise exception 'Delay selection changed'; end if;
    update public.tiq_tournaments set schedule=jsonb_set(schedule,array[change->>'match'],change->'slot',true),updated_by_user_id=p_owner,updated_at=clock_timestamp() where id=division.id;
   end loop;
   delete from public.internal_notifications n using private.native_tournament_schedule_notices notice
    where notice.notification_id=n.id and exists(select 1 from jsonb_array_elements(p_data->'changes') c where c->>'division'=notice.division_id and c->>'match'=notice.match_key);
   if p_data->'intent'->'notify'='true'::jsonb then
    for recipient in
     select distinct on(e.submitted_by_user_id) e.id as entry_id,e.submitted_by_user_id as account_id,
      c->>'division' as division_id,c->>'match' as match_key,c->'slot' as slot
     from jsonb_array_elements(p_data->'changes') c join public.tiq_tournament_entries e on e.tournament_id=c->>'division'
     join public.tiq_tournaments d on d.id=e.tournament_id join public.profiles profile on profile.id=e.submitted_by_user_id
     where e.status='approved' and e.native_registration->>'version'='1' and e.player_name=any(d.entrants)
      and ((c->'sides') ? e.player_name) and e.submitted_by_user_id<>p_owner
      and not exists(select 1 from public.internal_notification_preferences pref where pref.profile_id=e.submitted_by_user_id and not pref.schedule_alerts_enabled)
      and not exists(select 1 from public.account_deletion_requests deletion where deletion.account_id=e.submitted_by_user_id and deletion.automatic_consent)
      and not exists(select 1 from public.team_chat_blocks b where(b.owner_user_id=p_owner and b.blocked_user_id=e.submitted_by_user_id)or(b.owner_user_id=e.submitted_by_user_id and b.blocked_user_id=p_owner))
     order by e.submitted_by_user_id,e.id,c->>'division',c->>'match'
    loop
     insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href)
      values(recipient.account_id,p_owner,'schedule','Tournament schedule updated','Open your event for the reviewed weather changes.',private.native_tournament_schedule_href(root.id,recipient.division_id,recipient.match_key,recipient.entry_id)) returning id into notice_id;
     insert into private.native_tournament_schedule_notices(notification_id,division_id,match_key,entry_id,slot,rescheduled)
      values(notice_id,recipient.division_id,recipient.match_key,recipient.entry_id,recipient.slot,true);
    end loop;
   end if;
  else
   if division.status<>'open' or division.results<>'{}'::jsonb or division.schedule<>'{}'::jsonb then
    perform set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
    return jsonb_build_object('code','closed');
   end if;
   if p_data->>'entryId' is not null then
    select * into entry from public.tiq_tournament_entries where id=(p_data->>'entryId')::uuid and tournament_id=division.id and native_registration->>'version'='1' for update;
    if not found then raise exception 'Entry changed'; end if;
   end if;
   if p_data->>'registrationId' is not null then
    select * into registration from public.tiq_event_registrations where id=(p_data->>'registrationId')::uuid and tournament_id=division.id and event_id=root.id for update;
    if not found or entry.id is not null and entry.native_registration->>'registrationId' is distinct from registration.id::text then raise exception 'Entry changed'; end if;
   elsif entry.id is null or entry.status<>'pending' then raise exception 'Entry unavailable';
   end if;
   if p_data->>'state'='confirmed' and p_data->'confirmed' is distinct from 'true'::jsonb then raise exception 'Confirm eligibility'; end if;
   payload:=jsonb_build_object('tournament_id',division.id,'player_one',coalesce(registration.player_one,entry.native_registration->>'one'),
    'player_two',p_data->>'partner','status',p_data->>'state','fee_cents',coalesce(registration.fee_cents,0),
    'paid_cents',coalesce(registration.paid_cents,0),'note',p_data->>'note','original_entrant',coalesce(registration.entrant_name,''));
   if registration.id is not null then payload:=payload||jsonb_build_object('id',registration.id,'expected_updated_at',registration.updated_at); end if;
   saved:=public.save_tiq_event_registration(root.id,payload);
   if entry.id is not null then
    update public.tiq_tournament_entries set player_name=saved->>'entrant_name',
     status=case when p_data->>'state'='confirmed' then 'approved' else 'declined' end,
     native_registration=native_registration||jsonb_build_object('registrationId',saved->>'id','deskStatus',p_data->>'state','decisionNote',p_data->>'note',
      'deskPartnerRating',case when coalesce(registration.player_two,entry.native_registration->>'two','')=p_data->>'partner' then coalesce(entry.native_registration->'deskPartnerRating',p_data->'partnerRating') else p_data->'partnerRating' end,'deskAdjusted',coalesce(native_registration->>'two','') is distinct from p_data->>'partner'),
     eligibility_status=case when p_data->>'state'='confirmed' then 'verified' else 'needs_confirmation' end,
     eligibility_review_note=p_data->>'note',eligibility_reviewed_by=p_owner,eligibility_reviewed_at=clock_timestamp(),updated_at=clock_timestamp()
     where id=entry.id;
    if entry.submitted_by_user_id is not null and entry.submitted_by_user_id<>p_owner and not exists(select 1 from public.team_chat_blocks b
      where(b.owner_user_id=p_owner and b.blocked_user_id=entry.submitted_by_user_id)or(b.owner_user_id=entry.submitted_by_user_id and b.blocked_user_id=p_owner)) then
     insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href)
      values(entry.submitted_by_user_id,p_owner,'system','Tournament entry update','Open your entry for the organizer’s note.','/tournaments/'||division.id);
    end if;
   end if;
  end if;
  perform set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
 exception when raise_exception or check_violation or unique_violation then
  perform set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
  return jsonb_build_object('code','stale');
 end;
 insert into private.native_event_operation_receipts(owner_id,request_id,event_id,intent_digest) values(p_owner,p_request,root.id,intent_digest);
 return private.native_event_operations_data(root.id)||jsonb_build_object('receipt',p_request);
end;
$$;
revoke all on function public.native_tournament_operations(uuid,uuid,text,text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.native_tournament_operations(uuid,uuid,text,text,uuid,jsonb) to service_role;

notify pgrst,'reload schema';
commit;
