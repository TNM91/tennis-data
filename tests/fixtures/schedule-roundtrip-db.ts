import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'

const id=(n:number)=>'30000000-0000-4000-8000-'+String(n).padStart(12,'0')
export const roundtripIds={captain:id(1),player:id(2),outsider:id(3),room:id(4),practice:id(5),invite:id(6),person:id(7)}
export async function scheduleRoundtripDb(){
 const db=new PGlite(),ids=roundtripIds,league='Private team '+ids.room
 try{
  await db.exec(await readFile('lib/__tests__/fixtures/account-erasure-audited-schema.sql','utf8'))
  await db.exec(`create schema private; grant usage on schema private to authenticated;
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create table public.account_deletion_requests(account_id uuid,status text,automatic_consent boolean not null default false);
   create table public.native_captain_court_results(fixture_id uuid);
   create view public.native_first_party_updates with (security_invoker=true) as select id,recipient_profile_id,notification_type,title,body,href,conversation_id,schedule_event_id,read_at,created_at from public.internal_notifications where false;
   grant select on public.native_first_party_updates,public.internal_notifications to authenticated;`)
  for(const file of ['20261113000400_native_first_party_league_schedule','20261113000600_native_league_score_review','20261113000700_native_league_score_outcomes','20261113000900_native_league_score_attention','20261113001000_native_league_postponement','20261204000200_native_league_weather_delay'])await db.exec((await readFile('supabase/migrations/'+file+'.sql','utf8')).replaceAll('\r\n','\n'))
  await db.exec(`create table private.native_tournament_purchases(public_id text,environment text,status text,owner_id uuid);
   alter table public.tiq_tournament_entries add column if not exists native_registration jsonb not null default '{}'::jsonb;`)
  await db.exec((await readFile('supabase/migrations/20261204000300_native_schedule_acknowledgements.sql','utf8')).replaceAll('\r\n','\n'))
  for(const actor of [ids.captain,ids.player,ids.outsider]){
   await db.query('insert into auth.users(id,email) values($1,$2)',[actor,actor+'@example.test'])
   await db.query("insert into profiles(id,email,role) values($1,$2,'member')",[actor,actor+'@example.test'])
  }
  await db.query("insert into internal_conversations(id,related_entity_type,related_entity_id,status,created_by_user_id) values($1,'team_room',concat_ws('__','practice aces',btrim(regexp_replace(lower($2),'[^a-z0-9]+',' ','g')),'4 5'),'open',$3)",[ids.room,league,ids.captain])
  for(const actor of [ids.captain,ids.player]){
   await db.query("insert into team_profile_links(profile_user_id,team_name,normalized_team_name,league_name,flight,source_type,source_record_id,status,team_roles) values($1,'Practice Aces','practice aces',$2,'4.5','tiq_entry',$3,'accepted',$4)",[actor,league,id(actor===ids.captain?8:9),[actor===ids.captain?'captain':'player']])
   await db.query('insert into internal_conversation_participants(conversation_id,profile_id) values($1,$2)',[ids.room,actor])
  }
  await db.query("insert into internal_schedule_events(id,conversation_id,event_type,title,scheduled_date,scheduled_time,facility,status,created_by_user_id,metadata) values($1,$2,'captain_practice','Friday practice',current_date+3,'18:30','Northside Tennis Club','confirmed',$3,$4)",[ids.practice,ids.room,ids.captain,JSON.stringify({teamName:'Practice Aces',leagueName:league,flight:'4.5',practiceEndTime:'21:00'})])
  await db.query('insert into captain_practice_invites(id,event_id,created_by_user_id) values($1,$2,$3)',[ids.invite,ids.practice,ids.captain])
  await db.query("insert into captain_practice_invitees(id,invite_id,event_id,profile_id,player_name,normalized_name,response_status,note) values($1,$2,$3,$4,'Morgan Serve','morgan serve','maybe','Bring two cans')",[ids.person,ids.invite,ids.practice,ids.player])
  await db.query("insert into captain_practice_invitees(invite_id,event_id,profile_id,player_name,normalized_name,response_status) values($1,$2,null,'Guest','guest','unanswered')",[ids.invite,ids.practice])
  return {db,ids,async reschedule(time:string){await db.query("update internal_schedule_events set scheduled_time=$1,facility='Southside Tennis Club',updated_at=clock_timestamp() where id=$2",[time,ids.practice])},async records(){return (await db.query('select owner_id::text,source,resource,schedule_digest from private.native_schedule_acknowledgements')).rows},async rsvp(){return (await db.query('select response_status,note from captain_practice_invitees where id=$1',[ids.person])).rows[0]},close:()=>db.close()}
 }catch(error){await db.close();throw error}
}
