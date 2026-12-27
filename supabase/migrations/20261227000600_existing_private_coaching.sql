begin;
set local lock_timeout='5s';

-- Only the backend can read the current pairs. Calendar tickets, badge counts
-- and delivery jobs run as service_role and therefore cannot rely on user RLS.
-- Keep projections out of the audited public account-erasure catalog. Use
-- scoped reads for calendar feeds, without adding public tables or views.
create view private.native_active_coach_pairs with (security_invoker=true, security_barrier=true) as
 select l.id,l.coach_user_id,l.player_user_id,l.player_name,l.status from public.coach_player_links l
 where l.status in ('active','needs_assignment','review_notes')
   and l.player_user_id is not null
   and public.native_private_coaching_allowed(l.coach_user_id,l.player_user_id);
revoke all on private.native_active_coach_pairs from public,anon,authenticated;
grant select on private.native_active_coach_pairs to service_role;

create function public.native_active_coach_pairs(p_player uuid,p_link text)
returns table(id text,player_user_id uuid,player_name text)
language sql stable security invoker set search_path='' as $$
 select l.id,l.player_user_id,l.player_name from private.native_active_coach_pairs l
 where (p_link is null and l.player_user_id=p_player and l.status='active')
    or (p_player is null and l.id=p_link);
$$;
revoke all on function public.native_active_coach_pairs(uuid,text) from public,anon,authenticated;
grant execute on function public.native_active_coach_pairs(uuid,text) to service_role;

-- Recheck on the assignment query itself, even if the calendar request already
-- looked up this link. Never return private roster contacts to the feed.
create function public.native_coach_calendar_assignments(p_player uuid,p_links text[])
returns table(id text,student_link_id text,title text,focus text,due_date date,status text,assignment_json jsonb,updated_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select a.id,a.student_link_id,a.title,a.focus,a.due_date,a.status,a.assignment_json,a.updated_at
 from public.coach_assignments a
 join private.native_active_coach_pairs l on l.id=a.student_link_id and l.coach_user_id=a.coach_user_id
 where l.player_user_id=p_player and l.id=any(p_links) and a.status in ('assigned','completed');
$$;
revoke all on function public.native_coach_calendar_assignments(uuid,text[]) from public,anon,authenticated;
grant execute on function public.native_coach_calendar_assignments(uuid,text[]) to service_role;

-- Only test a relationship the caller belongs to. Keep a coach's unlinked
-- roster intact and let an eligible coach resume a paused relationship.
create function private.coach_link_visible(p_link text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
   select from public.coach_player_links l
   where l.id=p_link and auth.uid() in (l.coach_user_id,l.player_user_id)
     and (l.status<>'paused' or auth.uid()=l.coach_user_id)
     and public.native_private_coaching_allowed(l.coach_user_id,l.player_user_id)
 );
$$;
revoke all on function private.coach_link_visible(text) from public,anon,service_role;
grant execute on function private.coach_link_visible(text) to authenticated;
create policy private_coach_link_reads on public.coach_player_links as restrictive
 for select to authenticated using (player_user_id is null or private.coach_link_visible(id));

-- The existing policy still limits the row to its coach or player. This
-- additional link check also protects linked calendar entries and check-ins.
create policy private_coach_assignment_access on public.coach_assignments as restrictive
 for all to authenticated using (exists(
   select from public.coach_player_links l where l.id=coach_assignments.student_link_id
   and l.coach_user_id=coach_assignments.coach_user_id and l.status<>'paused'
 ));

-- The check-in API updates with privileged credentials after an initial read.
-- Recheck eligibility at write time as well as on authenticated reads.
create function private.guard_coach_assignment_access() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and (old.coach_user_id is distinct from new.coach_user_id
    or old.student_link_id is distinct from new.student_link_id) then
   raise insufficient_privilege using message='Coaching unavailable';
 end if;
 if not exists (
   select from public.coach_player_links l where l.id=new.student_link_id
     and l.coach_user_id=new.coach_user_id and l.status<>'paused'
     and (l.player_user_id is null or public.native_private_coaching_allowed(l.coach_user_id,l.player_user_id))
 ) then raise insufficient_privilege using message='Coaching unavailable'; end if;
 return new;
end;
$$;
revoke all on function private.guard_coach_assignment_access() from public,anon,authenticated,service_role;
create trigger private_coach_assignment_write before insert or update on public.coach_assignments
 for each row execute function private.guard_coach_assignment_access();

-- Check both the stored link and the actual conversation. Do not expose an
-- older thread to a different player if a roster entry has been reassigned.
create function private.coach_thread_open(p_room uuid,p_member uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
   select from public.internal_conversations c
   join private.native_active_coach_pairs l on l.id=c.related_entity_id
   where c.id=p_room and c.related_entity_type='coach_student' and c.conversation_type='direct'
     and c.status in ('open','waiting_on_user','waiting_on_admin')
     and p_member in (l.coach_user_id,l.player_user_id)
     and not exists(select from public.internal_conversation_participants p
       where p.conversation_id=c.id and p.profile_id not in (l.coach_user_id,l.player_user_id))
 );
$$;
revoke all on function private.coach_thread_open(uuid,uuid) from public,anon,authenticated,service_role;

-- Preserve existing policies for all unrelated chat types. This helper is
-- bound to auth.uid(), including when an older app reopens a saved thread.
create function private.coach_thread_visible(p_room uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select case when exists(select from public.internal_conversations c
     where c.id=p_room and c.related_entity_type='coach_student')
   then private.coach_thread_open(p_room,auth.uid()) else true end;
$$;
revoke all on function private.coach_thread_visible(uuid) from public,anon,service_role;
grant execute on function private.coach_thread_visible(uuid) to authenticated;

create policy private_coach_room_access on public.internal_conversations as restrictive
 for select to authenticated using (related_entity_type is distinct from 'coach_student' or private.coach_thread_visible(id));
create policy private_coach_member_access on public.internal_conversation_participants as restrictive
 for all to authenticated using (private.coach_thread_visible(conversation_id));
create policy private_coach_message_access on public.internal_messages as restrictive
 for all to authenticated using (private.coach_thread_visible(conversation_id));

create function private.guard_coach_thread_write() returns trigger
language plpgsql security definer set search_path='' as $$
declare member uuid;
begin
 if not exists(select from public.internal_conversations c where c.id=new.conversation_id
     and c.related_entity_type='coach_student') then return new; end if;
 if tg_table_name='internal_messages' then
   member:=new.sender_user_id;
 elsif tg_table_name='internal_conversation_participants' then
   member:=new.profile_id;
 else
   if not private.coach_thread_open(new.conversation_id,new.recipient_profile_id)
     or not private.coach_thread_open(new.conversation_id,new.actor_user_id) then return null; end if;
   return new;
 end if;
 if not private.coach_thread_open(new.conversation_id,member) then
   raise insufficient_privilege using message='Coaching unavailable';
 end if;
 return new;
end;
$$;
revoke all on function private.guard_coach_thread_write() from public,anon,authenticated,service_role;
create trigger private_coach_message_write before insert or update of conversation_id,sender_user_id,body
 on public.internal_messages for each row execute function private.guard_coach_thread_write();
create trigger private_coach_participant_write before insert or update of conversation_id,profile_id
 on public.internal_conversation_participants for each row execute function private.guard_coach_thread_write();
create trigger private_coach_notice_write before insert on public.internal_notifications
 for each row when (new.conversation_id is not null) execute function private.guard_coach_thread_write();

-- Existing activity checks still enforce delivery preferences, revision,
-- ownership and expiration at inbox read, push claim and device lookup.
create or replace function private.native_coach_activity_current(p_notice uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from private.native_coach_activity_notices r
    join public.internal_notifications n on n.id=r.notification_id and n.recipient_profile_id=r.recipient_profile_id
      and n.notification_type='message' and n.conversation_id is null and n.schedule_event_id is null
    join public.coach_assignments a on a.id=r.assignment_id and a.student_link_id=r.student_link_id
    join private.native_active_coach_pairs l on l.id=r.student_link_id and l.coach_user_id=a.coach_user_id
      and l.status in ('active','needs_assignment','review_notes') and l.coach_user_id<>l.player_user_id
    where r.notification_id=p_notice
      and ((r.kind='checkin' and n.recipient_profile_id=l.coach_user_id and n.actor_user_id=l.player_user_id
        and a.status='completed' and md5(jsonb_build_array(btrim(a.assignment_json #>> '{playerCheckIn,recap}'),btrim(a.assignment_json #>> '{playerCheckIn,evidence}'))::text)=r.revision
        and coalesce(nullif(btrim(a.assignment_json #>> '{coachReview,note}'),''),nullif(btrim(a.assignment_json #>> '{coachReview,nextFocus}'),'')) is null)
      or (r.kind in ('assignment','feedback') and n.recipient_profile_id=l.player_user_id and n.actor_user_id=l.coach_user_id
        and ((r.kind='assignment' and a.status='assigned') or (r.kind='feedback' and a.status='completed'
          and md5(jsonb_build_array(btrim(a.assignment_json #>> '{playerCheckIn,recap}'),btrim(a.assignment_json #>> '{playerCheckIn,evidence}'),btrim(a.assignment_json #>> '{coachReview,note}'),btrim(a.assignment_json #>> '{coachReview,nextFocus}'))::text)=r.revision))))
      and not exists(select 1 from public.account_deletion_requests where account_id in(n.recipient_profile_id,n.actor_user_id) and status<>'completed')
      and not exists(select 1 from public.team_chat_blocks where (owner_user_id=n.recipient_profile_id and blocked_user_id=n.actor_user_id) or (owner_user_id=n.actor_user_id and blocked_user_id=n.recipient_profile_id))
  );
$$;
revoke all on function private.native_coach_activity_current(uuid) from public,anon,authenticated,service_role;

-- Cover the raw inbox as well as the security-definer activity feed.
create function private.coach_notice_visible(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(
   select from public.internal_notifications n where n.id=p_id and n.recipient_profile_id=auth.uid()
    and case
      when n.conversation_id is not null then private.coach_thread_visible(n.conversation_id)
      when n.href like '/coach?student=%' then private.native_coach_activity_current(n.id)
      when n.href like '/level-up/my-quest?coachUpdate=%' then
        exists(select from private.native_active_coach_pairs l
          where l.coach_user_id=n.actor_user_id and l.player_user_id=n.recipient_profile_id)
      else true end
 );
$$;
revoke all on function private.coach_notice_visible(uuid) from public,anon,service_role;
grant execute on function private.coach_notice_visible(uuid) to authenticated;
create policy private_coach_notice_access on public.internal_notifications as restrictive
 for select to authenticated using (
  case when conversation_id is not null or href like '/coach?student=%' or href like '/level-up/my-quest?coachUpdate=%'
       then private.coach_notice_visible(id) else true end
 );

-- Keep the original bounded badge algorithm, sourcing only current private pairs.
-- A single server-only request supplies absolute background badge counts.
-- Reuse the installed team-room aggregate; never create rooms or move reads.
create or replace function public.native_chat_badge_counts(p_owners uuid[])
returns table(profile_id uuid, unread integer)
language plpgsql security invoker
set search_path = pg_catalog, public set lock_timeout = '3s'
as $$
declare
 target uuid; scope record; link record; conversation record;
 team_count integer; link_count integer; invalid boolean; total integer;
 room_result jsonb; fingerprint text; expected_id uuid; posts integer; foreign_posts boolean;
 deadline timestamptz := clock_timestamp() + interval '2 seconds';
begin
 if p_owners is null or cardinality(p_owners) not between 1 and 100
  or array_ndims(p_owners) <> 1 or array_position(p_owners,null) is not null
  or (select count(distinct id) from unnest(p_owners) id) <> cardinality(p_owners)
 then raise exception 'Invalid badge recipients' using errcode='22023'; end if;
 for target in select unnest(p_owners) loop
  if clock_timestamp() >= deadline then return; end if;
  -- A failed/incomplete owner is omitted, never reported as zero.
  begin
   if not exists(select 1 from public.profiles p where p.id=target) then continue; end if;
   total := 0;
   select count(*),coalesce(bool_or(team_name is null or btrim(team_name)='' or length(team_name)>160
    or league_name is null or btrim(league_name)='' or length(league_name)>160 or length(coalesce(flight,''))>120),false)
   into team_count,invalid from (
    select team_name,league_name,flight from public.team_profile_links
    where profile_user_id=target and status='accepted' and archived_at is null limit 51
   ) bounded;
   if team_count>50 or invalid then continue; end if;
   for scope in select distinct team_name,league_name,coalesce(flight,'') flight
    from public.team_profile_links where profile_user_id=target and status='accepted' and archived_at is null
   loop
    if clock_timestamp() >= deadline then return; end if;
    room_result := public.native_team_chat_rooms(target,scope.team_name,scope.league_name,scope.flight,'list');
    if room_result->>'ok' is distinct from 'true' then
     if room_result->>'status'='403' then continue; end if;
     raise exception 'Team badge unavailable';
    end if;
    if jsonb_typeof(room_result->'rooms') is distinct from 'array'
     or jsonb_array_length(room_result->'rooms')>12 then raise exception 'Team badge incomplete'; end if;
    total := least(100,total+(room_result->>'generalUnread')::integer
     + coalesce((select sum((r->>'unread')::integer) from jsonb_array_elements(room_result->'rooms') r),0)::integer);
   end loop;
   -- Match the foreground Coach count: current owner-linked connections,
   -- deterministic direct conversation, owned participant and latest 100 posts.
   select count(*),coalesce(bool_or(id is null or length(id)>120 or id !~ '^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$'
    or coach_user_id is null or status not in ('active','needs_assignment','review_notes')),false)
   into link_count,invalid from (
    select id,coach_user_id,status from private.native_active_coach_pairs
    where (coach_user_id=target or player_user_id=target) and player_user_id is not null and status<>'paused' limit 101
   ) bounded;
   if link_count>100 or invalid then continue; end if;
   for link in select id,coach_user_id,player_user_id from private.native_active_coach_pairs
    where (coach_user_id=target or player_user_id=target) and player_user_id is not null and status<>'paused'
   loop
    if clock_timestamp() >= deadline then return; end if;
    fingerprint := encode(sha256(convert_to('tenaceiq:coach-direct:v1:'||link.id,'UTF8')),'hex');
    expected_id := (substr(fingerprint,1,8)||'-'||substr(fingerprint,9,4)||'-5'||substr(fingerprint,14,3)||'-a'||substr(fingerprint,18,3)||'-'||substr(fingerprint,21,12))::uuid;
    select c.status,p.last_read_at into conversation
     from public.internal_conversations c
     join public.internal_conversation_participants p on p.conversation_id=c.id and p.profile_id=target
     where c.id=expected_id and c.conversation_type='direct' and c.related_entity_type='coach_student'
      and c.related_entity_id=link.id and c.status<>'closed';
    if not found then continue; end if;
    if conversation.status not in ('open','waiting_on_user','waiting_on_admin') then raise exception 'Coach badge unavailable'; end if;
    select count(*) filter(where created_at>coalesce(conversation.last_read_at,'-infinity'::timestamptz)),
     coalesce(bool_or(sender_user_id is distinct from case when link.coach_user_id=target then link.player_user_id else link.coach_user_id end),false)
    into posts,foreign_posts from (
     select sender_user_id,created_at from public.internal_messages
     where conversation_id=expected_id and sender_user_id<>target and deleted_at is null
     order by created_at desc,id desc limit 100
    ) bounded;
    if foreign_posts then raise exception 'Coach badge unavailable'; end if;
    total := least(100,total+posts);
   end loop;
   profile_id := target; unread := total; return next;
  exception when others then
   -- Optional badge lookup must not suppress a valid message alert.
   continue;
  end;
 end loop;
end;
$$;
revoke all on function public.native_chat_badge_counts(uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.native_chat_badge_counts(uuid[]) to service_role;

commit;
