begin;
set local lock_timeout='5s';

-- Stage this before deploying the API. Revoke member reads on the three
-- private columns only after all coach readers use the owner projection.
create function private.coach_roster_details(p_link text)
returns table(notes text,player_email text,player_phone text)
language sql stable security definer set search_path='' as $$
 select l.notes,l.player_email,l.player_phone
 from public.coach_player_links l
 where l.id=p_link and l.coach_user_id=auth.uid()
   and public.native_social_eligible()
   and (l.player_user_id is null or private.coach_link_visible(l.id))
$$;
revoke all on function private.coach_roster_details(text) from public,anon,authenticated,service_role;
grant execute on function private.coach_roster_details(text) to authenticated;

-- Apply the existing role, age, pause and block policies to the original row.
-- The helper supplies private fields only for that row's coach.
create view private.coach_owned_roster with (security_invoker=true,security_barrier=true) as
 select l.id,l.coach_user_id,l.player_user_id,l.player_id,l.player_name,l.identity_slug,
        l.level_label,l.contact_preference,l.setup_status,l.status,l.updated_at,
        d.notes,d.player_email,d.player_phone
 from public.coach_player_links l
 cross join lateral private.coach_roster_details(l.id) d
 where l.coach_user_id=(select auth.uid());
revoke all on private.coach_owned_roster from public,anon,authenticated,service_role;
grant select on private.coach_owned_roster to authenticated;

-- Bind the private view at creation, without granting schema access or
-- adding a public relation to the audited account-erasure catalog.
create function public.coach_owned_roster() returns setof private.coach_owned_roster
language sql stable security invoker set search_path=''
begin atomic
 select * from private.coach_owned_roster;
end;
revoke all on function public.coach_owned_roster() from public,anon,authenticated,service_role;
grant execute on function public.coach_owned_roster() to authenticated;

-- An upsert referencing excluded.notes would require reading notes on the
-- base table. Use the caller's submitted fields instead. Keep RLS, ownership,
-- the existing eligibility triggers and all rows in a single transaction.
create function public.save_owned_coach_roster(p_rows jsonb,p_from_club boolean default false)
returns setof private.coach_owned_roster
language plpgsql security invoker set search_path='' as $$
declare
 member uuid := auth.uid();
 item public.coach_player_links%rowtype;
 saved text[] := '{}';
begin
 if member is null or jsonb_typeof(p_rows) is distinct from 'array'
    or jsonb_array_length(p_rows) not between 1 and 5000 then
   raise exception 'Invalid roster' using errcode='22023';
 end if;
 for item in select * from jsonb_populate_recordset(null::public.coach_player_links,p_rows) order by id loop
   if item.coach_user_id is distinct from member or item.id is null or btrim(item.id)=''
      or item.id=saved[array_length(saved,1)] then
     raise exception 'Invalid roster entry' using errcode='22023';
   end if;
   -- Only invitation acceptance may bind an account. A roster edit can
   -- reference an existing connection, but cannot create or replace one.
   if item.player_user_id is not null and not exists(
    select from public.coach_player_links l where l.id=item.id
     and l.coach_user_id=member and l.player_user_id=item.player_user_id for update
   ) then raise exception 'Roster entry unavailable' using errcode='42501'; end if;
   insert into public.coach_player_links as l
     (id,coach_user_id,player_user_id,player_id,player_name,identity_slug,level_label,
      player_email,player_phone,contact_preference,setup_status,status,notes,updated_at)
   values(item.id,member,null,item.player_id,item.player_name,item.identity_slug,item.level_label,
      item.player_email,item.player_phone,item.contact_preference,
      case when item.setup_status='linked' then 'manual' else item.setup_status end,item.status,item.notes,item.updated_at)
   on conflict(id) do nothing;
   if not found then
    if p_from_club then
     -- Refresh the club directory without resetting the coach's notes,
     -- progress, player link, preferred contact method or paused status.
     update public.coach_player_links set
       player_name=item.player_name,player_email=item.player_email,
       player_phone=item.player_phone,updated_at=item.updated_at
       where id=item.id and coach_user_id=member;
    else
     update public.coach_player_links set
       player_id=item.player_id,player_name=item.player_name,identity_slug=item.identity_slug,
       level_label=item.level_label,player_email=item.player_email,player_phone=item.player_phone,
       contact_preference=item.contact_preference,status=item.status,notes=item.notes,updated_at=item.updated_at
       where id=item.id and coach_user_id=member
         and (item.player_user_id is null or player_user_id=item.player_user_id);
    end if;
   end if;
   if not found then raise exception 'Roster entry unavailable' using errcode='42501'; end if;
   saved:=array_append(saved,item.id);
 end loop;
 return query select * from public.coach_owned_roster() where id=any(saved);
end $$;
revoke all on function public.save_owned_coach_roster(jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.save_owned_coach_roster(jsonb,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
