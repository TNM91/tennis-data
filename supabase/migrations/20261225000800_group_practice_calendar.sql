begin;
set local lock_timeout='5s';

create index native_group_practice_calendar_member
  on private.native_group_practice_rsvps(player_id,practice_id) where response='in';

-- Read the source RSVP on each calendar request. There is no second event to
-- keep in sync when the organizer moves a date or a member leaves the group.
create function public.native_group_practices_for_calendar(p_owner uuid,p_from date,p_to date)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',item.id,'room',item.room_id,'title',item.title,'startsAt',item.starts_at,'court',item.court
  ) order by item.starts_at,item.id),'[]'::jsonb)
  from (
    select e.id,e.room_id,c.subject as title,e.starts_at,e.court
    from private.native_group_practice_rsvps r
    join private.native_group_practices e on e.id=r.practice_id and e.room_id=r.room_id
    join public.internal_conversations c on c.id=e.room_id
    where r.player_id=p_owner and r.response='in' and e.cancelled_at is null and e.starts_at>now()
      and p_to-p_from between 0 and 61
      -- Allow for midnight at either end in the device's local time zone.
      and e.starts_at>=((p_from-1)::timestamp at time zone 'UTC')
      and e.starts_at<((p_to+2)::timestamp at time zone 'UTC')
      and c.related_entity_type='player_group' and private.native_player_chat_visible(c,p_owner)
      and private.native_player_chat_account(e.created_by)
      and private.native_player_chat_unblocked(p_owner,e.created_by)
    order by e.starts_at,e.id limit 501
  ) item;
$$;
revoke all on function public.native_group_practices_for_calendar(uuid,date,date) from public,anon,authenticated,service_role;
grant execute on function public.native_group_practices_for_calendar(uuid,date,date) to service_role;
notify pgrst,'reload schema';
commit;
