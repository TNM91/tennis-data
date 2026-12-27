begin;

-- Stage with the coach invitation API only after supported clients can screen.
-- Return one decision to the backend. Never disclose either person's age band.
create function public.native_private_coaching_allowed(p_coach uuid, p_player uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select p_coach is not null and p_player is not null and p_coach <> p_player
   and private.native_age_matches(p_coach,'adult')
   and private.native_age_matches(p_player,'adult')
   and not exists (
     select 1 from public.team_chat_blocks b
      where (b.owner_user_id=p_player and b.blocked_user_id=p_coach)
         or (b.owner_user_id=p_coach and b.blocked_user_id=p_player)
   );
$$;
revoke all on function public.native_private_coaching_allowed(uuid,uuid) from public,anon,authenticated;
grant execute on function public.native_private_coaching_allowed(uuid,uuid) to service_role;

-- Recheck at both writes, including retries after an interrupted acceptance.
-- A roster-only row has no player account. Unlinking, pausing, revoking and
-- ON DELETE SET NULL must remain available when a member loses eligibility.
create function private.guard_private_coach_connection()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 player uuid;
 binding boolean;
begin
 if tg_table_name='coach_student_invites' then
   player:=new.accepted_by_user_id;
   if player is null then return new; end if;
   binding:=tg_op='INSERT' or old.accepted_by_user_id is distinct from player
     or old.coach_user_id is distinct from new.coach_user_id
     or old.student_link_id is distinct from new.student_link_id;
   if not binding and (new.status<>'accepted' or old.status='accepted') then return new; end if;
 else
   player:=new.player_user_id;
   if player is null then return new; end if;
   binding:=tg_op='INSERT' or old.player_user_id is distinct from player
     or old.coach_user_id is distinct from new.coach_user_id;
   if not binding and (new.status='paused' or old.status<>'paused') then return new; end if;
 end if;
 -- Ordinary clients may edit a roster, but cannot attach an arbitrary account
 -- or use the write as a way to query another person's eligibility.
 if binding and auth.uid() is not null then
   raise insufficient_privilege using message='Private connection unavailable';
 end if;
 if public.native_private_coaching_allowed(new.coach_user_id,player) is not true then
   raise insufficient_privilege using message='Private connection unavailable';
 end if;
 return new;
end;
$$;
revoke all on function private.guard_private_coach_connection() from public,anon,authenticated,service_role;

create trigger guard_private_invite_acceptance
 before insert or update of coach_user_id,student_link_id,accepted_by_user_id,status
 on public.coach_student_invites for each row execute function private.guard_private_coach_connection();
create trigger guard_private_player_connection
 before insert or update of coach_user_id,player_user_id,status
 on public.coach_player_links for each row execute function private.guard_private_coach_connection();

commit;
