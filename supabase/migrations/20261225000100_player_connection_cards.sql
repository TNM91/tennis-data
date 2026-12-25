begin;
set local lock_timeout='5s';

-- The existing private tables already cascade on erasure. Names from a
-- phone's address book never cross the API. Ratings are opt-in snapshots.
alter table private.native_player_contacts
  add column favorite boolean not null default false,
  add column shared_tiq numeric(3,1) check (shared_tiq between 1 and 10);
alter table private.native_player_chat_invites
  add column acceptance_seen boolean not null default false;

create function public.native_player_connections(p_owner uuid, p_action text, p_id uuid default null,
  p_token text default null, p_rating numeric default null)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
  inbox jsonb;
  original private.native_player_chat_invites;
  reply jsonb;
begin
  if private.native_player_chat_account(p_owner) is not true then
    return jsonb_build_object('code','forbidden');
  end if;
  if p_action='inbox' then
    inbox:=public.native_player_chats_read(p_owner,null,null,null);
    if inbox->>'code' is distinct from 'ok' then return inbox; end if;
    -- Only enrich contacts already visible in this player's normal inbox.
    return inbox || jsonb_build_object('connections',jsonb_build_object(
      'cards', coalesce((
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'id',c.player_id,'favorite',c.favorite,'shared',c.shared_tiq,'tiq',other.shared_tiq,
          'played',games.played,'lastPlayed',games.last_played)))
        from jsonb_array_elements(inbox->'contacts') visible
        join private.native_player_contacts c on c.owner_id=p_owner and c.player_id=(visible->>'id')::uuid
        left join private.native_player_contacts other on other.owner_id=c.player_id and other.player_id=p_owner
        cross join lateral (
          select count(*) as played,max(e.starts_at) as last_played
          from private.player_exhibition_entries mine
          join private.player_exhibition_entries theirs on theirs.exhibition_id=mine.exhibition_id
          join private.player_exhibitions e on e.id=mine.exhibition_id
          join public.internal_conversations r on r.id=e.room_id
          where mine.player=p_owner and mine.playing and mine.score is not null
            and theirs.player=c.player_id and theirs.playing and not e.cancelled and e.starts_at<=now()
            and private.native_player_chat_visible(r,p_owner)
        ) games
      ),'[]'::jsonb),
      'history',coalesce((
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'id',i.id,'expiresAt',i.expires_at,'player',i.used_by,'seen',i.acceptance_seen)) order by i.expires_at desc)
        from (
          select * from private.native_player_chat_invites x
          where x.owner_id=p_owner and x.personal_link and x.room_id is null and x.revoked_at is null
            and x.expires_at>now()-interval '30 days'
            and ((x.used_by is null and x.expires_at<=now()) or
              (x.used_by is not null and (inbox->'contacts') @> jsonb_build_array(jsonb_build_object('id',x.used_by))))
          order by x.expires_at desc limit 80
        ) i
      ),'[]'::jsonb)
    ));
  end if;
  if p_action='renew_link' then
    perform pg_advisory_xact_lock(hashtextextended('player_invites:'||p_owner::text,0));
    select * into original from private.native_player_chat_invites
      where owner_id=p_owner and id=p_id and personal_link and room_id is null
        and used_by is null and revoked_at is null and expires_at>now()-interval '30 days' for update;
    if not found then return jsonb_build_object('code','unavailable'); end if;
    if original.expires_at>now()+interval '6 days' then return jsonb_build_object('code','cooldown'); end if;
    if p_token is null or exists(select 1 from private.native_player_chat_invites
        where token_digest=encode(sha256(convert_to(p_token,'UTF8')),'hex')) then
      return jsonb_build_object('code','invalid');
    end if;
    reply:=public.native_player_chats_action(p_owner,'personal_invite',null,null,null,null,null,p_token);
    if reply->>'code'='ok' then
      update private.native_player_chat_invites set revoked_at=now() where id=p_id;
    end if;
    return reply;
  end if;
  if p_action='seen_connection' then
    update private.native_player_chat_invites set acceptance_seen=true
      where id=p_id and owner_id=p_owner and personal_link and used_by is not null;
    return jsonb_build_object('code','ok');
  end if;
  if p_action not in ('favorite','unfavorite','share_rating','hide_rating') or p_action is null
    or (p_action='share_rating' and (p_rating is null or p_rating not between 1 and 10 or p_rating<>round(p_rating,1)))
    then return jsonb_build_object('code','invalid'); end if;
  if p_action='share_rating' and not exists(select 1 from private.native_player_contacts
    where owner_id=p_id and player_id=p_owner) then return jsonb_build_object('code','forbidden'); end if;
  update private.native_player_contacts set
    favorite=case when p_action in ('favorite','unfavorite') then p_action='favorite' else favorite end,
    shared_tiq=case when p_action='share_rating' then p_rating when p_action='hide_rating' then null else shared_tiq end
    where owner_id=p_owner and player_id=p_id and private.native_player_chat_account(p_id)
      and private.native_player_chat_unblocked(p_owner,p_id);
  if not found then return jsonb_build_object('code','forbidden'); end if;
  return jsonb_build_object('code','ok');
end;
$fn$;
revoke all on function public.native_player_connections(uuid,text,uuid,text,numeric) from public,anon,authenticated;
grant execute on function public.native_player_connections(uuid,text,uuid,text,numeric) to service_role;
commit;
