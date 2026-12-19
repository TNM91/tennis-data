begin;
create function public.practice_season(p_owner uuid,p_room uuid,p_team text,p_flight text,p_start date default null,p_end date default null,p_roster uuid[] default null)
returns jsonb language plpgsql security invoker set search_path='' set statement_timeout='5s' as $$
declare
 league text:='Private team '||p_room::text;
 today date:=(now() at time zone 'America/Chicago')::date;
 first_day date:=coalesce(p_start,today-83);
 last_day date:=coalesce(p_end,today);
 result jsonb;
begin
 if last_day>today or last_day-first_day not between 0 and 365 then return null; end if;
 if (public.native_create_practice(p_owner,p_team,league,p_flight,'preview')->>'ok') is distinct from 'true' then return null; end if;
 with events as (
  select e.id,e.scheduled_date as day,e.updated_at,
   case when l.state->>'finished'='true' or e.scheduled_date<today or e.status='completed' then l.results end scores
  from public.internal_schedule_events e
  left join private.practice_live l on l.event_id=e.id and l.revision=e.updated_at
  where e.created_by_user_id=p_owner and e.event_type='captain_practice'
   and e.metadata->>'leagueName'=league and e.metadata->>'teamName'=p_team and e.metadata->>'flight'=p_flight
   and e.status in ('proposed','confirmed','completed') and e.scheduled_date between first_day and last_day
 ), people as (
  select i.event_id,i.id,i.player_name,a.present,coalesce(array_position(p_roster,i.profile_id),-dense_rank() over(order by i.profile_id)) as k
  from events e join public.captain_practice_invitees i on i.event_id=e.id
  left join public.native_practice_attendance a on a.invitee_id=i.id where i.profile_id is not null
 ), games as (
  select c.event_id,c.round_no,c.court,array_agg(p.k order by c.seat) as seats,
   e.scores->(c.round_no||'-'||c.court) as score
  from events e join private.practice_courts c on c.event_id=e.id and c.revision=e.updated_at
  left join people p on p.id=c.person and p.event_id=e.id
  where e.scores ? (c.round_no||'-'||c.court)
  group by c.event_id,c.round_no,c.court,e.scores
  having count(*) in (2,4) and count(distinct p.k)=count(*)
 )
 select jsonb_build_object('start',first_day,'end',last_day,'today',today,'sessions',
  coalesce(jsonb_agg(jsonb_build_object('day',e.day,
   'players',(select jsonb_agg(jsonb_build_object('key',k,'name',player_name,'present',present)) from people where event_id=e.id),
   'games',coalesce((select jsonb_agg(score||jsonb_build_object('seats',seats)) from games where event_id=e.id),'[]')
  ) order by e.day) filter(where exists(select 1 from people where event_id=e.id and present is not null)
    or exists(select 1 from games where event_id=e.id)),'[]')) into result from events e;
 return result;
end $$;
revoke all on function public.practice_season(uuid,uuid,text,text,date,date,uuid[]) from public,anon,authenticated;
grant execute on function public.practice_season(uuid,uuid,text,text,date,date,uuid[]) to service_role;
notify pgrst,'reload schema';
commit;
