-- Private captain records. RSVP and waitlist data remain untouched.
create table public.native_practice_attendance (
 invitee_id uuid primary key references public.captain_practice_invitees(id) on delete cascade,
 present boolean not null
);
alter table public.native_practice_attendance enable row level security;
revoke all on public.native_practice_attendance from public,anon,authenticated;
grant select,insert,update,delete on public.native_practice_attendance to service_role;

-- An erased captain can leave an anonymized event behind.
create function public.clear_orphan_practice_attendance() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
begin
 delete from public.native_practice_attendance a using public.captain_practice_invitees i
 where i.event_id=old.id and i.id=a.invitee_id;
 return new;
end $$;
revoke all on function public.clear_orphan_practice_attendance() from public,anon,authenticated;
create trigger clear_orphan_practice_attendance after update of created_by_user_id on public.internal_schedule_events
for each row when (old.event_type='captain_practice' and old.created_by_user_id is distinct from new.created_by_user_id)
execute function public.clear_orphan_practice_attendance();

-- The service checks current captain access before calling. Serialize edits per event.
create function public.native_practice_roll(p_owner uuid,p_team text,p_league text,p_flight text,
 p_event uuid,p_stamp timestamptz,p_changes jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public set lock_timeout='3s' as $$
declare
 day_of date;
 result jsonb;
begin
 select e.scheduled_date into day_of from internal_schedule_events e
 join native_private_teams t on p_league='Private team '||t.room_id::text and t.team_name=p_team and t.flight=p_flight
 where e.id=p_event and e.created_by_user_id=p_owner and e.event_type='captain_practice'
 and e.metadata->>'teamName'=p_team and e.metadata->>'leagueName'=p_league and e.metadata->>'flight'=p_flight
 and e.status in ('proposed','confirmed','completed') and e.updated_at=p_stamp
 and e.scheduled_date <= (now() at time zone 'Pacific/Kiritimati')::date for update of e;
 if not found then return null; end if;

 if p_changes is not null then
  if jsonb_typeof(p_changes)<>'array' or jsonb_array_length(p_changes) not between 1 and 250 then return null; end if;
  perform 1 from captain_practice_invitees where event_id=p_event for share;
  if (select count(distinct i.id) from jsonb_array_elements(p_changes) x
    join captain_practice_invitees i on i.id::text=x->>'id' and i.event_id=p_event
    join captain_practice_invites v on v.id=i.invite_id and v.event_id=p_event and v.created_by_user_id=p_owner
    left join native_practice_attendance a on a.invitee_id=i.id
    where jsonb_typeof(x->'present') in ('boolean','null') and jsonb_typeof(x->'expected') in ('boolean','null')
    and (a.present is not distinct from (x->>'expected')::boolean or a.present is not distinct from (x->>'present')::boolean)
  ) <> jsonb_array_length(p_changes) then return null; end if;
  delete from native_practice_attendance where invitee_id in
   (select (x->>'id')::uuid from jsonb_array_elements(p_changes) x where x->>'present' is null);
  insert into native_practice_attendance(invitee_id,present)
   select (x->>'id')::uuid,(x->>'present')::boolean from jsonb_array_elements(p_changes) x where x->>'present' is not null
   on conflict(invitee_id) do update set present=excluded.present;
 end if;

 with previous as (
  select id from internal_schedule_events where created_by_user_id=p_owner and event_type='captain_practice'
  and metadata->>'teamName'=p_team and metadata->>'leagueName'=p_league and metadata->>'flight'=p_flight
  and status in ('proposed','confirmed','completed') and scheduled_date<day_of
  order by scheduled_date desc,scheduled_time desc,id limit 8
 ), history as (
  select i.profile_id,i.event_id,bool_or(a.present) as attended from previous p
  join captain_practice_invitees i on i.event_id=p.id join native_practice_attendance a on a.invitee_id=i.id
  where i.profile_id is not null group by i.profile_id,i.event_id
 ), totals as (
  select profile_id,count(*) marked,count(*) filter(where attended) attended from history group by profile_id
 )
 select jsonb_agg(jsonb_build_object('id',i.id,'present',a.present,'marked',coalesce(t.marked,0),'attended',coalesce(t.attended,0))) into result
 from captain_practice_invitees i join captain_practice_invites v on v.id=i.invite_id and v.event_id=p_event and v.created_by_user_id=p_owner
 left join native_practice_attendance a on a.invitee_id=i.id left join totals t on t.profile_id=i.profile_id where i.event_id=p_event;
 return result;
end $$;
revoke all on function public.native_practice_roll(uuid,text,text,text,uuid,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.native_practice_roll(uuid,text,text,text,uuid,timestamptz,jsonb) to service_role;
