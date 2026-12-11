begin;
set local lock_timeout='5s';

create table private.native_schedule_requests(
 id uuid primary key,
 requester_id uuid not null references auth.users(id) on delete cascade,
 organizer_id uuid not null references auth.users(id) on delete cascade,
 source text not null check(source in('league','tournament')),
 resource text not null check(length(resource) between 1 and 160),
 league_id text references public.tiq_leagues(id) on delete cascade,
 match_id uuid references public.tiq_league_schedule_items(id) on delete cascade,
 event_id text references public.tiq_tournaments(id) on delete cascade,
 division_id text references public.tiq_tournaments(id) on delete cascade,
 binding text not null,
 sides jsonb not null default '[]',
 title text not null, contact_name text not null,
 schedule_digest text not null check(schedule_digest ~ '^[a-f0-9]{32}$'),
 snapshot jsonb not null,
 reason text not null check(length(reason) between 1 and 300),
 availability text not null default '' check(length(availability)<=200),
 state text not null default 'pending' check(state in('pending','resolved','declined','withdrawn')),
 reply text not null default '' check(length(reply)<=300),
 requested_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 last_action_id uuid not null,
 last_action_actor uuid references auth.users(id) on delete set null,
 last_action_digest text not null,
 check((source='league' and league_id is not null and match_id is not null and event_id is null and division_id is null) or
       (source='tournament' and event_id is not null and division_id is not null and league_id is null and match_id is null))
);
create unique index native_schedule_requests_pending on private.native_schedule_requests(requester_id,source,resource,organizer_id,binding) where state='pending';
create index native_schedule_requests_league on private.native_schedule_requests(organizer_id,league_id,requested_at,id) where state='pending';
create index native_schedule_requests_event on private.native_schedule_requests(organizer_id,event_id,requested_at,id) where state='pending';
create index native_schedule_requests_rate on private.native_schedule_requests(requester_id,requested_at);
alter table private.native_schedule_requests enable row level security;
revoke all on private.native_schedule_requests from public,anon,authenticated,service_role;

create function private.native_schedule_request_json(r private.native_schedule_requests,actor uuid,current_digest text) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'version',r.updated_at,'resource',r.resource,'title',r.title,'name',r.contact_name,
  'requestedAt',r.requested_at,'state',r.state,'reason',r.reason,'availability',r.availability,'reply',r.reply,
  'changed',current_digest is not null and r.schedule_digest<>current_digest,'own',r.requester_id=actor);
$$;

create function public.native_schedule_requests(p_actor uuid,p_source text,p_resource text,p_action text default 'read',p_scope jsonb default '{}',p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=''
set lock_timeout='3s' set statement_timeout='10s' as $$
declare confirmation jsonb; answer jsonb; rows jsonb:='[]'; draws jsonb:='{}'; existing private.native_schedule_requests; entry record;
 f public.tiq_league_schedule_items; l public.tiq_leagues; d public.tiq_tournaments; root public.tiq_tournaments;
 scope_id text; v_binding text; contact text; sides jsonb:='[]'; manager boolean; can_request boolean; current_digest text;
 request_id uuid; operation_digest text; receipt uuid; more boolean:=false; total integer:=0; cursor_at timestamptz; cursor_id uuid; last_scanned uuid;
begin
 if p_actor is null or p_source is null or p_source not in('league','tournament') or p_resource is null or length(p_resource) not between 1 and 160
  or p_action is null or p_action not in('queue','read','create','resolve','decline','withdraw')
  or jsonb_typeof(p_scope) is distinct from 'object' or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_scope::text)>4096 or octet_length(p_data::text)>4096 then return jsonb_build_object('code','invalid');end if;
 perform 1 from auth.users where id=p_actor for key share;
 if not found or not exists(select 1 from public.profiles where id=p_actor) or exists(select 1 from public.account_deletion_requests where account_id=p_actor and automatic_consent) then return jsonb_build_object('code','missing');end if;

 if p_action='queue' then
  if p_source='league' then
   if p_resource!~'^tiq-native-league-[a-f0-9-]{36}$' then return jsonb_build_object('code','invalid');end if;
   -- Same locked owner/public/native/active gate as canonical round readiness,
   -- without loading 25 unrelated match confirmations just to open this queue.
   select * into l from public.tiq_leagues where id=p_resource and created_by_user_id=p_actor and is_public and season_status='active' and id like 'tiq-native-league-%' for update;
   if not found then return jsonb_build_object('code','forbidden');end if;
  else
   if p_resource!~'^[a-f0-9-]{36}$' then return jsonb_build_object('code','invalid');end if;
   answer:=public.native_tournament_operations(p_actor,p_resource::uuid);
   if answer is null or answer ? 'code' then return coalesce(answer,jsonb_build_object('code','missing'));end if;
   select * into root from public.tiq_tournaments where id=answer->'plan'->>'id' and created_by_user_id=p_actor and status<>'completed' for update;
   if not found then return jsonb_build_object('code','missing');end if;
  end if;
  if p_data ? 'after' then
   if coalesce(p_data->>'after','')!~'^[a-f0-9-]{36}$' then return jsonb_build_object('code','invalid');end if;
   select r.requested_at,r.id into cursor_at,cursor_id from private.native_schedule_requests r where r.id=(p_data->>'after')::uuid and r.organizer_id=p_actor and r.source=p_source
    and (p_source='league' and r.league_id=l.id or p_source='tournament' and r.event_id=root.id);
   if not found then return jsonb_build_object('code','stale');end if;
  end if;
  for existing in select r.* from private.native_schedule_requests r where r.organizer_id=p_actor and r.source=p_source and r.state='pending'
    and (p_source='league' and r.league_id=l.id or p_source='tournament' and r.event_id=root.id)
    and not exists(select 1 from public.account_deletion_requests q where q.account_id=r.requester_id and q.automatic_consent)
    and (cursor_id is null or (r.requested_at,r.id)>(cursor_at,cursor_id))
    order by r.requested_at,r.id limit 51
  loop
   total:=total+1;if total>50 then more:=true;exit;end if;last_scanned:=existing.id;
   if p_source='league' then
    select * into f from public.tiq_league_schedule_items where id=existing.match_id and league_id=l.id and status in('confirmed','coordinator_set');
    if not found or existing.binding is distinct from f.participant_a_id||'|'||f.participant_b_id then continue;end if;
    confirmation:=public.native_schedule_acknowledgement(p_actor,'league',f.id::text);
    if confirmation ? 'code' or confirmation->>'open'<>'true' then continue;end if;
    -- Removed/replaced contacts cannot leave an actionable request behind.
    if not exists(select 1 from private.native_league_schedule_recipients(l.id,l.league_format,array[f.participant_a_id::uuid,f.participant_b_id::uuid]) where recipient=existing.requester_id) then continue;end if;
    rows:=rows||jsonb_build_array(private.native_schedule_request_json(existing,p_actor,confirmation->>'revision'));
   else
    select * into d from public.tiq_tournaments where id=existing.division_id and event_id=root.id and created_by_user_id=p_actor and status='scheduled';
    if not found or d.results ? split_part(existing.resource,':',2) or exists(select 1 from public.tiq_event_court_statuses c where c.tournament_id=d.id and c.match_id=split_part(existing.resource,':',2) and c.status in('called','on_court')) then continue;end if;
    if not exists(select 1 from public.tiq_tournament_entries e where e.tournament_id=d.id and e.submitted_by_user_id=existing.requester_id and e.status='approved' and e.native_registration->>'version'='1' and existing.sides ? e.player_name) then continue;end if;
    -- Resolved sides are checked against this same database snapshot in the API.
    draws:=draws||jsonb_build_object(d.id,jsonb_build_object('format',d.format,'entrants',d.entrants,'results',d.results,'schedule',d.schedule));
    rows:=rows||jsonb_build_array(private.native_schedule_request_json(existing,p_actor,
     md5((private.native_tournament_history_snapshot(d,root,split_part(existing.resource,':',2))||jsonb_build_object('source',p_source,'resource',existing.resource,'binding',existing.binding))::text))||jsonb_build_object('_sides',existing.sides));
   end if;
  end loop;
  if octet_length(draws::text)>2000000 then return jsonb_build_object('code','unavailable');end if;
  return jsonb_build_object('owner',p_actor,'source',p_source,'resource',p_resource,'queue',true,'requests',rows,'more',more,'next',case when more then last_scanned end,'receipt',null,'canRequest',false,'_draws',draws);
 end if;

 confirmation:=public.native_schedule_acknowledgement(p_actor,p_source,p_resource,'read',null,p_scope);
 if confirmation is null or confirmation ? 'code' then return coalesce(confirmation,jsonb_build_object('code','missing'));end if;
 if confirmation ? 'round' then return jsonb_build_object('code','invalid');end if;
 manager:=(confirmation->>'manager')::boolean;current_digest:=confirmation->>'revision';
 if p_source='league' then
  select * into f from public.tiq_league_schedule_items where id=p_resource::uuid;
  select * into l from public.tiq_leagues where id=f.league_id;
  scope_id:=l.id;v_binding:=f.participant_a_id||'|'||f.participant_b_id;
  select string_agg(e.name,' / ' order by e.name) into contact from(values(f.participant_a_id,f.participant_a_name),(f.participant_b_id,f.participant_b_name)) e(id,name)
   where exists(select 1 from private.native_league_schedule_recipients(l.id,l.league_format,array[e.id::uuid]) where recipient=p_actor);
 else
  select * into d from public.tiq_tournaments where id=split_part(p_resource,':',1);
  select * into root from public.tiq_tournaments where id=d.event_id;
  scope_id:=root.id;sides:=p_scope->'sides';v_binding:=sides::text;
  select string_agg(distinct e.player_name,' / ') into contact from public.tiq_tournament_entries e where e.tournament_id=d.id and e.submitted_by_user_id=p_actor and e.status='approved' and e.native_registration->>'version'='1' and sides ? e.player_name;
 end if;
 can_request:=not manager and (confirmation->>'canAcknowledge')::boolean and (confirmation->>'open')::boolean;
 if p_source='tournament' and exists(select 1 from public.tiq_event_court_statuses c where c.tournament_id=d.id and c.match_id=split_part(p_resource,':',2) and c.status in('called','on_court')) then can_request:=false;end if;

 if p_action='read' and p_data ? 'request' then
  if coalesce(p_data->>'request','')!~'^[a-f0-9-]{36}$' then return jsonb_build_object('code','invalid');end if;
  select r.id into receipt from private.native_schedule_requests r where r.source=p_source and r.resource=p_resource and r.binding=v_binding
   and (manager or r.requester_id=p_actor) and ((r.id=(p_data->>'request')::uuid and r.requester_id=p_actor) or (r.last_action_id=(p_data->>'request')::uuid and r.last_action_actor=p_actor)) limit 1;
  if found then receipt:=(p_data->>'request')::uuid;end if;
 end if;
 if p_action<>'read' then
  if p_data->>'action' is distinct from p_action or coalesce(p_data->>'request','')!~'^[a-f0-9-]{36}$' or coalesce(p_data->>'revision','')!~'^[a-f0-9]{32}$' then return jsonb_build_object('code','invalid');end if;
  request_id:=(p_data->>'request')::uuid;operation_digest:=md5(p_data::text);
  if p_action='create' then
   if coalesce(btrim(p_data->>'reason'),'')='' or length(p_data->>'reason')>300 or (p_data->>'reason')~'[[:cntrl:]]'
    or p_data->>'availability' is null or length(p_data->>'availability')>200 or (p_data->>'availability')~'[[:cntrl:]]' then return jsonb_build_object('code','invalid');end if;
   select * into existing from private.native_schedule_requests where id=request_id for update;
   if found then
    if existing.requester_id<>p_actor or existing.organizer_id is distinct from (case when p_source='league' then l.created_by_user_id else root.created_by_user_id end) or existing.source<>p_source or existing.resource<>p_resource or existing.binding<>v_binding or existing.schedule_digest<>p_data->>'revision' or existing.reason<>btrim(p_data->>'reason') or existing.availability<>btrim(p_data->>'availability') then return jsonb_build_object('code','stale');end if;
    receipt:=request_id;
   else
    if not can_request or contact is null then return jsonb_build_object('code','forbidden');end if;
    if p_data->>'revision'<>current_digest then return jsonb_build_object('code','stale');end if;
    if exists(select 1 from private.native_schedule_requests r where r.requester_id=p_actor and r.source=p_source and r.resource=p_resource and r.state='pending' and r.binding=v_binding
     and r.organizer_id=case when p_source='league' then l.created_by_user_id else root.created_by_user_id end) then return jsonb_build_object('code','pending');end if;
    -- Serialize an account's rate check across different competitions.
    perform pg_advisory_xact_lock(hashtext('native_schedule_requests_rate'),hashtext(p_actor::text));
    if (select count(*) from private.native_schedule_requests where requester_id=p_actor and requested_at>clock_timestamp()-interval '24 hours')>=8 then return jsonb_build_object('code','rate_limited');end if;
    insert into private.native_schedule_requests(id,requester_id,organizer_id,source,resource,league_id,match_id,event_id,division_id,binding,sides,title,contact_name,schedule_digest,snapshot,reason,availability,last_action_id,last_action_actor,last_action_digest)
    values(request_id,p_actor,case when p_source='league' then l.created_by_user_id else root.created_by_user_id end,p_source,p_resource,
     l.id,f.id,root.id,d.id,v_binding,sides,confirmation->>'title',left(contact,400),current_digest,confirmation->'snapshot',btrim(p_data->>'reason'),btrim(p_data->>'availability'),request_id,p_actor,operation_digest);
    receipt:=request_id;
   end if;
  else
   if coalesce(p_data->>'id','')!~'^[a-f0-9-]{36}$' or p_data->>'version' is null or p_data->>'reply' is null or length(p_data->>'reply')>300 or (p_data->>'reply')~'[[:cntrl:]]' or p_action<>'withdraw' and coalesce(btrim(p_data->>'reply'),'')='' then return jsonb_build_object('code','invalid');end if;
   select * into existing from private.native_schedule_requests r where r.id=(p_data->>'id')::uuid and source=p_source and resource=p_resource and r.binding=v_binding for update;
   if not found then return jsonb_build_object('code','missing');end if;
   if p_action='withdraw' and existing.requester_id<>p_actor or p_action<>'withdraw' and (not manager or existing.organizer_id<>p_actor) then return jsonb_build_object('code','forbidden');end if;
   answer:=public.native_schedule_acknowledgement(existing.requester_id,p_source,p_resource,'read',null,p_scope);
   if answer is null or answer ? 'code' or answer->>'canAcknowledge'<>'true' then return jsonb_build_object('code','missing');end if;
   if existing.last_action_id=request_id and existing.last_action_actor=p_actor and existing.last_action_digest=operation_digest then receipt:=request_id;
   else
    if existing.state<>'pending' or existing.updated_at is distinct from (p_data->>'version')::timestamptz or current_digest<>p_data->>'revision' then return jsonb_build_object('code','stale');end if;
    if p_action='resolve' and (not (confirmation->>'open')::boolean or (existing.snapshot-'status')=((confirmation->'snapshot')-'status')) then return jsonb_build_object('code','unchanged');end if;
    update private.native_schedule_requests set state=case p_action when 'resolve' then 'resolved' when 'decline' then 'declined' else 'withdrawn' end,
     reply=case when p_action='withdraw' then '' else btrim(p_data->>'reply') end,updated_at=clock_timestamp(),last_action_id=request_id,last_action_actor=p_actor,last_action_digest=operation_digest where id=existing.id;
    receipt:=request_id;
   end if;
  end if;
 end if;
 select coalesce(jsonb_agg(private.native_schedule_request_json(q,p_actor,current_digest) order by q.requested_at,q.id),'[]') into rows from
  (select r.* from private.native_schedule_requests r where r.source=p_source and r.resource=p_resource and r.binding=v_binding
   and r.organizer_id=case when p_source='league' then l.created_by_user_id else root.created_by_user_id end
   and (manager or r.requester_id=p_actor) and not exists(select 1 from public.account_deletion_requests deletion where deletion.account_id=r.requester_id and deletion.automatic_consent)
   order by r.requested_at desc,r.id desc limit 50) q;
 return jsonb_build_object('owner',p_actor,'source',p_source,'resource',p_resource,'queue',false,'requests',rows,'more',jsonb_array_length(rows)=50,'next',null,'receipt',receipt,'confirmation',confirmation,'canRequest',can_request);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then return jsonb_build_object('code','invalid');
end;$$;
revoke all on function private.native_schedule_request_json(private.native_schedule_requests,uuid,text) from public,anon,authenticated,service_role;
revoke all on function public.native_schedule_requests(uuid,text,text,text,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.native_schedule_requests(uuid,text,text,text,jsonb,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
