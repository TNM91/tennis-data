begin;
set local lock_timeout='5s';

-- Keep only the current schedule alert linked to this future match.
create table private.season_change_receipts(
 room_id uuid not null, match_id uuid primary key, actor uuid references public.profiles(id) on delete cascade,
 team text not null, league text not null, flight text not null, href text not null, ids uuid[] not null,
 foreign key(room_id,match_id) references public.team_season_dates(room_id,id) on delete cascade
);
alter table private.season_change_receipts enable row level security;
revoke all on private.season_change_receipts from public,anon,authenticated,service_role;

-- One room lock and one transaction. A stale schedule or roster rolls back both halves.
create function public.captain_season_setup(p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,
 p_change jsonb,p_links jsonb) returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 people jsonb; dates jsonb; entry jsonb; new_match jsonb; updated uuid;
 live_date date; recipients uuid[]; notified int:=0;
begin
 if p_change->'confirmed' is distinct from 'true'::jsonb or
  jsonb_typeof(p_change->'players') is distinct from 'array' or
  jsonb_typeof(p_change->'fixtures') is distinct from 'array' or
  jsonb_typeof(p_change->'notify') is distinct from 'boolean' then return '400'; end if;
 if jsonb_array_length(p_change->'players')>150 or jsonb_array_length(p_change->'fixtures')>52 or
  jsonb_array_length(p_change->'players')+jsonb_array_length(p_change->'fixtures')=0 then return '400'; end if;
 -- This function checks captain status, team identity, membership and removal, and locks the conversation.
 people:=public.captain_roster_action(p_owner,p_room,p_team,p_league,p_flight,
   case when jsonb_array_length(p_change->'players')=0 then '{"kind":"list"}'::jsonb
   else jsonb_build_object('kind','add','confirmed',true,'players',p_change->'players') end);
 if jsonb_typeof(people) is distinct from 'object' then return coalesce(people,'403'); end if;
 select (f.fixture->>'date')::date into live_date from public.native_team_next_fixtures f where room_id=p_room for update;
 for entry in select value from jsonb_array_elements(p_change->'fixtures') loop
  new_match:=entry->'match';
  if new_match->>'side' not in ('home','away') or nullif(new_match->>'opponent','') is null
    or nullif(new_match->>'facility','') is null or nullif(new_match->>'time','') is null
    or (((new_match->>'date')::date+(new_match->>'time')::time) at time zone (new_match->>'timeZone')>now()) is not true
    or (new_match->>'date')::date<=live_date then raise check_violation; end if;
  updated:=(entry->>'id')::uuid;
  if updated is null then
   if entry->'expected' is distinct from 'null'::jsonb then raise check_violation; end if;
   insert into public.team_season_dates(room_id,match_date,fixture) values(p_room,(new_match->>'date')::date,new_match);
  else
   -- Never delete and recreate a fixture. Its id owns replies, reminders and activation.
   update public.team_season_dates d set match_date=(new_match->>'date')::date,fixture=entry->'match'
    where d.id=updated and d.room_id=p_room and d.fixture=entry->'expected' and d.fixture<>entry->'match'
     and lower(btrim(d.fixture->>'opponent'))=lower(btrim(entry->'match'->>'opponent'))
     and (d.match_date+coalesce(nullif(d.fixture->>'time','')::time,'23:59:59'::time))
        at time zone (d.fixture->>'timeZone')>now();
   if not found then raise check_violation; end if;
   delete from private.season_change_receipts where match_id=updated;
   if p_change->'notify'='true'::jsonb then
    if p_links->>updated::text is null then raise check_violation; end if;
    with sent as (
     insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id)
      select member.id,p_owner,'schedule','Season match changed',
       'Check the updated details for '||to_char((new_match->>'date')::date,'FMMonth FMDD')||'. Your reply is saved.',
       p_links->>updated::text,p_room
      from private.native_team_reminder_members(p_owner,p_room,p_team,p_league,p_flight) member
      join public.team_season_availability a on a.room_id=p_room and a.match_id=updated and a.profile_id=member.id
      returning id
    ) select array_agg(id) into recipients from sent;
    if recipients is not null then
     notified:=notified+cardinality(recipients);
     insert into private.season_change_receipts values(p_room,updated,p_owner,p_team,p_league,p_flight,p_links->>updated::text,recipients);
    end if;
   end if;
  end if;
 end loop;
 if (select count(*) from public.team_season_dates where room_id=p_room and match_date>=current_date-1)>52
  then raise check_violation; end if;
 dates:=public.team_season_action(p_owner,p_room,p_team,p_league,p_flight,true,'{"kind":"list"}');
 if jsonb_typeof(dates) is distinct from 'array' then raise check_violation; end if;
 return jsonb_build_object('roster',people,'rows',dates,'notified',notified);
exception
 when unique_violation or check_violation then return '409';
 when invalid_text_representation or invalid_datetime_format or not_null_violation then return '400';
end $$;
revoke all on function public.captain_season_setup(uuid,uuid,text,text,text,jsonb,jsonb) from public,authenticated,anon;
grant execute on function public.captain_season_setup(uuid,uuid,text,text,text,jsonb,jsonb) to service_role;

create function private.season_change_updates()
returns table(id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,
 conversation_id uuid,schedule_event_id uuid,read_at timestamptz,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select n.id,n.recipient_profile_id,n.notification_type,n.title,n.body,n.href,
  n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from private.season_change_receipts r join public.internal_notifications n on n.id=any(r.ids)
  and n.conversation_id=r.room_id and n.actor_user_id=r.actor and n.href=r.href
 join public.internal_conversations c on c.id=r.room_id and c.status='open' and c.related_entity_type='team_room'
 join public.team_season_dates d on d.room_id=r.room_id and d.id=r.match_id
 where n.recipient_profile_id=(select auth.uid()) and n.notification_type='schedule'
  and (d.match_date+(d.fixture->>'time')::time) at time zone (d.fixture->>'timeZone')>now()
  and exists(select from private.native_team_reminder_members(r.actor,r.room_id,r.team,r.league,r.flight) m where m.id=n.recipient_profile_id)
$$;
revoke all on function private.season_change_updates() from public,anon,authenticated;
grant execute on function private.season_change_updates() to authenticated;
do $$
declare definition text:=rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass),';'||chr(10)||' ');
begin
 execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
  ||definition||' union all select * from private.season_change_updates()';
end $$;
notify pgrst,'reload schema';
commit;
