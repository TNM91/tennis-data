begin;
set local lock_timeout='5s';

-- One explicit opt-in per family and installation. The random routing key is
-- neither the family ID nor a bearer credential. No alert text is persisted.
create table private.guardian_devices(
 installation uuid references private.native_hit_push_devices(installation_id) on delete cascade,
 family uuid references private.native_school_families(id) on delete cascade,
 routing uuid not null unique default gen_random_uuid(),
 since timestamptz not null default now(),
 primary key(installation,family)
);
create index guardian_devices_family on private.guardian_devices(family);
create table private.guardian_dispatched(
 post uuid references private.native_school_updates(id) on delete cascade,
 subject uuid not null,
 kind text not null check(kind in ('publish','withdraw','feedback')),
 version integer not null,
 primary key(post,subject,kind,version)
);
alter table private.guardian_devices enable row level security;
alter table private.guardian_dispatched enable row level security;
revoke all on private.guardian_devices,private.guardian_dispatched from public,anon,authenticated,service_role;

create function private.clear_guardian_devices() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='native_hit_push_devices' then
   delete from private.guardian_devices where installation=old.installation_id;
 else
   delete from private.guardian_devices where family=old.id;
 end if;
 return new;
end;
$$;
revoke all on function private.clear_guardian_devices() from public,anon,authenticated,service_role;
create trigger guardian_registration_reset after update on private.native_hit_push_devices
 for each row when (not new.enabled or old.profile_id<>new.profile_id or old.secret_hash<>new.secret_hash
   or old.expires_at<=now()) execute function private.clear_guardian_devices();
create trigger guardian_link_reset after update on private.native_school_families
 for each row when (new.ended_at is not null or new.guardian_at is null or new.athlete_at is null
   or new.guardian<>old.guardian or new.athlete<>old.athlete or new.office<>old.office)
 execute function private.clear_guardian_devices();

create function public.native_guardian_device(p_owner uuid,p_installation uuid,p_secret_hash text,
 p_action text,p_target uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 link uuid;
 deny constant jsonb:='{"code":"unavailable"}';
begin
 if p_action is null or p_action not in ('read','enable','disable','open') then return deny; end if;
 perform 1 from private.native_hit_push_devices d where d.installation_id=p_installation
   and d.profile_id=p_owner and d.secret_hash=p_secret_hash and d.enabled and d.expires_at>now() for update;
 if not found then return deny; end if;
 if p_action='open' then
   select g.family into link from private.guardian_devices g where g.installation=p_installation and g.routing=p_target;
 else
   link:=p_target;
 end if;
 if not exists(select from private.native_school_families f
    cross join lateral private.native_active_families(f.office) active
    where f.id=link and active.id=f.id and active.guardian=p_owner) then return deny; end if;
 if p_action='enable' then
   insert into private.guardian_devices(installation,family) values(p_installation,link) on conflict do nothing;
 elsif p_action='disable' then
   delete from private.guardian_devices where installation=p_installation and family=link;
 end if;
 return jsonb_build_object('code','ok','scope',link,'enabled',exists(
    select from private.guardian_devices where installation=p_installation and family=link));
end;
$$;

-- Called after a committed staff change. Resolve the audience from the saved
-- event, never from client-supplied recipient IDs. Deduplicate even across retries.
create function public.claim_guardian_alert(p_actor uuid,p_input jsonb)
returns table(installation_id uuid,profile_id uuid,device_token text,updated_at timestamptz,routing uuid)
language plpgsql security definer set search_path='' as $$
declare
 op text:=p_input->>'intent';
 office_row private.native_school_offices;
 event private.native_school_updates;
 player uuid;
 stamp timestamptz;
 rev integer:=0;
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
   op:='feedback';
 else return;
 end if;

 -- No persistent delivery history for a program or player with no subscribers.
 if not exists(select from private.guardian_devices g
   join private.native_school_families f on f.id=g.family
   where f.office=event.office and (player is null or f.athlete=player)) then return; end if;
 insert into private.guardian_dispatched(post,subject,kind,version)
   values(event.id,coalesce(player,event.office),op,rev) on conflict do nothing;
 if not found then return; end if;
 -- Siblings on the same team receive one schedule notice on a shared guardian phone.
 return query
 select distinct on (d.installation_id) d.installation_id,d.profile_id,d.device_token,d.updated_at,g.routing
  from private.native_active_families(event.office) f
  join private.guardian_devices g on g.family=f.id and g.since<=stamp
  join private.native_hit_push_devices d on d.installation_id=g.installation and d.profile_id=f.guardian
  where d.enabled and d.expires_at>now() and d.profile_id<>p_actor
    and case when op='feedback' then f.athlete=player and exists(
      select from private.family_feedback(f.id) x where x.post=event.id and x.revision=rev)
    when op='withdraw' or event.starts is null then not exists(
      select from private.native_school_receipts a where a.post=event.id and a.guardian=f.guardian)
    else not exists(select from private.native_school_answers a where a.post=event.id and a.athlete=f.athlete) end
  order by d.installation_id,f.id;
end;
$$;
-- Ignore invalid-token responses that raced registration or an account change.
create function public.expire_guardian_device(p_routing uuid,p_installation uuid,p_version timestamptz)
returns void language sql security definer set search_path='' as $$
 update private.native_hit_push_devices d set enabled=false,updated_at=now()
  where d.installation_id=p_installation and d.updated_at=p_version and exists(
    select from private.guardian_devices g where g.routing=p_routing and g.installation=d.installation_id)
$$;
revoke all on function public.expire_guardian_device(uuid,uuid,timestamptz),public.native_guardian_device(uuid,uuid,text,text,uuid),
 public.claim_guardian_alert(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.expire_guardian_device(uuid,uuid,timestamptz),public.native_guardian_device(uuid,uuid,text,text,uuid),
 public.claim_guardian_alert(uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
