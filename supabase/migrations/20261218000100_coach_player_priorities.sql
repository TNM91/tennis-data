create or replace function public.native_coach_growth_overview(p_owner uuid,p_day date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare priorities jsonb; rows jsonb; counts jsonb; limited boolean; has_more boolean;
begin
  if not private.native_player_chat_account(p_owner) then return jsonb_build_object('ok',false,'status',403); end if;
  if p_day is null or p_day not between current_date-1 and current_date+1 then return jsonb_build_object('ok',false,'status',400); end if;
  with roster_all as materialized (
    select id,player_user_id,player_name,status,updated_at from public.coach_player_links where coach_user_id=p_owner
      order by updated_at desc,id limit 501
  ), roster as materialized (select * from roster_all order by updated_at desc,id limit 500), work_all as materialized (
    select a.id,a.student_link_id,a.title,a.status,a.due_date,a.assignment_json,a.updated_at from public.coach_assignments a
      join roster l on l.id=a.student_link_id where a.coach_user_id=p_owner and a.status in ('draft','assigned','completed')
      order by a.updated_at desc,a.id limit 2001
  ), work as materialized (select * from work_all order by updated_at desc,id limit 2000), flags as (
    select a.*,jsonb_typeof(a.assignment_json->'playerCheckIn')='object'
      and coalesce(a.assignment_json#>>'{playerCheckIn,completedAt}','')<>'' as checked,
      jsonb_typeof(a.assignment_json->'coachReview')='object' and coalesce(a.assignment_json#>>'{coachReview,reviewedAt}','')<>''
      and (length(btrim(coalesce(a.assignment_json#>>'{coachReview,note}','')))>0 or length(btrim(coalesce(a.assignment_json#>>'{coachReview,nextFocus}','')))>0) as reviewed
    from work a
  ), attention as (
    select 'feedback' kind,l.id student,l.player_name name,a.id assignment,a.title,
      private.tiq_growth_timestamp(a.assignment_json#>>'{playerCheckIn,completedAt}',a.updated_at) since
      from flags a join roster l on l.id=a.student_link_id where a.status='completed' and a.checked and not coalesce(a.reviewed,false)
    union all
    select 'plan',l.id,l.player_name,null::text,'Choose the next practice focus',l.updated_at
      from roster l where l.status<>'paused' and not exists(select 1 from work a where a.student_link_id=l.id and a.status in ('assigned','draft'))
        and not exists(select 1 from flags a where a.student_link_id=l.id and a.status='completed' and a.checked and not coalesce(a.reviewed,false))
    union all
    select 'reassess',l.id,l.player_name,a.id,a.title,
      private.tiq_growth_timestamp((a.assignment_json#>>'{tiqGrowth,reviewDate}')||'T12:00:00Z',a.updated_at)
      from work a join roster l on l.id=a.student_link_id where l.status<>'paused' and a.status='assigned'
      and a.assignment_json#>>'{tiqGrowth,version}'='1'
      and a.assignment_json#>>'{tiqGrowth,reviewDate}' ~ '^\d{4}-\d{2}-\d{2}$'
      and a.assignment_json#>>'{tiqGrowth,reviewDate}'<=p_day::text
  ), candidates as (
    select a.student_link_id student,l.player_name name,a.id assignment,a.title,l.player_user_id is not null linked,
      case when a.status='assigned' then 'overdue' when a.reviewed then 'recognition' else 'feedback' end kind,
      case when a.status='assigned' then a.due_date else
        (private.tiq_growth_timestamp(a.assignment_json#>>'{playerCheckIn,completedAt}',null) at time zone 'UTC')::date end event_day
    from flags a join roster l on l.id=a.student_link_id
    where l.status<>'paused' and (l.player_user_id is null or private.native_player_chat_unblocked(p_owner,l.player_user_id))
      and ((a.status='assigned' and a.due_date<p_day)
        or (a.status='completed' and a.checked and l.player_user_id is not null
          and (not coalesce(a.reviewed,false) or coalesce(a.assignment_json#>>'{coachReview,medal}','')='')))
  ), per_player as (
    select *,row_number() over(partition by student,kind order by
      case when kind='recognition' then event_day end desc,event_day,assignment) pick,
      count(*) over(partition by student,kind) amount
    from candidates where event_day<=p_day and (kind<>'recognition' or event_day>=p_day-13)
  ), ranked as (
    select *,row_number() over(partition by kind order by
      case when kind='recognition' then event_day end desc,event_day,student) pos,
      count(*) over(partition by kind) players
    from per_player where pick=1
  ), first_page as (select * from attention order by since,kind,student,assignment limit 26)
  select coalesce((select jsonb_agg(jsonb_build_object('kind',kind,'student',student,'name',name,'assignment',assignment,'title',title,'since',since)
    order by since,kind,student,assignment) from first_page),'[]'),
    (select jsonb_build_object('feedback',count(*) filter(where kind='feedback'),'plan',count(*) filter(where kind='plan'),'reassess',count(*) filter(where kind='reassess')) from attention),
    (select count(*)>500 from roster_all) or (select count(*)>2000 from work_all),
    (select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'student',student,'name',name,'assignment',assignment,
      'title',title,'day',event_day,'amount',amount,'players',players,'linked',linked) order by kind,pos),'[]') from ranked where pos<=25)
    into rows,counts,limited,priorities;
  has_more:=jsonb_array_length(rows)>25;
  if has_more then rows:=rows-25; end if;
  return jsonb_build_object('ok',true,'owner',p_owner,'checkedAt',clock_timestamp(),'day',p_day,'rows',rows,
    'counts',counts,'more',has_more,'limited',limited,'priorities',priorities);
end;
$$;
