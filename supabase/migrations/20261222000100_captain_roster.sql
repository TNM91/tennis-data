begin;
set local lock_timeout='5s';

-- Private planning records only. Membership remains an explicit invitation and acceptance.
create table private.captain_roster (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null,
  added_by uuid not null,
  player text not null check (length(btrim(player)) between 1 and 100),
  position_label text not null check (length(position_label)<=60),
  email text not null check (length(email)<=254),
  phone text not null check (length(phone)<=32),
  foreign key(room_id,added_by) references public.internal_conversation_participants(conversation_id,profile_id) on delete cascade
);
create unique index captain_roster_name on private.captain_roster(room_id,lower(regexp_replace(btrim(player),'[[:space:]]+',' ','g')));
create unique index captain_roster_email on private.captain_roster(room_id,lower(email)) where email<>'';
alter table private.captain_roster enable row level security;
revoke all on private.captain_roster from public,anon,authenticated,service_role;

create function public.captain_roster_action(p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,p_change jsonb)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
  op text:=p_change->>'kind';
  names text[];
begin
  if op is null or op not in ('list','remove','add') then return '400'; end if;
  perform 1 from public.internal_conversations where id=p_room and status='open'
    and related_entity_type='team_room' and related_entity_id=concat_ws('__',
    btrim(regexp_replace(lower(p_team),'[^a-z0-9]+',' ','g')),
    btrim(regexp_replace(lower(p_league),'[^a-z0-9]+',' ','g')),
    btrim(regexp_replace(lower(p_flight),'[^a-z0-9]+',' ','g'))) for update;
  if not found then return '403'; end if;
  perform 1 from public.internal_conversation_participants m
    join public.team_profile_links l on l.profile_user_id=m.profile_id
    where m.conversation_id=p_room and m.profile_id=p_owner
    and l.team_name=p_team and l.league_name=p_league and l.flight=p_flight and l.status='accepted'
    and l.archived_at is null and l.source_type in ('manual_invite','tiq_entry')
    and (case when cardinality(l.team_roles)>0 then l.team_roles else array[l.team_role] end)
      && array['captain','co_captain']::text[]
    and not exists(select from public.team_room_member_removals r where r.conversation_id=p_room and r.profile_id=p_owner)
    for share of m,l;
  if not found then return '403'; end if;

  select array(
    select coalesce(nullif(left(btrim(regexp_replace(p.message_display_name,'[[:cntrl:]]','','g')),100),''),'Teammate '||upper(right(p.id::text,4)))
    from public.internal_conversation_participants m join public.profiles p on p.id=m.profile_id
    where m.conversation_id=p_room and exists(select from public.team_profile_links l where l.profile_user_id=m.profile_id
      and l.team_name=p_team and l.league_name=p_league and l.flight=p_flight and l.status='accepted'
      and l.archived_at is null and l.source_type in ('manual_invite','tiq_entry'))
    and not exists(select from public.team_room_member_removals r where r.conversation_id=p_room and r.profile_id=m.profile_id)
    order by 1
  ) into names;

  if op='add' then
    if p_change->'confirmed' is distinct from 'true'::jsonb or jsonb_typeof(p_change->'players') is distinct from 'array'
      then return '400'; end if;
    if jsonb_array_length(p_change->'players') not between 1 and 150 then return '400'; end if;
    if (select count(*) from private.captain_roster where room_id=p_room)+jsonb_array_length(p_change->'players')>150
      or exists(select from jsonb_array_elements(p_change->'players') item join unnest(names) n
        on lower(regexp_replace(n,'[[:space:]]+',' ','g'))=lower(regexp_replace(btrim(item->>'player'),'[[:space:]]+',' ','g')))
      then return '409'; end if;
    insert into private.captain_roster(room_id,added_by,player,position_label,email,phone)
      select p_room,p_owner,item->>'player',item->>'role',item->>'email',item->>'phone'
      from jsonb_array_elements(p_change->'players') item;
  elsif op='remove' then
    delete from private.captain_roster where room_id=p_room and id=(p_change->>'id')::uuid;
    if not found then return '409'; end if;
  end if;

  return jsonb_build_object('joined',names,'contacts',coalesce((
    select jsonb_agg(jsonb_build_object('id',id,'player',player,'role',position_label,'email',email,'phone',phone)
      order by lower(player)) from private.captain_roster where room_id=p_room),'[]'::jsonb));
exception
  when unique_violation then return '409';
  when not_null_violation or check_violation or invalid_text_representation then return '400';
end $$;
revoke all on function public.captain_roster_action(uuid,uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.captain_roster_action(uuid,uuid,text,text,text,jsonb) to service_role;
commit;
