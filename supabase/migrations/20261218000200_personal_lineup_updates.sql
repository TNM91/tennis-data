begin;
set local lock_timeout='5s';

-- Compare the court label the player sees, independent of mixed court order.
create or replace function private.team_slot(plan jsonb,person uuid) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_array(numbered.slot,numbered.court->>'format',
   (select jsonb_agg(p order by p) from jsonb_array_elements_text(numbered.court->'players') p))
 from (
   select court,row_number() over(partition by court->>'format' order by idx) as slot
   from jsonb_array_elements(plan->'courts') with ordinality x(court,idx)
 ) numbered
 where numbered.court->'players' ? person::text limit 1
$$;
revoke all on function private.team_slot(jsonb,uuid) from public,anon,authenticated,service_role;

-- Resolve names only for the signed-in recipient. Stored push text stays generic.
create or replace function private.team_automatic_updates() returns table(
 id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,conversation_id uuid,
 schedule_event_id uuid,read_at timestamptz,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select n.id,n.recipient_profile_id,n.notification_type,n.title,
  case
   when n.title <> 'Your lineup changed' or a.tag not like 'change-%' then n.body
   when f.published_lineup is null then scope.team_name||' · No lineup is currently published.'
   when a.tag <> 'change-'||(f.published_lineup->>'version') then
    scope.team_name||' · The lineup changed again. Check your latest assignment.'
   when mine.slot is null then scope.team_name||' · You’re no longer assigned to a court.'
   else concat_ws(' · ',scope.team_name,
     initcap(mine.slot->>1)||' '||(mine.slot->>0),
     'Partner: '||(f.published_lineup->'names'->>partner.id),
     case when reply.choice='confirmed' then 'Confirmed'
          when reply.choice='needs_change' then 'Change requested'
          else 'Review your assignment' end)
  end,n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from private.team_alert_receipts a join public.internal_notifications n on n.id=a.notification and n.href=a.href
 join public.native_team_next_fixtures f on f.room_id=a.room and f.revision=a.revision
 join public.internal_conversations r on r.id=a.room and r.status='open' and r.related_entity_type='team_room'
 left join lateral (
   select private.team_slot(f.published_lineup,a.recipient) as slot
   where a.tag='change-'||(f.published_lineup->>'version')
 ) mine on true
 left join lateral (
   select p.id from jsonb_array_elements_text(mine.slot->2) p(id) where p.id<>a.recipient::text limit 1
 ) partner on true
 left join public.native_team_lineup_replies reply on reply.room_id=a.room and reply.profile_id=a.recipient
  and reply.fixture_revision=a.revision and reply.lineup_version::text=f.published_lineup->>'version'
 join lateral (select l.team_name from public.team_profile_links l where l.profile_user_id=a.recipient and l.status='accepted'
   and l.archived_at is null and l.source_type in ('manual_invite','tiq_entry')
   and r.related_entity_id=concat_ws('__',btrim(regexp_replace(lower(l.team_name),'[^a-z0-9]+',' ','g')),
    btrim(regexp_replace(lower(l.league_name),'[^a-z0-9]+',' ','g')),btrim(regexp_replace(lower(l.flight),'[^a-z0-9]+',' ','g')))
   and exists(select from private.native_team_reminder_members(n.actor_user_id,a.room,l.team_name,l.league_name,l.flight) m where m.id=a.recipient)
   order by l.team_name limit 1) scope on true
 where a.recipient=(select auth.uid()) and n.recipient_profile_id=a.recipient and n.notification_type='schedule'
 and n.conversation_id=a.room and f.fixture is not null
 and (f.fixture->>'date')::date >= (now() at time zone (f.fixture->>'timeZone'))::date
$$;
revoke all on function private.team_automatic_updates() from public,anon,authenticated,service_role;
grant execute on function private.team_automatic_updates() to authenticated;
commit;
