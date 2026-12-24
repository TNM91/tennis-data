begin;
set local lock_timeout = '5s';

-- Phone invitations have separate single-use links. No address book fields are stored.
alter table private.native_player_chat_invites
  add column personal_link boolean not null default false,
  add constraint player_invite_personal_only check (not personal_link or room_id is null);

-- Keep the existing claim, block, expiry, account and rate-limit checks. Legacy
-- contact links still replace one another. Group invites retain their own scope.
do $migration$
declare
  src text;
  original text;
begin
  src:=replace(pg_get_functiondef('public.native_player_chats_action(uuid,text,uuid,uuid,uuid,uuid[],text,text)'::regprocedure),chr(13),'');
  src:=replace(src,'  invite_key text;', $new$  invite_key text;
  personal boolean := p_action='personal_invite';$new$);
  if strpos(src,'personal boolean')=0 then raise exception 'Player invitation declaration changed'; end if;
  original:=$old$  if p_action in ('invite','preview','join','revoke') then$old$;
  if strpos(src,original)=0 then raise exception 'Player invitation action changed'; end if;
  src:=replace(src,original,$new$  if p_action='revoke_personal' then
    if p_id is null or p_room is not null then return jsonb_build_object('code','invalid'); end if;
    update private.native_player_chat_invites set revoked_at=now()
      where id=p_id and owner_id=p_owner and personal_link and room_id is null
        and revoked_at is null and used_by is null and expires_at>now();
    return jsonb_build_object('code','ok');
  end if;
  if personal then
    if p_room is not null then return jsonb_build_object('code','invalid'); end if;
    p_action:='invite';
  end if;
  if p_action in ('invite','preview','join','revoke') then$new$);
  original:=$old$    else
      update private.native_player_chat_invites set revoked_at=now() where owner_id=p_owner and room_id is null$old$;
  -- Match the normalized catalog text even from a Windows checkout.
  original:=replace(original,chr(13),'');
  if strpos(src,original)=0 then raise exception 'Player invitation replacement changed'; end if;
  src:=replace(src,original,$new$    elsif not personal then
      update private.native_player_chat_invites set revoked_at=now() where owner_id=p_owner and room_id is null and not personal_link$new$);
  original:=$old$insert into private.native_player_chat_invites(owner_id,room_id,token_digest,expires_at)
      values(p_owner,p_room,invite_key,now()+interval '7 days') returning * into invitation;$old$;
  original:=replace(original,chr(13),'');
  if strpos(src,original)=0 then raise exception 'Player invitation insert changed'; end if;
  src:=replace(src,original,$new$insert into private.native_player_chat_invites(owner_id,room_id,token_digest,expires_at,personal_link)
      values(p_owner,p_room,invite_key,now()+interval '7 days',personal) returning * into invitation;$new$);
  src:=replace(src,'if invitation.owner_id=p_owner and invitation.room_id is not distinct from p_room',
    'if invitation.owner_id=p_owner and invitation.personal_link=personal and invitation.room_id is not distinct from p_room');
  if strpos(src,'invitation.personal_link=personal')=0 then raise exception 'Player invitation retry changed'; end if;
  src:=replace(src,$old$'expiresAt',invitation.expires_at$old$,$new$'expiresAt',invitation.expires_at,'inviteId',invitation.id$new$);
  execute replace(src,chr(13),'');

  src:=replace(pg_get_functiondef('public.native_player_chats_read(uuid,uuid,timestamptz,uuid)'::regprocedure),chr(13),'');
  original:=$old$return jsonb_build_object('code','ok','contacts',coalesce(($old$;
  if strpos(src,original)=0 then raise exception 'Player inbox changed'; end if;
  src:=replace(src,original,$new$return coalesce((
      select jsonb_build_object('personalInvites',jsonb_agg(jsonb_build_object('id',i.id,'expiresAt',i.expires_at) order by i.expires_at desc))
      from private.native_player_chat_invites i
      where i.owner_id=p_owner and i.personal_link and i.room_id is null
        and i.used_by is null and i.revoked_at is null and i.expires_at>now()
      having count(*)>0
    ),'{}'::jsonb) || jsonb_build_object('code','ok','contacts',coalesce(($new$);
  execute replace(src,chr(13),'');
end;
$migration$;
commit;
