begin;
set local lock_timeout='5s';
create table private.native_league_delay_receipts(
 owner_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 league_id text not null references public.tiq_leagues(id) on delete cascade,
 intent_digest text not null,
 notified integer not null default 0,
 primary key(owner_id,request_id)
);
alter table private.native_league_delay_receipts enable row level security;
revoke all on private.native_league_delay_receipts from public,anon,authenticated,service_role;

-- Only this service-only wrapper supplies a validated, same-league selection.
-- A uniform delay preserves spacing within the selected set. Other fixtures
-- remain visible to every existing court, roster and participant conflict check.
create function private.native_delay_excluded(match uuid,league text) returns boolean
language sql stable set search_path='' as $$
 select coalesce(current_setting('role',true)='service_role'
  and (nullif(current_setting('tenaceiq.league_delay',true),'')::jsonb)->>'league'=league
  and ((nullif(current_setting('tenaceiq.league_delay',true),'')::jsonb)->'matches') ? match::text,false);
$$;
revoke all on function private.native_delay_excluded(uuid,text) from public,anon,authenticated,service_role;
do $patch$
declare source text:=pg_get_functiondef('public.native_first_party_save_league_match(uuid,text,timestamptz,uuid,uuid,timestamptz,uuid,uuid,date,time,text,text,integer,boolean)'::regprocedure);
 marker text:='f0.id is distinct from p_match';
begin
 if (length(source)-length(replace(source,marker,'')))<>length(marker) then raise exception 'League conflict check changed; review the delay migration'; end if;
 execute replace(source,marker,marker||' and not private.native_delay_excluded(f0.id,p_league)');
end;
$patch$;

create function public.native_league_weather_delay(p_actor uuid,p_league text,p_version timestamptz,p_action text default 'read',
 p_expected text default null,p_request uuid default null,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=''
set lock_timeout='3s' set statement_timeout='10s' as $$
declare l public.tiq_leagues; review jsonb; digest text; receipt private.native_league_delay_receipts;
 selected uuid[]; selection uuid; minutes integer; f public.tiq_league_schedule_items;
 operation private.native_league_match_operations; shifted timestamp; answer jsonb; body jsonb; failure text;
 previous_scope text:=current_setting('tenaceiq.league_delay',true); notice uuid; target record;
 operation_ids uuid[]:='{}'; count_notified integer:=0;
begin
 if p_actor is null or p_action is null or p_action not in('read','delay') or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>16384 then return jsonb_build_object('code','invalid'); end if;
 perform 1 from auth.users where id=p_actor for key share;
 if not found or exists(select 1 from public.account_deletion_requests where account_id=p_actor and automatic_consent) then return jsonb_build_object('code','missing'); end if;
 select * into l from public.tiq_leagues where id=p_league and created_by_user_id=p_actor and is_public and season_status='active' and updated_at=p_version for update;
 if not found then return jsonb_build_object('code','forbidden'); end if;
 perform 1 from public.tiq_league_schedule_items where league_id=l.id order by id for update;
 review:=public.native_first_party_league_schedule_review(p_actor,p_league,p_version);
 if review is null then return jsonb_build_object('code','missing'); end if;
 if p_request is not null then select * into receipt from private.native_league_delay_receipts where owner_id=p_actor and request_id=p_request; end if;
 if p_action='read' then return jsonb_build_object('review',review,'revision',md5(review::text),'receipt',case when receipt.league_id=p_league then p_request else null end); end if;
 if p_request is null or p_expected is null or jsonb_typeof(p_data->'intent') is distinct from 'object' then return jsonb_build_object('code','invalid'); end if;
 body:=p_data->'intent';digest:=md5(jsonb_build_array(p_actor,p_league,p_expected,body)::text);
 if receipt.request_id is not null then
  if receipt.league_id<>p_league or receipt.intent_digest<>digest then return jsonb_build_object('code','stale'); end if;
  return jsonb_build_object('review',review,'revision',md5(review::text),'receipt',p_request,'notified',receipt.notified);
 end if;
 if p_expected is distinct from md5(review::text) then return jsonb_build_object('code','stale'); end if;
 if jsonb_typeof(body->'matches') is distinct from 'array' or jsonb_array_length(body->'matches') not between 1 and 50
  or jsonb_typeof(body->'notify') is distinct from 'boolean' or coalesce(body->>'minutes','')!~'^[0-9]{1,4}$' then return jsonb_build_object('code','invalid'); end if;
 minutes:=(body->>'minutes')::integer;
 if minutes not between 1 and 1440 then return jsonb_build_object('code','invalid'); end if;
 select array_agg(id::uuid order by id) into selected from jsonb_array_elements_text(body->'matches') id;
 if cardinality(selected)<>(select count(distinct id) from unnest(selected) id)
  or cardinality(selected)<>(select count(*) from jsonb_array_elements(review->'matches') row where (row->>'id')::uuid=any(selected)
   and coalesce(row->>'venueId','')<>'' and row->'duration'<>'null'::jsonb) then return jsonb_build_object('code','stale'); end if;
 begin
  perform set_config('tenaceiq.league_delay',jsonb_build_object('league',p_league,'matches',to_jsonb(selected))::text,true);
  foreach selection in array selected loop
   select * into f from public.tiq_league_schedule_items where id=selection and league_id=p_league;
   select * into operation from private.native_league_match_operations where match_id=f.id and match_version=f.updated_at
    and match_digest=private.native_league_fixture_digest(f);
   if not found then failure:='stale';raise exception 'Delay rejected'; end if;
   shifted:=f.scheduled_date+f.scheduled_time+make_interval(mins=>minutes);
   notice:=gen_random_uuid();operation_ids:=array_append(operation_ids,notice);
   answer:=public.native_first_party_save_league_match(p_actor,p_league,p_version,notice,f.id,f.updated_at,
    f.participant_a_id::uuid,f.participant_b_id::uuid,shifted::date,shifted::time,operation.venue_id,operation.court,operation.duration_minutes,false);
   if answer->>'code' is distinct from 'saved' then failure:=coalesce(answer->>'code','stale');raise exception 'Delay rejected'; end if;
  end loop;
  perform set_config('tenaceiq.league_delay',coalesce(previous_scope,''),true);
  if body->'notify'='true'::jsonb then
   for target in
    select distinct on(r.recipient) r.recipient,o.request_id,r.entry_id,sf.id as match_id
    from private.native_league_match_operations o join public.tiq_league_schedule_items sf on sf.id=o.match_id
    cross join lateral private.native_league_schedule_recipients(p_league,l.league_format,array[sf.participant_a_id::uuid,sf.participant_b_id::uuid]) r
    where o.request_id=any(operation_ids) and r.recipient<>p_actor
     and not exists(select 1 from public.internal_notification_preferences pref where pref.profile_id=r.recipient and not pref.schedule_alerts_enabled)
     and not exists(select 1 from public.account_deletion_requests deletion where deletion.account_id=r.recipient and deletion.automatic_consent)
     and not exists(select 1 from public.team_chat_blocks block where(block.owner_user_id=r.recipient and block.blocked_user_id=p_actor)or(block.owner_user_id=p_actor and block.blocked_user_id=r.recipient))
    order by r.recipient,sf.id,r.entry_id
   loop
    insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href)
     values(target.recipient,p_actor,'schedule','League schedule updated','Open your league for the reviewed weather changes.',
      '/explore/leagues/tiq/'||p_league||'?scheduledMatch='||target.match_id||'#league-schedule') returning id into notice;
    insert into private.native_league_match_notices(notification_id,request_id,entry_ids) values(notice,target.request_id,array[target.entry_id]);
    count_notified:=count_notified+1;
   end loop;
  end if;
 exception when raise_exception or check_violation or unique_violation then
  perform set_config('tenaceiq.league_delay',coalesce(previous_scope,''),true);
  return jsonb_build_object('code',coalesce(failure,'stale'));
 end;
 insert into private.native_league_delay_receipts(owner_id,request_id,league_id,intent_digest,notified) values(p_actor,p_request,p_league,digest,count_notified);
 review:=public.native_first_party_league_schedule_review(p_actor,p_league,p_version);
 return jsonb_build_object('review',review,'revision',md5(review::text),'receipt',p_request,'notified',count_notified);
end;
$$;
revoke all on function public.native_league_weather_delay(uuid,text,timestamptz,text,text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.native_league_weather_delay(uuid,text,timestamptz,text,text,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
