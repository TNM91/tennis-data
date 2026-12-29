begin;
-- Return just the authenticated player's own event ID on a confirmed practice.
-- A drill, day and time are not unique. Never match calendar records by title.
create or replace function public.native_partner_day_state(p_owner uuid,p_room uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 with sessions as materialized (
  select i.*,private.partner_session_phase(i.play_date,i.play_time) as phase
  from private.partner_practices i where i.room=p_room and i.decision='accept' and p_owner in (i.host,i.guest)
   and i.play_date>=(now() at time zone 'America/Chicago')::date-7 and private.partner_session_valid(i)
 ), ranked as (
  select s.*,row_number() over(order by case phase when 'playing' then 0 when 'arriving' then 1
    when 'scheduled' then 2 else 3 end,case when phase='recap' then play_date end desc,play_date,play_time,invite) pos
  from sessions s
 )
 select public.native_partner_chat_state(p_owner,p_room)||jsonb_build_object('partnerSessions',coalesce((
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
   'myEvent',case when p_owner=s.host then s.event when p_owner=s.guest then s.guest_event end,
   'id',s.invite,'cardId',s.card,'clubId',s.club,'date',s.play_date,'time',s.play_time,'phase',s.phase,
   'revision',coalesce(me.revision,s.invite),'minutes',coalesce(me.minutes,0),
   'phone',exists(select from private.native_hit_push_devices d where d.profile_id=p_owner and d.enabled and d.partner_enabled and d.expires_at>now()),
   'muted',p.muted or not coalesce(pref.schedule_alerts_enabled,true),
   'arrival',me.arrival,'partnerArrival',them.arrival,'shared',me.recap is not null,'partnerShared',them.recap is not null,
   'focus',case when s.previous is not null then s.goal end,
   -- Only read the sender's own structured, published recap. No calendar notes.
   'nextFocus',case when mine.id is not null and not exists(
      select from private.partner_practices f where f.previous=s.invite and f.decision='accept')
     then nullif(split_part(mine.body,chr(10)||'Next time: ',2),'') end
  )) order by s.pos)
  from ranked s join public.internal_conversation_participants p on p.conversation_id=s.room and p.profile_id=p_owner
  left join public.internal_notification_preferences pref on pref.profile_id=p_owner
  left join private.partner_practice_players me on me.practice=s.invite and me.player=p_owner
  left join public.internal_messages mine on mine.id=me.recap and mine.sender_user_id=p_owner and mine.deleted_at is null
  left join private.partner_practice_players them on them.practice=s.invite and them.player<>p_owner
  where s.pos<=8),'[]'::jsonb));
$$;
revoke all on function public.native_partner_day_state(uuid,uuid) from public,anon,authenticated;
grant execute on function public.native_partner_day_state(uuid,uuid) to service_role;
commit;
