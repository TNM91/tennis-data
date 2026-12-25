begin;

-- Keep the report in the existing staff-only queue. An allegation is never an
-- age attribute, a public badge or a notification to either player.
alter table public.team_chat_reports
  drop constraint if exists team_chat_reports_reason_check,
  add constraint team_chat_reports_reason_check
    check (reason in ('harassment','spam','inappropriate','other','youth_safety'));

-- Keep the audited account-erasure column set intact. Prioritize before
-- limiting the queue, even when there are more than 50 older reports.
create index team_chat_reports_priority_idx on public.team_chat_reports
  ((reason='youth_safety') desc,created_at,id) where status='open';

create function public.native_open_chat_reports()
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(r) order by (r.reason='youth_safety') desc,r.created_at,r.id),'[]'::jsonb)
 from (
   select id,message_id,conversation_id,reason,message_body,created_at
   from public.team_chat_reports where status='open'
   order by (reason='youth_safety') desc,created_at,id limit 50
 ) r
$$;
revoke all on function public.native_open_chat_reports() from public,anon,authenticated;
grant execute on function public.native_open_chat_reports() to service_role;

-- Save evidence and, when requested, block its author in a single transaction.
-- The authenticated API supplies the owner. The client never names the author.
create function public.native_player_message_safety(
  p_owner uuid,p_room uuid,p_message uuid,p_reason text,p_block boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  chat public.internal_conversations;
  post public.internal_messages;
begin
  if p_reason is null or p_reason not in ('harassment','spam','inappropriate','other','youth_safety')
    or p_block is null or p_message is null or p_room is null then
    return jsonb_build_object('code','invalid');
  end if;
  if p_owner is null or not private.native_player_chat_account(p_owner) then
    return jsonb_build_object('code','forbidden');
  end if;
  select * into chat from public.internal_conversations where id=p_room for update;
  if not found or chat.related_entity_type not in ('player_chat','player_group') then
    return jsonb_build_object('code','forbidden');
  end if;
  -- A lost confirmation can be retried after the block has hidden this room.
  -- Only acknowledge a completed operation. Never recreate a removed block here.
  if exists (
    select 1 from public.team_chat_reports r
    where r.reporter_user_id=p_owner and r.conversation_id=p_room and r.message_id=p_message
      and (r.reason=p_reason or r.reason='youth_safety')
      and (not p_block or exists (
        select 1 from public.team_chat_blocks b where b.owner_user_id=p_owner and b.blocked_user_id=r.reported_user_id
      ))
  ) then return jsonb_build_object('code','ok'); end if;
  if private.native_player_chat_visible(chat,p_owner) is not true then
    return jsonb_build_object('code','forbidden');
  end if;
  select * into post from public.internal_messages
    where conversation_id=p_room and id=p_message and message_kind='message'
      and deleted_at is null and sender_user_id<>p_owner
      and private.native_player_chat_unblocked(p_owner,sender_user_id) for share;
  if not found then return jsonb_build_object('code','forbidden'); end if;
  insert into public.team_chat_reports as prior
    (reporter_user_id,message_id,conversation_id,reported_user_id,reason,message_body)
    values (p_owner,p_message,p_room,post.sender_user_id,p_reason,left(post.body,2400))
    on conflict (reporter_user_id,message_id) do update
      set reason='youth_safety',status='open',reviewed_by=null,reviewed_at=null
      where excluded.reason='youth_safety' and prior.reason<>'youth_safety';
  if p_block then
    insert into public.team_chat_blocks(owner_user_id,blocked_user_id)
      values (p_owner,post.sender_user_id) on conflict do nothing;
  end if;
  return jsonb_build_object('code','ok');
end;
$$;
revoke all on function public.native_player_message_safety(uuid,uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.native_player_message_safety(uuid,uuid,uuid,text,boolean) to service_role;

commit;
