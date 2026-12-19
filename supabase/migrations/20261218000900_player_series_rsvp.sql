-- A batch delegates each choice to the existing single-date RSVP transaction.
create function public.native_player_series(p_owner uuid,p_team text,p_league text,p_flight text,p_event uuid,p_changes jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public set lock_timeout='3s' as $$
declare
 ids uuid[];
 item jsonb;
 outcome jsonb;
begin
 select array_agg(d.occurrence order by d.ordinal) into ids
 from private.practice_series_dates anchor
 join private.practice_series_dates d on d.root=anchor.root
 join public.internal_schedule_events e on e.id=d.occurrence
 where anchor.occurrence=p_event and e.event_type='captain_practice'
  and e.metadata->>'teamName'=p_team and e.metadata->>'leagueName'=p_league and e.metadata->>'flight'=p_flight
  and exists(select 1 from public.captain_practice_invitees i where i.event_id=d.occurrence and i.profile_id=p_owner);
 if ids is null or not p_event=any(ids) then return jsonb_build_object('status',403); end if;
 if p_changes is not null then
  if jsonb_typeof(p_changes)<>'array' or jsonb_array_length(p_changes) not between 1 and 6
   or (select count(distinct r->>'eventId') from jsonb_array_elements(p_changes) r)<>jsonb_array_length(p_changes)
   then return jsonb_build_object('status',400); end if;
  for item in select value from jsonb_array_elements(p_changes) order by value->>'eventId' loop
   perform 1 from public.internal_schedule_events e where e.id=any(ids) and e.id::text=item->>'eventId'
    and e.scheduled_date>=(now() at time zone 'America/Chicago')::date for update;
   if not found then raise exception 'Unavailable practice'; end if;
   outcome:=public.native_reply_practice(p_owner,p_team,p_league,p_flight,(item->>'eventId')::uuid,
    item->>'eventUpdatedAt',(item->>'personId')::uuid,item->>'updatedAt',item->>'response',item->>'note');
   if outcome->>'ok' is distinct from 'true' then raise exception 'Practice changed'; end if;
  end loop;
 end if;
 return jsonb_build_object('status',200,'ids',ids);
exception when raise_exception then return jsonb_build_object('status',409);
end $$;
revoke all on function public.native_player_series(uuid,text,text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_player_series(uuid,text,text,text,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
