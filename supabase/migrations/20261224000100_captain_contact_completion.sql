begin;
set local lock_timeout='5s';

-- Complete empty fields in place, keeping roster ids, player links and invite history.
-- The normal roster check also locks the room for this transaction.
create function public.captain_season_complete(p_owner uuid,p_room uuid,p_team text,p_league text,p_flight text,
 p_change jsonb,p_links jsonb) returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 people jsonb; item jsonb; receipt jsonb; dates jsonb;
begin
 if p_change->'confirmed' is distinct from 'true'::jsonb or
    jsonb_typeof(p_change->'fills') is distinct from 'array' or
    jsonb_typeof(p_change->'players') is distinct from 'array' or
    jsonb_typeof(p_change->'fixtures') is distinct from 'array' then return '400'; end if;
 if jsonb_array_length(p_change->'fills') not between 1 and 150 then return '400'; end if;
 people:=public.captain_roster_action(p_owner,p_room,p_team,p_league,p_flight,'{"kind":"list"}');
 if jsonb_typeof(people) is distinct from 'object' then return coalesce(people,'403'); end if;
 for item in select value from jsonb_array_elements(p_change->'fills') loop
  update private.captain_roster
    set phone=coalesce(nullif(item->>'phone',''),phone),email=coalesce(nullif(item->>'email',''),email)
    where room_id=p_room and id=(item->>'id')::uuid and player=item->>'player'
    and (item->>'phone'<>'' or item->>'email'<>'')
    and (item->>'phone'='' or phone='') and (item->>'email'='' or email='');
  if not found then raise check_violation; end if;
 end loop;
 if jsonb_array_length(p_change->'players')+jsonb_array_length(p_change->'fixtures')>0 then
  receipt:=public.captain_season_setup(p_owner,p_room,p_team,p_league,p_flight,p_change-'fills',p_links);
  if jsonb_typeof(receipt) is distinct from 'object' then raise check_violation; end if;
  return receipt;
 end if;
 people:=public.captain_roster_action(p_owner,p_room,p_team,p_league,p_flight,'{"kind":"list"}');
 dates:=public.team_season_action(p_owner,p_room,p_team,p_league,p_flight,true,'{"kind":"list"}');
 if jsonb_typeof(people) is distinct from 'object' or jsonb_typeof(dates) is distinct from 'array' then raise check_violation; end if;
 return jsonb_build_object('roster',people,'rows',dates,'notified',0);
exception
 when unique_violation or check_violation then return '409';
 when invalid_text_representation or not_null_violation then return '400';
end $$;
revoke all on function public.captain_season_complete(uuid,uuid,text,text,text,jsonb,jsonb) from public,authenticated,anon;
grant execute on function public.captain_season_complete(uuid,uuid,text,text,text,jsonb,jsonb) to service_role;
commit;
