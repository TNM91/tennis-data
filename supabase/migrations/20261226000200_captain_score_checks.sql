begin;
set local lock_timeout='5s';

-- The chat message is the only copy of the shared recap. Never write results or standings here.
create table private.captain_score_checks (
 message_id uuid primary key references public.internal_messages(id) on delete cascade,
 reply_id uuid references public.internal_messages(id) on delete set null,
 chat_id uuid not null references public.internal_conversations(id) on delete cascade,
 sender uuid not null references public.profiles(id) on delete cascade,
 recipient uuid not null references public.profiles(id) on delete cascade,
 sender_team jsonb not null, opponent_team jsonb not null,
 room_id uuid not null, fixture_id uuid not null, revision uuid not null,
 state text not null default 'pending' check(state in ('pending','confirmed','questioned','superseded')),
 constraint different_captains check(sender<>recipient),
 foreign key(room_id,fixture_id) references public.native_team_fixture_history(room_id,fixture_id) on delete cascade,
 unique(room_id,fixture_id,revision)
);
alter table private.captain_score_checks enable row level security;
create index score_checks_sent on private.captain_score_checks(sender,room_id) where state in ('pending','questioned');
create index score_checks_received on private.captain_score_checks(recipient,((opponent_team->>'roomId'))) where state='pending';
revoke all on private.captain_score_checks from public, anon, authenticated, service_role;

create function private.close_old_score_check() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update private.captain_score_checks set state='superseded'
 where room_id=old.room_id and fixture_id=old.fixture_id and revision=old.result_revision;
 return new;
end;
$$;
revoke all on function private.close_old_score_check() from public,anon,authenticated,service_role;
create trigger close_old_score_check after update of result_revision,won,lost,court_scores on public.native_team_fixture_history
for each row when (old.result_revision is distinct from new.result_revision or old.won is distinct from new.won
 or old.lost is distinct from new.lost or old.court_scores is distinct from new.court_scores)
execute function private.close_old_score_check();

-- Scopes are resolved by the team API, never accepted from a player's message.
create function private.score_check_captain(member_id uuid, scope jsonb)
returns boolean language sql stable set search_path='' as $$
 select exists(select from public.team_profile_links l
  join public.internal_conversation_participants p on p.profile_id=l.profile_user_id
  join public.internal_conversations c on c.id=p.conversation_id
  where l.profile_user_id=member_id and c.id=(scope->>'roomId')::uuid and c.status='open' and c.related_entity_type='team_room'
    and l.team_name=scope->>'teamName' and l.league_name=scope->>'leagueName' and l.flight=scope->>'flight'
    and l.status='accepted' and l.archived_at is null and l.source_type in ('manual_invite','tiq_entry')
    and (case when cardinality(l.team_roles)>0 then l.team_roles else array[l.team_role] end) && array['captain','co_captain']::text[]
    and not exists(select from public.team_room_member_removals r where r.conversation_id=c.id and r.profile_id=member_id))
$$;
revoke all on function private.score_check_captain(uuid,jsonb) from public,anon,authenticated,service_role;

create function public.native_captain_score_check(p_owner uuid,p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 sc private.captain_score_checks%rowtype;
 h public.native_team_fixture_history%rowtype;
 source jsonb:=p_input->'source';
 opponent jsonb:=p_input->'opponent';
 target uuid:=(p_input->>'target')::uuid;
 chat uuid:=(p_input->>'room')::uuid;
 msg uuid:=gen_random_uuid();
 body text:=p_input->>'text';
 reply jsonb;
 decision text:=p_input->>'decision';
begin
 if p_owner is null or private.native_player_chat_account(p_owner) is not true then return '{"code":"forbidden"}'; end if;
 if p_action='dashboard' then
  -- Only the two people in this conversation. No names or notes from the opposing roster.
  if not private.score_check_captain(p_owner,source) then return '{"code":"forbidden"}'; end if;
  return (select jsonb_build_object('code','ok','items',coalesce(jsonb_agg(item order by priority,played,mid),'[]')) from (
    select hst.match_date played,s.message_id mid,
     case when s.state='questioned' then 0 when s.recipient=p_owner then 1 else 2 end priority,
     jsonb_build_object(
      'kind',case when s.state='questioned' then 'correction' when s.recipient=p_owner then 'review' else 'waiting' end,
      'chatId',s.chat_id,'messageId',coalesce(response.id,s.message_id),
      -- Exclusive cursor immediately after this post, even with sub-millisecond timestamps.
      'before',to_char((coalesce(response.created_at,original.created_at) at time zone 'UTC')+
        interval '1 microsecond','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')||'|00000000-0000-0000-0000-000000000000',
      'name',private.native_player_chat_name(case when s.sender=p_owner then s.recipient else s.sender end),
      'opponent',case when s.sender=p_owner then s.opponent_team->>'teamName' else s.sender_team->>'teamName' end,
      'date',hst.match_date,
      'won',case when s.sender=p_owner then hst.won else hst.lost end,
      'lost',case when s.sender=p_owner then hst.lost else hst.won end
     ) || case when s.state='questioned' then jsonb_build_object('fixtureId',s.fixture_id,'revision',s.revision) else '{}' end item
    from private.captain_score_checks s
    join public.native_team_fixture_history hst on hst.room_id=s.room_id and hst.fixture_id=s.fixture_id and hst.result_revision=s.revision
    join public.internal_messages original on original.id=s.message_id and original.conversation_id=s.chat_id and original.deleted_at is null
    left join public.internal_messages response on response.id=s.reply_id and response.conversation_id=s.chat_id and response.deleted_at is null
    join public.internal_conversations c on c.id=s.chat_id and c.related_entity_type='player_chat'
    where ((s.sender=p_owner and s.room_id=(source->>'roomId')::uuid and s.state in ('pending','questioned'))
      or (s.recipient=p_owner and s.opponent_team->>'roomId'=source->>'roomId' and s.state='pending'))
     and private.native_player_chat_visible(c,p_owner) and private.native_player_chat_unblocked(s.sender,s.recipient)
     and (select count(*) from public.internal_conversation_participants where conversation_id=s.chat_id)=2
     and private.score_check_captain(s.sender,s.sender_team) and private.score_check_captain(s.recipient,s.opponent_team)
     and exists(select from private.native_player_contacts where owner_id=s.sender and player_id=s.recipient)
     and exists(select from private.native_player_contacts where owner_id=s.recipient and player_id=s.sender)
    order by priority,played,mid limit 21
  ) open_checks);
 elsif p_action='messages' then
  if jsonb_typeof(p_input->'ids') is distinct from 'array' or jsonb_array_length(p_input->'ids')>40 then return '{"code":"invalid"}'; end if;
  return (select jsonb_build_object('code','ok','states',coalesce(jsonb_object_agg(s.message_id,s.state),'{}'))
   from private.captain_score_checks s join public.internal_conversations c on c.id=s.chat_id
   join public.internal_messages m on m.id=s.message_id and m.conversation_id=s.chat_id and m.deleted_at is null
   where s.chat_id=chat and p_owner in (s.sender,s.recipient) and c.related_entity_type='player_chat'
   and private.native_player_chat_visible(c,p_owner) and private.native_player_chat_unblocked(s.sender,s.recipient)
   and s.message_id in (select value::uuid from jsonb_array_elements_text(p_input->'ids')));
 elsif p_action='request' then
  if target is null or p_owner=target or private.native_player_chat_account(target) is not true
    or private.native_player_chat_unblocked(p_owner,target) is not true
    or not exists(select from private.native_player_contacts where owner_id=p_owner and player_id=target)
    or not exists(select from private.native_player_contacts where owner_id=target and player_id=p_owner)
    or source->>'roomId'=opponent->>'roomId' or not private.score_check_captain(p_owner,source)
    or not private.score_check_captain(target,opponent) then return '{"code":"forbidden"}'; end if;
  select * into h from public.native_team_fixture_history where room_id=(source->>'roomId')::uuid
    and fixture_id=(p_input->>'fixture')::uuid for update;
  if not found or h.result_revision is null or h.result_revision is distinct from (p_input->>'revision')::uuid
    or lower(trim(h.fixture->>'opponent')) is distinct from lower(trim(opponent->>'teamName')) then return '{"code":"stale"}'; end if;
  select * into sc from private.captain_score_checks where room_id=h.room_id and fixture_id=h.fixture_id and revision=h.result_revision;
  if found then
   if sc.sender<>p_owner or sc.recipient<>target or sc.state='superseded' then return '{"code":"existing"}'; end if;
   return jsonb_build_object('code','ok','roomId',sc.chat_id,'state',sc.state,'existing',true);
  end if;
  if body is null or length(body)>2400 or body not like 'Score check requested'||chr(10)||'%' then return '{"code":"invalid"}'; end if;
  reply:=public.native_player_chats_action(p_owner,'direct',null,null,target,null,null,null);
  if reply->>'code' is distinct from 'ok' then return '{"code":"forbidden"}'; end if;
  chat:=(reply->>'roomId')::uuid;
  if not exists(select from public.internal_conversations c where c.id=chat and c.related_entity_type='player_chat'
   and private.native_player_chat_visible(c,target) and (select count(*) from public.internal_conversation_participants where conversation_id=chat)=2)
    then return '{"code":"forbidden"}'; end if;
  reply:=public.native_player_chats_action(p_owner,'send',chat,msg,null,null,body,null);
  if reply->>'messageId' is distinct from msg::text then raise exception 'Score request not sent'; end if;
  insert into private.captain_score_checks(message_id,chat_id,sender,recipient,sender_team,opponent_team,room_id,fixture_id,revision)
    values(msg,chat,p_owner,target,source,opponent,h.room_id,h.fixture_id,h.result_revision);
  return jsonb_build_object('code','ok','roomId',chat,'state','pending','existing',false);
 elsif p_action='reply' then
  if decision is null or decision not in ('confirmed','questioned') or (decision='questioned' and
    (body is null or length(trim(body)) not between 1 and 200 or body ~ '[[:cntrl:]]')) then return '{"code":"invalid"}'; end if;
  -- Lock in the same order as a score correction, then recheck the revision before posting.
  select f.* into h from public.native_team_fixture_history f join private.captain_score_checks s
    on s.room_id=f.room_id and s.fixture_id=f.fixture_id
    where s.message_id=(p_input->>'id')::uuid and s.chat_id=chat and s.recipient=p_owner for update of f;
  if not found then return '{"code":"forbidden"}'; end if;
  select s.* into sc from private.captain_score_checks s
    join public.internal_messages m on m.id=s.message_id and m.conversation_id=s.chat_id and m.deleted_at is null
    join public.internal_conversations c on c.id=s.chat_id and c.related_entity_type='player_chat'
    where s.message_id=(p_input->>'id')::uuid and s.chat_id=chat and s.recipient=p_owner
    and private.native_player_chat_visible(c,p_owner) and private.native_player_chat_unblocked(s.sender,s.recipient)
    and (select count(*) from public.internal_conversation_participants where conversation_id=chat)=2
    for update of s;
  if not found or not private.score_check_captain(sc.sender,sc.sender_team) or not private.score_check_captain(p_owner,sc.opponent_team)
   or not exists(select from private.native_player_contacts where owner_id=sc.sender and player_id=p_owner)
   or not exists(select from private.native_player_contacts where owner_id=p_owner and player_id=sc.sender)
    then return '{"code":"forbidden"}'; end if;
  if sc.revision is distinct from h.result_revision or sc.state='superseded' then return '{"code":"stale"}'; end if;
  if sc.state=decision then return '{"code":"ok"}'; end if;
  if sc.state<>'pending' then return '{"code":"stale"}'; end if;
  body:=(case when decision='confirmed' then 'Score confirmed' else 'Correction requested' end)||chr(10)||
    (sc.sender_team->>'teamName')||' vs '||(h.fixture->>'opponent')||' · '||to_char(h.match_date,'Mon DD, YYYY')||chr(10)||
    (sc.sender_team->>'teamName')||' '||h.won||'–'||h.lost||
    case when decision='questioned' then chr(10)||trim(body) else '' end;
  reply:=public.native_player_chats_action(p_owner,'send',chat,msg,null,null,body,null);
  if reply->>'messageId' is distinct from msg::text then raise exception 'Score reply not sent'; end if;
  update private.captain_score_checks set state=decision,reply_id=msg where message_id=sc.message_id;
  return '{"code":"ok"}';
 end if;
 return '{"code":"invalid"}';
end;
$$;
revoke all on function public.native_captain_score_check(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.native_captain_score_check(uuid,text,jsonb) to service_role;
commit;
