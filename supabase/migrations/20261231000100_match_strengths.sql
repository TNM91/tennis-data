begin;
set local lock_timeout='4s';
-- A single voluntary skill for the current availability reply. No access to
-- personal scores, assessments, player notes, or contact data.
create table private.native_fixture_strengths (
 room_id uuid not null,
 profile_id uuid not null,
 revision uuid not null,
 reply uuid not null,
 version uuid not null,
 skill text check (skill in ('serve','return','rally','net','movement','points')),
 primary key (room_id,profile_id),
 foreign key (room_id,profile_id) references public.native_team_fixture_replies(room_id,profile_id) on delete cascade
);
alter table private.native_fixture_strengths enable row level security;
revoke all on private.native_fixture_strengths from public,anon,authenticated,service_role;

create function private.retire_match_strength() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from private.native_fixture_strengths where room_id=old.room_id and profile_id=old.profile_id;
 return new;
end $$;
revoke all on function private.retire_match_strength() from public,anon,authenticated,service_role;
create trigger retire_match_strength after update on public.native_team_fixture_replies
 for each row when (old.operation_id is distinct from new.operation_id or old.fixture_revision is distinct from new.fixture_revision
  or old.choice is distinct from new.choice) execute function private.retire_match_strength();

create function public.native_match_strengths(
 p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,p_revision uuid,p_manager boolean,p_change jsonb
) returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 manager boolean;
 current_reply uuid;
 previous private.native_fixture_strengths%rowtype;
 item uuid;
 selected text;
 shared jsonb;
 mine jsonb;
begin
 if p_owner is null or p_revision is null or not coalesce(private.native_age_matches(p_owner,'adult'),false)
   then return '{"status":403}'; end if;
 if p_change is not null then
  perform 1 from public.internal_conversations where id=p_room for update;
 end if;
 if not exists(select from public.internal_conversations where id=p_room and status='open'
   and related_entity_type='team_room' and related_entity_id=concat_ws('__',
    btrim(regexp_replace(lower(p_team),'[^a-z0-9]+',' ','g')),
    btrim(regexp_replace(lower(p_league),'[^a-z0-9]+',' ','g')),
    btrim(regexp_replace(lower(p_flight),'[^a-z0-9]+',' ','g')))) then return '{"status":403}'; end if;
 if not exists(select from public.native_team_next_fixtures where room_id=p_room and revision=p_revision and fixture is not null)
   then return '{"status":409}'; end if;
 select bool_or(coalesce(l.team_roles,array[l.team_role]) && array['captain','co_captain']) into manager
 from public.team_profile_links l join public.internal_conversation_participants m on m.profile_id=l.profile_user_id and m.conversation_id=p_room
 where l.profile_user_id=p_owner and l.team_name=p_team and l.league_name=p_league and l.flight=p_flight
   and l.source_type in ('manual_invite','tiq_entry') and l.status='accepted' and l.archived_at is null
   and not exists(select from public.team_room_member_removals r where r.conversation_id=p_room and r.profile_id=p_owner);
 if manager is null then return '{"status":403}'; end if;
 if p_change is not null then
  item:=(p_change->>'id')::uuid;
  selected:=p_change->>'skill';
  if item is null or not (p_change ? 'skill' and p_change ? 'expected') or selected not in ('serve','return','rally','net','movement','points')
     then return '{"status":400}'; end if;
  select operation_id into current_reply from public.native_team_fixture_replies
    where room_id=p_room and profile_id=p_owner and fixture_revision=p_revision and choice='in' for update;
  if current_reply is null or current_reply is distinct from (p_change->>'reply')::uuid then return '{"status":409}'; end if;
  select * into previous from private.native_fixture_strengths where room_id=p_room and profile_id=p_owner for update;
  if previous.version=item then
   if previous.skill is distinct from selected then return '{"status":409}'; end if;
  else
   if previous.version is distinct from (p_change->>'expected')::uuid then return '{"status":409}'; end if;
   insert into private.native_fixture_strengths(room_id,profile_id,revision,reply,version,skill)
    values(p_room,p_owner,p_revision,current_reply,item,selected)
    on conflict(room_id,profile_id) do update set version=excluded.version,skill=excluded.skill,revision=excluded.revision,reply=excluded.reply;
  end if;
  return jsonb_build_object('status',200,'version',item,'skill',selected);
 end if;
 select jsonb_build_object('reply',r.operation_id,'version',s.version,'skill',s.skill) into mine
 from public.native_team_fixture_replies r left join private.native_fixture_strengths s
  on s.room_id=r.room_id and s.profile_id=r.profile_id and s.reply=r.operation_id and s.revision=r.fixture_revision
 where r.profile_id=p_owner and r.room_id=p_room and r.fixture_revision=p_revision and r.choice='in';
 if manager and p_manager then
  select jsonb_agg(jsonb_build_object('id',s.profile_id,'skill',s.skill,'reply',s.reply)) into shared
  from private.native_fixture_strengths s join public.native_team_fixture_replies r
   on r.room_id=s.room_id and r.profile_id=s.profile_id and r.operation_id=s.reply and r.fixture_revision=s.revision
  where s.room_id=p_room and s.revision=p_revision and r.choice='in' and s.skill is not null
   and private.native_age_matches(s.profile_id,'adult')
   and exists(select from public.team_profile_links l where l.profile_user_id=s.profile_id
    and l.team_name=p_team and l.league_name=p_league and l.flight=p_flight
    and l.source_type in ('manual_invite','tiq_entry') and l.status='accepted' and l.archived_at is null)
   and not exists(select from public.team_room_member_removals m where m.conversation_id=p_room and m.profile_id=s.profile_id);
 end if;
 return jsonb_build_object('status',200,'mine',mine,'shared',coalesce(shared,'[]'::jsonb));
exception when invalid_text_representation then return '{"status":400}';
end $$;
revoke all on function public.native_match_strengths(uuid,uuid,text,text,text,uuid,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.native_match_strengths(uuid,uuid,text,text,text,uuid,boolean,jsonb) to service_role;
commit;
