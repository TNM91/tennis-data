begin;

-- Private coaching closes to unscreened pairs later than the original
-- chat cutoff. Freeze just that gap. Never advance the other room types.
alter table private.native_safety_cutoff
  add column coach_before_at timestamptz not null default now();

create or replace function public.native_prior_chat_safety(p_owner uuid,p_action text,p_message uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  post public.internal_messages;
  cutoff timestamptz;
  coach_cutoff timestamptz;
  denied constant jsonb:='{"code":"unavailable"}';
begin
  if not exists(select 1 from auth.users where id=p_owner and email_confirmed_at is not null)
    or p_action is null or p_action not in ('read','report','block','report_block','leave')
    or private.native_age_matches(p_owner,'adult') then return denied; end if;
  -- An unscreened account gets only the old list. After screening, allow
  -- direct coaching history up to the earlier of screening and rollout.
  -- Keep the historical list intact for accounts screened before rollout.
  select s.before_at,case when a.member is null then s.before_at
    else greatest(s.before_at,least(s.coach_before_at,a.recorded_at)) end
    into cutoff,coach_cutoff
    from private.native_safety_cutoff s
    left join private.native_age_decisions a on a.member=p_owner
    where s.singleton;
  if p_action='read' then
    return jsonb_build_object('code','ok','items',coalesce((
     select jsonb_agg(jsonb_build_object('id',r.id,'name',private.native_player_chat_name(r.sender_user_id),
      'when',r.created_at,'canLeave',r.can_leave,'blocked',exists(select 1 from public.team_chat_blocks b where b.owner_user_id=p_owner and b.blocked_user_id=r.sender_user_id),
      'reported',exists(select 1 from public.team_chat_reports t where t.reporter_user_id=p_owner and t.message_id=r.id and t.reason='youth_safety')) order by r.created_at desc,r.id)
     from (
       select m.id,m.created_at,m.sender_user_id,c.related_entity_type='player_group' and c.created_by_user_id<>p_owner as can_leave
       from public.internal_conversation_participants p join public.internal_conversations c on c.id=p.conversation_id
        join public.internal_messages m on m.conversation_id=c.id
       where p.profile_id=p_owner and m.created_at>=p.created_at and m.created_at<
       case when c.related_entity_type='coach_student' and c.conversation_type='direct'
            then coach_cutoff else cutoff end and m.deleted_at is null
         and c.related_entity_type in ('player_group','player_chat','coach_student','team_room','team_room_chat')
         and m.sender_user_id<>p_owner and m.message_kind='message'
       order by m.created_at desc,m.id limit 60
     ) r
    ),'[]'::jsonb));
  end if;
  select m.* into post from public.internal_messages m
    join public.internal_conversation_participants p on p.conversation_id=m.conversation_id and p.profile_id=p_owner
    join public.internal_conversations c on c.id=m.conversation_id
   where m.id=p_message and m.message_kind='message' and m.sender_user_id<>p_owner
     and m.created_at>=p.created_at and m.created_at<
       case when c.related_entity_type='coach_student' and c.conversation_type='direct'
            then coach_cutoff else cutoff end and m.deleted_at is null
     and c.related_entity_type in ('player_group','player_chat','coach_student','team_room','team_room_chat')
   for share of m,p;
  if not found then return denied; end if;
  if p_action='leave' then
    delete from public.internal_conversation_participants p using public.internal_conversations c
      where p.profile_id=p_owner and p.conversation_id=post.conversation_id and c.id=p.conversation_id
        and c.related_entity_type='player_group' and c.created_by_user_id<>p_owner;
    if not found then return denied; end if;
  end if;
  if p_action in ('report','report_block') then
    insert into public.team_chat_reports as prior(reporter_user_id,message_id,conversation_id,reported_user_id,reason,message_body)
      values(p_owner,post.id,post.conversation_id,post.sender_user_id,'youth_safety',left(post.body,2400))
      on conflict (reporter_user_id,message_id) do update set reason='youth_safety',status='open',reviewed_at=null,reviewed_by=null
        where prior.reason<>'youth_safety';
  end if;
  if p_action in ('block','report_block') then
    insert into public.team_chat_blocks(owner_user_id,blocked_user_id) values(p_owner,post.sender_user_id) on conflict do nothing;
  end if;
  return jsonb_build_object('code','ok');
end;
$$;
revoke all on function public.native_prior_chat_safety(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.native_prior_chat_safety(uuid,text,uuid) to service_role;
commit;
