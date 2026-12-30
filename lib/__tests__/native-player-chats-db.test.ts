import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { hittingPlanStart } from '../hitting-plan'
import { readCalendarChatHits, readChatHit } from '../chat-hit-contract'
import { readExhibitions } from '../chat-exhibition'

const id = (value: number) => '33333333-3333-4333-8333-' + String(value).padStart(12, '0')
const [owner, contact, guest, stranger, unverified, group, post, groupPost] = Array.from({length: 8}, (_, i) => id(i + 1))
const contactToken = 'a'.repeat(64)
const groupToken = 'b'.repeat(64)

async function checkPartnerTimes(db:PGlite){
  await db.exec('begin')
  const pick=(hours:number)=>{
    const start=new Date(Math.floor(Date.now()/3600000)*3600000+hours*3600000).toISOString()
    return {start,local:start.slice(0,16)}
  }
  const one=pick(24),both=pick(48),two=pick(72)
  type Data={code:string;times:{mine:string[];shared:string[];revision:string|null};connections:{cards:{matching?:string}[]}}
  const call=async (who:string,action='time_check',picks:unknown=null,rev:string|null=null,partner=who===owner?contact:owner)=>
    (await db.query<{r:Data}>('select public.native_partner_times($1,$2,$3,$4,$5) r',
      [who,action,partner,picks===null?null:JSON.stringify(picks),rev])).rows[0].r
  const optIn=async (who:string,starts:unknown[])=>call(who,'time_pick',starts,(await call(who)).times.revision)
  expect((await db.query("select has_function_privilege('authenticated','native_partner_times(uuid,text,uuid,jsonb,uuid)','execute') allowed")).rows).toEqual([{allowed:false}])
  expect((await db.query("select has_function_privilege('service_role','native_partner_times(uuid,text,uuid,jsonb,uuid)','execute') allowed")).rows).toEqual([{allowed:true}])
  await db.query("delete from private.native_age_decisions where member=$1",[contact])
  expect(await call(owner)).toEqual({code:'forbidden'})
  await db.query("insert into private.native_age_decisions(member,band) values($1,'adult'),($2,'adult') on conflict(member) do update set band='adult'",[owner,contact])
  expect(await call(stranger)).toEqual({code:'forbidden'})
  expect((await call(owner,'inbox')).connections.cards[0].matching).toBe('ready')
  for(const bad of [[],[one,one],[pick(-1)],[pick(170)],[one,both,two,pick(80)],[{...one,note:'private'}]]){
    expect(await optIn(owner,bad)).toEqual({code:'invalid'})
  }
  const saved=await optIn(owner,[one,both])
  expect(saved.times).toMatchObject({mine:[one.start,both.start],shared:[],partnerIn:false})
  const incoming=await call(contact)
  expect(incoming.times).toMatchObject({mine:[],shared:[],partnerIn:true})
  expect(JSON.stringify(incoming)).not.toContain(one.start)
  expect((await call(contact,'inbox')).connections.cards[0].matching).toBe('invited')
  const reply=await optIn(contact,[both,two])
  expect(reply.times.shared).toEqual([both.start])
  expect(JSON.stringify(reply)).not.toContain(one.start)
  expect(JSON.stringify(await call(owner))).not.toContain(two.start)
  expect((await call(owner,'inbox')).connections.cards[0].matching).toBe('matched')
  expect(await call(owner,'time_stop',null,null)).toEqual({code:'stale'})
  expect(await optIn(owner,[two])).toEqual({code:'cooldown'})
  await db.exec('savepoint both_in')
  await db.query("insert into player_calendar_items(id,player_user_id,scheduled_date,scheduled_time,kind,availability_status) values('skip-test',$1,$2,$3,'availability','unavailable')",[owner,both.local.slice(0,10),both.local.slice(11)])
  expect((await call(owner)).times.mine).toEqual([one.start])
  expect((await call(contact)).times.shared).toEqual([])
  expect((await call(owner,'inbox')).connections.cards[0].matching).toBe('different')
  await db.exec('rollback to both_in')
  expect((await call(owner,'time_stop',null,saved.times.revision)).times.mine).toEqual([])
  expect((await call(owner,'inbox')).connections.cards[0].matching).toBe('paused')
  expect((await call(contact)).times.shared).toEqual([])
  expect(await call(owner,'time_pick',[one],saved.times.revision)).toEqual({code:'stale'})
  await db.query("update private.native_player_contacts set match_after=now()-interval '1 minute' where owner_id=$1",[owner])
  expect((await call(owner,'inbox')).connections.cards[0].matching).toBe('invited')
  await db.exec('rollback to both_in')
  await db.query('insert into public.team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[contact,owner])
  expect(await call(owner)).toEqual({code:'forbidden'})
  await db.query('delete from public.team_chat_blocks where owner_user_id=$1',[contact])
  expect((await call(owner)).times.mine).toEqual([])
  expect((await call(contact)).times.mine).toEqual([])
  await db.exec('rollback to both_in')
  await db.query("update private.native_age_decisions set band='teen' where member=$1",[contact])
  expect(await call(owner)).toEqual({code:'forbidden'})
  expect(await call(contact)).toEqual({code:'forbidden'})
  await db.exec('rollback to both_in')
  await db.query('delete from private.native_player_contacts where owner_id=$1',[contact])
  expect(await call(owner)).toEqual({code:'forbidden'})
  expect((await db.query('select match_picks from private.native_player_contacts where owner_id=$1',[owner])).rows).toEqual([{match_picks:[]}])
  await db.exec('rollback')
}

async function checkPartnerChallenge(db:PGlite){
  await db.exec('savepoint weekly_choice')
  const sql='select public.native_partner_challenge($1,$2) result'
  const call=async(who:string,input:object)=>(await db.query<{result:{code:string;revision:string;best:number;mine:boolean}}>(sql,[who,JSON.stringify(input)])).rows[0].result
  const medal=()=>call(owner,{action:'medals'})
  expect((await db.query("select has_function_privilege('authenticated','native_partner_challenge(uuid,jsonb)','execute') ok")).rows).toEqual([{ok:false}])
  const booked=(await db.query<{invite:string;event:string;guest_event:string;card:string}>(
    "select invite,event,guest_event,card from private.partner_practices where decision='accept' and host=$1 and guest=$2 order by invite desc",[owner,contact])).rows
  expect(booked.length).toBeGreaterThanOrEqual(2)
  const [p,second]=booked
  const first={practice:p.invite,action:'read',event:p.event}
  expect(await call(owner,first)).toMatchObject({status:'early',mine:false,partner:false,best:0})
  expect(await call(guest,first)).toEqual({code:'forbidden'})
  expect(await call(contact,first)).toEqual({code:'forbidden'})
  const move=async(invite:string,days:number)=>{
    await db.query(`with shifted as (
     update private.partner_practices set play_date=(now() at time zone 'America/Chicago')::date-$2::int, play_time=''
     where invite=$1 returning play_date,event,guest_event
    ) update player_calendar_items set scheduled_date=play_date,scheduled_time='',updated_at='2026-01-01T00:00:00Z'
      from shifted where id in (event,guest_event)`,[invite,days])
    await db.query(`update level_up_sessions s set completed_at=((now() at time zone 'America/Chicago')-make_interval(days=>$2)) at time zone 'America/Chicago'
     from my_lab_goals g,private.partner_practices i where i.invite=$1 and g.goal_id in (i.event,i.guest_event)
     and s.id=g.payload->>'sessionId'`,[invite,days])
  }
  const both=async(practice:typeof p,n:number)=>{
    await move(practice.invite,0)
    const request=async(who:string,event:string,num:number)=>{
      const session='level-up-'+id(num)
      await db.query(`insert into level_up_sessions(id,player_user_id,focus_id,session_json,access_mode,completed_at,note)
       values($1,$2,$3,jsonb_build_object('cardId',$3::text),'player_plus',now(),'Personal notes')`,[session,who,practice.card])
      await db.query(`insert into my_lab_goals(user_id,player_id,goal_id,payload) values($1,'practice-completion:v1',$2,$3)`,
       [who,event,JSON.stringify({sessionId:session,eventId:event,version:1})])
      return {action:'count',practice:practice.invite,event,session,revision:practice.invite,updatedAt:'2026-01-01T00:00:00Z'}
    }
    const a=await request(owner,practice.event,n),b=await request(contact,practice.guest_event,n+1)
    expect(await call(owner,{...a,session:b.session})).toEqual({code:'stale'})
    expect(await call(owner,{...a,updatedAt:'2026-01-02T00:00:00Z'})).toEqual({code:'stale'})
    expect(await call(owner,a)).toMatchObject({mine:true,partner:false})
    expect(await call(owner,a)).toEqual({code:'stale'})
    const peer=await call(contact,{...b,action:'read'})
    expect(peer).toMatchObject({mine:false,partner:true})
    expect(JSON.stringify(peer)).not.toContain(a.session)
    expect(JSON.stringify(peer)).not.toContain('Personal notes')
    expect(await call(contact,b)).toMatchObject({mine:true,partner:true,streak:1,best:1,thisWeek:true})
    return a
  }
  const original=await both(p,8101)
  await both(second,8103)
  expect(await medal()).toEqual({code:'ok',best:1})
  await move(second.invite,7)
  expect(await call(owner,first)).toMatchObject({streak:2,best:2,thisWeek:true})
  await move(second.invite,14)
  const state=await call(owner,first)
  expect(state).toMatchObject({streak:1,best:1})
  await db.exec('savepoint challenge_guard')
  await db.query("update private.native_age_decisions set band='teen' where member=$1",[owner])
  expect(await call(contact,{...first,event:p.guest_event})).toEqual({code:'forbidden'})
  expect((await medal()).best).toBe(0)
  await db.exec('rollback to challenge_guard')
  await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[contact,owner])
  expect(await call(owner,first)).toEqual({code:'forbidden'})
  expect((await medal()).best).toBe(0)
  await db.exec('rollback to challenge_guard')
  await db.query("update player_calendar_items set updated_at=now() where id=$1",[p.guest_event])
  expect(await call(owner,first)).toMatchObject({mine:true,partner:false,streak:0})
  await db.exec('rollback to challenge_guard')
  await db.query('delete from level_up_sessions where id=$1',[original.session])
  expect(await call(owner,first)).toMatchObject({mine:false,partner:true,streak:0,status:'finish'})
  await db.exec('rollback to challenge_guard')
  expect(await call(owner,{...first,action:'remove',revision:state.revision})).toMatchObject({mine:false,streak:0})
  expect(await call(owner,original)).toEqual({code:'stale'})
  await db.exec('rollback to weekly_choice')
}

async function checkPracticeDay(db:PGlite,room:string){
  const sql=async(file:string)=>(await readFile('supabase/migrations/'+file+'.sql','utf8')).replace(/^begin;/,'').replace(/commit;\s*$/,'')
  await db.exec((await sql('20261119000100_native_coach_activity')).split('-- The notice and the assignment')[0])
  await db.exec(await sql('20261127000100_android_activity_push'))
  const group=await sql('20261225000500_group_practice_reminders')
  await db.exec(group.slice(group.indexOf('alter table private.native_hit_push_devices'),group.indexOf('create or replace function private.sync_group_practice_alerts')))
  await db.exec((await sql('20261227000200_match_day_score_alerts')).split('-- Approval lives')[0])
  const migration=await sql('20261227000400_partner_practice_day')+'\n'+await sql('20261228000400_partner_own_practice')+'\n'+await sql('20261228000500_partner_week_challenge')
  await db.exec('savepoint rehearsal')
  await db.exec(migration)
  await db.exec('rollback to rehearsal')
  await db.exec(migration)
  await checkPartnerChallenge(db)
  const practice=id(994)
  const read=async(user:string)=>(await db.query<{s:Array<Record<string,unknown>>}>(
    "select public.native_partner_day_state($1,$2)->'partnerSessions' s",[user,room])).rows[0].s
  const act=async(user:string,n:number,revision:string,input:object)=>(await db.query<{code:string}>(
    "select public.native_partner_session($1,$2,$3,$4)->>'code' code",[user,room,id(n),JSON.stringify({practice,revision,...input})])).rows[0].code
  const move=async(minutes:number)=>db.query(`with clock as (select (now()+make_interval(mins=>$2)) at time zone 'America/Chicago' t),
    moved as (update private.partner_practices set play_date=t::date,play_time=to_char(t,'HH24:MI') from clock
       where invite=$1 returning event,guest_event,play_date,play_time)
    update player_calendar_items set scheduled_date=m.play_date,scheduled_time=m.play_time from moved m
      where id in (m.event,m.guest_event)`,[practice,minutes])
  const alert={action:'partner_reminder',minutes:60}
  const arrive={action:'partner_arrival',arrival:'here'}
  const recap={action:'partner_recap',win:'Deep returns',next:'Add pace'}
  expect((await db.query("select has_function_privilege('authenticated','native_partner_session(uuid,uuid,uuid,jsonb)','execute') ok")).rows[0]).toEqual({ok:false})
  expect(await read(guest)).toEqual([])
  const events=(await db.query<{event:string;guest_event:string}>(
    'select event,guest_event from private.partner_practices where invite=$1',[practice])).rows[0]
  expect(events.event).not.toEqual(events.guest_event)
  expect((await read(owner)).find(s=>s.id===practice)?.myEvent).toBe(events.event)
  expect((await read(contact)).find(s=>s.id===practice)?.myEvent).toBe(events.guest_event)
  expect(JSON.stringify(await read(owner))).not.toContain(events.guest_event)
  expect(JSON.stringify(await read(contact))).not.toContain(events.event)
  expect(await act(guest,3000,practice,alert)).toBe('forbidden')
  expect(await act(owner,3000,practice,alert)).toBe('paused')
  expect(await act(owner,3000,practice,arrive)).toBe('stale')
  expect(await act(owner,3000,practice,recap)).toBe('stale')
  const install=id(3001),secret='a'.repeat(64),token='4'.repeat(64)
  const bind=async(legacy=false)=>db.query('select '+(legacy?'bind_native_score_push':'bind_native_partner_push')+
    '($1,$2,$3,$4,true,true,false)',[install,secret,owner,token])
  await bind()
  expect(await act(owner,3002,practice,alert)).toBe('ok')
  expect(await act(owner,3002,practice,alert)).toBe('ok')
  expect(await act(owner,3003,practice,alert)).toBe('stale')
  expect((await read(contact)).find(s=>s.id===practice)).toMatchObject({minutes:0,phone:false,revision:practice})
  expect((await read(owner)).find(s=>s.id===practice)).toEqual({id:practice,myEvent:events.event,revision:id(3002),phase:'scheduled',
    date:expect.any(String),time:'14:00',cardId:'return-depth-lane',clubId:'vetta-west',phone:true,minutes:60,
    muted:false,shared:false,partnerShared:false})
  const due=async()=>(await db.query<{attempt_id:string;updated_at:string}>('select attempt_id,updated_at::text from claim_partner_practice_push()')).rows
  expect(await due()).toHaveLength(0)
  await db.query('update private.partner_practice_players set due_at=now() where practice=$1',[practice])
  await bind(true)
  expect(await due()).toHaveLength(0)
  await bind()
  const [claim]=await due()
  expect(claim).toBeDefined()
  expect(await due()).toHaveLength(0)
  const live=async()=>(await db.query('select * from partner_practice_push_current($1,$2,$3)',[[id(3002)],[claim.attempt_id],[claim.updated_at]])).rows
  expect(await live()).toHaveLength(1)
  // Access and calendar changes can race the worker after it has claimed a device.
  await db.exec('savepoint after_claim')
  // Recheck both accounts even if only the adult partner opted into a reminder.
  for(const member of [owner,contact]){
    await db.query("update private.native_age_decisions set band='teen' where member=$1",[member])
    expect(await live()).toHaveLength(0)
    expect(await read(owner)).toEqual([])
    expect(await read(contact)).toEqual([])
    await db.exec('rollback to after_claim')
  }
  await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[contact,owner])
  expect(await live()).toHaveLength(0)
  await db.exec('rollback to after_claim')
  await db.query("update player_calendar_items set scheduled_time='14:30' where id=(select event from private.partner_practices where invite=$1)",[practice])
  expect(await live()).toHaveLength(0)
  await db.exec('rollback to after_claim')
  await db.query('delete from player_calendar_items where id=(select guest_event from private.partner_practices where invite=$1)',[practice])
  expect(await live()).toHaveLength(0)
  await db.exec('rollback to after_claim')
  const retry=async()=>{
    await db.query("update private.partner_practice_delivery set retry_at=now()-interval '1 minute' where reminder_id=$1",[id(3002)])
    return due()
  }
  const [second]=await retry()
  expect(second.attempt_id).not.toBe(claim.attempt_id)
  expect(await live()).toHaveLength(0)
  await db.query('select finish_partner_practice_push($1,$2,$3,null)',[id(3002),install,claim.attempt_id])
  expect(await retry()).toHaveLength(1)
  expect(await retry()).toHaveLength(0)
  await db.exec('rollback to after_claim')
  await db.query('select finish_partner_practice_push($1,$2,$3,null)',[id(3002),install,claim.attempt_id])
  expect(await live()).toHaveLength(0)
  expect(await retry()).toHaveLength(0)
  await db.exec('rollback to after_claim')
  expect(await live()).toHaveLength(1)
  await db.query('update internal_conversation_participants set muted=true where conversation_id=$1 and profile_id=$2',[room,owner])
  expect(await live()).toHaveLength(0)
  await db.query('update internal_conversation_participants set muted=false where conversation_id=$1 and profile_id=$2',[room,owner])
  expect(await act(owner,3004,id(3002),{...alert,minutes:0})).toBe('ok')
  expect(await live()).toHaveLength(0)
  await move(40)
  expect(await act(owner,3005,id(3004),alert)).toBe('stale')
  expect(await act(owner,3006,id(3004),{...arrive,arrival:'way'})).toBe('ok')
  expect(await act(contact,3007,practice,arrive)).toBe('ok')
  expect((await read(owner))[0]).toMatchObject({phase:'arriving',arrival:'way',partnerArrival:'here'})
  await move(-40)
  expect(await act(owner,3008,id(3006),recap)).toBe('ok')
  expect(await act(owner,3008,id(3006),recap)).toBe('ok')
  expect(await act(owner,3009,id(3008),recap)).toBe('stale')
  expect((await read(contact))[0]).toMatchObject({phase:'playing',partnerShared:true,shared:false})
  await move(-180)
  expect(await act(contact,3010,id(3007),arrive)).toBe('stale')
  expect(await act(contact,3011,id(3007),recap)).toBe('ok')
  expect((await db.query("select body from internal_messages where conversation_id=$1 and body like 'Practice recap%'",[room])).rows)
    .toEqual(Array(2).fill({body:expect.stringMatching(/What worked: Deep returns\nNext time: Add pace$/)}))
  await db.exec('savepoint practice_again')
  const repeat={action:'partner_again',cardId:'return-depth-lane',focus:'Use a deeper target',
    date:new Date(Date.now()+7*86400000).toISOString().slice(0,10),time:'15:45',clubId:'vetta-west',location:'Vetta West'}
  const followup=async(user:string,n:number,input:object)=>(await db.query<{code:string}>(
    "select public.native_partner_practice($1,$2,$3,$4)->>'code' as code",[user,room,id(n),JSON.stringify(input)])).rows[0].code
  const bookings=async()=>(await db.query("select location,scheduled_time,practice_focus->>'target' focus from player_calendar_items where scheduled_date=$1 order by player_user_id",[repeat.date])).rows
  expect((await read(contact)).find(s=>s.id===practice)?.nextFocus).toBe('Add pace')
  expect(await act(guest,3020,id(3011),repeat)).toBe('forbidden')
  expect(await act(contact,3020,id(3008),repeat)).toBe('stale')
  expect(await act(contact,3020,id(3011),{...repeat,date:'2020-01-01'})).toBe('invalid')
  expect(await act(contact,3020,id(3011),{...repeat,cardId:'other'})).toBe('stale')
  expect(await act(contact,3020,id(3011),repeat)).toBe('ok')
  expect(await act(contact,3020,id(3011),repeat)).toBe('ok')
  expect(await act(contact,3020,id(3011),{...repeat,focus:'Different'})).toBe('stale')
  expect(await act(owner,3021,id(3008),repeat)).toBe('busy')
  expect(await bookings()).toEqual([])
  await db.exec('savepoint awaiting_partner')
  // A legacy account can still chat. That exception must never authorize a
  // repeat practice or write either person's calendar, even with an old offer.
  for(const member of [owner,contact]){
    await db.query('delete from private.native_age_decisions where member=$1',[member])
    expect(await followup(owner,3022,{response:'accept',offer:id(3020)})).toBe('forbidden')
    expect(await bookings()).toEqual([])
    await db.exec('rollback to awaiting_partner')
  }
  await db.query('update internal_messages set deleted_at=now() where id=$1',[id(3011)])
  expect(await followup(owner,3022,{response:'accept',offer:id(3020)})).toBe('stale')
  expect(await bookings()).toEqual([])
  await db.exec('rollback to awaiting_partner')
  await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[contact,owner])
  expect(await followup(owner,3022,{response:'accept',offer:id(3020)})).toBe('forbidden')
  expect(await bookings()).toEqual([])
  await db.exec('rollback to awaiting_partner')
  expect(await followup(owner,3022,{response:'decline',offer:id(3020)})).toBe('ok')
  expect(await bookings()).toEqual([])
  expect(await act(owner,3023,id(3008),repeat)).toBe('ok')
  expect(await followup(contact,3024,{response:'suggest',offer:id(3023),date:repeat.date,time:'16:30'})).toBe('ok')
  const offer=await db.query<{o:unknown}>("select public.native_partner_chat_state($1,$2)->'partnerOffer' o",[owner,room])
  expect(offer.rows[0].o).toEqual({id:id(3024),by:contact,cardId:repeat.cardId,date:repeat.date,time:'16:30',clubId:repeat.clubId,focus:repeat.focus})
  expect(await bookings()).toEqual([])
  expect(await followup(owner,3025,{response:'accept',offer:id(3024)})).toBe('ok')
  expect(await followup(owner,3025,{response:'accept',offer:id(3024)})).toBe('ok')
  expect(await bookings()).toEqual(Array(2).fill({location:repeat.location,scheduled_time:'16:30',focus:repeat.focus}))
  expect((await read(owner)).find(s=>s.id===practice)).not.toHaveProperty('nextFocus')
  expect((await read(contact)).find(s=>s.id===id(3023))).toMatchObject({focus:repeat.focus,shared:false,minutes:0})
  expect(await act(contact,3026,id(3011),repeat)).toBe('stale')
  await db.exec('rollback to practice_again')
  await db.query('update internal_messages set deleted_at=now() where id=$1',[id(3011)])
  expect((await read(contact)).find(s=>s.id===practice)).not.toHaveProperty('nextFocus')
  expect(await act(contact,3027,id(3011),repeat)).toBe('stale')
  await db.exec('rollback to practice_again')
  await db.query('update private.native_age_decisions set review_required=true where member=$1',[contact])
  expect(await read(owner)).toEqual([])
  await db.query('update private.native_age_decisions set review_required=false where member=$1',[contact])
  await db.query('delete from player_calendar_items where id=(select guest_event from private.partner_practices where invite=$1)',[practice])
  expect((await read(owner)).some(s=>s.id===practice)).toBe(false)
}

async function checkPartnerPractices(db:PGlite,room:string){
  await db.exec('alter table public.player_calendar_items add column practice_focus jsonb')
  await db.exec(await readFile('supabase/migrations/20261227000300_partner_practice_replies.sql','utf8'))
  await db.exec('begin')
  try{
    const date=new Date(Date.now()+86400000*5).toISOString().slice(0,10)
    const event='player-calendar-'+id(981),cardId='return-depth-lane',updatedAt='2026-01-01T10:00:00Z'
    await db.query("insert into player_calendar_items(id,player_user_id,scheduled_date,scheduled_time,kind,title,location,practice_focus,updated_at) values($1,$2,$3,'17:30','practice','Private title','Private address',$4,$5)",
      [event,owner,date,JSON.stringify({cardId,target:'Private notes'}),updatedAt])
    const send={response:'invite',event,date,time:'17:30',updatedAt,recipient:contact,cardId,drill:'Return Depth Lane',goal:'Public goal',text:'Join me?'}
    const rpc=async(user:string,n:number,input:object)=>(await db.query<{code:string}>(
      "select public.native_partner_practice($1,$2,$3,$4)->>'code' as code",[user,room,id(n),JSON.stringify(input)])).rows[0].code
    const offer=async(user:string)=>(await db.query<{o:unknown}>("select public.native_partner_chat_state($1,$2)->'partnerOffer' o",[user,room])).rows[0].o
    const calendar=async()=>(await db.query("select title,location,scheduled_time,practice_focus->>'target' goal from player_calendar_items order by player_user_id")).rows
    const personal={title:'Private title',location:'Private address',scheduled_time:'17:30',goal:'Private notes'}
    expect((await db.query("select has_function_privilege('authenticated','native_partner_practice(uuid,uuid,uuid,jsonb)','execute') allowed")).rows).toEqual([{allowed:false}])
    expect(await rpc(guest,982,send)).toBe('forbidden')
    expect(await rpc(owner,982,{...send,recipient:guest})).toBe('forbidden')
    expect(await rpc(owner,982,{...send,location:'Another club'})).toBe('stale')
    expect(await rpc(owner,982,send)).toBe('ok')
    expect(await rpc(owner,982,send)).toBe('ok')
    expect(await rpc(owner,983,send)).toBe('busy')
    expect(await offer(contact)).toEqual({id:id(982),by:owner,date,time:'17:30',cardId})
    expect(await offer(guest)).toBeNull()
    const accept={response:'accept',offer:id(982)}
    expect(await rpc(owner,983,accept)).toBe('forbidden')
    await db.query('update private.native_age_decisions set review_required=true where member=$1',[contact])
    expect(await rpc(contact,983,accept)).toBe('forbidden')
    expect(await offer(owner)).toBeNull()
    await db.query('update private.native_age_decisions set review_required=false where member=$1',[contact])
    await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[owner,contact])
    expect(await rpc(contact,983,accept)).toBe('forbidden')
    await db.query('delete from team_chat_blocks where owner_user_id=$1 and blocked_user_id=$2',[owner,contact])
    expect(await rpc(contact,983,{...accept,response:'decline'})).toBe('ok')
    expect(await rpc(contact,984,accept)).toBe('stale')
    expect(await calendar()).toEqual([personal])
    expect(await rpc(owner,985,send)).toBe('ok')
    expect(await rpc(owner,986,{offer:id(985),response:'withdraw'})).toBe('ok')
    expect(await rpc(owner,987,send)).toBe('ok')
    await db.query("update player_calendar_items set updated_at=now() where id=$1",[event])
    expect(await rpc(contact,988,{offer:id(987),response:'accept'})).toBe('stale')
    expect(await offer(contact)).toBeNull()
    await db.query("update player_calendar_items set updated_at=$2 where id=$1",[event,'2026-01-02T10:00:00Z'])
    expect(await rpc(owner,989,{...send,updatedAt:'2026-01-02T10:00:00Z'})).toBe('ok')
    const change={offer:id(989),response:'suggest',date,time:'19:00'}
    expect(await rpc(contact,990,{...change,time:'17:30'})).toBe('invalid')
    expect(await rpc(contact,990,change)).toBe('ok')
    expect(await rpc(contact,990,change)).toBe('ok')
    expect(await offer(owner)).toEqual({id:id(990),by:contact,date,time:'19:00',cardId})
    expect(await rpc(contact,991,{...accept,offer:id(989)})).toBe('stale')
    expect(await calendar()).toEqual([personal])
    const confirm={...accept,offer:id(990)}
    expect(await rpc(owner,991,confirm)).toBe('ok')
    expect(await rpc(owner,991,confirm)).toBe('ok')
    expect(await rpc(owner,992,confirm)).toBe('stale')
    expect(await offer(owner)).toBeNull()
    expect(await calendar()).toEqual([{...personal,scheduled_time:'19:00'},
      {title:send.drill,location:'',scheduled_time:'19:00',goal:send.goal}])
    const located={...send,event:'player-calendar-'+id(993),time:'14:00',clubId:'vetta-west',location:'Vetta West Racquet Sports — Public address'}
    await db.query("insert into player_calendar_items(id,player_user_id,scheduled_date,scheduled_time,kind,title,location,practice_focus,updated_at) values($1,$2,$3,'14:00','practice','My other practice',$4,$5,$6)",
      [located.event,owner,date,located.location+' · Court 9',JSON.stringify({cardId,target:'My other goal'}),updatedAt])
    expect(await rpc(owner,994,located)).toBe('ok')
    expect(await offer(contact)).toEqual({id:id(994),by:owner,date,time:'14:00',clubId:'vetta-west',cardId})
    expect(await rpc(contact,995,{offer:id(994),response:'accept'})).toBe('ok')
    expect(await rpc(contact,995,{offer:id(994),response:'accept'})).toBe('ok')
    expect(await rpc(owner,996,located)).toBe('busy')
    expect((await db.query("select player_user_id,location from player_calendar_items where scheduled_time='14:00' order by player_user_id")).rows)
      .toEqual([{player_user_id:owner,location:located.location+' · Court 9'},{player_user_id:contact,location:located.location}])
    await checkPracticeDay(db,room)
  }finally{await db.exec('rollback')}
}

async function checkCaptainRequests(db:PGlite,room:string){
  await db.exec(`create table public.native_team_fixture_history(
    room_id uuid,fixture_id uuid,fixture jsonb,match_date date,result_revision uuid,won smallint,lost smallint,court_scores jsonb,
    primary key(room_id,fixture_id));`)
  await db.exec(await readFile('supabase/migrations/20261226000200_captain_score_checks.sql','utf8'))
  await db.exec('begin')
  await db.query('insert into profiles(id,email) values($1,$2) on conflict do nothing',[guest,guest+'@example.test'])
  const source={roomId:id(960),teamName:'Baseline Aces',leagueName:'City',flight:'East'}
  const opponent={...source,roomId:id(961),teamName:'Topspin Club'}
  const fixture=id(962),revision=id(963)
  const rpc=async(user:string,op:string,params:object)=>(await db.query<{r:{code:string;roomId?:string;states?:Record<string,string>}}>(
    'select public.native_captain_score_check($1,$2,$3) r',[user,op,JSON.stringify(params)])).rows[0].r
  expect((await db.query("select has_function_privilege('authenticated','native_captain_score_check(uuid,text,jsonb)','execute') allowed")).rows).toEqual([{allowed:false}])
  for(const [team,member,role] of [[source,owner,'captain'],[opponent,contact,'co_captain']] as const){
    await db.query("insert into internal_conversations(id,related_entity_type,status,created_by_user_id) values($1,'team_room','open',$2)",[team.roomId,member])
    await db.query("insert into internal_conversation_participants(conversation_id,profile_id) values($1,$2)",[team.roomId,member])
    await db.query("insert into team_profile_links(profile_user_id,team_name,league_name,flight,team_role,source_type,status) values($1,$2,'City','East',$3,'manual_invite','accepted')",[member,team.teamName,role])
  }
  await db.query("insert into native_team_fixture_history values($1,$2,$3,'2026-12-01',$4,2,1,'[]')",
    [source.roomId,fixture,JSON.stringify({opponent:opponent.teamName}),revision])
  const input={source,opponent,fixture,revision,target:contact,text:'Score check requested\nBaseline Aces vs Topspin Club'}
  const latest=async()=>(await db.query<{message_id:string}>("select message_id from private.captain_score_checks where state='pending'")).rows[0].message_id
  const change=async(next:string)=>db.query('update native_team_fixture_history set result_revision=$1 where fixture_id=$2',[next,fixture])
  expect(await rpc(owner,'request',{...input,target:guest})).toEqual({code:'forbidden'})
  expect(await rpc(owner,'request',{...input,revision:id(966)})).toEqual({code:'stale'})
  expect(await rpc(owner,'request',input)).toMatchObject({code:'ok',roomId:room,state:'pending',existing:false})
  expect(await rpc(owner,'request',input)).toMatchObject({code:'ok',existing:true})
  const message=await latest()
  const dashboard=(who:string,team:typeof source)=>rpc(who,'dashboard',{source:team})
  const sent={kind:'waiting',chatId:room,messageId:message,name:'Cam',opponent:'Topspin Club',date:'2026-12-01',won:2,lost:1,
    before:expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z\|00000000-0000-0000-0000-000000000000$/)}
  expect(await dashboard(owner,source)).toEqual({code:'ok',items:[sent]})
  const anchored=await db.query<{body:string}>(`with cursor_data as (
    select public.native_captain_score_check($1,'dashboard',$2)#>>'{items,0,before}' cur)
    select public.native_player_chats_read($1,$3,split_part(cur,'|',1)::timestamptz,split_part(cur,'|',2)::uuid)
      #>>'{room,messages,-1,body}' body from cursor_data`,[owner,JSON.stringify({source}),room])
  expect(anchored.rows[0].body).toBe(input.text)
  expect(await dashboard(contact,opponent)).toEqual({code:'ok',items:[
    {...sent,kind:'review',opponent:'Baseline Aces',name:'Avery',won:1,lost:2},
  ]})
  expect(await dashboard(owner,opponent)).toEqual({code:'forbidden'})
  expect(await dashboard(guest,source)).toEqual({code:'forbidden'})
  const confirm={room,id:message,decision:'confirmed'}
  expect(await rpc(owner,'reply',confirm)).toEqual({code:'forbidden'})
  expect(await rpc(guest,'reply',confirm)).toEqual({code:'forbidden'})
  expect(await rpc(contact,'reply',{...confirm,room:id(961)})).toEqual({code:'forbidden'})
  expect(await rpc(contact,'reply',{...confirm,decision:'questioned',text:' '})).toEqual({code:'invalid'})
  await db.query('update team_profile_links set archived_at=now() where profile_user_id=$1',[contact])
  expect(await dashboard(owner,source)).toEqual({code:'ok',items:[]})
  expect(await rpc(contact,'reply',confirm)).toEqual({code:'forbidden'})
  await db.query('update team_profile_links set archived_at=null where profile_user_id=$1',[contact])
  await db.query('update private.native_age_decisions set review_required=true where member=$1',[contact])
  expect(await rpc(contact,'reply',confirm)).toEqual({code:'forbidden'})
  await db.query('update private.native_age_decisions set review_required=false where member=$1',[contact])
  await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[owner,contact])
  expect(await dashboard(owner,source)).toEqual({code:'ok',items:[]})
  expect(await rpc(contact,'reply',confirm)).toEqual({code:'forbidden'})
  await db.query('delete from team_chat_blocks where owner_user_id=$1 and blocked_user_id=$2',[owner,contact])
  expect(await rpc(contact,'reply',confirm)).toEqual({code:'ok'})
  expect(await rpc(contact,'reply',confirm)).toEqual({code:'ok'})
  expect(await rpc(contact,'reply',{...confirm,decision:'questioned',text:'Court 2'})).toEqual({code:'stale'})
  const states=(who:string,mid=message)=>rpc(who,'messages',{room,ids:[mid]})
  expect((await states(owner)).states).toEqual({[message]:'confirmed'})
  expect(await dashboard(owner,source)).toEqual({code:'ok',items:[]})
  expect(await dashboard(contact,opponent)).toEqual({code:'ok',items:[]})
  expect((await states(guest)).states).toEqual({})
  expect((await db.query('select count(*)::int total from internal_messages where conversation_id=$1',[room])).rows).toEqual([{total:2}])
  await change(id(964))
  expect((await states(contact)).states).toEqual({[message]:'superseded'})
  expect((await rpc(owner,'request',{...input,revision:id(964)})).code).toBe('ok')
  const later=await latest()
  await change(id(965))
  expect(await rpc(contact,'reply',{...confirm,id:later})).toEqual({code:'stale'})
  expect((await rpc(owner,'request',{...input,revision:id(965)})).code).toBe('ok')
  const fresh=await latest()
  expect(await rpc(contact,'reply',{room,id:fresh,decision:'questioned',text:'Check court 2.'})).toEqual({code:'ok'})
  expect((await states(owner,fresh)).states).toEqual({[fresh]:'questioned'})
  const correction=await db.query<{id:string}>("select id from internal_messages where body like 'Correction requested%'")
  expect(await dashboard(owner,source)).toEqual({code:'ok',items:[
    {...sent,kind:'correction',messageId:correction.rows[0].id,fixtureId:fixture,revision:id(965)},
  ]})
  expect(await dashboard(contact,opponent)).toEqual({code:'ok',items:[]})
  await change(id(966))
  expect(await dashboard(owner,source)).toEqual({code:'ok',items:[]})
  expect((await db.query('select won,lost from native_team_fixture_history')).rows).toEqual([{won:2,lost:1}])
  await db.exec('rollback')
}

it('keeps contacts consensual and player chats private while delivering one notice and signal per message', async () => {
  const db = new PGlite()
  try {
    await db.exec(await readFile('lib/__tests__/fixtures/account-erasure-audited-schema.sql','utf8'))
    await db.exec(`
      create schema private;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
      $$;
      create table public.account_deletion_requests(account_id uuid,status text);
      alter table auth.users add column raw_user_meta_data jsonb;
      alter table public.internal_conversation_participants add unique(conversation_id,profile_id);
      alter table public.team_room_member_removals add unique(conversation_id,profile_id);
      alter table public.team_chat_blocks add unique(owner_user_id,blocked_user_id);
      alter table public.team_chat_reports add unique(reporter_user_id,message_id);
      alter table public.internal_conversations enable row level security;
      alter table public.internal_conversation_participants enable row level security;
      alter table public.internal_messages enable row level security;
      alter table public.team_chat_signals enable row level security;
      create policy legacy_messages on public.internal_messages for all to authenticated using (true) with check (true);
      create policy legacy_participants on public.internal_conversation_participants for all to authenticated using (true) with check (true);
      create view public.native_first_party_updates as
        select id,recipient_profile_id,notification_type,title,body,href,conversation_id,schedule_event_id,read_at,created_at
        from public.internal_notifications where false;
      grant usage on schema private,auth to authenticated;
      grant select on public.native_first_party_updates, public.internal_notifications, public.team_chat_signals to authenticated;
      grant update(read_at) on public.internal_notifications to authenticated;
      grant select,insert on public.internal_messages,public.internal_conversation_participants to authenticated;
    `)
    await db.exec(await readFile('supabase/migrations/20261113001100_native_player_chats.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261113001200_native_group_practices.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261114001000_native_chat_recent_activity.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261224000200_personal_player_invites.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261224000300_player_group_exhibitions.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261224000500_player_youth_safety.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261224000600_native_family_access.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261224000700_native_social_permissions.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261225000100_player_connection_cards.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261230000100_partner_time_matching.sql','utf8'))
    const connections=async (user:string,op='inbox',ref:unknown=null,token:string|null=null,rating:number|null=null) =>
      (await db.query<{value:{code:string;inviteId?:string;connections?:unknown}}>(
        'select public.native_player_connections($1,$2,$3,$4,$5) as value',[user,op,ref,token,rating])).rows[0].value
    const reportSql='select public.native_player_message_safety($1,$2,$3,$4,$5) as value'
    const report=async (user:string,chat:string,message:string,block=true,reason='youth_safety')=>
      (await db.query<{value:{code:string}}>(reportSql,[user,chat,message,reason,block])).rows[0].value.code
    for (const [user,name] of [[owner,'Avery'],[contact,'Cam'],[guest,'Jamie'],[stranger,'Riley'],[unverified,'New player']]) {
      await db.query('insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values($1,$2,$3,$4)',[
        user,user+'@example.test',user===unverified?null:new Date(),JSON.stringify({first_name:name}),
      ])
      if (user !== guest) await db.query('insert into public.profiles(id,email,message_display_name) values($1,$2,$3)',[user,user+'@example.test',name])
    }
    const action = async (user:string, op:string, {room=null,request=null,target=null,members=null,text=null,token=null}:{
      room?:string|null;request?:string|null;target?:string|null;members?:string[]|null;text?:string|null;token?:string|null
    } = {}) => (await db.query<{value:Record<string,unknown>}>(
      'select public.native_player_chats_action($1,$2,$3,$4,$5,$6,$7,$8) as value',
      [user,op,room,request,target,members,text,token])).rows[0].value
    const read = async (user:string, room:string|null = null) => (await db.query<{value:unknown}>(
      'select public.native_player_chats_read($1,$2,null,null) as value',[user,room])).rows[0].value
    async function asUser(user:string, check:()=>Promise<void>) {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user])
      await db.exec('set role authenticated')
      try { await check() } finally { await db.exec('reset role') }
    }

    const family=async(member:string,op='read',input:Record<string,unknown>={})=>
      (await db.query<{data:{code:string;band:string;links:{id:string;status:string}[]}}>(
        'select public.native_family_access($1,$2,$3) data',[member,op,JSON.stringify(input)])).rows[0].data
    expect(await family(owner,'screen')).toMatchObject({band:'unknown',links:[]})
    expect(await action(owner,'invite',{token:contactToken})).toEqual({code:'forbidden'})
    expect(await family(unverified,'declare',{band:'adult'})).toEqual({code:'unavailable'})
    await asUser(owner,async()=>{
      expect((await db.query('select native_social_eligible() allowed')).rows).toEqual([{allowed:false}])
      await expect(family(owner,'declare',{band:'adult'})).rejects.toMatchObject({code:'42501'})
    })
    for(const member of [owner,contact,guest])expect(await family(member,'declare',{band:'adult'})).toMatchObject({band:'adult'})
    await db.exec('begin')
    expect(await family(stranger,'declare',{band:'under13'})).toMatchObject({band:'under13'})
    expect(await family(stranger,'declare',{band:'adult'})).toEqual({code:'unavailable'})
    await db.exec('rollback;begin')
    // Recreate an older coach thread before the player reaches the age screen.
    // Email confirmation alone still permits legacy messaging, but not adult-only features.
    const coachingRoom=id(7010)
    await asUser(stranger,async()=>{
      expect((await db.query('select native_social_eligible() social, native_adult_eligible() adult')).rows)
        .toEqual([{social:true,adult:false}])
    })
    await db.query("insert into internal_conversations(id,conversation_type,related_entity_type,status,created_by_user_id) values($1,'direct','coach_student','open',$2)",[coachingRoom,owner])
    await db.query('insert into internal_conversation_participants(conversation_id,profile_id) values($1,$2),($1,$3)',[coachingRoom,owner,stranger])
    const coachMessage=(sender:string)=>db.query(
      "insert into internal_messages(id,conversation_id,sender_user_id,body,message_kind,created_at) values(gen_random_uuid(),$1,$2,'Practice','message',now()) returning id",
      [coachingRoom,sender])
    const coachNotice=()=>db.query(
      "insert into internal_notifications(recipient_profile_id,actor_user_id,notification_type,title,body,href,conversation_id) values($1,$2,'message','Coach','Practice','/chats',$3) returning recipient_profile_id",
      [stranger,owner,coachingRoom])
    const checkPrivateCoachingBlocked=async()=>{
      for(const sender of [owner,stranger]){
        await db.exec('savepoint coach_send')
        await expect(coachMessage(sender)).rejects.toMatchObject({code:'42501',message:'Communication restricted'})
        await db.exec('rollback to coach_send; release coach_send')
      }
      expect((await coachNotice()).rows).toHaveLength(0)
    }
    expect((await coachMessage(owner)).rows).toHaveLength(1)
    expect((await coachNotice()).rows).toHaveLength(1)
    await db.exec('savepoint before_age_screen')
    expect(await family(stranger,'screen')).toMatchObject({band:'unknown'})
    await checkPrivateCoachingBlocked()
    await db.exec('rollback to before_age_screen; release before_age_screen')
    expect(await family(stranger,'declare',{band:'teen'})).toMatchObject({band:'teen'})
    await checkPrivateCoachingBlocked()
    expect(await family(stranger,'declare',{band:'adult'})).toEqual({code:'unavailable'})
    await asUser(stranger,async()=>{
      expect((await db.query('select native_social_eligible() allowed')).rows).toEqual([{allowed:false}])
    })
    const office=id(859)
    await db.query("insert into private.native_school_offices(id,official,school,valid_until) values($1,$2,'North Ridge',now()+interval '60 days')",[office,owner])
    const request={office,athlete:stranger+'@example.test',guardian:contact+'@example.test',checked:true}
    for(const [actor,args] of [[guest,request],[owner,{...request,checked:false}],[owner,{...request,guardian:owner+'@example.test'}],[owner,{...request,athlete:guest+'@example.test'}]] as const)
      expect(await family(actor,'request',args)).toEqual({code:'unavailable'})
    const familyId=(await family(owner,'request',request)).links[0].id
    const key={id:familyId}
    expect((await family(owner,'request',request)).links).toHaveLength(1)
    expect((await family(contact)).links).toHaveLength(0)
    expect(await family(contact,'approve',key)).toEqual({code:'unavailable'})
    expect(await family(owner,'approve',key)).toEqual({code:'unavailable'})
    expect(await family(guest,'end',key)).toEqual({code:'unavailable'})
    expect((await family(stranger,'approve',key)).links[0].status).toBe('guardian')
    expect((await family(contact,'approve',key)).links[0].status).toBe('linked')
    expect((await family(stranger)).links[0].status).toBe('linked')
    // A school link authorizes supervised tools only, never a personal coach DM.
    await checkPrivateCoachingBlocked()
    expect((await family(guest)).links).toEqual([])
    expect(await action(stranger,'group',{request:group,text:'No access',members:[]})).toEqual({code:'forbidden'})
    await db.exec('update private.native_school_offices set suspended=true')
    expect((await family(contact)).links).toEqual([])
    await db.exec('update private.native_school_offices set suspended=false')
    expect((await family(stranger,'end',key)).links).toEqual([])
    expect(await family(contact,'approve',key)).toEqual({code:'unavailable'})
    const expired=(await family(owner,'request',request)).links[0].id
    await db.exec("update private.native_school_families set requested_at=now()-interval '8 days'")
    expect(await family(stranger,'approve',{id:expired})).toEqual({code:'unavailable'})
    await db.exec('rollback')
    await family(stranger,'declare',{band:'adult'})
    expect(await action(stranger,'direct',{target:owner})).toEqual({code:'forbidden'})
    const firstLink='c'.repeat(64),secondLink='d'.repeat(64)
    const a=await action(owner,'personal_invite',{token:firstLink})
    const b=await action(owner,'personal_invite',{token:secondLink})
    expect(a).toMatchObject({code:'ok',inviteId:expect.any(String)})
    expect(b).toMatchObject({code:'ok',inviteId:expect.any(String)})
    expect(a.inviteId).not.toEqual(b.inviteId)
    expect(await action(owner,'personal_invite',{token:firstLink})).toEqual(a)
    expect(await action(owner,'invite',{token:firstLink})).toEqual({code:'invalid'})
    expect(await action(owner,'personal_invite',{room:group,token:'e'.repeat(64)})).toEqual({code:'invalid'})
    expect(await read(stranger)).toEqual({code:'ok',rooms:[],contacts:[]})
    expect(await action(stranger,'revoke_personal',{request:String(a.inviteId)})).toEqual({code:'ok'})
    expect(await action(owner,'invite',{token:'e'.repeat(64)})).toMatchObject({code:'ok'})
    expect(await action(owner,'invite',{token:contactToken})).toMatchObject({code:'ok'})
    expect(await action(contact,'preview',{token:'e'.repeat(64)})).toEqual({code:'unavailable'})
    const active=[a,b].map(link=>({id:link.inviteId,expiresAt:link.expiresAt}))
    expect(await read(owner)).toEqual({code:'ok',contacts:[],rooms:[],personalInvites:expect.arrayContaining(active)})
    expect(await action(contact,'preview',{token:firstLink})).toMatchObject({code:'ok',group:false})
    expect(await action(owner,'revoke_personal',{request:String(b.inviteId)})).toEqual({code:'ok'})
    expect(await action(stranger,'join',{token:secondLink})).toEqual({code:'unavailable'})
    expect(await read(owner)).toEqual({code:'ok',contacts:[],rooms:[],personalInvites:[active[0]]})
    expect(await action(contact,'join',{token:firstLink})).toEqual({code:'ok',contact:owner})
    await checkPartnerTimes(db)
    await db.exec('begin')
    expect((await connections(owner)).connections).toMatchObject({history:[{player:contact,seen:false}],cards:[{id:contact,played:0,favorite:false}]})
    expect((await connections(owner,'seen_connection',a.inviteId)).code).toBe('ok')
    expect((await connections(owner,'favorite',contact)).code).toBe('ok')
    expect((await connections(owner,'share_rating',contact,null,7.4)).code).toBe('ok')
    expect((await connections(owner)).connections).toMatchObject({history:[{seen:true}],cards:[{favorite:true,shared:7.4}]})
    expect((await connections(contact)).connections).toMatchObject({history:[],cards:[{favorite:false,tiq:7.4}]})
    expect((await connections(stranger)).connections).toEqual({cards:[],history:[]})
    expect((await connections(stranger,'favorite',contact)).code).toBe('forbidden')
    expect((await connections(owner,'hide_rating',contact)).code).toBe('ok')
    expect((await connections(contact)).connections).toEqual({history:[],cards:[{id:owner,favorite:false,played:0}]})
    const old=await action(owner,'personal_invite',{token:'7'.repeat(64)})
    const fresh='8'.repeat(64)
    expect((await connections(owner,'renew_link',old.inviteId,fresh)).code).toBe('cooldown')
    await db.query("update private.native_player_chat_invites set expires_at=now()-interval '1 day' where id=$1",[old.inviteId])
    expect((await connections(owner)).connections).toMatchObject({history:[{player:contact},{id:old.inviteId}]})
    expect((await connections(stranger,'renew_link',old.inviteId,fresh)).code).toBe('unavailable')
    expect((await connections(owner,'renew_link',old.inviteId,fresh)).code).toBe('ok')
    expect((await connections(owner,'renew_link',old.inviteId,fresh)).code).toBe('unavailable')
    expect((await connections(owner)).connections).toMatchObject({history:[{player:contact}]})
    await db.exec('rollback')
    expect(await action(stranger,'join',{token:firstLink})).toEqual({code:'unavailable'})
    expect(await action(owner,'revoke_personal',{request:String(a.inviteId)})).toEqual({code:'ok'})
    expect(await read(owner)).toEqual({code:'ok',contacts:[{id:contact,name:'Cam'}],rooms:[]})
    expect(await action(owner,'forget',{target:contact})).toEqual({code:'ok'})
    expect(await action(unverified,'join',{token:contactToken})).toEqual({code:'forbidden'})
    expect(await action(contact,'preview',{token:contactToken})).toEqual({code:'ok',group:false,title:'Avery'})
    expect(await action(contact,'join',{token:contactToken})).toEqual({code:'ok',contact:owner})
    expect(await action(stranger,'join',{token:contactToken})).toEqual({code:'unavailable'})
    expect(await read(owner)).toEqual({code:'ok',contacts:[{id:contact,name:'Cam'}],rooms:[]})
    expect(await read(contact)).toEqual({code:'ok',contacts:[{id:owner,name:'Avery'}],rooms:[]})
    const {roomId} = await action(owner,'direct',{target:contact})
    const direct = String(roomId)
    await checkCaptainRequests(db,direct)
    await db.exec('begin')
    await db.query('update private.native_age_decisions set review_required=true where member=$1',[contact])
    expect((await connections(contact)).code).toBe('forbidden')
    expect((await connections(owner)).connections).toEqual({cards:[],history:[]})
    expect(await read(contact,direct)).toEqual({code:'forbidden'})
    expect(await read(owner,direct)).toEqual({code:'forbidden'})
    expect(await action(contact,'join',{token:contactToken})).toEqual({code:'forbidden'})
    expect(await action(owner,'direct',{target:contact})).toEqual({code:'forbidden'})
    await db.exec('rollback')
    expect(await action(contact,'direct',{target:owner})).toEqual({code:'ok',roomId:direct})
    await db.exec(await readFile('supabase/migrations/20261114000300_native_direct_chat_hits.sql','utf8'))
    const hit = id(60), replacement = id(61)
    const playDate = new Date(Date.now()+3*86400000).toISOString().slice(0,10)
    const starts = hittingPlanStart({date:playDate,time:'18:00'})!.toISOString()
    const writeHit = async (user:string, operation:string, event=hit, response:string|null=null, room=direct) =>
      (await db.query<{value:{code:string}}>(
        'select public.native_write_chat_hit($1,$2,$3,$4,$5,$6,$7,$8,$9) value',
        [user,room,event,operation,'vetta-west',playDate,'18:00',starts,response])).rows[0].value.code
    const readHit = async (user:string) => (await db.query<{value:unknown}>(
      'select public.native_chat_hit_for_room($1,$2) value',[user,direct])).rows[0].value
    const hitsOnCalendar = async (user:string) => readCalendarChatHits((await db.query<{value:unknown}>(
      'select public.native_chat_hits_for_calendar($1,$2,$2) value',[user,playDate])).rows[0].value,playDate,playDate)
    expect(await writeHit(stranger,'hit_propose')).toBe('forbidden')
    expect(await writeHit(owner,'hit_propose')).toBe('ok')
    expect(await writeHit(owner,'hit_propose')).toBe('ok')
    expect(await writeHit(contact,'hit_propose',replacement)).toBe('hit_stale')
    expect(readChatHit(await readHit(contact))).toMatchObject({id:hit,status:'proposed',proposedBy:owner})
    expect(await readHit(stranger)).toBeNull()
    expect(await hitsOnCalendar(owner)).toEqual([])
    expect(await hitsOnCalendar(contact)).toEqual([])
    expect(await writeHit(owner,'hit_reply',hit,'accepted')).toBe('forbidden')
    await asUser(contact,async ()=>{
      expect((await db.query("select title from public.native_first_party_updates where notification_type='schedule'")).rows)
        .toEqual([{title:'New hitting plan'}])
      await expect(db.query('select public.native_chat_hit_for_room($1,$2)',[contact,direct])).rejects.toMatchObject({code:'42501'})
    })
    expect(await writeHit(contact,'hit_reply',hit,'accepted')).toBe('ok')
    expect(await writeHit(contact,'hit_reply',hit,'accepted')).toBe('ok')
    expect(await hitsOnCalendar(owner)).toMatchObject([{id:hit,partner:'Cam',startsAt:expect.any(String)}])
    expect(await hitsOnCalendar(contact)).toMatchObject([{id:hit,partner:'Avery'}])
    expect(await hitsOnCalendar(stranger)).toEqual([])
    await asUser(owner,async ()=>{
      expect((await db.query("select title from public.native_first_party_updates where notification_type='schedule'")).rows)
        .toEqual([{title:'Hitting plan accepted'}])
    })
    expect(await writeHit(owner,'hit_cancel')).toBe('ok')
    expect(await writeHit(contact,'hit_reply',hit,'accepted')).toBe('hit_stale')
    expect(await hitsOnCalendar(owner)).toEqual([])
    expect(await hitsOnCalendar(contact)).toEqual([])
    expect(readChatHit(await readHit(contact))).toMatchObject({id:hit,status:'cancelled'})
    expect(await writeHit(owner,'hit_propose',replacement)).toBe('ok')
    expect(await writeHit(contact,'hit_reply',replacement,'declined')).toBe('ok')
    expect(readChatHit(await readHit(owner))).toMatchObject({id:replacement,status:'declined'})
    const original = id(64), suggestion = id(65), counter = id(66), change = id(67), decline = id(68), cancel = id(69)
    expect(await writeHit(owner,'hit_propose',original)).toBe('ok')
    await db.exec(await readFile('supabase/migrations/20261114000400_native_chat_hit_changes.sql','utf8'))
    const readHitState = async (user:string) => (await db.query<{value:unknown}>(
      'select public.native_chat_hit_state_for_room($1,$2) value',[user,direct])).rows[0].value
    const suggest = async (user:string,event:string,replaces:string,time:string) => (await db.query<{value:{code:string}}>(
      'select public.native_suggest_chat_hit($1,$2,$3,$4,$5,$6,$7,$8) value',
      [user,direct,event,replaces,'vetta-west',playDate,time,hittingPlanStart({date:playDate,time})!.toISOString()])).rows[0].value.code
    expect(await suggest(stranger,suggestion,original,'19:00')).toBe('forbidden')
    expect(await suggest(contact,suggestion,original,'18:00')).toBe('hit_unchanged')
    expect(await suggest(contact,suggestion,original,'19:00')).toBe('ok')
    expect(await suggest(contact,suggestion,original,'19:00')).toBe('ok')
    expect(await writeHit(contact,'hit_reply',original,'accepted')).toBe('hit_stale')
    expect(await readHitState(owner)).toMatchObject({hit:{id:suggestion,status:'proposed'},confirmedHit:null})
    expect(await hitsOnCalendar(owner)).toEqual([])
    expect(await suggest(owner,counter,suggestion,'20:00')).toBe('ok')
    expect(await suggest(owner,id(70),suggestion,'21:00')).toBe('hit_stale')
    expect(await writeHit(contact,'hit_reply',counter,'accepted')).toBe('ok')

    await db.exec(await readFile('supabase/migrations/20261114000500_native_chat_hit_reminders.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261225000200_chat_hit_options.sql','utf8'))
    await db.exec('begin')
    try {
      const event=id(880)
      const offered=['16:00','17:00','18:00'].map(time=>hittingPlanStart({date:playDate,time})!.toISOString())
      const choose=async(user:string,times:string[],propose=false)=>(await db.query<{value:{code:string}}>(
        'select public.native_chat_hit_options($1,$2,$3,$4,$5,$6::timestamptz[]) value',
        [user,direct,event,propose?'hit_propose':'hit_reply',propose?'vetta-west':null,times])).rows[0].value.code
      expect((await db.query(`select has_function_privilege('authenticated',
        'public.native_chat_hit_options(uuid,uuid,uuid,text,text,timestamptz[])','EXECUTE') allowed`)).rows).toEqual([{allowed:false}])
      expect(await choose(owner,offered,true)).toBe('hit_stale')
      expect(await writeHit(owner,'hit_cancel',counter)).toBe('ok')
      expect(await choose(stranger,offered,true)).toBe('forbidden')
      expect(await choose(owner,[offered[0],offered[0]],true)).toBe('invalid')
      expect(await choose(owner,[...offered].reverse(),true)).toBe('invalid')
      expect(await choose(owner,['2020-01-01T00:00:00Z',offered[0]],true)).toBe('invalid')
      expect(await choose(owner,offered,true)).toBe('ok')
      expect(await choose(owner,offered,true)).toBe('ok')
      expect(await choose(owner,offered.slice(1),true)).toBe('hit_stale')
      const state=await readHitState(contact) as {hit:unknown}
      expect(state).toMatchObject({canOfferTimes:true})
      expect(readChatHit(state.hit)).toMatchObject({offeredStarts:offered,status:'proposed',time:'18:00'})
      expect(await readHit(stranger)).toBeNull()
      expect(await choose(owner,[offered[0]])).toBe('forbidden')
      expect(await choose(stranger,[offered[0]])).toBe('forbidden')
      expect(await choose(contact,[new Date(Date.parse(offered[0])+60000).toISOString()])).toBe('hit_stale')
      expect(await hitsOnCalendar(owner)).toEqual([])
      expect(await hitsOnCalendar(contact)).toEqual([])
      await db.exec('savepoint pending')
      await db.query('update private.native_chat_hits set offered_starts[1]=$2 where id=$1',[event,'2020-01-01T00:00:00Z'])
      expect(await choose(contact,['2020-01-01T00:00:00Z'])).toBe('hit_stale')
      expect(await hitsOnCalendar(owner)).toEqual([])
      await db.exec('rollback to pending')
      expect(await writeHit(contact,'hit_reply',event,'accepted')).toBe('ok')
      expect(await hitsOnCalendar(owner)).toMatchObject([{id:event,time:'18:00'}])
      await db.exec('rollback to pending')
      expect(await writeHit(owner,'hit_cancel',event)).toBe('ok')
      expect(await choose(contact,[offered[1]])).toBe('hit_stale')
      await db.exec('rollback to pending')
      expect(await choose(contact,[offered[1]])).toBe('ok')
      expect(await choose(contact,[offered[1]])).toBe('ok')
      expect(await choose(contact,[offered[2]])).toBe('hit_stale')
      expect(await readHit(owner)).not.toHaveProperty('offeredStarts')
      for(const user of [owner,contact])expect(await hitsOnCalendar(user)).toMatchObject([{id:event,time:'17:00'}])
      expect((await db.query(`select status from private.native_chat_hit_notices where hit_id=$1 order by status`,[event])).rows)
        .toEqual([{status:'accepted'},{status:'proposed'}])
      expect((await db.query(`select due_at=$2::timestamptz-interval '2 hours' correct
        from private.native_chat_hit_reminders where hit_id=$1`,[event,offered[1]])).rows).toEqual([{correct:true},{correct:true}])
    } finally {
      await db.exec('rollback')
    }
    const remind = async (event: string) => {
      const {rows} = await db.query<{id:string;recipient_profile_id:string}>(
        'update private.native_chat_hit_reminders set due_at=now() where hit_id=$1 returning id,recipient_profile_id',[event])
      expect(rows.map(row=>row.recipient_profile_id).sort()).toEqual([owner,contact].sort())
      return rows
    }
    const reminders = () => db.query("select id,href,read_at from native_first_party_updates where title='Hit coming up'")
    await asUser(owner,async ()=>{ expect((await reminders()).rows).toEqual([]) })
    const originalReminders = await remind(counter)
    const ownersReminder = originalReminders.find(row=>row.recipient_profile_id===owner)!.id
    const contactsReminder = originalReminders.find(row=>row.recipient_profile_id===contact)!.id
    const mark = (ids: string[]) => db.query('select id,read_at from public.native_first_party_mark_updates_read($1)',[ids])
    await db.exec(await readFile('supabase/migrations/20261114000700_native_chat_hit_push.sql','utf8'))
    await checkPartnerPractices(db,direct)
    const bindPush = async (player:string,installation:string,enabled:boolean,secret='a'.repeat(64))=>(
      await db.query('select public.bind_native_hit_push($1,$2,$3,$4,$5) ok',
        [installation,secret,player,(player===owner?'b':'c').repeat(64),enabled])
    ).rows[0]
    const claimPush = async ()=>(await db.query<{reminder_id:string;attempt_id:string;installation_id:string;profile_id:string;hit_id:string;updated_at:string}>(
      'select * from public.claim_native_hit_push()')).rows
    const deviceA=id(77),deviceB=id(78)
    expect(await claimPush()).toEqual([])
    expect(await bindPush(owner,deviceA,true)).toEqual({ok:true})
    expect(await bindPush(contact,deviceA,true,'d'.repeat(64))).toEqual({ok:false})
    const [first]=await claimPush()
    expect(first).toMatchObject({reminder_id:ownersReminder,installation_id:deviceA,profile_id:owner,hit_id:counter})
    expect(await claimPush()).toEqual([])
    await db.query('select public.finish_native_hit_push($1,$2,$3,null)',[ownersReminder,deviceA,first.attempt_id])
    expect(await claimPush()).toEqual([])
    await asUser(owner,async ()=>{
      expect((await reminders()).rows).toEqual([{id:ownersReminder,href:'/chats?room='+direct+'&hit='+counter,read_at:null}])
      await expect(mark([ownersReminder,contactsReminder])).rejects.toMatchObject({code:'P0001'})
      expect((await reminders()).rows[0]).toMatchObject({read_at:null})
      expect((await mark([ownersReminder])).rows).toMatchObject([{id:ownersReminder,read_at:expect.any(Date)}])
      expect((await mark([ownersReminder])).rows).toMatchObject([{id:ownersReminder,read_at:expect.any(Date)}])
      await expect(db.query('select id from private.native_chat_hit_reminders')).rejects.toMatchObject({code:'42501'})
    })
    await asUser(stranger,async ()=>{
      expect((await reminders()).rows).toEqual([])
      await expect(mark([contactsReminder])).rejects.toMatchObject({code:'P0001'})
      await expect(claimPush()).rejects.toMatchObject({code:'42501'})
    })

    expect(await suggest(owner,change,counter,'21:00')).toBe('ok')
    await asUser(contact,async ()=>{
      expect((await reminders()).rows).toEqual([{id:contactsReminder,href:'/chats?room='+direct+'&hit='+counter,read_at:null}])
    })
    expect(await readHitState(contact)).toMatchObject({hit:{id:change,status:'proposed'},confirmedHit:{id:counter,status:'accepted'}})
    expect(readChatHit(await readHit(contact))).toMatchObject({id:counter,status:'accepted'})
    expect(await readHitState(stranger)).toEqual({hit:null,confirmedHit:null,canOfferTimes:true})
    for (const user of [owner,contact]) expect(await hitsOnCalendar(user)).toMatchObject([{id:counter,time:'20:00'}])
    expect(await writeHit(contact,'hit_reply',change,'accepted')).toBe('ok')
    expect(await writeHit(contact,'hit_reply',change,'accepted')).toBe('ok')
    await asUser(contact,async ()=>{
      expect((await reminders()).rows).toEqual([])
      await expect(mark([contactsReminder])).rejects.toMatchObject({code:'P0001'})
    })
    expect((await db.query(`select due_at=hit.starts_at-interval '2 hours' as on_time
      from private.native_chat_hit_reminders r join private.native_chat_hits hit on hit.id=r.hit_id`)).rows)
      .toEqual([{on_time:true},{on_time:true}])
    await remind(change)
    expect(await bindPush(contact,deviceB,true)).toEqual({ok:true})
    await db.query('insert into internal_notification_preferences(profile_id,schedule_alerts_enabled) values($1,false)',[contact])
    await db.query('update internal_conversation_participants set muted=true where conversation_id=$1 and profile_id=$2',[direct,owner])
    for (const user of [owner,contact]) await asUser(user,async ()=>{ expect((await reminders()).rows).toEqual([]) })
    expect(await claimPush()).toEqual([])
    await db.query('delete from internal_notification_preferences where profile_id=$1',[contact])
    await db.query('update internal_conversation_participants set muted=false where conversation_id=$1 and profile_id=$2',[direct,owner])
    const moved=await claimPush()
    expect(moved).toHaveLength(2)
    expect(moved.map(receipt=>receipt.hit_id)).toEqual([change,change])
    expect(await bindPush(contact,deviceB,false)).toEqual({ok:true})
    await db.exec('update private.native_hit_push_delivery set retry_at=now()')
    const [retry]=await claimPush()
    expect(retry.installation_id).toBe(deviceA)
    expect(retry.attempt_id).not.toBe(moved.find(receipt=>receipt.installation_id===deviceA)!.attempt_id)
    const eligible = () => db.query('select * from public.native_hit_push_current($1,$2,$3)',[
      [...moved,retry].map(row=>row.reminder_id),[...moved,retry].map(row=>row.attempt_id),
      [...moved,retry].map(row=>row.updated_at),
    ])
    expect((await eligible()).rows).toEqual([{attempt_id:retry.attempt_id}])
    await asUser(contact,async ()=>{
      expect((await reminders()).rows).toMatchObject([{href:'/chats?room='+direct+'&hit='+change,read_at:null}])
    })
    for (const user of [owner,contact]) expect(await hitsOnCalendar(user)).toMatchObject([{id:change,time:'21:00'}])

    expect(await suggest(contact,decline,change,'17:00')).toBe('ok')
    expect(await writeHit(owner,'hit_reply',decline,'declined')).toBe('ok')
    expect(await readHitState(owner)).toMatchObject({hit:{id:change,status:'accepted'},confirmedHit:null})
    expect(await suggest(contact,cancel,change,'17:00')).toBe('ok')
    expect(await writeHit(owner,'hit_cancel',change)).toBe('ok')
    for (const user of [owner,contact]) await asUser(user,async ()=>{ expect((await reminders()).rows).toEqual([]) })
    expect((await db.query('select id from private.native_chat_hit_reminders')).rows).toEqual([])
    expect((await db.query('select reminder_id from private.native_hit_push_delivery')).rows).toEqual([])
    expect((await eligible()).rows).toEqual([])
    expect(await writeHit(owner,'hit_reply',cancel,'accepted')).toBe('hit_stale')
    for (const user of [owner,contact]) expect(await hitsOnCalendar(user)).toEqual([])
    // Remove the fixture hits before running the pre-existing chat notice assertions.
    await db.query('delete from private.native_chat_hits where room_id=$1',[direct])
    await db.exec(await readFile('supabase/migrations/20261230000200_shared_hit_proposals.sql','utf8'))
    await db.exec('begin')
    await db.query("insert into private.native_age_decisions(member,band) values($1,'adult'),($2,'adult') on conflict(member) do update set band='adult',review_required=false",[owner,contact])
    const matchId=id(877)
    const proposal=async (court:number|null=6,player=contact)=>(await db.query<{r:{code:string}}>(
      "select public.native_propose_shared_hit($1,$2,$3,$4,'vetta-west',$5,$6) r",
      [owner,player,direct,matchId,starts,court])).rows[0].r.code
    const compare=async(user:string,save=false)=>{
      const other=user===owner?contact:owner
      const row=(await db.query<{r:{times:{mine:string[];revision:string|null}}}>(
        "select public.native_partner_times($1,'time_check',$2) r",[user,other])).rows[0].r.times
      if(save){
        const picks=[{start:starts,local:playDate+'T18:00'}]
        const result=await db.query<{r:{code:string}}>("select public.native_partner_times($1,'time_pick',$2,$3,$4) r",
          [user,other,JSON.stringify(picks),row.revision])
        expect(result.rows[0].r.code).toBe('ok')
      }
      return row
    }
    expect((await db.query("select has_function_privilege('authenticated','public.native_propose_shared_hit(uuid,uuid,uuid,uuid,text,timestamptz,integer)','execute') allowed")).rows[0]).toEqual({allowed:false})
    await compare(owner,true)
    expect(await proposal()).toBe('shared_time_changed')
    await compare(contact,true)
    expect(await proposal(100)).toBe('invalid')
    expect(await proposal(6,stranger)).toBe('forbidden')
    await db.exec('savepoint before_send')
    await db.query("select public.native_partner_times($1,'time_stop',$2,null,$3)",[contact,owner,(await compare(contact)).revision])
    expect(await proposal()).toBe('shared_time_changed')
    expect(await readHit(contact)).toBeNull()
    await db.exec('rollback to before_send')
    expect(await proposal(null)).toBe('ok')
    expect(readChatHit(await readHit(owner)).courtNumber).toBeUndefined()
    await db.exec('rollback to before_send')
    expect(await proposal()).toBe('ok')
    expect(await proposal()).toBe('ok')
    expect(await proposal(4)).toBe('hit_stale')
    expect((await db.query("select status from private.native_chat_hit_notices where hit_id=$1",[matchId])).rows).toEqual([{status:'proposed'}])
    expect(readChatHit(await readHit(contact))).toMatchObject({courtNumber:6,status:'proposed'})
    for(const user of [owner,contact])expect(await hitsOnCalendar(user)).toEqual([])
    expect(await writeHit(owner,'hit_reply',matchId,'accepted')).toBe('forbidden')
    expect(await writeHit(contact,'hit_reply',matchId,'accepted')).toBe('ok')
    for(const user of [owner,contact]){
      expect(await hitsOnCalendar(user)).toEqual([expect.objectContaining({id:matchId,clubId:'vetta-west',courtNumber:6,status:'accepted'})])
      expect((await compare(user)).mine).toEqual([])
    }
    expect(await hitsOnCalendar(stranger)).toEqual([])
    expect(await writeHit(owner,'hit_cancel',matchId)).toBe('ok')
    for(const user of [owner,contact])expect(await hitsOnCalendar(user)).toEqual([])
    await db.exec('rollback')

    const send = {room:direct,request:post,text:'Want to hit on Friday?'}
    expect(await action(owner,'send',send)).toEqual({code:'ok',messageId:post})
    expect(await action(owner,'send',send)).toEqual({code:'ok',messageId:post})
    expect(await action(owner,'send',{...send,text:'Changed text'})).toEqual({code:'invalid'})
    expect(await read(stranger,direct)).toEqual({code:'forbidden'})
    expect(await read(contact,direct)).toMatchObject({code:'ok',room:{title:'Avery',messages:[{id:post,body:send.text}]}})
    const sentAt=(await db.query<{activity:string}>('select to_jsonb(created_at) activity from internal_messages where id=$1',[post])).rows[0].activity
    await db.query("update internal_conversations set updated_at='2099-01-01' where id=$1",[direct])
    expect(await read(contact)).toMatchObject({rooms:[{id:direct,unread:true,activityAt:sentAt}]})
    expect(await action(contact,'read',{room:direct,request:post})).toEqual({code:'ok'})
    expect(await read(contact)).toMatchObject({rooms:[{id:direct,unread:false}]})
    await asUser(contact,async ()=>{
      expect((await db.query('select href from public.native_first_party_updates')).rows).toEqual([{href:'/chats?room='+direct}])
      expect((await db.query('select conversation_id from public.team_chat_signals')).rows).toEqual([{conversation_id:direct}])
      expect((await db.query('select id from public.internal_messages')).rows).toEqual([])
      await expect(db.query('select public.native_player_chats_read($1,$2,null,null)',[owner,direct])).rejects.toMatchObject({code:'42501'})
    })
    await asUser(stranger,async ()=>{
      expect((await db.query('select * from public.team_chat_signals')).rows).toEqual([])
      await expect(db.query('insert into public.internal_conversation_participants(conversation_id,profile_id) values($1,$2)',[direct,stranger])).rejects.toMatchObject({code:'42501'})
    })
    await asUser(contact,async()=>{
      await expect(db.query(reportSql,[contact,direct,post,'youth_safety',true])).rejects.toMatchObject({code:'42501'})
    })
    expect(await report(owner,direct,post)).toBe('forbidden')
    expect(await report(stranger,direct,post)).toBe('forbidden')
    expect(await report(contact,direct,groupPost)).toBe('forbidden')
    expect(await report(contact,direct,post,true,'bad_reason')).toBe('invalid')
    await db.exec(await readFile('supabase/migrations/20261224000900_native_prior_chat_safety.sql','utf8'))
    const safety=async(member:string,op:string,message:string|null=null)=>(await db.query<{value:{code:string;items:unknown[]}}>(
      'select native_prior_chat_safety($1,$2,$3) value',[member,op,message])).rows[0].value
    expect(await safety(contact,'read')).toEqual({code:'unavailable'})
    await db.exec('begin')
    await db.query('update private.native_age_decisions set review_required=true where member in ($1,$2)',[contact,stranger])
    expect(await read(contact,direct)).toEqual({code:'forbidden'})
    const earlier=await safety(contact,'read')
    expect(earlier.items).toMatchObject([{id:post,blocked:false,reported:false}])
    expect(JSON.stringify(earlier)).not.toContain(send.text)
    expect(await safety(stranger,'report_block',post)).toEqual({code:'unavailable'})
    expect(await safety(contact,'report_block',post)).toEqual({code:'ok'})
    expect((await safety(contact,'read')).items).toMatchObject([{id:post,blocked:true,reported:true}])
    await db.exec("update private.native_safety_cutoff set before_at='2000-01-01'")
    expect((await safety(contact,'read')).items).toEqual([])
    expect(await safety(contact,'report_block',post)).toEqual({code:'unavailable'})
    await db.exec('rollback')
    expect(await action(contact,'report',{room:direct,request:post,text:'spam'})).toEqual({code:'ok'})
    expect(await report(contact,direct,post,false)).toBe('ok')
    expect(await read(contact,direct)).toMatchObject({code:'ok'})
    await db.exec('begin')
    expect(await report(contact,direct,post)).toBe('ok')
    expect(await report(contact,direct,post)).toBe('ok')
    expect((await db.query('select reason,reported_user_id,message_body from public.team_chat_reports where reporter_user_id=$1 and message_id=$2',[contact,post])).rows)
      .toEqual([{reason:'youth_safety',reported_user_id:owner,message_body:send.text}])
    expect(await read(contact,direct)).toEqual({code:'forbidden'})
    expect(await action(owner,'send',{...send,request:id(99)})).toEqual({code:'forbidden'})
    await db.exec('rollback')
    expect(await action(contact,'block',{room:direct,target:owner})).toEqual({code:'ok'})
    expect(await action(owner,'send',{...send,request:id(99)})).toEqual({code:'forbidden'})
    await asUser(contact,async ()=>{
      expect((await db.query('select href from public.native_first_party_updates')).rows).toEqual([])
      expect((await db.query('select * from public.team_chat_signals')).rows).toEqual([])
    })

    expect(await action(owner,'group',{request:group,text:'Friday practice',members:[stranger]})).toEqual({code:'forbidden'})
    expect(await action(owner,'group',{request:group,text:'Friday practice',members:[]})).toEqual({code:'ok',roomId:group})
    expect(await writeHit(owner,'hit_propose',id(62),null,group)).toBe('forbidden')
    expect(await action(owner,'invite',{room:group,token:groupToken})).toMatchObject({code:'ok'})
    expect(await read(guest)).toEqual({code:'ok',contacts:[],rooms:[]})
    expect(await action(guest,'preview',{token:groupToken})).toEqual({code:'ok',group:true,title:'Friday practice'})
    expect(await read(guest,group)).toEqual({code:'forbidden'})
    expect(await action(guest,'join',{token:groupToken})).toEqual({code:'ok',roomId:group})
    expect(await action(stranger,'join',{token:groupToken})).toEqual({code:'ok',roomId:group})
    // Practice cover lives in the team suite. Keep its mixed-batch hook in this chat fixture.
    await db.exec('create function private.mark_cover_expiry_read(uuid[]) returns void language sql as $$ select $$')
    await db.exec(await readFile('supabase/migrations/20261224000400_exhibition_alerts.sql','utf8'))
    await asUser(guest,async()=>{
      await expect(db.query('select * from private.player_exhibition_alerts')).rejects.toMatchObject({code:'42501'})
      await expect(db.query('select native_request_exhibition_sub($1,$2,$3,$4)',[owner,group,post,groupPost])).rejects.toMatchObject({code:'42501'})
      await expect(db.query('select * from private.player_exhibition_entries')).rejects.toMatchObject({code:'42501'})
      await expect(db.query('select native_chat_with_exhibitions($1,$2,null,null)',[owner,group])).rejects.toMatchObject({code:'42501'})
    })
    await db.exec('begin')
    const fourth=id(701),fifth=id(702),match=id(703),later=id(704)
    for(const user of [fourth,fifth]){
      await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[user,user+'@example.test'])
      expect(await family(user,'screen')).toMatchObject({band:'unknown'})
      expect(await action(user,'join',{token:groupToken})).toEqual({code:'forbidden'})
      await family(user,'declare',{band:'adult'})
      expect(await action(user,'join',{token:groupToken})).toMatchObject({code:'ok'})
    }
    const start=new Date(Date.now()+86400000).toISOString()
    const play=async(user:string,op:string,game=match,partner:string|null=null,spots=4,chat=group)=>
      (await db.query<{code:string}>("select native_chat_exhibition_action($1,$2,$3,$4,$5,'vetta-concord',$6,true,$7,'6-4',true)->>'code' as code",
        [user,chat,game,'exhibition_'+op,start,spots,partner])).rows[0].code
    const cards=async(user:string)=>readExhibitions((await db.query<{value:unknown}>(
      "select native_chat_with_exhibitions($1,$2,null,null)#>'{room,exhibitions}' as value",[user,group])).rows[0].value)
    const declineExhibition=(user:string)=>db.query("select native_chat_exhibition_action($1,$2,$3,'exhibition_reply',p_playing=>false)",[user,group,match])
    const requestSub=async(user:string,opening:string)=>(await db.query<{code:string}>(
      "select native_request_exhibition_sub($1,$2,$3,$4)->>'code' as code",[user,group,match,opening])).rows[0].code
    const matchAlerts=async()=>(await db.query<{id:string;title:string;href:string;read_at:Date|null}>(
      'select id,title,href,read_at from native_first_party_updates where schedule_event_id=$1',[match])).rows
    expect(await play(guest,'create')).toBe('forbidden')
    expect(await play(owner,'create',match,null,2,direct)).toBe('forbidden')
    expect(await play(owner,'create')).toBe('ok')
    expect(await play(owner,'create')).toBe('ok')
    expect(await play(owner,'create',later)).toBe('stale')
    expect(await play(guest,'cancel')).toBe('forbidden')
    expect(await play(contact,'reply')).toBe('forbidden')
    expect(await play(guest,'reply')).toBe('ok')
    await db.exec('savepoint exhibition_alerts')
    // Two hours before play, only opted-in players in this group see the reminder.
    expect((await db.query(`select count(*)::integer as total from private.player_exhibition_alerts a
      join private.player_exhibitions g on g.id=a.exhibition_id where a.exhibition_id=$1
      and a.kind='reminder' and a.due_at=g.starts_at-interval '2 hours'`,[match])).rows).toEqual([{total:2}])
    await asUser(guest,async()=>{expect(await matchAlerts()).toEqual([])})
    await db.query("update private.player_exhibition_alerts set due_at=now() where exhibition_id=$1",[match])
    const href='/chats?room='+group+'&exhibition='+match
    let receipt=''
    await asUser(guest,async()=>{
      const rows=await matchAlerts()
      expect(rows).toMatchObject([{title:'Exhibition coming up',href,read_at:null}])
      receipt=rows[0].id
      expect((await mark([receipt])).rows[0]).toMatchObject({id:receipt,read_at:expect.anything()})
      expect((await matchAlerts())[0].read_at).toBeTruthy()
    })
    await asUser(stranger,async()=>{
      expect(await matchAlerts()).toEqual([])
      await db.exec('savepoint foreign_receipt')
      await expect(mark([receipt])).rejects.toMatchObject({code:'P0001'})
      await db.exec('rollback to foreign_receipt')
    })
    await db.query('update internal_conversation_participants set muted=true where profile_id=$1',[guest])
    await asUser(guest,async()=>{expect(await matchAlerts()).toEqual([])})
    await db.query('update internal_conversation_participants set muted=false where profile_id=$1',[guest])
    await declineExhibition(stranger)
    expect((await cards(owner))[0].opening).toBeUndefined()
    await declineExhibition(guest)
    await asUser(guest,async()=>{expect(await matchAlerts()).toEqual([])})
    const opening=(await cards(owner))[0].opening!
    expect(opening).toBeTruthy()
    expect((await cards(guest))[0].opening).toBeUndefined()
    await asUser(owner,async()=>{expect(await matchAlerts()).toEqual(expect.arrayContaining([expect.objectContaining({title:'Exhibition spot opened',href})]))})
    expect(await requestSub(guest,opening)).toBe('forbidden')
    expect(await requestSub(owner,id(710))).toBe('stale')
    await db.query('insert into internal_notification_preferences(profile_id,schedule_alerts_enabled) values($1,false)',[fourth])
    await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[fifth,owner])
    expect(await requestSub(owner,opening)).toBe('none')
    await db.query('delete from team_chat_blocks where owner_user_id=$1',[fifth])
    expect(await requestSub(owner,opening)).toBe('ok')
    expect(await requestSub(owner,opening)).toBe('ok')
    expect((await cards(owner))[0].requested).toBe(true)
    for(const user of [guest,stranger,fourth,contact]) await asUser(user,async()=>{expect(await matchAlerts()).toEqual([])})
    await asUser(fifth,async()=>{expect(await matchAlerts()).toMatchObject([{title:'Sub needed',href}])})
    await db.exec('savepoint close_match')
    await db.query('update private.player_exhibitions set starts_at=now() where id=$1',[match])
    for(const user of [fifth,owner]) await asUser(user,async()=>{expect(await matchAlerts()).toEqual([])})
    expect(await requestSub(owner,opening)).toBe('stale')
    await db.exec('rollback to close_match')
    await db.exec('savepoint remove_host')
    await db.query('delete from internal_conversation_participants where conversation_id=$1 and profile_id=$2',[group,owner])
    expect((await db.query('select id from private.player_exhibition_alerts where exhibition_id=$1',[match])).rows).toEqual([])
    await db.exec('rollback to remove_host')
    await db.query('update internal_conversation_participants set muted=true where profile_id=$1',[fifth])
    await asUser(fifth,async()=>{expect(await matchAlerts()).toEqual([])})
    await db.query('update internal_conversation_participants set muted=false where profile_id=$1',[fifth])
    for(const user of [guest,stranger,fourth]) expect(await play(user,'reply')).toBe('ok')
    await asUser(fifth,async()=>{expect(await matchAlerts()).toEqual([])})
    expect(await requestSub(owner,opening)).toBe('stale')
    await declineExhibition(guest)
    expect((await cards(owner))[0].opening).not.toBe(opening)
    expect(await requestSub(owner,opening)).toBe('stale')
    expect(await requestSub(owner,(await cards(owner))[0].opening!)).toBe('none')
    await asUser(fifth,async()=>{expect(await matchAlerts()).toEqual([])})
    expect(await play(owner,'cancel')).toBe('ok')
    await asUser(owner,async()=>{expect(await matchAlerts()).toEqual([])})
    await db.exec('rollback to exhibition_alerts')
    expect(await play(stranger,'reply')).toBe('ok')
    expect(await cards(guest)).toMatchObject([{count:3,playing:true,upcoming:true}])
    expect(await play(fourth,'reply')).toBe('ok')
    expect(await play(fifth,'reply')).toBe('full')
    const signal=async()=>(await db.query('select revision from team_chat_signals where conversation_id=$1',[group])).rows
    const fullSignal=await signal()
    expect(await action(owner,'remove',{room:group,target:fourth})).toMatchObject({code:'ok'})
    expect((await cards(owner))[0].opening).toBeTruthy()
    expect(await signal()).not.toEqual(fullSignal)
    expect(await play(fourth,'reply')).toBe('forbidden')
    expect(await play(fifth,'reply')).toBe('ok')
    expect((await cards(owner))[0].opening).toBeUndefined()
    expect(await play(owner,'score',match,guest)).toBe('stale')
    const finish=async(game:string)=>db.query("update private.player_exhibitions set starts_at=now()-interval '2 hours' where id=$1",[game])
    await finish(match)
    const privateSignal=await signal()
    expect(await play(owner,'score',match,contact)).toBe('invalid')
    expect(await play(owner,'score',match,owner)).toBe('invalid')
    expect(await play(owner,'score',match,guest)).toBe('ok')
    expect(await play(owner,'score',match,guest)).toBe('ok')
    expect(await cards(owner)).toMatchObject([{result:{wins:1,losses:0,partner:guest,score:'6-4'}}])
    expect(await cards(guest)).toMatchObject([{result:null}])
    expect(await signal()).toEqual(privateSignal)
    expect(await play(owner,'create',later)).toBe('ok')
    for(const user of [guest,stranger,fifth]) expect(await play(user,'reply',later)).toBe('ok')
    await finish(later)
    expect(await play(owner,'score',later,guest)).toBe('ok')
    expect((await cards(owner))[0].result?.wins).toBe(2)
    expect(await play(owner,'score',later,fifth)).toBe('ok')
    expect((await cards(owner)).map(c=>c.result?.wins)).toEqual([1,1])
    expect(await play(owner,'clear',later)).toBe('ok')
    expect((await cards(owner)).filter(c=>c.result)).toHaveLength(1)
    expect(await play(owner,'create',id(705),null,2)).toBe('ok')
    expect(await play(owner,'cancel',id(705))).toBe('ok')
    expect((await cards(owner)).some(c=>c.upcoming)).toBe(false)
    const singles=id(706)
    expect(await play(owner,'create',singles,null,2)).toBe('ok')
    expect(await play(guest,'reply',singles)).toBe('ok')
    expect(await play(fifth,'reply',singles)).toBe('full')
    await finish(singles)
    expect(await play(owner,'score',singles,guest)).toBe('invalid')
    expect(await play(owner,'score',singles)).toBe('ok')
    expect((await cards(owner)).find(game=>game.id===singles)?.result).toMatchObject({wins:1,partner:null})
    expect((await cards(fifth)).some(game=>game.id===singles)).toBe(false)
    await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[guest,owner])
    expect(await cards(guest)).toEqual([])
    expect(await play(guest,'score',singles)).toBe('stale')
    await db.exec('rollback')
    const practice = id(41)
    const startsAt = new Date(Date.now()+86400000).toISOString()
    const changePractice = async (user:string, op:string, reply:string|null = null, room=group) =>
      (await db.query<{value:unknown}>('select native_group_practice_action($1,$2,$3,$4,$5,$6,$7,$8) as value',
        [user,room,practice,op,startsAt,'Court 2',2,reply])).rows[0].value
    const practiceRoom = async (user:string) =>
      (await db.query<{value:unknown}>('select native_player_chat_room_with_practice($1,$2,null,null) as value',
        [user,group])).rows[0].value
    expect(await changePractice(guest,'practice_create')).toEqual({code:'forbidden'})
    expect(await changePractice(owner,'practice_create',null,direct)).toEqual({code:'forbidden'})
    expect(await changePractice(owner,'practice_create')).toEqual({code:'ok'})
    expect(await changePractice(owner,'practice_create')).toEqual({code:'ok'})
    expect(await changePractice(guest,'practice_reply','in')).toEqual({code:'ok'})
    expect(await changePractice(stranger,'practice_reply','in')).toEqual({code:'ok'})
    expect(await changePractice(owner,'practice_reply','in')).toEqual({code:'full'})
    expect(await practiceRoom(guest)).toMatchObject({room:{practice:{id:practice,mine:'in',inCount:2,
      players:[{name:'Jamie'},{name:'Riley'}]}}})
    expect(await changePractice(guest,'practice_reply','out')).toEqual({code:'ok'})
    expect(await changePractice(owner,'practice_reply','in')).toEqual({code:'ok'})
    expect(await action(guest,'invite',{room:group,token:'c'.repeat(64)})).toEqual({code:'forbidden'})
    expect(await action(guest,'send',{room:group,request:groupPost,text:'Court 2 at 6 pm'})).toEqual({code:'ok',messageId:groupPost})
    expect(await read(stranger,group)).toMatchObject({room:{title:'Friday practice',messages:[{id:groupPost,author:guest,name:'Jamie'}]}})
    await db.exec('begin')
    expect(await report(stranger,group,post)).toBe('forbidden')
    expect(await report(stranger,group,groupPost)).toBe('ok')
    expect(await read(stranger,group)).toMatchObject({room:{messages:[]}})
    expect(await read(owner,group)).toMatchObject({room:{messages:[{id:groupPost}]}})
    await db.exec('rollback')
    expect(await action(owner,'remove',{room:group,target:stranger})).toEqual({code:'ok'})
    expect(await practiceRoom(owner)).toMatchObject({room:{practice:{mine:'in',inCount:1,players:[{name:'Avery'}]}}})
    expect(await practiceRoom(stranger)).toEqual({code:'forbidden'})
    expect(await changePractice(stranger,'practice_reply','in')).toEqual({code:'forbidden'})
    await db.exec(await readFile('supabase/migrations/20261114000100_native_group_practice_edit.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261225000300_group_practice_polls.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261225000400_group_practice_waitlist.sql','utf8'))
    const deviceSetup=await readFile('supabase/migrations/20261119000100_native_coach_activity.sql','utf8')
    await db.exec(deviceSetup.split('-- The notice and the assignment')[0]+'commit;')
    await db.exec(await readFile('supabase/migrations/20261127000100_android_activity_push.sql','utf8'))
    const reminderSql=await readFile('supabase/migrations/20261225000500_group_practice_reminders.sql','utf8')
    await db.exec(reminderSql.replace(/commit;\s*$/,'rollback;'))
    await db.exec(reminderSql)
    const weeklySql=await readFile('supabase/migrations/20261225000600_group_practice_weeks.sql','utf8')
    await db.exec(weeklySql.replace(/commit;\s*$/,'rollback;'))
    await db.exec(weeklySql)
    const joinSql=await readFile('supabase/migrations/20261225000700_group_practice_join_dates.sql','utf8')
    await db.exec(joinSql.replace(/commit;\s*$/,'rollback;'))
    await db.exec(joinSql)
    const groupCalendarSql=await readFile('supabase/migrations/20261225000800_group_practice_calendar.sql','utf8')
    await db.exec(groupCalendarSql.replace(/commit;\s*$/,'rollback;'))
    await db.exec(groupCalendarSql)
    for(const fn of [
      'native_group_practices_for_calendar(uuid,date,date)',
      'native_join_practice_dates(uuid,uuid,uuid[],uuid[])',
      'native_chat_with_practice_dates(uuid,uuid)',
      'native_group_practice_weeks(uuid,uuid,uuid,timestamptz[],text,text,integer)',
      'native_group_practice_attendance(uuid,uuid,uuid,uuid,boolean,boolean)',
      'bind_native_practice_push(uuid,text,uuid,text,boolean,boolean,boolean)',
      'native_group_practice_reminder(uuid,uuid,uuid,uuid,uuid,integer)',
      'claim_group_practice_push(uuid)',
      'group_practice_push_current(uuid[],uuid[],timestamptz[])',
      'finish_group_practice_push(uuid,uuid,uuid,timestamptz)',
    ]){
      expect((await db.query(`select has_function_privilege('anon',$1,'EXECUTE') guest,
        has_function_privilege('authenticated',$1,'EXECUTE') member,
        has_function_privilege('service_role',$1,'EXECUTE') backend`,['public.'+fn])).rows)
        .toEqual([{guest:false,member:false,backend:true}])
    }
    const addPracticeGuest=async(user:string)=>{
      await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[user,user+'@example.test'])
      await family(user,'screen')
      await family(user,'declare',{band:'adult'})
      expect(await action(user,'join',{token:groupToken})).toMatchObject({code:'ok'})
    }
    await db.exec('begin')
    try {
      expect(await changePractice(owner,'practice_cancel')).toEqual({code:'ok'})
      // Cross a real US clock change and keep the local hour fixed.
      const slots=(await db.query<{at:string}>(`
        with transition as (
          select d::date as day from generate_series(current_date+10,current_date+280,interval '1 day') d
          where timezone('America/Chicago',d)-timezone('America/Chicago',d-interval '1 day')<>interval '1 day'
          order by d limit 1
        ) select ((day-4+7*n+time '18:00') at time zone 'America/Chicago')::text as at
        from transition,generate_series(0,2) n order by n`)).rows.map(row=>row.at)
      expect(slots).toHaveLength(3)
      expect(Date.parse(slots[1])-Date.parse(slots[0])).not.toEqual(7*86400000)
      const seriesId=id(901)
      const create=async(user=owner,dates=slots,key=seriesId,zone='America/Chicago')=>
        (await db.query<{code:string}>("select public.native_group_practice_weeks($1,$2,$3,$4,$5,'Court 6',2)->>'code' as code",
          [user,group,key,dates,zone])).rows[0].code
      const dates=async(user:string)=>(await db.query<{room:{practice:{id:string;inCount:number;revision:string};weekly:{
        later:{id:string;mine:string;revision:string;queue:{waiting:number}}[];attendance:{players:{attended:boolean|null}[]}[]
      }}}>("select public.native_chat_with_practice_dates($1,$2)->'room' as room",[user,group])).rows[0].room
      expect(await create(guest)).toBe('forbidden')
      expect(await create(owner,[slots[0],slots[0]])).toBe('invalid')
      expect(await create(owner,slots,seriesId,'Unknown/Zone')).toBe('invalid')
      expect(await create(owner,slots,seriesId,'UTC')).toBe('invalid')
      expect((await dates(owner)).practice).toBeNull()
      expect(await create()).toBe('ok')
      expect(await create()).toBe('ok')
      expect(await create(owner,slots,id(902))).toBe('stale')
      expect(await dates(stranger)).toBeNull()
      const plan=await dates(guest)
      expect(plan.practice.id).toBe(seriesId)
      expect(plan.weekly.later).toHaveLength(2)
      expect(await practiceRoom(guest)).toMatchObject({room:{practice:{id:seriesId}}})
      const second=plan.weekly.later[0]
      const third=plan.weekly.later[1]
      const calendarFor=async(user:string)=>(await db.query<{items:{id:string;room:string;court:string;startsAt:string}[]}>(
        'select public.native_group_practices_for_calendar($1,$2::timestamptz::date,$3::timestamptz::date) items',
        [user,slots[0],slots[2]])).rows[0].items
      expect(await calendarFor(guest)).toEqual([])
      const joinDates=async(user:string,picks=[plan.practice,third])=>
        (await db.query<{code:string}>("select public.native_join_practice_dates($1,$2,$3,$4)->>'code' as code",
          [user,group,picks.map(p=>p.id),picks.map(p=>p.revision)])).rows[0].code
      expect(await joinDates(stranger)).toBe('forbidden')
      expect(await joinDates(guest,[second,second])).toBe('invalid')
      expect(await joinDates(guest,[])).toBe('invalid')
      expect(await joinDates(guest,[plan.practice,{...third,revision:id(917)}])).toBe('stale')
      expect((await dates(guest)).practice.inCount).toBe(0)
      await db.exec('savepoint multi_join')
      expect(await joinDates(guest)).toBe('ok')
      const signed=await dates(guest)
      expect(signed.practice).toMatchObject({mine:'in',inCount:1,queue:{reminder:{minutes:120}}})
      expect(signed.weekly.later.map(d=>d.mine)).toEqual([null,'in'])
      expect(signed.weekly.later[1].queue).toMatchObject({reminder:{minutes:120}})
      expect(await joinDates(guest)).toBe('ok')
      expect(await dates(guest)).toEqual(signed)
      const calendar=await calendarFor(guest)
      expect(calendar.map(day=>day.id)).toEqual([seriesId,third.id])
      expect(Object.keys(calendar[0]).sort()).toEqual(['court','id','room','startsAt','title'])
      expect(await calendarFor(owner)).toEqual([])
      expect(await calendarFor(stranger)).toEqual([])
      await db.query("select native_group_practice_action($1,$2,$3,'practice_reply',null,null,null,'out')",[guest,group,third.id])
      expect((await calendarFor(guest)).map(day=>day.id)).toEqual([seriesId])
      expect(await joinDates(guest,[second,third])).toBe('stale')
      expect((await dates(guest)).weekly.later.map(d=>d.mine)).toEqual([null,'out'])
      await db.query("select native_group_practice_action($1,$2,$3,'practice_cancel',null,null,null,null)",[owner,group,seriesId])
      expect(await calendarFor(guest)).toEqual([])
      await db.exec('rollback to savepoint multi_join')
      const join=async(user:string)=>(await db.query<{code:string}>(
        "select public.native_group_practice_action($1,$2,$3,'practice_reply',null,null,null,'in')->>'code' as code",
        [user,group,second.id])).rows[0].code
      expect(await join(guest)).toBe('ok')
      expect(await join(owner)).toBe('ok')
      const updated=await dates(guest)
      expect(updated.practice.inCount).toBe(0)
      expect(updated.weekly.later.map(w=>w.mine)).toEqual(['in',null])
      await addPracticeGuest(fourth)
      expect(await join(fourth)).toBe('full')
      expect(await joinDates(fourth,[plan.practice,second])).toBe('full')
      expect((await dates(fourth)).practice.inCount).toBe(0)
      const wait=await db.query("select public.native_group_practice_waitlist($1,$2,$3,'practice_wait',$4,null) as result",
        [fourth,group,second.id,second.revision])
      expect(wait.rows[0]).toMatchObject({result:{code:'ok'}})
      expect((await dates(fourth)).weekly.later.map(date=>date.queue.waiting)).toEqual([1,0])
      expect((await dates(fourth)).weekly.later[0].queue).toMatchObject({mine:{position:1}})
      expect(await calendarFor(fourth)).toEqual([])
      expect(await joinDates(fourth,[plan.practice,second])).toBe('stale')
      await db.exec('savepoint reserved')
      await addPracticeGuest(fifth)
      await db.query("select native_group_practice_action($1,$2,$3,'practice_reply',null,null,null,'out')",[owner,group,second.id])
      expect((await dates(fifth)).weekly.later[0].queue).toMatchObject({held:1})
      expect(await calendarFor(fourth)).toEqual([])
      expect(await joinDates(fifth,[plan.practice,second])).toBe('full')
      expect(await joinDates(fourth,[plan.practice,second])).toBe('stale')
      expect((await dates(fourth)).practice.inCount).toBe(0)
      await db.exec('rollback to savepoint reserved')
      expect((await dates(guest)).weekly.later[0].queue).toMatchObject({mine:null,reminder:{minutes:120}})
      expect((await dates(guest)).weekly.later[1].queue).not.toHaveProperty('reminder')
      const movedStart=new Date(Date.parse(slots[1])+3600000)
      expect((await db.query("select native_edit_group_practice($1,$2,$3,$4,$5,$6,'Court 7',2) as value",
        [owner,group,second.id,second.revision,id(905),movedStart.toISOString()])).rows[0]).toMatchObject({value:{code:'ok'}})
      const moved=await calendarFor(guest)
      expect(moved).toMatchObject([{id:second.id,court:'Court 7',room:group}])
      expect(Date.parse(moved[0].startsAt)).toEqual(movedStart.getTime())
      await db.exec('savepoint calendar_privacy')
      await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[guest,owner])
      expect(await calendarFor(guest)).toEqual([])
      await db.exec('rollback to savepoint calendar_privacy')
      await asUser(guest,async()=>{
        const notices=await db.query("select href,schedule_event_id from public.native_first_party_updates where title='Group practice changed'")
        expect(notices.rows).toContainEqual({href:'/chats?room='+group+'&practice='+second.id,schedule_event_id:second.id})
      })
      expect(await create()).toBe('stale')
      const mark=async(user:string,was:boolean|null,now:boolean|null,player=guest)=>
        (await db.query<{code:string}>("select public.native_group_practice_attendance($1,$2,$3,$4,$5,$6)->>'code' as code",
          [user,group,second.id,player,was,now])).rows[0].code
      expect(await mark(owner,null,true)).toBe('stale')
      expect(await mark(guest,null,true)).toBe('forbidden')
      await db.query("update private.native_group_practices set starts_at=now()-interval '10 minutes' where id=$1",[second.id])
      expect(await mark(owner,null,true,stranger)).toBe('stale')
      expect(await mark(owner,null,true)).toBe('ok')
      expect(await mark(owner,null,true)).toBe('ok')
      expect(await mark(owner,null,false)).toBe('stale')
      expect((await dates(guest)).weekly.attendance).toEqual([])
      expect((await dates(owner)).weekly.attendance[0].players).toContainEqual(expect.objectContaining({id:guest,attended:true}))
      expect(await mark(owner,true,null)).toBe('ok')
      await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[guest,owner])
      expect(await mark(owner,null,true)).toBe('stale')
      expect((await dates(owner)).weekly.attendance[0].players).toHaveLength(1)
      expect((await dates(guest)).weekly.later).toEqual([])
      expect(await create()).toBe('stale')
    } finally {await db.exec('rollback')}
    await db.exec('begin')
    try {
      for(const user of [fourth,fifth])await addPracticeGuest(user)
      const current=async(user:string)=>(await practiceRoom(user) as {
        room:{practice:{revision:string;queue:{waiting:number;held:number;mine:{ticket:string;position:number;until:string|null}|null;reminder?:{minutes:number;version:string;phone:boolean;muted:boolean}}}}
      }).room.practice
      const version=(await current(owner)).revision
      const seat=async(user:string,op='practice_wait',ticket:string|null=null,rev=version)=>(await db.query<{value:{code:string}}>(
        'select public.native_group_practice_waitlist($1,$2,$3,$4,$5,$6) as value',[user,group,practice,op,rev,ticket])).rows[0].value.code
      const alerts=async(user:string)=>{
        let notices:{id:string;title:string;href:string;read_at:unknown}[]=[]
        await asUser(user,async()=>{
          notices=(await db.query<typeof notices[number]>(`select id,title,href,read_at from native_first_party_updates
            where schedule_event_id=$1 and href like '%&practice=%'`,[practice])).rows
        })
        return notices
      }
      expect(await seat(guest)).toBe('open')
      expect(await changePractice(guest,'practice_reply','in')).toEqual({code:'ok'})
      expect(await seat(stranger)).toBe('forbidden')
      expect(await seat(owner)).toBe('stale')
      expect(await seat(fourth)).toBe('ok')
      expect(await seat(fourth)).toBe('ok')
      expect(await seat(fifth)).toBe('ok')
      const ticket=(await current(fourth)).queue.mine!.ticket
      const second=(await current(fifth)).queue.mine!.ticket
      expect((await current(fifth)).queue.mine).toMatchObject({position:2,until:null})
      expect((await current(owner)).queue).toMatchObject({waiting:2,held:0,mine:null,reminder:{minutes:120,phone:false}})
      expect((await current(fourth)).queue.reminder).toBeUndefined()
      await db.exec('savepoint test_reminders')
      const pref=async()=> (await current(owner)).queue.reminder!
      const initial=(await pref()).version
      const choose=async(minutes:number,v=initial,user=owner,rev=version)=>(await db.query<{value:{code:string}}>(
        'select public.native_group_practice_reminder($1,$2,$3,$4,$5,$6) as value',[user,group,practice,rev,v,minutes])).rows[0].value.code
      expect(await choose(12)).toBe('invalid')
      expect(await choose(30,initial,stranger)).toBe('forbidden')
      expect(await choose(30,initial,fourth)).toBe('stale')
      expect(await choose(30,initial,guest)).toBe('stale')
      expect(await choose(30,initial,owner,id(99))).toBe('stale')
      expect(await choose(60)).toBe('ok')
      expect(await choose(60)).toBe('ok')
      expect(await choose(30)).toBe('stale')
      expect((await current(guest)).queue.reminder?.minutes).toBe(120)
      const install=id(180),secret='f'.repeat(64),token='9'.repeat(64)
      const register=async()=>(await db.query('select public.bind_native_practice_push($1,$2,$3,$4,true,true,false) ok',
        [install,secret,owner,token])).rows[0]
      expect(await register()).toEqual({ok:true})
      expect((await pref()).phone).toBe(true)
      const due=async()=>(await db.query<{reminder_id:string;attempt_id:string;updated_at:string}>(
        'select reminder_id,attempt_id,updated_at::text from public.claim_group_practice_push()')).rows
      expect(await due()).toHaveLength(0)
      await db.query(`update private.native_group_practices set starts_at=now()+interval '40 minutes' where id=$1`,[practice])
      expect((await pref()).minutes).toBe(60)
      expect(await alerts(owner)).toHaveLength(1)
      const [claimed]=await due()
      expect(claimed.reminder_id).toBe((await pref()).version)
      expect(await due()).toHaveLength(0)
      const live=async()=>(await db.query('select * from public.group_practice_push_current($1,$2,$3)',
        [[claimed.reminder_id],[claimed.attempt_id],[claimed.updated_at]])).rows
      expect(await live()).toHaveLength(1)
      await db.exec('savepoint check_privacy')
      await db.query(`update private.native_group_practices set starts_at=now()+interval '2 days' where id=$1`,[practice])
      expect(await live()).toHaveLength(0)
      expect(await due()).toHaveLength(0)
      await db.exec('rollback to check_privacy')
      expect(await changePractice(owner,'practice_cancel')).toEqual({code:'ok'})
      expect(await live()).toHaveLength(0)
      expect(await due()).toHaveLength(0)
      await db.exec('rollback to check_privacy')
      await db.query('update internal_conversation_participants set muted=true where conversation_id=$1 and profile_id=$2',[group,owner])
      expect((await pref()).muted).toBe(true)
      expect(await live()).toHaveLength(0)
      await db.exec('rollback to check_privacy')
      await db.query('insert into internal_notification_preferences(profile_id,schedule_alerts_enabled) values($1,false)',[owner])
      expect(await live()).toHaveLength(0)
      await db.exec('rollback to check_privacy')
      await db.query('select public.bind_native_hit_push($1,$2,$3,$4,true,true)',[install,secret,owner,token])
      expect(await live()).toHaveLength(0)
      expect((await pref()).phone).toBe(false)
      await db.exec('rollback to check_privacy')
      expect((await db.query('select public.bind_native_practice_push($1,$2,$3,$4,true,true,true) ok',
        [id(181),secret,guest,'x'.repeat(50)])).rows[0]).toEqual({ok:true})
      const [otherAlert]=await due()
      expect(otherAlert.reminder_id).toBe((await current(guest)).queue.reminder?.version)
      await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[guest,owner])
      expect((await db.query('select * from public.group_practice_push_current($1,$2,$3)',
        [[otherAlert.reminder_id],[otherAlert.attempt_id],[otherAlert.updated_at]])).rows).toEqual([])
      await db.exec('rollback to check_privacy')
      expect(await choose(0,claimed.reminder_id)).toBe('ok')
      expect(await live()).toHaveLength(0)
      expect(await alerts(owner)).toHaveLength(0)
      await db.query(`update private.native_group_practices set starts_at=now()+interval '20 minutes' where id=$1`,[practice])
      expect((await pref()).minutes).toBe(0)
      expect(await due()).toHaveLength(0)
      expect(await choose(30,(await pref()).version)).toBe('ok')
      const [next]=await due()
      expect(next.attempt_id).not.toBe(claimed.attempt_id)
      await db.query('select public.finish_group_practice_push($1,$2,$3,null)',[next.reminder_id,install,next.attempt_id])
      await db.exec('update private.group_practice_delivery set retry_at=now()')
      expect(await due()).toHaveLength(0)
      expect(await changePractice(owner,'practice_reply','out')).toEqual({code:'ok'})
      expect((await current(owner)).queue.reminder).toBeUndefined()
      expect(await alerts(owner)).toHaveLength(0)
      await db.exec('rollback to test_reminders')
      expect(await seat(fourth,'practice_claim',ticket)).toBe('stale')
      expect(await alerts(guest)).toEqual([])
      expect(await alerts(fourth)).toEqual([])
      await db.exec('savepoint full_practice')
      expect(await changePractice(owner,'practice_reply','out')).toEqual({code:'ok'})
      expect(await changePractice(owner,'practice_reply','in')).toEqual({code:'full'})
      expect(await changePractice(fifth,'practice_reply','in')).toEqual({code:'full'})
      expect(await seat(fifth,'practice_claim',ticket)).toBe('stale')
      expect(await seat(fifth,'practice_claim',second)).toBe('stale')
      expect(await current(fourth)).toMatchObject({inCount:1,queue:{held:1,mine:{ticket,until:expect.any(String)}}})
      expect(await alerts(fifth)).toEqual([])
      const vacancy=await alerts(fourth)
      expect(vacancy).toMatchObject([{id:ticket,title:'Practice spot available',href:'/chats?room='+group+'&practice='+practice}])
      await db.exec('savepoint phone_offers')
      for(const [user,installation,letter] of [[fourth,id(191),'d'],[fifth,id(192),'e']]){
        expect((await db.query('select public.bind_native_practice_push($1,$2,$3,$4,true,true,false) ok',
          [installation,secret,user,letter.repeat(64)])).rows[0]).toEqual({ok:true})
      }
      const offers=async(event:string|null=null)=>(await db.query<{
        profile_id:string;reminder_id:string;installation_id:string;attempt_id:string;updated_at:string;offer_until:string
      }>('select profile_id,reminder_id,installation_id,attempt_id,updated_at::text,offer_until::text from public.claim_group_practice_push($1)',[event])).rows
      expect((await current(fourth)).queue.mine).toMatchObject({notice:'phone'})
      expect(await offers(id(193))).toEqual([])
      const claims=await offers(practice)
      expect(claims).toMatchObject([{profile_id:fourth,reminder_id:ticket,offer_until:expect.any(String)}])
      const offer=claims[0]
      const currentOffer=async()=>(await db.query('select * from public.group_practice_push_current($1,$2,$3)',
        [[ticket],[offer.attempt_id],[offer.updated_at]])).rows
      expect(await currentOffer()).toHaveLength(1)
      expect(await offers()).toEqual([])
      await db.exec('savepoint offer_claimed')
      await db.query('update internal_conversation_participants set muted=true where conversation_id=$1 and profile_id=$2',[group,fourth])
      expect((await current(fourth)).queue.mine).toMatchObject({notice:'paused'})
      expect(await currentOffer()).toEqual([])
      await db.exec('rollback to offer_claimed')
      await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[fourth,owner])
      expect(await currentOffer()).toEqual([])
      await db.exec('rollback to offer_claimed')
      expect(await seat(fourth,'practice_claim',ticket)).toBe('ok')
      expect(await currentOffer()).toEqual([])
      expect(await offers(practice)).toEqual([])
      await db.exec('rollback to offer_claimed')
      await db.query('select public.finish_group_practice_push($1,$2,$3,null)',[ticket,offer.installation_id,offer.attempt_id])
      expect(await offers()).toEqual([])
      expect(await seat(fourth,'practice_leave_queue',ticket)).toBe('ok')
      expect(await offers(practice)).toMatchObject([{profile_id:fifth,reminder_id:second}])
      await db.exec('rollback to offer_claimed')
      await db.query("update private.group_practice_alerts set due_at=now()-interval '31 minutes',ends_at=now()-interval '1 minute' where id=$1",[ticket])
      await db.query("update private.group_practice_alerts set due_at=now()-interval '1 minute',ends_at=now()+interval '29 minutes' where id=$1",[second])
      expect(await currentOffer()).toEqual([])
      expect(await offers()).toMatchObject([{profile_id:fifth,reminder_id:second}])
      await db.exec('rollback to phone_offers')
      await asUser(fourth,async()=>{expect((await mark([ticket])).rows).toHaveLength(1)})
      expect((await alerts(fourth))[0].read_at).not.toBeNull()
      await db.query('update internal_conversation_participants set muted=true where conversation_id=$1 and profile_id=$2',[group,fourth])
      expect(await alerts(fourth)).toEqual([])
      await db.query('update internal_conversation_participants set muted=false where conversation_id=$1 and profile_id=$2',[group,fourth])
      await db.exec('savepoint held_seat')
      await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[fourth,owner])
      expect(await alerts(fourth)).toEqual([])
      expect(await practiceRoom(fourth)).toMatchObject({room:{practice:null}})
      expect(await seat(fourth,'practice_claim',ticket)).toBe('stale')
      expect(await changePractice(fourth,'practice_reply','in')).toEqual({code:'stale'})
      await db.exec('rollback to held_seat')
      await db.query(`update private.native_group_practices set starts_at=now()+interval '10 minutes' where id=$1`,[practice])
      expect((await db.query(`select id from private.group_practice_alerts where practice_id=$1 and kind='wait'
        and ends_at=now()+interval '10 minutes'`,[practice])).rows).toEqual([{id:ticket}])
      expect(await alerts(fifth)).toEqual([])
      await db.exec('rollback to held_seat')
      expect(await seat(fourth,'practice_leave_queue',ticket)).toBe('ok')
      expect(await alerts(fourth)).toEqual([])
      expect(await alerts(fifth)).toMatchObject([{id:second}])
      expect(await seat(fifth,'practice_claim',second)).toBe('ok')
      expect(await seat(fifth,'practice_claim',second)).toBe('ok')
      expect(await current(fifth)).toMatchObject({inCount:2,mine:'in',queue:{waiting:0,held:0}})
      expect(await alerts(fifth)).toEqual([])
      await db.exec('rollback to held_seat')
      await db.query(`update private.group_practice_alerts set due_at=due_at-interval '31 minutes',
        ends_at=ends_at-interval '31 minutes' where practice_id=$1 and kind='wait'`,[practice])
      expect(await alerts(fourth)).toEqual([])
      expect(await seat(fourth,'practice_claim',ticket)).toBe('stale')
      expect(await alerts(fifth)).toMatchObject([{id:second}])
      expect((await current(fifth)).queue.mine?.position).toBe(1)
      await db.exec('rollback to held_seat')
      expect(await action(owner,'remove',{room:group,target:fourth})).toEqual({code:'ok'})
      expect(await alerts(fifth)).toMatchObject([{id:second}])
      expect(await seat(fourth,'practice_claim',ticket)).toBe('forbidden')
      await db.exec('rollback to full_practice')
      expect(await action(owner,'remove',{room:group,target:guest})).toEqual({code:'ok'})
      expect(await alerts(fourth)).toMatchObject([{id:ticket}])
      await db.exec('rollback to full_practice')
      await db.query(`update private.native_group_practices set capacity=4,starts_at=now()+interval '90 minutes',revision=gen_random_uuid() where id=$1`,[practice])
      expect((await current(owner)).queue).toMatchObject({waiting:2,held:2})
      expect(await alerts(fourth)).toHaveLength(1)
      expect(await alerts(fifth)).toHaveLength(1)
      expect(await alerts(guest)).toMatchObject([{title:'Group practice coming up'}])
      expect(await seat(fourth,'practice_claim',ticket)).toBe('stale')
      await db.query('insert into internal_notification_preferences(profile_id,schedule_alerts_enabled) values($1,false)',[guest])
      expect(await alerts(guest)).toEqual([])
      await db.query(`update private.native_group_practices set starts_at=now()+interval '3 days' where id=$1`,[practice])
      expect(await alerts(owner)).toEqual([])
      expect(await changePractice(owner,'practice_cancel')).toEqual({code:'ok'})
      expect(await alerts(fifth)).toEqual([])
      expect((await db.query('select id from private.group_practice_alerts where practice_id=$1',[practice])).rows).toEqual([])
    } finally {
      await db.exec('rollback')
    }
    await db.exec('begin')
    try {
      const pollId=id(910)
      const times=[1,2,3].map(day=>new Date(Math.floor(Date.now()/60000)*60000+day*86400000).toISOString())
      const poll=async(user:string,op:string,slots:string[],event=pollId,room=group)=>
        (await db.query<{value:{code:string}}>('select public.native_group_practice_poll($1,$2,$3,$4,$5,$6,$7) as value',
          [user,room,event,op,slots,op==='poll_create'?'Vetta West':null,op==='poll_create'?4:null])).rows[0].value.code
      expect((await db.query(`select has_function_privilege('authenticated',
        'public.native_group_practice_poll(uuid,uuid,uuid,text,timestamptz[],text,integer)','EXECUTE') allowed`)).rows).toEqual([{allowed:false}])
      expect(await poll(owner,'poll_create',times)).toBe('stale')
      expect(await changePractice(owner,'practice_cancel')).toEqual({code:'ok'})
      expect(await practiceRoom(owner)).toMatchObject({room:{practice:null,practicePoll:null}})
      expect(await poll(guest,'poll_create',times)).toBe('forbidden')
      expect(await poll(owner,'poll_create',times,pollId,direct)).toBe('forbidden')
      expect(await poll(owner,'poll_create',[times[0],times[0]])).toBe('invalid')
      expect(await poll(owner,'poll_create',['2020-01-01T00:00:00Z',times[0]])).toBe('invalid')
      expect(await poll(owner,'poll_create',times)).toBe('ok')
      expect(await poll(owner,'poll_create',times)).toBe('ok')
      expect(await poll(owner,'poll_create',times,id(911))).toBe('stale')
      expect(await poll(stranger,'poll_vote',times)).toBe('forbidden')
      expect(await poll(guest,'poll_post',[times[1]])).toBe('forbidden')
      expect(await poll(guest,'poll_cancel',[])).toBe('forbidden')
      expect(await poll(guest,'poll_vote',['2030-01-01T00:00:00Z'])).toBe('stale')
      expect(await poll(guest,'poll_vote',[])).toBe('ok')
      expect(await practiceRoom(guest)).toMatchObject({room:{practicePoll:{voted:true,replies:1,options:[
        {mine:false,count:0},{mine:false,count:0},{mine:false,count:0}]}}})
      expect(await poll(guest,'poll_vote',times.slice(0,2))).toBe('ok')
      expect(await poll(guest,'poll_vote',times.slice(0,2))).toBe('ok')
      expect(await poll(owner,'poll_vote',times.slice(1))).toBe('ok')
      const snapshot=(await practiceRoom(owner) as {room:{practicePoll:unknown}}).room.practicePoll
      expect(snapshot).toMatchObject({id:pollId,voted:true,replies:2,options:[
        {mine:false,count:1},{mine:true,count:2},{mine:true,count:1}]})
      expect(JSON.stringify(snapshot)).not.toContain(guest)
      await db.exec('savepoint open_poll')
      await db.query('insert into team_chat_blocks(owner_user_id,blocked_user_id) values($1,$2)',[guest,owner])
      expect(await practiceRoom(guest)).toMatchObject({room:{practicePoll:null}})
      expect(await practiceRoom(owner)).toMatchObject({room:{practicePoll:{replies:1}}})
      expect(await poll(guest,'poll_vote',times)).toBe('stale')
      await db.exec('rollback to open_poll')
      await db.query(`update private.group_practice_polls set starts[1]='2020-01-01T00:00:00Z' where id=$1`,[pollId])
      expect(await poll(guest,'poll_vote',['2020-01-01T00:00:00Z'])).toBe('stale')
      expect(await poll(owner,'poll_post',['2020-01-01T00:00:00Z'])).toBe('stale')
      expect(await practiceRoom(owner)).toMatchObject({room:{practicePoll:{options:[{count:2},{count:1}]}}})
      await db.exec('rollback to open_poll')
      expect((await db.query<{value:{code:string}}>(`select native_group_practice_action($1,$2,$3,
        'practice_create',$4,'Court 2',4,null) as value`,[owner,group,id(912),times[0]])).rows[0].value.code).toBe('ok')
      expect(await poll(owner,'poll_post',[times[1]])).toBe('stale')
      expect(await poll(guest,'poll_vote',[])).toBe('stale')
      await db.exec('rollback to open_poll')
      expect(await action(owner,'remove',{room:group,target:guest})).toEqual({code:'ok'})
      expect(await practiceRoom(owner)).toMatchObject({room:{practicePoll:{replies:1}}})
      expect(await poll(guest,'poll_vote',[])).toBe('forbidden')
      await db.exec('rollback to open_poll')
      expect(await poll(owner,'poll_cancel',[])).toBe('ok')
      expect(await poll(owner,'poll_post',[times[0]])).toBe('stale')
      expect(await practiceRoom(guest)).toMatchObject({room:{practicePoll:null,practice:null}})
      await db.exec('rollback to open_poll')
      expect(await poll(owner,'poll_post',[times[1]])).toBe('ok')
      expect(await poll(owner,'poll_post',[times[1]])).toBe('ok')
      expect(await poll(owner,'poll_post',[times[2]])).toBe('stale')
      expect(await poll(guest,'poll_vote',[])).toBe('stale')
      expect(await practiceRoom(guest)).toMatchObject({room:{practice:{id:pollId,court:'Vetta West',capacity:4,inCount:0,mine:null}}})
      expect((await db.query('select * from private.group_practice_votes where poll_id=$1',[pollId])).rows).toEqual([])
      expect((await db.query('select starts_at from private.native_group_practices where id=$1',[pollId])).rows)
        .toEqual([{starts_at:new Date(times[1])}])
    } finally {
      await db.exec('rollback')
    }
    const practiceRevision = async () => (await db.query<{revision:string}>(
      'select revision from private.native_group_practices where id=$1',[practice])).rows[0].revision
    const revision = await practiceRevision()
    const newTime = new Date(Date.now()+172800000).toISOString()
    const edit = async (user:string, version=revision, request=id(50), court='Court 4', capacity=4, time=newTime) =>
      (await db.query<{value:unknown}>('select native_edit_group_practice($1,$2,$3,$4,$5,$6,$7,$8) as value',
        [user,group,practice,version,request,time,court,capacity])).rows[0].value
    const scheduleNotices = async (user:string) => {
      let rows:unknown[] = []
      await asUser(user,async ()=>{
        rows = (await db.query("select title,href from public.native_first_party_updates where notification_type='schedule'")).rows
      })
      return rows
    }
    expect(await changePractice(guest,'practice_reply','in')).toEqual({code:'ok'})
    expect(await edit(guest)).toEqual({code:'forbidden'})
    expect(await edit(owner)).toEqual({code:'ok'})
    expect(await edit(owner)).toEqual({code:'ok'})
    expect(await edit(owner,revision,id(50),'Different court')).toEqual({code:'stale'})
    expect(await edit(owner,revision,id(51))).toEqual({code:'stale'})
    const secondRevision = await practiceRevision()
    expect(secondRevision).not.toBe(revision)
    expect(await practiceRoom(guest)).toMatchObject({room:{practice:{id:practice,revision:secondRevision,court:'Court 4',mine:'in',inCount:2}}})
    const notice = {title:'Group practice changed',href:'/chats?room='+group}
    expect(await scheduleNotices(guest)).toEqual([notice])
    expect(await scheduleNotices(stranger)).toEqual([])
    expect(await scheduleNotices(owner)).toEqual([])
    expect(await edit(owner,secondRevision,id(52),'Court 5')).toEqual({code:'ok'})
    expect(await scheduleNotices(guest)).toEqual([notice])
    await db.query("update public.internal_notifications set read_at=now() where notification_type='schedule'")
    await db.query('insert into public.internal_notification_preferences(profile_id,schedule_alerts_enabled) values($1,false)',[guest])
    expect(await edit(owner,await practiceRevision(),id(53),'Court 6')).toEqual({code:'ok'})
    expect(await scheduleNotices(guest)).toEqual([notice])
    expect(await read(stranger,group)).toEqual({code:'forbidden'})
    expect(await action(stranger,'join',{token:groupToken})).toEqual({code:'unavailable'})
    await asUser(stranger,async ()=>{
      expect((await db.query('select href from public.native_first_party_updates')).rows).toEqual([])
      expect((await db.query('select * from public.team_chat_signals')).rows).toEqual([])
    })
    expect(await action(owner,'revoke_links',{room:group})).toEqual({code:'ok'})
    expect(await action(guest,'preview',{token:groupToken})).toEqual({code:'unavailable'})
    expect(await changePractice(guest,'practice_cancel')).toEqual({code:'forbidden'})
    expect(await changePractice(owner,'practice_cancel')).toEqual({code:'ok'})
    expect(await practiceRoom(owner)).toMatchObject({room:{practice:null}})
    expect(await scheduleNotices(guest)).toEqual([])
    expect(await action(owner,'leave',{room:group})).toEqual({code:'ok'})
    expect(await read(guest,group)).toEqual({code:'forbidden'})
  } finally { await db.close() }
},20000)
