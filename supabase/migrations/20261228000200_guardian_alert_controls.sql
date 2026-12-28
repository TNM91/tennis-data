begin;
set local lock_timeout='5s';
alter table private.guardian_devices add column choices jsonb not null default
 '{"schedule":true,"news":true,"coaching":true,"quiet":false,"start":1260,"end":420,"zone":"UTC"}';
-- Limit self tests across opt-out and re-enrollment on this installation.
alter table private.native_hit_push_devices add column guardian_test_at timestamptz;

create function private.guardian_quiet(settings jsonb) returns boolean
language sql stable set search_path='' as $$
 with local_time as (select now() at time zone (settings->>'zone') as local_now),
 bounds as (select extract(hour from local_now)*60+extract(minute from local_now) as minute_of_day,
   (settings->>'start')::int as a,(settings->>'end')::int as b from local_time)
 select case when a<b then minute_of_day>=a and minute_of_day<b
   else minute_of_day>=a or minute_of_day<b end from bounds
$$;
revoke all on function private.guardian_quiet(jsonb) from public,anon,authenticated,service_role;

create function public.guardian_alert_controls(p_owner uuid,p_installation uuid,p_secret_hash text,
 p_action text,p_target uuid,p_choices jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 state jsonb;
 settings jsonb;
 device jsonb;
 denied constant jsonb:='{"code":"unavailable"}';
begin
 -- Same live authorization and installation lock as opening a notification.
 state:=public.native_guardian_device(p_owner,p_installation,p_secret_hash,'read',p_target);
 if state->>'code' is distinct from 'ok' or state->>'enabled' is distinct from 'true' then return denied; end if;
 if p_action='save' then
   if p_choices is null or jsonb_typeof(p_choices)<>'object' or
      not (p_choices ?& array['schedule','news','coaching','quiet','start','end','zone']) or
      p_choices-array['schedule','news','coaching','quiet','start','end','zone']<>'{}'::jsonb or
      exists(select from jsonb_each(p_choices) e where e.key in ('schedule','news','coaching','quiet') and jsonb_typeof(e.value)<>'boolean') or
      exists(select from jsonb_each(p_choices) e where e.key in ('start','end') and
        (jsonb_typeof(e.value)<>'number' or e.value::text !~ '^[0-9]{1,4}$' or e.value::text::int>=1440)) or
      (p_choices->>'start'=p_choices->>'end' and p_choices->>'quiet'='true') or
      not exists(select from pg_catalog.pg_timezone_names where name=p_choices->>'zone') then return denied; end if;
   update private.guardian_devices set choices=p_choices where installation=p_installation and family=p_target;
 elsif p_action='test' then
   update private.native_hit_push_devices set guardian_test_at=now() where installation_id=p_installation
     and (guardian_test_at is null or guardian_test_at<=now()-interval '60 seconds');
   if not found then return '{"code":"limited"}'::jsonb; end if;
   select jsonb_build_object('installation_id',d.installation_id,'profile_id',d.profile_id,
    'device_token',d.device_token,'updated_at',d.updated_at,'routing',g.routing)
    into device from private.guardian_devices g join private.native_hit_push_devices d
      on d.installation_id=g.installation where g.installation=p_installation and g.family=p_target;
 elsif p_action is distinct from 'settings' then return denied;
 end if;
 select g.choices into settings from private.guardian_devices g where g.installation=p_installation and family=p_target;
 return state||jsonb_build_object('choices',settings,'device',device);
end;
$$;
revoke all on function public.guardian_alert_controls(uuid,uuid,text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.guardian_alert_controls(uuid,uuid,text,text,uuid,jsonb) to service_role;

-- Re-evaluate the event and permissions on retry. Never fan out to new phones.
create or replace function public.claim_guardian_alert(p_actor uuid,p_input jsonb)
returns table(installation_id uuid,profile_id uuid,device_token text,updated_at timestamptz,routing uuid)
language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'intent';
 office_row private.native_school_offices;
 event private.native_school_updates;
 player uuid;
 stamp timestamptz;
 rev integer:=0;
 retry_routes jsonb:=p_input->'retryRoutes';
 category text;
begin
 select * into office_row from private.native_school_offices o where o.id=(p_input->>'scope')::uuid
   and o.official=p_actor and not o.suspended and o.valid_until>now();
 if not found then return; end if;
 select * into event from private.native_school_updates e where e.office=office_row.id and
   case when op='publish' then e.request=(p_input->>'request')::uuid else e.id=(p_input->>'post')::uuid end;
 if not found then return; end if;
 if op in ('publish','withdraw') then
   if (op='publish')<>(event.cancelled is null)
     or (event.starts is null and (op='withdraw' or not office_row.can_announce))
     or (event.starts is not null and (event.starts<=now() or not office_row.can_schedule)) then return; end if;
   category:=case when event.starts is null then 'news' else 'schedule' end;
   stamp:=coalesce(event.cancelled,event.posted);
   if stamp<now()-interval '5 minutes' then return; end if;
 elsif op in ('record','drillReply') and office_row.can_coach and event.cancelled is null then
   select m.athlete,r.feedback_revision into player,rev
    from private.native_practice_members(event.office) m
    join private.native_school_reps r on r.post=event.id and r.athlete=m.athlete
    where m.handle=(p_input->>'handle')::uuid and r.revision=(p_input->>'revision')::integer+1
     and (op='record' or (r.drill_response is not null and private.school_drill_allowed(event.office,event.id,m.athlete)));
   if not found then return; end if;
   stamp:=now();
   category:='coaching';
   op:='feedback';
 else return;
 end if;

 -- No persistent delivery history for a program or player with no subscribers.
 if not exists(select from private.guardian_devices g
   join private.native_school_families f on f.id=g.family
   where f.office=event.office and (player is null or f.athlete=player)) then return; end if;
 if retry_routes is not null then
   if jsonb_typeof(retry_routes)<>'array' or jsonb_array_length(retry_routes) not between 1 and 12 then return; end if;
   if not exists(select from private.guardian_dispatched gd where gd.post=event.id
     and gd.subject=coalesce(player,event.office) and gd.kind=op and gd.version=rev) then return; end if;
 else
 insert into private.guardian_dispatched(post,subject,kind,version)
   values(event.id,coalesce(player,event.office),op,rev) on conflict do nothing;
 if not found then return; end if;
 end if;
 -- Siblings on the same team receive one schedule notice on a shared guardian phone.
 return query
 select distinct on (d.installation_id) d.installation_id,d.profile_id,d.device_token,d.updated_at,g.routing
  from private.native_active_families(event.office) f
  join private.guardian_devices g on g.family=f.id and g.since<=stamp
  join private.native_hit_push_devices d on d.installation_id=g.installation and d.profile_id=f.guardian
  where d.enabled and d.expires_at>now() and d.profile_id<>p_actor
    and (retry_routes is null or retry_routes ? g.routing::text)
   and g.choices->category='true'::jsonb
   and (g.choices->'quiet'='false'::jsonb or not private.guardian_quiet(g.choices))
   and case when op='feedback' then f.athlete=player and exists(
      select from private.family_feedback(f.id) x where x.post=event.id and x.revision=rev)
    when op='withdraw' or event.starts is null then not exists(
      select from private.native_school_receipts a where a.post=event.id and a.guardian=f.guardian)
    else not exists(select from private.native_school_answers a where a.post=event.id and a.athlete=f.athlete) end
  order by d.installation_id,f.id;
end;
$$;

revoke all on function public.claim_guardian_alert(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.claim_guardian_alert(uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
