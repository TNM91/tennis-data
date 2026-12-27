begin;
set local lock_timeout='5s';

-- Only send score links to installations that handle them. Rebinding from a
-- legacy build, disabling notifications or changing accounts clears support.
alter table private.native_hit_push_devices add column scores_enabled boolean not null default false;
create function private.clear_score_device() returns trigger language plpgsql set search_path='' as $$
begin
  new.scores_enabled:=false;
  return new;
end $$;
revoke all on function private.clear_score_device() from public,anon,authenticated,service_role;
create trigger reset_score_device before update of profile_id,enabled,device_token on private.native_hit_push_devices
  for each row execute function private.clear_score_device();

create function public.bind_native_score_push(p_installation uuid,p_secret_hash text,p_profile uuid,p_token text,
  p_enabled boolean,p_coach_activity boolean,p_android boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare accepted boolean;
begin
  accepted:=public.bind_native_practice_push(p_installation,p_secret_hash,p_profile,p_token,p_enabled,p_coach_activity,p_android);
  if accepted and p_enabled then
    update private.native_hit_push_devices set scores_enabled=true
    where installation_id=p_installation and profile_id=p_profile and secret_hash=p_secret_hash and enabled;
  end if;
  return accepted;
end $$;

-- Approval lives only as long as the approved court. The existing fixture
-- and lineup triggers also retire its link if the match changes or closes.
alter table private.team_day_items drop constraint team_day_items_topic_check,
  add constraint team_day_items_topic_check check(topic in ('report','number','notice','games','approval')),
  add column score_push_claimed boolean not null default false;
create function private.retire_court_approval() returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from private.team_day_items where room_id=old.room_id and court=old.court and topic='approval';
  return null;
end $$;
revoke all on function private.retire_court_approval() from public,anon,authenticated,service_role;
create trigger retire_court_approval after update or delete on private.team_live_courts
  for each row execute function private.retire_court_approval();

-- Serialize against the same room lock as v3. Capture the author before v3
-- consumes the report. The caller cannot nominate the recipient or the score.
create function public.native_team_score_action(p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,
  p_captain boolean,p_revision uuid,p_version uuid,p_change jsonb,p_href text)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
  act text:=p_change->>'kind'; pos int:=(p_change->>'court')::int;
  result jsonb; reporter uuid; notice uuid; event_id uuid; report_idx integer;
begin
  if act is null or act not in ('report','returnScore','approve') then return '{"status":400}'; end if;
  if act='returnScore' and p_change ? 'reason' and
    (jsonb_typeof(p_change->'reason')<>'string' or p_change->>'reason' not in ('winner','games','sets','tiebreak'))
    then return '{"status":400}'; end if;
  perform from public.internal_conversations where id=p_room for update;
  if act='approve' then
    select i.author into reporter from private.team_day_items i where i.room_id=p_room
      and i.court=pos and i.topic='report' and i.stamp=(p_change->>'expected')::uuid;
  end if;
  result:=public.native_team_match_day_v3(p_owner,p_room,p_team,p_league,p_flight,p_captain,p_revision,p_version,p_change,p_href);
  if result->>'status' is distinct from '200' or not(result ? 'day') then return result; end if;
  if act='approve' then
    insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id)
    select m.id,p_owner,'schedule','Court score approved','Your captain accepted your score. Open Match Day to see your court.',
      replace(p_href,'&player='||p_owner::text,'&player='||m.id::text),p_room
    from private.native_team_reminder_members(p_owner,p_room,p_team,p_league,p_flight) m
    where m.id=reporter and private.native_communication_allowed(m.id)
    returning id into notice;
    if notice is not null then
      insert into private.team_day_items(room_id,court,topic,author,payload,team,league,flight,alerts)
        values(p_room,pos,'approval',reporter,'{}',p_team,p_league,p_flight,array[notice]) returning stamp into event_id;
    end if;
  else
    -- Only v3's authorized return can reach here. Keep this hint on the
    -- report itself so replacing it retires the reason with the old score.
    if act='returnScore' and p_change ? 'reason' then
      select (idx-1)::integer into strict report_idx
        from jsonb_array_elements(result#>'{day,board,reports}') with ordinality as r(item,idx)
        where (item->>'court')::int=pos and item->>'returned'='true';
      update private.team_day_items set payload=payload||jsonb_build_object('reason',p_change->>'reason')
        where room_id=p_room and topic='report' and court=pos and payload->>'returned'='true';
      result:=jsonb_set(result,array['day','board','reports',report_idx::text,'reason'],p_change->'reason');
    end if;
    select i.stamp into event_id from private.team_day_items i where i.room_id=p_room and i.court=pos
      and i.topic='report' and cardinality(i.alerts)>0;
  end if;
  return result||jsonb_build_object('scoreEvent',event_id);
end $$;

-- Claim once per court decision. Use the same recipient rules as Updates,
-- checking current roles, mutes, blocks, privacy and installation ownership.
create function public.claim_match_score_push(p_actor uuid,p_event uuid)
returns table(notification_id uuid,kind text,installation_id uuid,profile_id uuid,device_token text,updated_at timestamptz)
language sql security definer set search_path='' set lock_timeout='2s' as $$
  with claimed as (
    update private.team_day_items i set score_push_claimed=true
    where i.stamp=p_event and i.topic in ('report','approval') and not i.score_push_claimed
      and exists(select from public.internal_notifications n where n.id=any(i.alerts) and n.actor_user_id=p_actor
        and n.created_at>now()-interval '5 minutes')
    returning i.*
  )
  select n.id,case when i.topic='approval' then 'approve' when i.payload->>'returned'='true' then 'returnScore' else 'report' end,
    d.installation_id,d.profile_id,d.device_token,d.updated_at
  from claimed i
  join public.internal_notifications n on n.id=any(i.alerts) and n.conversation_id=i.room_id
  join public.internal_conversations r on r.id=i.room_id and r.status='open' and r.related_entity_type='team_room'
  cross join lateral (
    select dev.* from private.native_hit_push_devices dev
    where dev.profile_id=n.recipient_profile_id and dev.enabled and dev.scores_enabled and dev.expires_at>now()
    order by dev.updated_at desc,dev.installation_id limit 3
  ) d
  where n.actor_user_id=p_actor and n.notification_type='schedule' and n.read_at is null
    and n.href like '/team-room?%&live=1'
    and private.native_communication_allowed(n.recipient_profile_id) and private.native_communication_allowed(p_actor)
    and exists(select from private.native_team_reminder_members(p_actor,i.room_id,i.team,i.league,i.flight) where id=n.recipient_profile_id)
    and exists(select from private.season_captains(i.room_id,i.team,i.league,i.flight,p_actor) c
      where c.id=case when n.title='Court score to review' then n.recipient_profile_id else p_actor end)
  order by n.id,d.updated_at desc,d.installation_id limit 12
$$;

create function public.expire_match_score_device(p_event uuid,p_notice uuid,p_installation uuid,p_version timestamptz)
returns void language sql security definer set search_path='' as $$
  update private.native_hit_push_devices d set enabled=false,updated_at=clock_timestamp()
  from private.team_day_items i join public.internal_notifications n on n.id=any(i.alerts)
  where i.stamp=p_event and i.score_push_claimed and n.id=p_notice and n.recipient_profile_id=d.profile_id
    and d.installation_id=p_installation and d.updated_at=p_version and d.scores_enabled
$$;
revoke all on function public.expire_match_score_device(uuid,uuid,uuid,timestamptz),
  public.bind_native_score_push(uuid,text,uuid,text,boolean,boolean,boolean),
  public.native_team_score_action(uuid,uuid,text,text,text,boolean,uuid,uuid,jsonb,text),
  public.claim_match_score_push(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.expire_match_score_device(uuid,uuid,uuid,timestamptz),
  public.bind_native_score_push(uuid,text,uuid,text,boolean,boolean,boolean),
  public.native_team_score_action(uuid,uuid,text,text,text,boolean,uuid,uuid,jsonb,text),
  public.claim_match_score_push(uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;
