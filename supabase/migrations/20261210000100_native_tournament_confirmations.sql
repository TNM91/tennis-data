begin;
set local lock_timeout='5s';

-- Read-only organizer projection. Private receipts and account identifiers never leave SQL.
-- Sides come from the server's resolved draw, bound to the exact owner-authorized snapshot.
create function public.native_tournament_confirmations(p_owner uuid,p_event uuid,p_expected text,p_matches jsonb)
returns jsonb language plpgsql security definer set search_path=''
set lock_timeout='3s' set statement_timeout='8s' as $$
declare root public.tiq_tournaments; data jsonb; matches jsonb; selected integer;
begin
 if p_owner is null or p_event is null or p_expected is null or p_expected!~'^[a-f0-9]{32}$'
  or jsonb_typeof(p_matches) is distinct from 'array' or octet_length(p_matches::text)>4194304 then
  return jsonb_build_object('code','invalid');
 end if;
 selected:=jsonb_array_length(p_matches);
 if selected>10000 then return jsonb_build_object('code','invalid'); end if;
 -- Reuse the canonical desk authorization for paid Apple/Google events and their
 -- private test workspaces. Do not introduce a separate environment/access rule.
 data:=public.native_tournament_operations(p_owner,p_event);
 if data is null or data ? 'code' then return coalesce(data,jsonb_build_object('code','missing')); end if;
 select * into root from public.tiq_tournaments where id=data->'plan'->>'id'
  and created_by_user_id=p_owner and is_event and event_id is null and status<>'completed';
 if not found then return jsonb_build_object('code','missing'); end if;
 if data->>'revision' is distinct from p_expected then return jsonb_build_object('code','stale'); end if;
 if exists(select 1 from jsonb_array_elements(p_matches) m where jsonb_typeof(m) is distinct from 'object'
  or jsonb_typeof(m->'sides') is distinct from 'array' or jsonb_array_length(m->'sides')<>2
  or coalesce(m->>'match','')!~'^r[1-9][0-9]?-m[1-9][0-9]?$'
  or coalesce(m->'sides'->>0,'')='' or coalesce(m->'sides'->>1,'')='' or m->'sides'->>0=m->'sides'->>1)
  or (select count(distinct (m->>'division',m->>'match')) from jsonb_array_elements(p_matches) m)<>selected then
  return jsonb_build_object('code','invalid');
 end if;
 with requested as (
  select m->>'division' as division,m->>'match' as match,m->'sides' as sides
  from jsonb_array_elements(p_matches) m
 ), schedules as (
  select r.*,r.division||':'||r.match as resource,d.entrants,
   jsonb_build_object('date',coalesce(d.schedule->r.match->>'date',''),'time',coalesce(d.schedule->r.match->>'time',''),
    'endTime','','facility',concat_ws(' · ',nullif(coalesce(nullif(root.event_details->>'venueName',''),root.location_label),''),nullif(d.schedule->r.match->>'court','')),
    'court',coalesce(d.schedule->r.match->>'court',''),'zone',coalesce(nullif(root.event_details->>'timeZone',''),'America/Chicago'),'status',d.status) as snapshot
  from requested r join public.tiq_tournaments d on d.id=r.division and d.event_id=root.id
  where d.created_by_user_id=p_owner and d.status='scheduled' and not(d.results ? r.match)
   and exists(select 1 from jsonb_array_elements(data->'plan'->'divisions') allowed where allowed->>'id'=d.id)
   and r.sides->>0=any(d.entrants) and r.sides->>1=any(d.entrants)
   and coalesce(d.schedule->r.match->>'date','')~'^\d{4}-\d{2}-\d{2}$'
   and coalesce(d.schedule->r.match->>'time','')~'^([01]\d|2[0-3]):[0-5]\d$'
   and btrim(coalesce(d.schedule->r.match->>'court',''))<>''
 ), digests as (
  select s.*,md5((snapshot||jsonb_build_object('source','tournament','resource',resource,'binding',sides::text))::text) as digest from schedules s
 ), sides as (
  select s.division,s.match,g.ordinality,g.name,
   case when count(e.submitted_by_user_id)=0 then 'unlinked'
    when coalesce(bool_or(a.schedule_digest=s.digest),false) then 'confirmed'
    when count(a.owner_id)>0 then 'changed' else 'pending' end as state
  from digests s cross join lateral jsonb_array_elements_text(s.sides) with ordinality g(name,ordinality)
  left join public.tiq_tournament_entries e on e.tournament_id=s.division and e.player_name=g.name
   and e.status='approved' and e.native_registration->>'version'='1'
   and exists(select 1 from public.profiles p where p.id=e.submitted_by_user_id)
   and not exists(select 1 from public.account_deletion_requests q where q.account_id=e.submitted_by_user_id and q.automatic_consent)
  left join private.native_schedule_acknowledgements a on a.owner_id=e.submitted_by_user_id and a.source='tournament' and a.resource=s.resource
  group by s.division,s.match,g.ordinality,g.name
 ), grouped as (
  select division,match,jsonb_agg(jsonb_build_object('name',name,'state',state) order by ordinality) as groups from sides group by division,match
 ) select coalesce(jsonb_agg(jsonb_build_object('division',division,'match',match,'groups',groups) order by division,match),'[]'::jsonb) into matches from grouped;
 if jsonb_array_length(matches)<>selected then return jsonb_build_object('code','stale'); end if;
 return jsonb_build_object('revision',p_expected,'matches',matches);
end;
$$;
revoke all on function public.native_tournament_confirmations(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.native_tournament_confirmations(uuid,uuid,text,jsonb) to service_role;
comment on function public.native_tournament_confirmations(uuid,uuid,text,jsonb) is 'Read-only, bounded organizer schedule confirmation states; no account identifiers or writes.';
commit;
