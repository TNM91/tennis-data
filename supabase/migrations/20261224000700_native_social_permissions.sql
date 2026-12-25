begin;
-- Reuse the player-chat access boundary for existing contacts, old links,
-- group membership changes, invitations, hitting plans and event replies.
create or replace function private.native_player_chat_account(p_id uuid)
returns boolean language sql stable set search_path='' as $$
  select private.native_communication_allowed(p_id) and exists(select 1 from public.profiles where id=p_id);
$$;

create or replace function private.native_player_chat_visible(c public.internal_conversations,p_owner uuid)
returns boolean language sql stable set search_path='' as $$
  select private.native_player_chat_account(p_owner) and c.status='open'
    and c.related_entity_type in ('player_chat','player_group') and
    exists(select 1 from public.internal_conversation_participants p where p.conversation_id=c.id and p.profile_id=p_owner)
    and (c.related_entity_type='player_group' or exists(
      select 1 from public.internal_conversation_participants p where p.conversation_id=c.id and p.profile_id<>p_owner
        and private.native_player_chat_account(p.profile_id) and private.native_player_chat_unblocked(p_owner,p.profile_id)));
$$;

-- Prevent account-to-account contact through previous group memberships.
create or replace function private.native_player_chat_unblocked(a uuid,b uuid)
returns boolean language sql stable set search_path='' as $$
  select private.native_communication_allowed(a) and private.native_communication_allowed(b)
   and not exists(select 1 from public.team_chat_blocks x
     where (x.owner_user_id=a and x.blocked_user_id=b) or (x.owner_user_id=b and x.blocked_user_id=a));
$$;

create policy native_age_message_access on public.internal_messages as restrictive for all to authenticated
 using ((select public.native_social_eligible())) with check ((select public.native_social_eligible()));
create policy native_age_participant_access on public.internal_conversation_participants as restrictive for all to authenticated
 using ((select public.native_social_eligible())) with check ((select public.native_social_eligible()));
create policy native_age_signal_access on public.team_chat_signals as restrictive for select to authenticated
 using ((select public.native_social_eligible()));
create policy native_age_updates_access on public.internal_notifications as restrictive for select to authenticated
 using ((select public.native_social_eligible()));
create policy native_age_coach_access on public.coach_player_links as restrictive for all to authenticated
 using ((select public.native_social_eligible())) with check ((select public.native_social_eligible()));

-- Also guard service-role writes and prevent new notifications reaching
-- restricted recipients through a pre-existing team or coaching relationship.
create function private.native_check_social_delivery() returns trigger
 language plpgsql security definer set search_path='' as $$
declare kind text;
begin
 if tg_table_name='internal_notifications' then
   if (new.conversation_id is not null or new.schedule_event_id is not null or new.actor_user_id is not null)
     and not private.native_communication_allowed(new.recipient_profile_id) then return null; end if;
   return new;
 end if;
 select related_entity_type into kind from public.internal_conversations where id=new.conversation_id;
 if kind in ('player_chat','player_group','team_room','team_room_chat','coach_student') then
   if new.sender_user_id is not null and not private.native_communication_allowed(new.sender_user_id)
     then raise insufficient_privilege using message='Communication restricted'; end if;
   if kind in ('coach_student','player_chat') and exists(select 1 from public.internal_conversation_participants p
       where p.conversation_id=new.conversation_id and not private.native_communication_allowed(p.profile_id))
     then raise insufficient_privilege using message='Communication restricted'; end if;
 end if;
 return new;
end;
$$;
revoke all on function private.native_check_social_delivery() from public,anon,authenticated;
create trigger native_age_on_messages before insert on public.internal_messages
 for each row execute function private.native_check_social_delivery();
create trigger native_age_on_notifications before insert on public.internal_notifications
 for each row execute function private.native_check_social_delivery();

-- Recheck old calendar tickets and push registrations at delivery time.
create function public.native_eligible_recipients(p_members uuid[]) returns uuid[]
language sql stable security definer set search_path='' as $$
 select array(select distinct member from unnest(p_members) member
    where cardinality(p_members)<=512 and private.native_communication_allowed(member));
$$;
revoke all on function public.native_eligible_recipients(uuid[]) from public,anon,authenticated;
grant execute on function public.native_eligible_recipients(uuid[]) to service_role;

commit;
