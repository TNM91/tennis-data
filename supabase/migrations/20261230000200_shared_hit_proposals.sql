begin;
set local lock_timeout='5s';

alter table private.native_chat_hits add column court_number smallint check (court_number between 1 and 99);

-- One immutable venue per proposal. Existing clients continue to read the club ID.
create or replace function private.chat_hit_json(hit private.native_chat_hits) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object('id',hit.id,'room',hit.room_id,'proposedBy',hit.proposed_by,
    'clubId',hit.club_id,'courtNumber',hit.court_number,'date',hit.play_date,'time',to_char(hit.play_time,'HH24:MI'),
    'startsAt',hit.starts_at,'status',hit.status));
$$;

-- Check the same two members and the exact shared start inside the proposal
-- transaction. A stale draft may never silently turn into a manual proposal.
create function public.native_propose_shared_hit(p_owner uuid,p_player uuid,p_room uuid,p_hit uuid,
 p_club text,p_starts timestamptz,p_court integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 state jsonb;
 prior private.native_chat_hits;
 wall timestamp:=p_starts at time zone 'America/Chicago';
 result jsonb;
begin
 if p_court not between 1 and 99 or p_starts is null or p_hit is null then
   return jsonb_build_object('code','invalid');
 end if;
 perform 1 from public.internal_conversations c where c.id=p_room and c.related_entity_type='player_chat'
   and private.native_player_chat_visible(c,p_owner)
   and exists(select 1 from public.internal_conversation_participants p
      where p.conversation_id=c.id and p.profile_id=p_player and p.profile_id<>p_owner) for update;
 if not found then return jsonb_build_object('code','forbidden'); end if;
 state:=public.native_partner_times(p_owner,'time_check',p_player);
 if state->>'code' is distinct from 'ok' then return jsonb_build_object('code','forbidden'); end if;
 select * into prior from private.native_chat_hits where id=p_hit;
 if found then
   -- A retry after a lost response cannot change a court or send another notice.
   if prior.room_id=p_room and prior.proposed_by=p_owner and prior.invited_player=p_player
      and prior.club_id=p_club and prior.starts_at=p_starts and prior.court_number is not distinct from p_court
      and prior.offered_starts is null and prior.replaces_hit_id is null and prior.status in ('proposed','accepted')
      then return jsonb_build_object('code','ok'); end if;
   return jsonb_build_object('code','hit_stale');
 end if;
 if p_starts<=now() or not exists(select 1 from jsonb_array_elements_text(state#>'{times,shared}') s
      where s::timestamptz=p_starts) then
   return jsonb_build_object('code','shared_time_changed');
 end if;
 result:=private.write_chat_hit(p_owner,p_room,p_hit,'hit_propose',p_club,wall::date,wall::time,p_starts,null,null);
 if result->>'code'='ok' and p_court is not null then
   update private.native_chat_hits set court_number=p_court where id=p_hit and room_id=p_room;
 end if;
 return result;
end;
$$;
revoke all on function public.native_propose_shared_hit(uuid,uuid,uuid,uuid,text,timestamptz,integer) from public,anon,authenticated;
grant execute on function public.native_propose_shared_hit(uuid,uuid,uuid,uuid,text,timestamptz,integer) to service_role;

-- Once either player has committed, do not keep promoting that exact start
-- to other partners. Other times, weekly availability and prior RSVPs stay intact.
create function private.withdraw_confirmed_partner_start() returns trigger
language plpgsql security definer set search_path='' as $$
declare c record;
begin
 for c in select owner_id,player_id,match_picks from private.native_player_contacts
    where owner_id in (new.proposed_by,new.invited_player) and match_picks<>'[]'
      and exists(select 1 from jsonb_array_elements(match_picks) p where (p->>'start')::timestamptz=new.starts_at)
    order by owner_id,player_id for update loop
   update private.native_player_contacts set match_revision=gen_random_uuid(),
     match_picks=(select coalesce(jsonb_agg(p),'[]') from jsonb_array_elements(c.match_picks) p
        where (p->>'start')::timestamptz<>new.starts_at)
     where owner_id=c.owner_id and player_id=c.player_id;
 end loop;
 return null;
end;
$$;
revoke all on function private.withdraw_confirmed_partner_start() from public,anon,authenticated,service_role;
create trigger withdraw_confirmed_partner_start after update of status on private.native_chat_hits
 for each row when (new.status='accepted' and old.status<>'accepted')
 execute function private.withdraw_confirmed_partner_start();
commit;
