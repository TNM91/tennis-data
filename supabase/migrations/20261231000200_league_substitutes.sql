begin;
set local lock_timeout = '5s';

-- A request reserves neither a place on court nor a season entry. Only the
-- coordinator's decision can change a fixture. Never store a bearer link.
create table private.league_sub_requests (
  id uuid primary key default gen_random_uuid(),
  league text not null references public.tiq_leagues(id) on delete cascade,
  fixture uuid references public.tiq_league_schedule_items(id) on delete cascade,
  weekly uuid references public.tiq_league_weekly_sessions(id) on delete cascade,
  seat text not null, revision text not null, starts timestamptz not null,
  place jsonb not null,
  manager uuid not null references public.profiles(id) on delete cascade,
  sender uuid not null references public.profiles(id) on delete cascade,
  outgoing uuid references public.profiles(id) on delete set null,
  target uuid references public.profiles(id) on delete cascade,
  channel text not null check (channel in ('contact','league','pool','link')),
  secret_hash text unique, volunteer boolean not null default false,
  label text, entry_id uuid,
  state text not null default 'invited' check(state in ('invited','review','approved','declined','cancelled','changed')),
  created timestamptz not null default now(), changed timestamptz not null default now(),
  check(num_nonnulls(fixture,weekly)=1),
  check(target is distinct from sender)
);
create unique index league_sub_pending_seat on private.league_sub_requests(coalesce(fixture,weekly),seat)
  where state in ('invited','review');
create index league_sub_sender on private.league_sub_requests(sender,created);
create index league_sub_manager on private.league_sub_requests(manager,changed);
create index league_sub_target on private.league_sub_requests(target,starts);
create table private.league_sub_pool (
  league text not null references public.tiq_leagues(id) on delete cascade,
  member uuid not null references public.profiles(id) on delete cascade,
  manager uuid not null references public.profiles(id) on delete cascade,
  primary key(league,member)
);
create table private.league_sub_notices (
  notice uuid primary key references public.internal_notifications(id) on delete cascade,
  request_id uuid not null references private.league_sub_requests(id) on delete cascade
);
alter table private.league_sub_requests enable row level security;
alter table private.league_sub_pool enable row level security;
alter table private.league_sub_notices enable row level security;
revoke all on private.league_sub_requests,private.league_sub_pool,private.league_sub_notices from public,anon,authenticated,service_role;

-- A guest can confirm and report this specific match. They are never inserted
-- into the season entry table, nor eligible as a regular in the sub picker.
alter function private.native_league_schedule_roster(text,text) rename to league_regular_roster;
create function private.native_league_schedule_roster(p_league text, p_format text)
returns table(id uuid,name text,submitter uuid) language sql stable set search_path='' as $$
  select * from private.league_regular_roster(p_league,p_format)
  union all
  select distinct r.entry_id,r.label,r.target from private.league_sub_requests r
  join public.tiq_league_schedule_items f on f.id=r.fixture and f.league_id=r.league
    and r.entry_id::text in (f.participant_a_id,f.participant_b_id)
  where p_format='individual' and r.league=p_league and r.state='approved'
    and exists(select from private.league_sub_requests root where root.id=r.entry_id and root.entry_id=root.id
      and root.target=r.target and root.league=r.league and root.state='approved')
$$;

-- Do not let the ordinary scheduler put a match-only guest on another court.
create function private.league_sub_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.league_format='individual' and exists (
    select 1 from unnest(array[new.participant_a_id,new.participant_b_id]) x
    where exists(select from private.league_sub_requests r where r.id::text=x)
      and not exists(select from private.league_sub_requests r where r.entry_id::text=x
        and r.fixture=new.id and r.league=new.league_id and r.state='approved'
        and (case r.seat when 'a' then new.participant_a_id else new.participant_b_id end)=x)
  ) then raise exception 'Guest is approved for a different match'; end if;
  return new;
end $$;
create trigger league_sub_guard before insert or update of participant_a_id,participant_b_id,league_id
  on public.tiq_league_schedule_items for each row execute function private.league_sub_guard();

create function private.league_sub_allowed(ids uuid[]) returns boolean language sql stable set search_path='' as $$
  with people as (select distinct id from unnest(ids) id where id is not null)
  select not exists(select 1 from people p where private.native_age_matches(p.id,'adult') is not true
    or private.native_player_chat_account(p.id) is not true)
  and not exists(select 1 from people a join people b on a.id<b.id
    where private.native_player_chat_unblocked(a.id,b.id) is not true)
$$;

-- Match identities come from approved entries, never a typed name or a
-- weekly public RSVP token. Unlinked weekly spots are manager-only.
create function private.league_sub_slots(l public.tiq_leagues)
returns table(match uuid,seat text,person uuid,player text,revision text,starts timestamptz,
  mins int,court text,venue text,weekly boolean,competitors uuid[])
language sql stable set search_path='' as $$
  with roster as materialized (select * from private.native_league_schedule_roster(l.id,'individual')),
  singles as (
    select f.id,side.pos,side.member,side.label,o.match_digest,
      (f.scheduled_date+f.scheduled_time) at time zone coalesce(nullif(l.schedule_time_zone,''),'America/Chicago'),
      o.duration_minutes,o.court,f.facility,false,array[a.submitter,b.submitter]
    from public.tiq_league_schedule_items f
    join private.native_league_match_operations o on o.match_id=f.id and o.match_version=f.updated_at
      and o.original_fixture is null and o.match_digest=private.native_league_fixture_digest(f)
    join roster a on a.id::text=f.participant_a_id and a.name=f.participant_a_name
    join roster b on b.id::text=f.participant_b_id and b.name=f.participant_b_name
    cross join lateral (values ('a',a.submitter,a.name),('b',b.submitter,b.name)) side(pos,member,label)
    where f.league_id=l.id and f.scheduled_date>=current_date-1 and f.status='coordinator_set'
      and private.native_published_league_id(l.id) and private.native_published_league_fixture(l,f)
      and not exists(select from private.native_league_scorecards sc where sc.match_id=f.id)
      and not exists(select from public.tiq_individual_league_results sc where sc.schedule_item_id=f.id)
  ), doubles as (
    select w.id,'court-'||(c->>'courtNumber')||'-'||p.n,linked.member,p.label,
      encode(sha256(convert_to(jsonb_build_array(w.id,w.play_on,c,l.default_facility,l.schedule_time_zone)::text,'UTF8')),'hex'),
      (w.play_on+(c->>'startTime')::time) at time zone coalesce(nullif(l.schedule_time_zone,''),'America/Chicago'),
      90,c->>'courtNumber',l.default_facility,true,array(select x.submitter from roster x where c->'players' ? x.name)
    from public.tiq_league_weekly_sessions w
    cross join lateral jsonb_array_elements(case when jsonb_typeof(w.assignments)='array' then w.assignments else '[]'::jsonb end) c
    cross join lateral jsonb_array_elements_text(c->'players') with ordinality p(label,n)
    cross join lateral (select case when count(*)=1 then (array_agg(x.submitter))[1] end as member
      from (select x.submitter from roster x where lower(x.name)=lower(p.label)
        union select z.target from private.league_sub_requests z where z.weekly=w.id and z.state='approved'
          and z.place->>'court'=c->>'courtNumber' and z.label=p.label) x) linked
    where l.individual_competition_format='weekly_rotating_doubles' and w.league_id=l.id and w.status='published'
      and w.created_by_user_id=l.created_by_user_id and w.play_on>=current_date-1
      and w.roster ? p.label and (select count(*) from jsonb_array_elements_text(w.roster) z where lower(z)=lower(p.label))=1 and jsonb_array_length(c->'players')=4 and jsonb_array_length(c->'sets')=3
      and c->>'startTime' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      and not exists(select from public.tiq_league_weekly_set_results sc where sc.session_id=w.id and sc.court_number::text=c->>'courtNumber')
      and not exists(select from public.tiq_league_weekly_score_submissions sc where sc.session_id=w.id and sc.court_number::text=c->>'courtNumber')
  )
  select * from singles union all select * from doubles
$$;

create function private.league_sub_busy(member_id uuid, start_at timestamptz, minutes int, session_id uuid)
returns boolean language sql stable set search_path='' as $$
  select exists (
    select from public.tiq_league_schedule_items f join public.tiq_leagues l on l.id=f.league_id
    left join private.native_league_match_operations o on o.match_id=f.id and o.match_version=f.updated_at
    cross join lateral private.native_league_schedule_roster(l.id,'individual') x
    cross join lateral (select (f.scheduled_date+f.scheduled_time) at time zone coalesce(nullif(l.schedule_time_zone,''),'America/Chicago') as t) v
    where f.league_format='individual' and f.status in ('confirmed','coordinator_set')
      and f.scheduled_date between start_at::date-2 and start_at::date+2
      and x.submitter=member_id and x.id::text in (f.participant_a_id,f.participant_b_id)
      and v.t<start_at+make_interval(mins=>minutes) and v.t+make_interval(mins=>coalesce(o.duration_minutes,90))>start_at
  ) or exists (
    select from public.tiq_league_weekly_sessions w join public.tiq_leagues l on l.id=w.league_id
    cross join lateral jsonb_array_elements(case when jsonb_typeof(w.assignments)='array' then w.assignments else '[]'::jsonb end) c
    where w.status='published' and w.play_on between start_at::date-2 and start_at::date+2
      and (w.id=session_id or ((w.play_on+(c->>'startTime')::time) at time zone coalesce(nullif(l.schedule_time_zone,''),'America/Chicago'),
        interval '90 minutes') overlaps (start_at,make_interval(mins=>minutes)))
      and (exists(select from private.league_regular_roster(w.league_id,'individual') x where x.submitter=member_id and c->'players' ? x.name)
        or exists(select from private.league_sub_requests r where r.weekly=w.id and r.state='approved'
          and r.target=member_id and c->'players' ? r.label))
  )
$$;

create function private.league_sub_notice(q private.league_sub_requests,actor uuid,people uuid[],heading text)
returns void language plpgsql set search_path='' as $$
declare person uuid; nid uuid;
begin
  for person in select distinct x from unnest(people) x where x<>actor loop
    if private.league_sub_allowed(array[actor,person]) and not exists(select from public.internal_notification_preferences p
      where p.profile_id=person and not p.schedule_alerts_enabled) then
      insert into public.internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href)
      values(person,actor,'schedule',heading,'Open League subs for match details.','/explore/leagues/tiq/sub-invite') returning id into nid;
      insert into private.league_sub_notices values(nid,q.id);
    end if;
  end loop;
end $$;

create function private.league_sub_updates()
returns table(id uuid,recipient_profile_id uuid,notification_type text,title text,body text,href text,
 conversation_id uuid,schedule_event_id uuid,read_at timestamptz,created_at timestamptz)
language sql stable security definer set search_path='' as $$
  select n.id,n.recipient_profile_id,n.notification_type,n.title,n.body,n.href,n.conversation_id,n.schedule_event_id,n.read_at,n.created_at
  from public.internal_notifications n join private.league_sub_notices t on t.notice=n.id
  join private.league_sub_requests r on r.id=t.request_id
  where n.recipient_profile_id=(select auth.uid()) and n.href='/explore/leagues/tiq/sub-invite'
    and n.notification_type='schedule' and private.league_sub_allowed(array[n.actor_user_id,n.recipient_profile_id])
$$;
do $view$
declare definition text:=rtrim(pg_get_viewdef('public.native_first_party_updates'::regclass),';'||chr(10)||' ');
begin
 execute 'create or replace view public.native_first_party_updates with (security_invoker=true) as '
   ||definition||' union all select * from private.league_sub_updates()';
end $view$;

create function private.league_sub_names(names jsonb, old_label text, new_label text)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_agg(case when v=old_label then new_label else v end order by n)
    from jsonb_array_elements_text(names) with ordinality x(v,n)
$$;

-- Called only after re-checking both consent and the locked court revision.
create function private.league_sub_apply(q private.league_sub_requests)
returns void language plpgsql set search_path='' as $$
declare
  w public.tiq_league_weekly_sessions; f public.tiq_league_schedule_items;
  o private.native_league_match_operations; new_plan jsonb; old_label text:=q.place->>'player';
begin
  if q.weekly is not null then
    select * into strict w from public.tiq_league_weekly_sessions where id=q.weekly;
    select jsonb_agg(case when c->>'courtNumber'=q.place->>'court' then c||jsonb_build_object(
      'players',private.league_sub_names(c->'players',old_label,q.label),
      'sets',(select jsonb_agg(m||jsonb_build_object(
        'sideA',private.league_sub_names(m->'sideA',old_label,q.label),
        'sideB',private.league_sub_names(m->'sideB',old_label,q.label)) order by k)
        from jsonb_array_elements(c->'sets') with ordinality sets(m,k))) else c end order by n)
      into new_plan from jsonb_array_elements(w.assignments) with ordinality courts(c,n);
    -- The existing weekly_plan_change trigger checks scores and writes the revision.
    update public.tiq_league_weekly_sessions set assignments=new_plan,
      roster=private.league_sub_names(w.roster,old_label,q.label),updated_at=clock_timestamp() where id=w.id;
    update public.tiq_league_weekly_plan_revisions set actor_user_id=q.manager
      where session_id=w.id and before_plan=w.assignments and after_plan=new_plan and created_at=now() and actor_user_id is null;
    update public.tiq_league_weekly_change_requests set status='resolved'
      where session_id=w.id and player_name=old_label and status='pending';
    insert into public.tiq_league_weekly_responses(session_id,player_name,response_status)
      values(w.id,old_label,'out'),(w.id,q.label,'in')
      on conflict(session_id,player_name) do update set response_status=excluded.response_status,responded_at=now();
  else
    select op.* into strict o from private.native_league_match_operations op join public.tiq_league_schedule_items x
      on x.id=op.match_id and x.updated_at=op.match_version where x.id=q.fixture and op.match_digest=q.revision;
    update public.tiq_league_schedule_items set
      participant_a_id=case when q.seat='a' then q.entry_id::text else participant_a_id end,
      participant_a_name=case when q.seat='a' then q.label else participant_a_name end,
      participant_b_id=case when q.seat='b' then q.entry_id::text else participant_b_id end,
      participant_b_name=case when q.seat='b' then q.label else participant_b_name end,
      updated_at=clock_timestamp(),updated_by_user_id=q.manager
      where id=q.fixture returning * into strict f;
    insert into private.native_league_match_operations(request_id,match_id,request_digest,match_version,match_digest,
      venue_id,court,duration_minutes,original_fixture,rescheduled)
      values(q.id,f.id,q.revision,f.updated_at,private.native_league_fixture_digest(f),
        o.venue_id,o.court,o.duration_minutes,o.original_fixture,true);
  end if;
end $$;

create function private.league_sub_places(actor uuid, scope_id text)
returns table(league text,match uuid,seat text,person uuid,revision text,starts timestamptz,
 mins int,weekly boolean,competitors uuid[],place jsonb)
language sql stable set search_path='' as $$
  with eligible as materialized (
    select l.* from public.tiq_leagues l where l.league_format='individual' and l.season_status='active'
      and (l.id=scope_id or scope_id is null)
      and ((l.is_public and private.native_published_league_id(l.id)) or l.individual_competition_format='weekly_rotating_doubles')
      and (l.created_by_user_id=actor
        or exists(select from public.tiq_player_league_entries e where e.league_id=l.id and e.created_by_user_id=actor and e.entry_status='active')
        or exists(select from private.league_sub_requests r where r.league=l.id and r.target=actor and r.state='approved'))
  )
  select l.id,s.match,s.seat,s.person,s.revision,s.starts,s.mins,s.weekly,s.competitors,
    jsonb_build_object('league',l.id,'title',l.league_name,'match',s.match,'seat',s.seat,
      'revision',s.revision,'starts',s.starts,'zone',coalesce(nullif(l.schedule_time_zone,''),'America/Chicago'),
      'court',s.court,'venue',s.venue,'player',s.player,'weekly',s.weekly,'manager',l.created_by_user_id=actor)
    from eligible l cross join lateral private.league_sub_slots(l) s
    where s.starts>now() and actor in (l.created_by_user_id,s.person)
      and private.league_sub_allowed(array[actor,l.created_by_user_id,s.person])
$$;

create function public.native_league_subs(p_actor uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  act text:=p_data->>'action'; scope_id text:=p_data->>'league'; q private.league_sub_requests;
  l public.tiq_leagues; spot record; reg record; target_id uuid; choice text:=p_data->>'channel';
   candidate_label text; candidate_entry uuid; options jsonb;
  managers uuid[]; hash_value text:=p_data->>'digest'; sid uuid; seat_key text;
begin
  if p_actor is null or not private.league_sub_allowed(array[p_actor]) then return '{"code":"adult"}'; end if;
  if act='inbox' then
    return jsonb_build_object('code','ok',
      'slots',(select coalesce(jsonb_agg(j.place order by j.starts,j.seat),'[]') from (
        select * from private.league_sub_places(p_actor,scope_id) order by starts,seat limit 150) j),
      'requests',(select coalesce(jsonb_agg(item order by stamp desc),'[]') from (
        select r.changed stamp, jsonb_build_object('id',r.id,'place',r.place-'revision'-'manager',
          'state',case when r.state='approved' and r.starts>now() and (
            (r.fixture is not null and not exists(select from public.tiq_league_schedule_items f
              where f.id=r.fixture and f.status in ('coordinator_set','confirmed','completed')
                and r.entry_id::text=case r.seat when 'a' then f.participant_a_id else f.participant_b_id end
                and r.starts=(f.scheduled_date+f.scheduled_time) at time zone coalesce(nullif(x.schedule_time_zone,''),'America/Chicago')
                and f.facility=r.place->>'venue'))
            or (r.weekly is not null and not exists(select from public.tiq_league_weekly_sessions w
              cross join lateral jsonb_array_elements(w.assignments) c where w.id=r.weekly and w.status in ('published','completed')
              and c->>'courtNumber'=r.place->>'court' and c->'players' ? r.label
              and r.starts=(w.play_on+(c->>'startTime')::time) at time zone coalesce(nullif(x.schedule_time_zone,''),'America/Chicago')
              and x.default_facility=r.place->>'venue'))) then 'changed'
            when r.state in ('invited','review') and (r.starts<=now() or not exists(
            select 1 from private.league_sub_slots(x) ss where ss.match=coalesce(r.fixture,r.weekly)
              and ss.revision=r.revision and ss.seat=r.seat and ss.person is not distinct from r.outgoing
              and ss.starts=r.starts)) then 'changed' else r.state end,
          'manager',r.manager=p_actor,'sender',r.sender=p_actor,'recipient',coalesce(r.target=p_actor,false),
          'from',private.native_player_chat_name(r.sender),'to',case when r.target is not null then coalesce(r.label,private.native_player_chat_name(r.target)) end,
          'volunteer',r.volunteer,'channel',r.channel) item
        from private.league_sub_requests r join public.tiq_leagues x on x.id=r.league and x.created_by_user_id=r.manager
        where (r.league=scope_id or scope_id is null) and x.season_status='active'
          and (p_actor in (r.sender,r.target,r.outgoing,r.manager))
          and (r.starts>now() or r.changed>now()-interval '7 days')
          and private.league_sub_allowed(array[r.sender,r.manager,r.target,r.outgoing])
        order by r.changed desc limit 120) messages),
      'pool',(select coalesce(jsonb_agg(jsonb_build_object('league',v.league,'title',x.league_name,
        'member',v.member,'name',private.native_player_chat_name(v.member),'self',v.member=p_actor)),'[]')
        from private.league_sub_pool v join public.tiq_leagues x on x.id=v.league and v.manager=x.created_by_user_id
        where (scope_id is null or scope_id=v.league) and p_actor in (v.member,v.manager)
          and private.league_sub_allowed(array[v.manager,v.member]) and x.season_status='active'));
  end if;
  if act='remove' then
    delete from private.league_sub_pool v where v.league=scope_id and v.member=(p_data->>'member')::uuid
      and (v.member=p_actor or (v.manager=p_actor and exists(select from public.tiq_leagues x where x.id=v.league and x.created_by_user_id=p_actor)));
    if not found then return '{"code":"missing"}'; end if;
    return '{"code":"ok"}';
  end if;
  if act in ('preview','reply','cancel','decide') then
    select * into q from private.league_sub_requests r where
      case when hash_value is not null then r.secret_hash=hash_value and r.channel='link' and act in ('preview','reply')
        else r.id=(p_data->>'id')::uuid and p_actor in (r.sender,r.manager,r.target,r.outgoing) end;
    if not found then return '{"code":"missing"}'; end if;
    scope_id:=q.league; sid:=coalesce(q.fixture,q.weekly);seat_key:=q.seat;
  elsif act in ('options','ask') then
    sid:=(p_data->>'match')::uuid;seat_key:=p_data->>'seat';
  else return '{"code":"invalid"}'; end if;

  -- Match scheduler takes the same league lock. Re-read the request, court,
  -- score lock, adult status and conflict checks after acquiring it.
  select * into l from public.tiq_leagues where id=scope_id and league_format='individual' and season_status='active'
    and ((is_public and private.native_published_league_id(id)) or individual_competition_format='weekly_rotating_doubles') for update;
  if not found then return '{"code":"missing"}'; end if;
  if q.id is not null then
    select * into q from private.league_sub_requests r where r.id=q.id and r.manager=l.created_by_user_id
      and r.state in ('invited','review') and (hash_value is null or r.secret_hash=hash_value) for update;
    if not found then return '{"code":"stale"}'; end if;
    if act='cancel' then
      if p_actor not in (q.manager,q.sender) and p_actor is distinct from q.target and p_actor is distinct from q.outgoing then return '{"code":"missing"}'; end if;
      update private.league_sub_requests set state='cancelled',secret_hash=null,changed=now() where id=q.id;
      perform private.league_sub_notice(q,p_actor,array[q.sender,q.target,q.manager,q.outgoing],'Sub request closed');
      return '{"code":"ok"}';
    end if;
  end if;
  perform 1 from public.tiq_player_league_entries e where e.league_id=l.id order by e.id for share;
  perform 1 from public.tiq_league_schedule_items f where f.id=sid and f.league_id=l.id for update;
  perform 1 from public.tiq_league_weekly_sessions w where w.id=sid and w.league_id=l.id for update;
  select * into spot from private.league_sub_places(coalesce(q.sender,p_actor),l.id) s where s.match=sid and s.seat=seat_key;
  if not found or spot.starts<=clock_timestamp() or spot.revision is distinct from coalesce(q.revision,p_data->>'revision')
     or (q.id is not null and (spot.starts<>q.starts or spot.person is distinct from q.outgoing or spot.place<>q.place))
     then return '{"code":"stale"}'; end if;
  managers:=array[l.created_by_user_id,spot.person,coalesce(q.sender,p_actor)]||spot.competitors;
  if act in ('options','ask') then
    if act='options' or choice<>'link' then
      with candidates as (
        select c.player_id member,'contact' kind,private.native_player_chat_name(c.player_id) label from private.native_player_contacts c where c.owner_id=p_actor
        union all select e.submitter,'league',e.name from private.league_regular_roster(l.id,'individual') e
        union all select v.member,'pool',private.native_player_chat_name(v.member) from private.league_sub_pool v
          where v.league=l.id and v.manager=p_actor
      )
      select coalesce(jsonb_agg(jsonb_build_object('id',x.member,'channel',x.kind,'name',x.label) order by x.label),'[]') into options
      from candidates x where x.member<>p_actor and x.member is distinct from spot.person and x.member<>l.created_by_user_id
        and not exists(select from unnest(spot.competitors) z where z=x.member)
        and (act='options' or (x.member=(p_data->>'target')::uuid and x.kind=choice))
        and private.league_sub_allowed(managers||x.member)
        and not private.league_sub_busy(x.member,spot.starts,spot.mins,case when spot.weekly then sid end);
      if act='options' then return jsonb_build_object('code','ok','people',options); end if;
      if jsonb_array_length(options)<>1 then return '{"code":"unavailable"}'; end if;
      target_id:=(options->0->>'id')::uuid;
    elsif hash_value is null or hash_value!~'^[0-9a-f]{64}$' then return '{"code":"invalid"}'; end if;
    update private.league_sub_requests r set state='changed',secret_hash=null,changed=now()
      where coalesce(r.fixture,r.weekly)=sid and r.seat=seat_key and r.state in ('invited','review')
        and (r.revision<>spot.revision or r.manager<>l.created_by_user_id or r.outgoing is distinct from spot.person
          or not private.league_sub_allowed(array[r.sender,r.manager,r.target,r.outgoing]));
    if exists(select from private.league_sub_requests r where coalesce(r.fixture,r.weekly)=sid and r.seat=seat_key and r.state in ('invited','review'))
      then return '{"code":"pending"}'; end if;
    perform pg_advisory_xact_lock(hashtextextended('league-sub-'||p_actor::text,0));
    if (select count(*) from private.league_sub_requests r where r.sender=p_actor and r.created>now()-interval '1 hour')>=24
      or exists(select from private.league_sub_requests r where r.sender=p_actor and r.target=target_id and r.created>now()-interval '10 minutes')
      then return '{"code":"rate_limited"}'; end if;
    insert into private.league_sub_requests(league,fixture,weekly,seat,revision,starts,place,manager,sender,outgoing,target,channel,secret_hash)
      values(l.id,case when not spot.weekly then sid end,case when spot.weekly then sid end,spot.seat,spot.revision,
      spot.starts,spot.place,l.created_by_user_id,p_actor,spot.person,target_id,choice,hash_value) returning * into q;
    perform private.league_sub_notice(q,p_actor,array[target_id],'Can you sub?');
    return jsonb_build_object('code','ok','id',q.id);
  end if;

  target_id:=coalesce(q.target,p_actor);
  if (act='decide' and (q.manager<>p_actor or q.state<>'review'))
    or (act in ('preview','reply') and (target_id<>p_actor or q.state<>'invited' or (q.target is null and hash_value is null)))
    or target_id=any(array_remove(managers,null)) or target_id=any(array_remove(spot.competitors,null))
    or private.league_sub_allowed(managers||target_id) is not true then return '{"code":"missing"}'; end if;
  if act='preview' then
    return jsonb_build_object('code','ok','preview',jsonb_build_object('place',q.place-'player'-'revision'-'manager','from',private.native_player_chat_name(q.sender)));
  end if;
  if p_data->>'yes'='false' then
    update private.league_sub_requests set state='declined',secret_hash=null,changed=now() where id=q.id;
    perform private.league_sub_notice(q,p_actor,array[q.sender,q.target,q.outgoing],'Sub request declined');
    return '{"code":"ok"}';
  end if;
  if p_data->>'yes' is distinct from 'true' then return '{"code":"invalid"}'; end if;
  perform pg_advisory_xact_lock(hashtextextended('league-sub-'||target_id::text,0));
  if private.league_sub_busy(target_id,spot.starts,spot.mins,q.weekly) then return '{"code":"busy"}'; end if;
  select * into reg from private.league_regular_roster(l.id,'individual') e where e.submitter=target_id;
  if (select count(*) from private.league_regular_roster(l.id,'individual') e where e.submitter=target_id)>1
    or (reg.id is null and exists(select from public.tiq_player_league_entries e where e.league_id=l.id and e.created_by_user_id=target_id))
    then return '{"code":"eligibility"}'; end if;
  candidate_label:=coalesce(reg.name,private.native_player_chat_name(target_id));
  candidate_entry:=reg.id;
  if candidate_entry is null then
    select r.entry_id into candidate_entry from private.league_sub_requests r where r.league=l.id and r.target=target_id
      and r.entry_id=r.id and r.fixture is not null and r.state='approved' order by r.changed limit 1;
    candidate_entry:=coalesce(candidate_entry,q.id);
  end if;
  if nullif(btrim(candidate_label),'') is null or lower(candidate_label)='tennis player' or candidate_label ~ '[[:cntrl:]@]' or lower(candidate_label)=lower(spot.place->>'player')
    or exists(select from private.native_league_schedule_roster(l.id,'individual') e
      where (lower(e.name)=lower(candidate_label) and e.submitter is distinct from target_id)
        or (e.submitter=target_id and e.name<>candidate_label))
    or (q.weekly is not null and exists(select from public.tiq_league_weekly_sessions w
      cross join lateral jsonb_array_elements_text(w.roster) n where w.id=sid and lower(n)=lower(candidate_label)))
    then return '{"code":"eligibility"}'; end if;
  if act='reply' then
    update private.league_sub_requests set target=target_id,state='review',volunteer=coalesce((p_data->>'volunteer')::boolean,false),
      label=candidate_label,entry_id=candidate_entry,secret_hash=null,changed=now() where id=q.id returning * into q;
    perform private.league_sub_notice(q,p_actor,array[q.manager,q.sender,q.outgoing],'Sub ready for review');
  else
    if candidate_label<>q.label or candidate_entry<>q.entry_id then return '{"code":"stale"}'; end if;
    update private.league_sub_requests set state='approved',changed=now() where id=q.id;
    perform private.league_sub_apply(q);
    if q.volunteer and p_data->>'pool'='true' then
      insert into private.league_sub_pool(league,member,manager) values(l.id,q.target,q.manager)
        on conflict(league,member) do update set manager=excluded.manager;
    end if;
    update private.league_sub_requests r set state='changed',secret_hash=null,changed=now()
      where coalesce(r.fixture,r.weekly)=sid and r.state in ('invited','review')
        and (q.weekly is null or r.place->>'court'=q.place->>'court');
    perform private.league_sub_notice(q,p_actor,array[q.target,q.sender,q.outgoing]||spot.competitors,'League sub approved');
  end if;
  return '{"code":"ok"}';
end $$;

-- Calendar reads are bound to the signed-in account. A past approval alone
-- never grants access after removal, rescheduling or a second substitution.
create function public.native_my_league_sub_dates()
returns table(owner uuid,league text,title text,match uuid,day date,at_time text,location text,
  zone text,opponent text,weekly boolean)
language sql stable security definer set search_path='' as $$
  with mine as materialized (
    select r.* from private.league_sub_requests r where r.target=(select auth.uid())
      and r.state='approved' and private.league_sub_allowed(array[r.target,r.manager])
  )
  select distinct r.target,l.id,l.league_name,f.id,f.scheduled_date,to_char(f.scheduled_time,'HH24:MI'),
    f.facility,coalesce(nullif(l.schedule_time_zone,''),'America/Chicago'),
    case r.seat when 'a' then f.participant_b_name else f.participant_a_name end,false
  from mine r join public.tiq_leagues l on l.id=r.league and l.created_by_user_id=r.manager
  join public.tiq_league_schedule_items f on f.id=r.fixture and f.league_id=l.id
  where l.is_public and l.season_status='active' and private.native_published_league_id(l.id)
    and f.status='coordinator_set' and f.scheduled_date>=current_date-1 and private.native_published_league_fixture(l,f)
    and (case r.seat when 'a' then f.participant_a_id else f.participant_b_id end)=r.entry_id::text
    and private.native_league_score_participant(r.target,l,f,null,null)
  union
  select r.target,l.id,l.league_name,w.id,w.play_on,c->>'startTime',
    concat_ws(' · ',nullif(l.default_facility,''),'Court '||(c->>'courtNumber')),
    coalesce(nullif(l.schedule_time_zone,''),'America/Chicago'),'',true
  from mine r join public.tiq_leagues l on l.id=r.league and l.created_by_user_id=r.manager
  join public.tiq_league_weekly_sessions w on w.id=r.weekly and w.league_id=l.id
  cross join lateral jsonb_array_elements(w.assignments) c
  where l.season_status='active' and w.status='published' and w.play_on>=current_date-1
    and w.created_by_user_id=r.manager and c->>'courtNumber'=r.place->>'court' and c->'players' ? r.label
  order by 5,6 limit 100
$$;
revoke all on function public.native_my_league_sub_dates() from public,anon,authenticated,service_role;
grant execute on function public.native_my_league_sub_dates() to authenticated;

revoke all on function private.native_league_schedule_roster(text,text),private.league_regular_roster(text,text),
 private.league_sub_guard(), private.league_sub_allowed(uuid[]), private.league_sub_slots(public.tiq_leagues),
 private.league_sub_busy(uuid,timestamptz,int,uuid),private.league_sub_notice(private.league_sub_requests,uuid,uuid[],text),
 private.league_sub_updates(),private.league_sub_names(jsonb,text,text),private.league_sub_apply(private.league_sub_requests),
 private.league_sub_places(uuid,text),public.native_league_subs(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.native_league_subs(uuid,jsonb) to service_role;
grant execute on function private.league_sub_updates() to authenticated;
notify pgrst,'reload schema';
commit;
