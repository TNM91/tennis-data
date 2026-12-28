begin;

-- Match the two bounded lists on the dashboard. Only return counts to the
-- guardian. An RSVP is per athlete, a schedule acknowledgement per guardian.
create function private.family_schedule_count(p_link uuid,p_owner uuid)
returns integer language sql stable set search_path='' as $$
 select count(*)::integer
 from private.native_school_families f
 cross join lateral (
   (select id,starts,cancelled from private.native_school_updates
    where office=f.office and starts>now() order by starts,id limit 40)
   union all
   (select id,starts,cancelled from private.native_school_updates
    where office=f.office and starts is null and posted>now()-interval '14 days'
     and cancelled is null order by posted desc,id limit 20)
 ) e
 where f.id=p_link and f.guardian=p_owner and f.guardian_at is not null and f.ended_at is null
   and exists(select from private.native_active_families(f.office) active where active.id=f.id)
   and case when e.starts is null or e.cancelled is not null then
      not exists(select from private.native_school_receipts r where r.post=e.id and r.guardian=p_owner)
    else not exists(select from private.native_school_answers a where a.post=e.id and a.athlete=f.athlete)
   end
$$;
revoke all on function private.family_schedule_count(uuid,uuid) from public,anon,authenticated,service_role;

-- Retain the 480 contract. A staff link points only to its own appointment,
-- never to another coach's or a family member's account.
create or replace function public.native_family_access(p_owner uuid,p_action text,p_input jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; denied constant jsonb:='{"code":"unavailable"}';
begin
 if p_action='request' and exists(select from private.native_school_offices where id=(p_input->>'office')::uuid
    and lesson_link is not null) then return denied; end if;
 result:=private.native_family_access(p_owner,p_action,p_input);
 if result->>'code' is distinct from 'ok' then return result; end if;
 return result||jsonb_build_object('offices',coalesce((
   select jsonb_agg(x||jsonb_build_object('lesson',o.lesson_link is not null) order by ord)
   from jsonb_array_elements(result->'offices') with ordinality t(x,ord)
   join private.native_school_offices o on o.id=(x->>'id')::uuid
   where o.lesson_link is null or exists(select from private.native_active_families(o.id) f where f.id=o.lesson_link)
 ),'[]'::jsonb),'links',coalesce((
   select jsonb_agg(x||
     case when x->>'role'='office' and o.official=p_owner then jsonb_build_object('officeId',o.id)
      when x->>'role'='guardian' and x->>'status'='linked' and f.guardian=p_owner then
        jsonb_build_object('calendarCount',private.family_schedule_count(f.id,p_owner))
      else '{}'::jsonb end||
     jsonb_build_object('lesson',o.lesson_link is not null,
     'feedback',case when x->>'role'='guardian' and x->>'status'='linked'
       then (select count(*) from private.family_feedback(f.id)) else 0 end) order by ord)
   from jsonb_array_elements(result->'links') with ordinality t(x,ord)
   join private.native_school_families f on f.id=(x->>'id')::uuid
   join private.native_school_offices o on o.id=f.office
 ),'[]'::jsonb));
end;
$$;
revoke all on function public.native_family_access(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.native_family_access(uuid,text,jsonb) to service_role;

-- The existing team acknowledgement endpoint only accepts announcements.
-- A cancellation can be acknowledged only from the guardian's visible schedule.
create function public.native_guardian_cancellation(p_owner uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 scope_id uuid:=(p_input->>'scope')::uuid;
 post_id uuid:=(p_input->>'post')::uuid;
 request jsonb:=jsonb_build_object('scope',scope_id,'intent','center');
 snapshot jsonb;
 denied constant jsonb:='{"code":"unavailable"}';
begin
 if p_input->>'intent' is distinct from 'cancelSeen' or p_owner is null or post_id is null then return denied; end if;
 perform 1 from private.native_school_families f
 where f.id=scope_id and f.guardian=p_owner and f.ended_at is null and f.guardian_at is not null for share;
 if not found then return denied; end if;
 snapshot:=public.native_family_center(p_owner,request);
 if snapshot->>'code' is distinct from 'ok' or snapshot->>'role' is distinct from 'guardian'
   or not exists(select from jsonb_array_elements(snapshot->'posts') p
     where p->>'id'=post_id::text and p->>'cancelled'='true' and p->>'starts' is not null)
 then return denied; end if;
 insert into private.native_school_receipts(post,guardian) values(post_id,p_owner) on conflict do nothing;
 return public.native_family_center(p_owner,request);
end;
$$;
revoke all on function public.native_guardian_cancellation(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_guardian_cancellation(uuid,jsonb) to service_role;
commit;
