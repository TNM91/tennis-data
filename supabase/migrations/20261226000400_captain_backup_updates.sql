begin;
set local lock_timeout='5s';

-- Only the current change is actionable. Recheck both captains and the
-- recipient's preferences, even for notices that have already been read.
create function private.match_backup_updates()
returns table(id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,
 conversation_id uuid,schedule_event_id uuid,read_at timestamptz,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select n.id,n.recipient_profile_id,n.notification_type,n.title,
   coalesce(nullif(left(btrim(regexp_replace(a.message_display_name,'[[:cntrl:]]','','g')),50),''),'A captain')
   ||case when n.title='Shared backups cleared' then ' cleared backups' else ' updated backups' end
   ||case when cardinality(h.changed_labels)>0 then ' for '||array_to_string(h.changed_labels[1:3],', ')
     ||case when cardinality(h.changed_labels)>3 then ' + '||(cardinality(h.changed_labels)-3)::text||' more' else '' end
     else '' end
   ||' · '||h.team as body,n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from public.internal_notifications n
 join private.match_backup_plans h on h.room_id=n.conversation_id and n.id=any(h.notification_ids)
 join public.native_team_next_fixtures f on f.room_id=h.room_id and f.revision=h.revision
  and f.lineup->>'version'=h.lineup_version::text and f.fixture is not null
 join public.profiles a on a.id=n.actor_user_id
 join public.internal_conversations c on c.id=h.room_id and c.status='open' and c.related_entity_type='team_room'
 where n.recipient_profile_id=(select auth.uid()) and n.notification_type='schedule'
  and n.href like '/team-room?%&backupPlan='||h.revision::text||'&planStamp='||h.stamp::text
  and n.actor_user_id<>n.recipient_profile_id
  and 2=(select count(*) from private.season_captains(h.room_id,h.team,h.league,h.flight,n.actor_user_id) m
   where m.id=n.actor_user_id or (m.id=n.recipient_profile_id and m.alerts))
 union all
 -- A review request leaves Updates when the recipient reviews, the plan
 -- changes, or either participant loses access to this private exchange.
 select n.id,n.recipient_profile_id,n.notification_type,n.title,
   coalesce(nullif(left(btrim(regexp_replace(a.message_display_name,'[[:cntrl:]]','','g')),50),''),'A captain')
    ||' asked you to review the lineup and shared backups · '||h.team,
   n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from private.match_plan_reminders h
 join public.internal_notifications n on n.id=h.notification_id and n.conversation_id=h.room_id
  and n.recipient_profile_id=h.recipient and n.actor_user_id<>h.recipient and n.notification_type='schedule'
 join public.native_team_next_fixtures f on f.room_id=h.room_id and f.revision=h.revision
  and f.lineup->>'version'=h.lineup_version::text and f.fixture is not null
 join public.profiles a on a.id=n.actor_user_id
 join public.internal_conversations c on c.id=h.room_id and c.status='open' and c.related_entity_type='team_room'
 left join private.match_backup_plans b on b.room_id=h.room_id and b.revision=h.revision
 where h.recipient=(select auth.uid()) and b.stamp is not distinct from h.backup_stamp
  and not exists(select from private.match_plan_reviews r where r.room_id=h.room_id and r.reviewer=h.recipient
   and r.revision=h.revision and r.lineup_version=h.lineup_version and r.backup_stamp is not distinct from h.backup_stamp)
  and 2=(select count(*) from private.season_captains(h.room_id,h.team,h.league,h.flight,n.actor_user_id) m
   where m.id=n.actor_user_id or (m.id=h.recipient and m.alerts))
$$;
revoke all on function private.match_backup_updates() from public,anon,authenticated;
grant execute on function private.match_backup_updates() to authenticated;
do $view$
declare definition text:=rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass),';'||chr(10)||' ');
begin
 execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
   ||definition||' union all select * from private.match_backup_updates()';
 if public.account_erasure_catalog_ready() is distinct from true then raise exception 'Check account erasure catalog'; end if;
end $view$;
notify pgrst,'reload schema';
commit;
