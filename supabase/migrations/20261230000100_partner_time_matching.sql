begin;
set local lock_timeout='5s';

-- One opt-in snapshot per direction on an existing private connection.
-- No calendar IDs, events, titles, locations or recurring rules are shared.
alter table private.native_player_contacts
 add column match_picks jsonb not null default '[]' check (jsonb_array_length(match_picks)<=3),
 add column match_revision uuid,
 add column match_after timestamptz;

create function private.active_partner_picks(picks jsonb)
returns text[] language sql stable set search_path='' as $$
 select array(select v->>'start' from jsonb_array_elements(picks) v
   where (v->>'start')::timestamptz>now() order by 1);
$$;
revoke all on function private.active_partner_picks(jsonb) from public,anon,authenticated,service_role;

create function public.native_partner_times(p_owner uuid,p_action text,p_player uuid default null,
 p_picks jsonb default null,p_revision uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 inbox jsonb;
 mine private.native_player_contacts;
 theirs private.native_player_contacts;
 a text[];
 b text[];
 common text[];
begin
 if p_action='inbox' then
  inbox:=public.native_player_connections(p_owner,'inbox');
  if inbox->>'code' is distinct from 'ok' or private.native_age_matches(p_owner,'adult') is not true then return inbox; end if;
  -- A contact card contains a decision prompt, never a list of times.
  return jsonb_set(inbox,'{connections,cards}',coalesce((
    select jsonb_agg(card || case when other.owner_id is null then '{}'::jsonb else
     jsonb_build_object('matching',case
      when cardinality(x)=0 and c.match_after>now() then 'paused'
      when cardinality(x)=0 then case when cardinality(y)>0 then 'invited' else 'ready' end
      when cardinality(y)=0 then 'waiting'
      when x&&y then 'matched' else 'different' end) end order by pos)
    from jsonb_array_elements(inbox#>'{connections,cards}') with ordinality visible(card,pos)
    join private.native_player_contacts c on c.owner_id=p_owner and c.player_id=(card->>'id')::uuid
    left join private.native_player_contacts other on other.owner_id=c.player_id and other.player_id=p_owner
     and private.native_age_matches(c.player_id,'adult') and private.native_player_chat_unblocked(p_owner,c.player_id)
    cross join lateral (select private.active_partner_picks(c.match_picks) x,private.active_partner_picks(other.match_picks) y) s
   ),'[]'::jsonb));
 end if;
 if p_owner is null or p_player is null or p_owner=p_player or p_action is null or
    p_action not in ('time_check','time_pick','time_stop') then return jsonb_build_object('code','invalid'); end if;
 -- Serialize the two directions in a stable order, including concurrent opt-outs.
 perform 1 from private.native_player_contacts c where
   (c.owner_id=p_owner and c.player_id=p_player) or (c.owner_id=p_player and c.player_id=p_owner)
   order by c.owner_id for update;
 select * into mine from private.native_player_contacts where owner_id=p_owner and player_id=p_player;
 select * into theirs from private.native_player_contacts where owner_id=p_player and player_id=p_owner;
 if mine.owner_id is null or theirs.owner_id is null or
    private.native_age_matches(p_owner,'adult') is not true or private.native_age_matches(p_player,'adult') is not true
    or private.native_player_chat_unblocked(p_owner,p_player) is not true then
  return jsonb_build_object('code','forbidden');
 end if;
 if p_action<>'time_check' and mine.match_revision is distinct from p_revision then
  return jsonb_build_object('code','stale');
 end if;
 if p_action='time_pick' then
  if jsonb_typeof(p_picks) is distinct from 'array' then return jsonb_build_object('code','invalid'); end if;
  if jsonb_array_length(p_picks) not between 1 and 3 or
   (select count(distinct v->>'start') from jsonb_array_elements(p_picks) v)<>jsonb_array_length(p_picks) or
   exists(select 1 from jsonb_array_elements(p_picks) v where jsonb_typeof(v)<>'object' or
     v- 'start'-'local'<>'{}'::jsonb or v->>'local' is null or
     v->>'start' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:00[.]000Z$' or
     v->>'local' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' or
     abs(extract(epoch from ((v->>'local')::timestamp-((v->>'start')::timestamptz at time zone 'UTC'))))>50400 or
     (v->>'start')::timestamptz<=now()+interval '15 minutes' or
     (v->>'start')::timestamptz>now()+interval '168 hours') then
   return jsonb_build_object('code','invalid');
  end if;
  -- Limit repeat guessing against a partner. Withdrawal never waits for cooldown.
  if mine.match_after>now() then return jsonb_build_object('code','cooldown'); end if;
  update private.native_player_contacts set match_picks=p_picks,match_revision=gen_random_uuid(),
   match_after=now()+interval '24 hours' where owner_id=p_owner and player_id=p_player returning * into mine;
 elsif p_action='time_stop' then
  update private.native_player_contacts set match_picks='[]',match_revision=gen_random_uuid()
   where owner_id=p_owner and player_id=p_player returning * into mine;
 elsif mine.match_picks<>'[]' and cardinality(private.active_partner_picks(mine.match_picks))=0 then
  update private.native_player_contacts set match_picks='[]',match_revision=gen_random_uuid()
   where owner_id=p_owner and player_id=p_player returning * into mine;
 end if;
 a:=private.active_partner_picks(mine.match_picks);
 b:=private.active_partner_picks(theirs.match_picks);
 common:=array(select s from unnest(a) s where s=any(b) order by s);
 return jsonb_build_object('code','ok','times',jsonb_build_object('id',p_player,
   'mine',a,'shared',common,'partnerIn',cardinality(b)>0,'revision',mine.match_revision,
   'retryAt',case when mine.match_after>now() then mine.match_after end));
exception when invalid_datetime_format or datetime_field_overflow then
 return jsonb_build_object('code','invalid');
end;
$$;
revoke all on function public.native_partner_times(uuid,text,uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.native_partner_times(uuid,text,uuid,jsonb,uuid) to service_role;

-- Removing a contact, blocking or losing adult access also drops existing
-- choices. Reconnecting never re-enables an old comparison.
create function private.end_partner_times() returns trigger
language plpgsql security definer set search_path='' as $$
declare a uuid; b uuid;
begin
 if tg_table_name='native_age_decisions' then
  if tg_op='UPDATE' and new.band='adult' and not new.review_required then return null; end if;
  a:=old.member;
 elsif tg_table_name='team_chat_blocks' then
  a:=new.owner_user_id; b:=new.blocked_user_id;
 else
  a:=old.owner_id; b:=old.player_id;
 end if;
 update private.native_player_contacts set match_picks='[]',match_revision=gen_random_uuid()
 where ((owner_id=a and (b is null or player_id=b)) or (player_id=a and (b is null or owner_id=b)));
 return null;
end;
$$;
revoke all on function private.end_partner_times() from public,anon,authenticated,service_role;
create trigger end_match_on_forget after delete on private.native_player_contacts
 for each row execute function private.end_partner_times();
create trigger end_match_on_block after insert on public.team_chat_blocks
 for each row execute function private.end_partner_times();
create trigger end_match_on_age after delete or update of band,review_required on private.native_age_decisions
 for each row execute function private.end_partner_times();

-- A private Skip this week or an unavailable day withdraws matching picks.
-- Undo must not opt someone back into sharing.
create function private.withdraw_partner_start() returns trigger
language plpgsql security definer set search_path='' as $$
declare c record; remaining jsonb;
begin
 for c in select player_id,match_picks from private.native_player_contacts
    where owner_id=new.player_user_id and match_picks<>'[]' for update loop
  select coalesce(jsonb_agg(p),'[]') into remaining from jsonb_array_elements(c.match_picks) p
   where not (left(p->>'local',10)=to_char(new.scheduled_date,'YYYY-MM-DD') and
    (new.scheduled_time='' or right(p->>'local',5)=new.scheduled_time));
  if remaining<>c.match_picks then
   update private.native_player_contacts set match_picks=remaining,match_revision=gen_random_uuid()
    where owner_id=new.player_user_id and player_id=c.player_id;
  end if;
 end loop;
 return null;
end;
$$;
revoke all on function private.withdraw_partner_start() from public,anon,authenticated,service_role;
create trigger withdraw_partner_start after insert or update of scheduled_date,scheduled_time,kind,availability_status
 on public.player_calendar_items for each row when (new.kind='availability' and new.availability_status='unavailable')
 execute function private.withdraw_partner_start();
commit;
