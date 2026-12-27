begin;
set local lock_timeout='5s';

-- Only deliberately shared picks live here. No names, device drafts or contact data.
create table private.match_backup_plans (
 room_id uuid primary key references public.native_team_next_fixtures(room_id) on delete cascade,
 revision uuid not null,
 stamp uuid not null,
 team text not null, league text not null, flight text not null,
 lineup_version uuid not null,
 changed_labels text[] not null,
 notification_ids uuid[] not null default '{}'
);
create table private.match_backup_pairs (
 room_id uuid not null references private.match_backup_plans(room_id) on delete cascade,
 starter uuid not null,
 reserve uuid not null,
 primary key(room_id,starter),
 unique(room_id,reserve),
 check(starter<>reserve),
 foreign key(room_id,starter) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade,
 foreign key(room_id,reserve) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
alter table private.match_backup_plans enable row level security;
alter table private.match_backup_pairs enable row level security;
revoke all on private.match_backup_plans,private.match_backup_pairs from public,anon,authenticated,service_role;

-- One acknowledgment per active captain for this match. The two version
-- keys bind it to exactly the saved lineup and the shared backup choices.
create table private.match_plan_reviews (
 room_id uuid not null references public.native_team_next_fixtures(room_id) on delete cascade,
 reviewer uuid not null,
 revision uuid not null,
 lineup_version uuid not null,
 backup_stamp uuid,
 reviewed_at timestamptz not null default clock_timestamp(),
 primary key(room_id,reviewer),
 foreign key(room_id,reviewer) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
alter table private.match_plan_reviews enable row level security;
revoke all on private.match_plan_reviews from public,anon,authenticated,service_role;

-- All captains share one reminder slot per recipient. A missed response or
-- a second sender must not deliver another reminder for the same plan.
create table private.match_plan_reminders (
 room_id uuid not null references public.native_team_next_fixtures(room_id) on delete cascade,
 recipient uuid not null,
 revision uuid not null,
 lineup_version uuid not null,
 backup_stamp uuid,
 team text not null, league text not null, flight text not null,
 notification_id uuid not null unique references public.internal_notifications(id) on delete cascade,
 primary key(room_id,recipient),
 foreign key(room_id,recipient) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
alter table private.match_plan_reminders enable row level security;
revoke all on private.match_plan_reminders from public,anon,authenticated,service_role;

create function private.retire_match_backups() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='native_team_next_fixtures' then
  delete from private.match_plan_reminders where room_id=new.room_id;
  delete from private.match_plan_reviews where room_id=new.room_id;
  delete from private.match_backup_plans where room_id=new.room_id;
 else
  delete from private.match_plan_reminders where room_id=new.conversation_id and recipient=new.profile_id;
  delete from private.match_plan_reviews where room_id=new.conversation_id and reviewer=new.profile_id;
  delete from private.match_backup_pairs where room_id=new.conversation_id and new.profile_id in (starter,reserve);
 end if;
 return new;
end
$$;
revoke all on function private.retire_match_backups() from public,anon,authenticated,service_role;
create trigger retire_backups_on_reschedule after update of revision,fixture on public.native_team_next_fixtures
 for each row when (old.revision is distinct from new.revision or new.fixture is null)
 execute function private.retire_match_backups();
create trigger retire_backups_on_removal after insert or update on public.team_room_member_removals
 for each row execute function private.retire_match_backups();

-- Also cover a departure that cascades directly to the private pairs, without
-- a removal record. Invalidate each affected plan once per deletion statement.
create function private.invalidate_removed_backups() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update private.match_backup_plans set stamp=gen_random_uuid(),notification_ids='{}'
  where room_id in (select room_id from removed_pairs);
 return null;
end
$$;
revoke all on function private.invalidate_removed_backups() from public,anon,authenticated,service_role;
create trigger invalidate_removed_backups after delete on private.match_backup_pairs
 referencing old table as removed_pairs for each statement execute function private.invalidate_removed_backups();

create function public.native_match_lineup_backups(
 p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,p_revision uuid,p_change jsonb
) returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 op text:=p_change->>'kind';
 permission jsonb;
 current_stamp uuid;
 draft jsonb;
 pairs jsonb;
 starters uuid[];
 reserves uuid[];
 active_players uuid[];
 assigned uuid[];
 previous jsonb;
 proposed jsonb;
 labels text[];
 sent uuid[];
 link text:=p_change->>'href';
 review jsonb;
 current_lineup uuid;
 target uuid;
 reminder_id uuid;
begin
 if op is null or op not in ('read','save','status','review','remind') then return '{"status":400}'; end if;
 -- Same lock order as lineup publication. Always validate current membership,
 -- including revocations, and reject delegates who only have draft access.
 if op in ('save','review','remind') then perform 1 from public.internal_conversations where id=p_room for update; end if;
 permission:=public.native_match_lineup_access(p_owner,p_room,p_team,p_league,p_flight,p_revision,'{"kind":"read"}');
 if permission->>'status'='409' then return '{"status":409}'; end if;
 if coalesce(permission#>>'{access,mode}','') not in ('lead','captain') then return '{"status":403}'; end if;
 if op in ('status','review','remind') then
  if not private.native_communication_allowed(p_owner) or not exists(
    select from private.season_captains(p_room,p_team,p_league,p_flight,p_owner) c where c.id=p_owner
  ) then return '{"status":403}'; end if;
  select (lineup->>'version')::uuid into current_lineup from public.native_team_next_fixtures
   where room_id=p_room and revision=p_revision for share;
  if current_lineup is null or current_lineup::text is distinct from p_change->>'lineup' then return '{"status":409}'; end if;
 end if;
 if op='save' then
  if link is null or link not like '/team-room?team=%&league=%&flight=%&backupPlan='||p_revision::text
    then return '{"status":400}'; end if;
  select lineup into draft from public.native_team_next_fixtures where room_id=p_room and revision=p_revision for update;
  select stamp into current_stamp from private.match_backup_plans where room_id=p_room and revision=p_revision for update;
  if draft->>'version' is null or draft->>'version' is distinct from p_change->>'lineup'
    or current_stamp::text is distinct from p_change->>'stamp' then return '{"status":409}'; end if;
  pairs:=p_change->'pairs';
  if jsonb_typeof(pairs) is distinct from 'array' or jsonb_array_length(pairs)>60
    or (current_stamp is null and jsonb_array_length(pairs)=0)
    or exists(select from jsonb_array_elements(pairs) p where jsonb_typeof(p)<>'array' or jsonb_array_length(p)<>2)
    then return '{"status":400}'; end if;
  if jsonb_array_length(pairs)>0 then
   select array_agg((p->>0)::uuid),array_agg((p->>1)::uuid) into starters,reserves from jsonb_array_elements(pairs) p;
   if cardinality(starters||reserves)<>(select count(distinct id) from unnest(starters||reserves) x(id))
     then return '{"status":400}'; end if;
   select array_agg(id::uuid) into assigned from jsonb_array_elements(draft->'courts') c,
     lateral jsonb_array_elements_text(c->'players') x(id);
   if assigned is null or not starters <@ assigned or reserves && assigned then return '{"status":409}'; end if;
   select array_agg(id) into active_players from (
    select l.profile_user_id id from public.team_profile_links l
    join public.internal_conversation_participants m on m.conversation_id=p_room and m.profile_id=l.profile_user_id
    where l.profile_user_id=any(starters||reserves) and l.team_name=p_team and l.league_name=p_league and l.flight=p_flight
     and l.source_type in ('manual_invite','tiq_entry') and l.status='accepted' and l.archived_at is null
     and not exists(select from public.team_room_member_removals r where r.conversation_id=p_room and r.profile_id=l.profile_user_id)
    for share of m,l
   ) roster;
   if active_players is null or not (starters||reserves) <@ active_players
     or cardinality(reserves)<>(select count(*) from public.native_team_fixture_replies
       where room_id=p_room and fixture_revision=p_revision and profile_id=any(reserves) and choice='in')
     then return '{"status":409}'; end if;
  end if;
  -- Pair order is immaterial. Keep the stamp and unread state on a no-op.
  select coalesce(jsonb_object_agg(starter::text,reserve),'{}') into previous
    from private.match_backup_pairs where room_id=p_room;
  select coalesce(jsonb_object_agg(p->>0,p->>1),'{}') into proposed from jsonb_array_elements(pairs) p;
  if previous is distinct from proposed then
   -- Number singles and doubles independently, just as the lineup editor does.
   with courts as (
    select c,ord,initcap(c->>'format')||' '||row_number() over(partition by c->>'format' order by ord) label
    from jsonb_array_elements(draft->'courts') with ordinality as t(c,ord)
   )
   select coalesce(array_agg(label order by ord),'{}') into labels from courts
   where exists(select from jsonb_array_elements_text(c->'players') p(id)
                where previous->p.id is distinct from proposed->p.id);
   -- Clear first so the replacement stamp below also identifies any new alerts.
   delete from private.match_backup_pairs where room_id=p_room;
   insert into private.match_backup_plans(room_id,revision,stamp,team,league,flight,lineup_version,changed_labels)
    values(p_room,p_revision,gen_random_uuid(),p_team,p_league,p_flight,(draft->>'version')::uuid,labels)
    on conflict(room_id) do update set revision=excluded.revision,stamp=excluded.stamp,
      team=p_team,league=p_league,flight=p_flight,lineup_version=excluded.lineup_version,
      changed_labels=excluded.changed_labels,notification_ids='{}'
    returning stamp into current_stamp;
   insert into private.match_backup_pairs select p_room,(p->>0)::uuid,(p->>1)::uuid from jsonb_array_elements(pairs) p;
   -- Detailed text is composed by the protected Updates view, never stored in the general inbox.
   with alerts as (
    insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id)
     select m.id,p_owner,'schedule',case when proposed='{}' then 'Shared backups cleared'
       when previous='{}' then 'Backups shared' else 'Shared backups updated' end,
       'Review the backup plan for your match.',link||'&planStamp='||current_stamp::text,p_room
     from private.season_captains(p_room,p_team,p_league,p_flight,p_owner) m
     where m.id<>p_owner and m.alerts and private.native_communication_allowed(p_owner)
     returning id
   ) select coalesce(array_agg(id),'{}') into sent from alerts;
   update private.match_backup_plans set notification_ids=sent where room_id=p_room;
  end if;
 end if;
 select h.stamp,coalesce(jsonb_agg(jsonb_build_array(b.starter,b.reserve) order by b.starter)
   filter (where b.starter is not null),'[]'::jsonb) into current_stamp,pairs
 from private.match_backup_plans h left join private.match_backup_pairs b on b.room_id=h.room_id
 where h.room_id=p_room and h.revision=p_revision group by h.stamp;
 if op in ('review','remind') then
  if not (p_change ? 'stamp') or current_stamp::text is distinct from p_change->>'stamp' then return '{"status":409}'; end if;
 end if;
 if op='remind' then
  target:=(p_change->>'recipient')::uuid;
  if target is null or target=p_owner or link is null or link not like '/team-room?team=%&league=%&flight=%&captainReview='
    ||p_revision::text||'&lineupVersion='||current_lineup::text||'&reviewStamp='||coalesce(current_stamp::text,'none')
    then return '{"status":400}'; end if;
  if not exists(select from private.season_captains(p_room,p_team,p_league,p_flight,p_owner) c
     where c.id=target and c.alerts) then return '{"status":409}'; end if;
  -- Review writes and both versions of the plan use the same room lock.
  if not exists(select from private.match_plan_reviews r where r.room_id=p_room and r.reviewer=target
      and r.revision=p_revision and r.lineup_version=current_lineup and r.backup_stamp is not distinct from current_stamp)
    and not exists(select from private.match_plan_reminders n where n.room_id=p_room and n.recipient=target
      and n.revision=p_revision and n.lineup_version=current_lineup and n.backup_stamp is not distinct from current_stamp) then
   insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id)
    values(target,p_owner,'schedule','Captain review requested','Check the saved lineup and shared backups.',link,p_room)
    returning id into reminder_id;
   insert into private.match_plan_reminders(room_id,recipient,revision,lineup_version,backup_stamp,team,league,flight,notification_id)
    values(p_room,target,p_revision,current_lineup,current_stamp,p_team,p_league,p_flight,reminder_id)
    on conflict(room_id,recipient) do update set revision=excluded.revision,lineup_version=excluded.lineup_version,
     backup_stamp=excluded.backup_stamp,team=excluded.team,league=excluded.league,flight=excluded.flight,
     notification_id=excluded.notification_id;
  end if;
 end if;
 if op='review' then
  insert into private.match_plan_reviews as r(room_id,reviewer,revision,lineup_version,backup_stamp)
    values(p_room,p_owner,p_revision,current_lineup,current_stamp)
   on conflict(room_id,reviewer) do update set revision=excluded.revision,lineup_version=excluded.lineup_version,
    backup_stamp=excluded.backup_stamp,reviewed_at=excluded.reviewed_at
   where (r.revision,r.lineup_version,r.backup_stamp) is distinct from
    (excluded.revision,excluded.lineup_version,excluded.backup_stamp);
 end if;
 if op in ('status','review','remind') then
  select jsonb_build_object('lineup',current_lineup,'captains',jsonb_agg(jsonb_build_object(
    'id',c.id,'reviewedAt',case when r.lineup_version=current_lineup and r.backup_stamp is not distinct from current_stamp
     then r.reviewed_at end,
    'changed',r.reviewer is not null and (r.lineup_version<>current_lineup or r.backup_stamp is distinct from current_stamp)
   )||case when c.id<>p_owner and c.alerts and
     (r.reviewer is null or r.lineup_version<>current_lineup or r.backup_stamp is distinct from current_stamp)
    then jsonb_build_object('reminder',case when n.recipient is null then 'ready' else 'sent' end)
    else '{}'::jsonb end order by c.id)) into review
   from private.season_captains(p_room,p_team,p_league,p_flight,p_owner) c
   left join private.match_plan_reviews r on r.room_id=p_room and r.revision=p_revision and r.reviewer=c.id
   left join private.match_plan_reminders n on n.room_id=p_room and n.revision=p_revision and n.recipient=c.id
    and n.lineup_version=current_lineup and n.backup_stamp is not distinct from current_stamp;
 end if;
 return jsonb_build_object('status',200,'plan',jsonb_build_object('stamp',current_stamp,'pairs',coalesce(pairs,'[]'::jsonb))
   ||case when review is null then '{}'::jsonb else jsonb_build_object('review',review) end);
end
$$;
revoke all on function public.native_match_lineup_backups(uuid,uuid,text,text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.native_match_lineup_backups(uuid,uuid,text,text,text,uuid,jsonb) to service_role;
do $catalog$
begin
 if public.account_erasure_catalog_ready() is distinct from true then
  raise exception 'Check account erasure catalog before sharing match backups';
 end if;
end $catalog$;
notify pgrst,'reload schema';
commit;
