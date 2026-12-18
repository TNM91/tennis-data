begin;
set local lock_timeout='5s';

-- A willingness check never writes a fixture, published lineup or player reply.
create table private.team_sub_invites(
 room_id uuid references public.native_team_next_fixtures on delete cascade,
 player uuid references public.profiles on delete cascade,
 reserve uuid not null references public.profiles on delete cascade,
 sender uuid not null references public.profiles on delete cascade,
 court integer not null check(court between 1 and 30),
 stamp uuid not null, state text not null check(state in ('waiting','available','unavailable')),
 alert uuid, primary key(room_id,player),unique(room_id,reserve),
 foreign key(room_id,sender) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade,
 foreign key(room_id,reserve) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
alter table private.team_sub_invites enable row level security;
revoke all on private.team_sub_invites from public,anon,authenticated,service_role;

create function private.expire_sub_invites() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='team_live_courts' then
  delete from private.team_sub_invites where room_id=new.room_id and court=new.court;
 elsif tg_table_name='team_cover' then
  delete from private.team_sub_invites where room_id=new.room_id and (reserve=new.reserve or player=new.player);
 else
  delete from private.team_sub_invites where room_id=new.room_id;
 end if;
 return new;
end $$;
revoke all on function private.expire_sub_invites() from public,anon,authenticated,service_role;
create trigger expire_sub_invites after update on public.native_team_next_fixtures for each row
 when(new.revision is distinct from old.revision or new.fixture is null or new.published_lineup is distinct from old.published_lineup)
 execute function private.expire_sub_invites();
create trigger expire_sub_invites after insert or update on private.team_live_courts for each row
 when(new.phase in ('playing','finished')) execute function private.expire_sub_invites();
create trigger expire_sub_invites after insert or update on private.team_cover for each row
 when(new.reserve is not null) execute function private.expire_sub_invites();

create function public.native_team_match_day_v2(p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,
 p_captain boolean,p_revision uuid,p_version uuid,p_change jsonb,p_href text)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 act text:=p_change->>'kind'; checking boolean:=act in ('invite','available','unavailable','retract');
 pos int:=(p_change->>'court')::int; who uuid:=(p_change->>'player')::uuid; sub uuid:=(p_change->>'reserve')::uuid;
 token uuid:=(p_change->>'expected')::uuid; req private.team_sub_invites%rowtype; plan jsonb;
 result jsonb; cap boolean; recipient uuid; msg uuid;
 conflict constant jsonb:='{"status":409}'; denied constant jsonb:='{"status":403}';
begin
 if checking then perform 1 from public.internal_conversations where id=p_room for update; end if;
 result:=public.native_team_match_day(p_owner,p_room,p_team,p_league,p_flight,p_captain,p_revision,p_version,
  case when checking then '{"kind":"read"}'::jsonb else p_change end,p_href);
 if not (result ? 'day') then
  if checking and result->>'posted'='true' then return conflict; end if;
  return result;
 end if;
 cap:=result->'day'->>'captain'='true';
 if checking then
  select published_lineup into plan from public.native_team_next_fixtures where room_id=p_room and revision=p_revision
   and published_lineup->>'version'=p_version::text for update;
  if plan is null or pos is null or pos<1 or who is null or not coalesce(plan->'courts'->(pos-1)->'players' ? who::text,false)
   or exists(select from private.team_live_courts where room_id=p_room and court=pos and phase in ('playing','finished')) then return conflict; end if;
  select * into req from private.team_sub_invites where room_id=p_room and player=who;
  if req.stamp is distinct from token then return conflict; end if;
  if act='invite' then
   if cap is not true then return denied; end if;
   if token is not null or sub is null or sub=p_owner or
    exists(select from private.team_cover where room_id=p_room and reserve is not null and (player=who or reserve=sub)) or
    exists(select from private.team_sub_invites where room_id=p_room and reserve=sub) or
    not exists(select from private.team_day_reserves(p_owner,p_room,p_team,p_league,p_flight,p_revision,plan) where id=sub)
    then return conflict; end if;
   insert into private.team_sub_invites(room_id,player,reserve,sender,court,stamp,state)
    values(p_room,who,sub,p_owner,pos,gen_random_uuid(),'waiting');
   recipient:=sub;
  elsif act='retract' then
   if cap is not true or req.stamp is null then return denied; end if;
   delete from private.team_sub_invites where room_id=p_room and player=who;
  else
   if req.reserve is distinct from p_owner then return denied; end if;
   if req.state<>'waiting' or not exists(select from public.team_profile_links l where l.profile_user_id=req.sender
     and l.team_name=p_team and l.league_name=p_league and l.flight=p_flight and l.status='accepted' and l.archived_at is null
     and l.source_type in ('manual_invite','tiq_entry') and (case when cardinality(l.team_roles)>0 then l.team_roles else array[l.team_role] end)
     && array['captain','co_captain']::text[]) or
     not exists(select from private.native_team_reminder_members(req.sender,p_room,p_team,p_league,p_flight) where id=p_owner) or
     (act='available' and not exists(select from private.team_day_reserves(req.sender,p_room,p_team,p_league,p_flight,p_revision,plan) where id=p_owner))
    then return conflict; end if;
   update private.team_sub_invites set state=act,stamp=gen_random_uuid() where room_id=p_room and player=who;
   recipient:=req.sender;
  end if;
  if recipient is not null then
   insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id)
   select recipient,p_owner,'schedule',case when act='invite' then 'Available to substitute?' else 'Substitute replied' end,
    case when act='invite' then 'Check the court and reply privately. Your captain will confirm the lineup.'
     else 'Review the response before editing your lineup.' end,p_href,p_room
   from private.native_team_reminder_members(p_owner,p_room,p_team,p_league,p_flight) where id=recipient returning id into msg;
   update private.team_sub_invites set alert=msg where room_id=p_room and player=who;
  end if;
 end if;
 return jsonb_set(result,'{day,invitations}',coalesce((select jsonb_agg(jsonb_build_object(
   'player',i.player,'state',i.state,'stamp',i.stamp,'mine',i.reserve=p_owner,
   'reserve',case when cap and i.state='available' then i.reserve end,
   'name',case when cap then coalesce(nullif(left(btrim(pr.message_display_name),50),''),'Teammate') end) order by i.player)
   from private.team_sub_invites i join public.profiles pr on pr.id=i.reserve
   where i.room_id=p_room and (cap or (i.reserve=p_owner and exists(select from
    private.native_team_reminder_members(i.sender,p_room,p_team,p_league,p_flight) where id=p_owner)))),'[]'::jsonb));
end $$;
revoke all on function public.native_team_match_day_v2(uuid,uuid,text,text,text,boolean,uuid,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.native_team_match_day_v2(uuid,uuid,text,text,text,boolean,uuid,uuid,jsonb,text) to service_role;
create function private.team_sub_invite_updates() returns table (
 id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,conversation_id uuid,
 schedule_event_id uuid,read_at timestamptz,created_at timestamptz
) language sql stable security definer set search_path='' as $$
 select n.id,n.recipient_profile_id,n.notification_type,n.title,n.body,n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
 from public.internal_notifications n
 join private.team_sub_invites c on c.room_id=n.conversation_id and n.id=c.alert
 join public.native_team_next_fixtures f on f.room_id=c.room_id
 join public.internal_conversations r on r.id=c.room_id and r.status='open' and r.related_entity_type='team_room'
 where n.recipient_profile_id=(select auth.uid()) and n.notification_type='schedule'
  and (f.fixture->>'date')::date >= (now() at time zone (f.fixture->>'timeZone'))::date
  and exists(select from public.team_profile_links l where l.profile_user_id=n.recipient_profile_id and l.status='accepted'
   and l.archived_at is null and l.source_type in ('manual_invite','tiq_entry')
   and r.related_entity_id=concat_ws('__',btrim(regexp_replace(lower(l.team_name),'[^a-z0-9]+',' ','g')),
    btrim(regexp_replace(lower(l.league_name),'[^a-z0-9]+',' ','g')),btrim(regexp_replace(lower(l.flight),'[^a-z0-9]+',' ','g')))
   and (c.reserve=n.recipient_profile_id or (c.sender=n.recipient_profile_id and (case when cardinality(l.team_roles)>0 then l.team_roles
      else array[l.team_role] end) && array['captain','co_captain']::text[]))
   and exists(select from private.native_team_reminder_members(n.actor_user_id,c.room_id,l.team_name,l.league_name,l.flight) m
      where m.id=n.recipient_profile_id))
$$;
revoke all on function private.team_sub_invite_updates() from public,anon,authenticated;
grant execute on function private.team_sub_invite_updates() to authenticated;
do $$
declare definition text:=rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass),';'||chr(10)||' ');
begin
 execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
  ||definition||' union all select * from private.team_sub_invite_updates()';
 if not public.account_erasure_catalog_ready() then raise exception 'Check account erasure catalog'; end if;
end $$;
notify pgrst,'reload schema';
commit;
