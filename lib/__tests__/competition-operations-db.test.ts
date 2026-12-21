import {readWeatherWrite,reviewedWeatherDelay} from '../native-weather-delay'
import {tournamentWeatherContext,tournamentDelayChanges} from '../native-weather-delay-server'
import {readFile} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'
import {it,expect} from 'vitest'
import {eventDayFromRaw,readEventDayWrite,eventMatchPhase} from '../native-tournament-operations'

const ids=Array.from({length:10},(_,i)=>'10000000-0000-4000-8000-'+String(i).padStart(12,'0'))
const [owner,other,event,revision,production]=ids
const rival=ids[8]
const id=(i:number)=>'20000000-0000-4000-8000-'+String(i).padStart(12,'0')
it('protects the paid event desk, keeps reviewed entry changes before draw lock, and recovers court receipts',async()=>{
 const db=new PGlite()
 try{
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema private;
      create table auth.users(id uuid primary key);
      create table public.account_deletion_requests(account_id uuid, automatic_consent boolean);
      create function auth.uid() returns uuid language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claim.sub',true),'')::uuid, '${owner}'::uuid)
      $$;
      create table public.profiles(id uuid primary key references auth.users(id) on delete cascade, role text not null default 'member');
      create table public.internal_conversations(id uuid primary key);
      create table public.internal_schedule_events(id uuid primary key);
      create table public.team_chat_blocks(owner_user_id uuid, blocked_user_id uuid);
      create function public.can_run_club_competition(uuid) returns boolean language sql stable as $$select false$$;
      create function public.has_current_league_access(uuid) returns boolean language sql stable as $$select true$$;
      create function public.has_current_full_court_access(uuid) returns boolean language sql stable as $$select true$$;
    `)
    const migration = async (name: string) => db.exec(await readFile(
      new URL('../../supabase/migrations/' + name + '.sql', import.meta.url), 'utf8',
    ))
    await migration('20260524000100_create_tiq_tournaments')
    await migration('20260525000100_add_tiq_tournament_schedule')
    await db.exec('alter table public.tiq_tournaments add column club_id uuid')
    await migration('20261007000100_tournament_event_divisions')
    await db.exec(`create function public.can_manage_tiq_tournament(tournament text) returns boolean language sql
      stable security definer as $$select exists(select 1 from public.tiq_tournaments
        where id = tournament and created_by_user_id = auth.uid())$$`)
    await migration('20261008000100_tournament_event_registration_desk')
    await migration('20260525000500_create_tiq_tournament_entries')
    await db.exec(`alter table public.tiq_tournament_entries add column submitted_by_user_id uuid,
      add column native_registration jsonb not null default '{}'::jsonb`)
    const entryMigration = await readFile(new URL('../../supabase/migrations/20261113000100_native_testflight_tournament.sql', import.meta.url), 'utf8')
    const contextSource = entryMigration.slice(entryMigration.indexOf('create or replace function public.native_tournament_entry_context'))
    await db.exec(contextSource.slice(0, contextSource.indexOf('end $body$;') + 'end $body$;'.length))
    await migration('20261114001200_native_tournament_drafts')
    await migration('20261114001300_native_tournament_desk')
    await migration('20261114001400_native_tournament_setup_settings')
    await migration('20261114001500_native_tournament_publication')
    await migration('20261114001600_native_tournament_draw_plan')
    await migration('20261114001700_native_tournament_results')
    await migration('20261114001800_native_tournament_trophies')
    await migration('20261115000100_private_tournament_trophy_rehearsal')
    await migration('20261115000200_tournament_checkout_cancellation')
    await migration('20260507224500_create_internal_notifications')
    await db.exec(`create view public.native_first_party_updates with (security_invoker=true) as
      select id,recipient_profile_id,notification_type,title,body,href,conversation_id,schedule_event_id,read_at,created_at
      from public.internal_notifications where false;
      grant select on public.profiles,public.internal_notifications,public.native_first_party_updates to authenticated;
      grant update (read_at) on public.internal_notifications to authenticated;`)
    const inboxMigration = await readFile(new URL('../../supabase/migrations/20261110000100_native_first_party_updates.sql', import.meta.url), 'utf8')
    await db.exec(inboxMigration.slice(inboxMigration.indexOf('create or replace function public.native_first_party_mark_updates_read'),
      inboxMigration.indexOf("notify pgrst")))
    await migration('20261115000300_native_tournament_schedule_updates')

    await migration('20261007000400_tournament_event_arrivals')
    await migration('20261007000500_tournament_arrival_privileges')
    await migration('20261008000200_tournament_event_court_calling')
    await migration('20261008000300_tournament_event_court_safeguards')
    await db.exec('alter table public.tiq_tournament_entries add column eligibility_status text, add column eligibility_review_note text, add column eligibility_reviewed_by uuid, add column eligibility_reviewed_at timestamptz')
    await db.exec('create table if not exists public.internal_notification_preferences(profile_id uuid,schedule_alerts_enabled boolean not null default true)')
    await migration('20261204000100_native_tournament_event_operations')
    await migration('20261221000400_tournament_live_updates')
    await db.query('insert into auth.users values($1),($2),($3)',[owner,other,rival])
    await db.exec('insert into public.profiles(id) select id from auth.users')
    const rpc=async(fn:string,args:unknown[])=>(await db.query<{result:Record<string,unknown>}>('select public.'+fn+' as result',args)).rows[0].result
    const draft={name:'City Open',date:'2099-06-06',venue:'City Courts',division:'Doubles',discipline:'doubles',format:'round_robin'}
    const settings={registrationClosesOn:'2099-06-05',timeZone:'America/Chicago',divisions:[{id:owner,name:'Doubles',discipline:'doubles',format:'round_robin'}]}
    await db.exec('set role service_role')
    await rpc('save_native_tournament_draft($1,null,$2,$3)',[owner,event,JSON.stringify(draft)])
    await rpc('prepare_native_tournament($1,$2)',[owner,event])
    await rpc('save_native_tournament_settings($1,$2,null,$3,$4)',[owner,event,revision,JSON.stringify(settings)])
    await rpc('native_tournament_checkout($1,$2,$3,$4,$5,$6,$7)',[owner,event,'Production','prepare',production,revision,id(1)])
    const paid=await rpc('complete_native_tournament_purchase($1,$2,$3,$4,$5,false,$6)',[owner,production,'Production','9001','2026-12-04T12:00:00Z',event])
    expect(paid).toMatchObject({state:'paid'})
    await db.exec('reset role')
    const division=(await db.query<{id:string}>('select id from public.tiq_tournaments where event_id=$1',[paid.publicId])).rows[0].id
    for(const [key,one,two] of [[id(10),'Morgan','Casey'],[id(11),'Avery','Riley']]){
      await db.query('insert into public.tiq_tournament_entries(id,tournament_id,player_name,status,submitted_by_user_id,native_registration) values($1,$2,$3,$4,$5,$6)',[key,division,one+' / '+two,'pending',key===id(10)?other:rival,JSON.stringify({version:'1',one,two,rating:4,partnerRating:4,attested:true,partnerAttested:true})])
    }
    const get=(request:string|null=null,actor=owner)=>rpc('native_tournament_operations($1,$2,$3,null,$4)',[actor,event,'read',request])
    const post=(write:ReturnType<typeof readEventDayWrite>,extra:object={})=>rpc('native_tournament_operations($1,$2,$3,$4,$5,$6)',[owner,event,write.action,write.revision,write.request,JSON.stringify({...write,intent:write,...extra})])
    await db.exec('set role authenticated')
    await expect(get()).rejects.toMatchObject({code:'42501'})
    await db.exec('reset role;set role service_role')
    expect(await get(null,other)).toEqual({code:'missing'})
    let raw=await get(),day=eventDayFromRaw(raw,owner,event,division)
    expect(day.entries).toHaveLength(2)
    const manage=async(entryId:string,state:'confirmed'|'waitlisted'|'withdrawn',partner:string,number:number)=>{
      const entry=day.entries.find(e=>e.entryId===entryId)!
      const write=readEventDayWrite({action:'registration',request:id(number),revision:day.revision,division,id:entry.id,state,partner,partnerRating:4,note:'Eligibility and partner permission checked.',confirmed:true})
      raw=await post(write,{entryId,registrationId:entry.id===entryId?null:entry.id})
      expect(raw.code).toBeUndefined()
      day=eventDayFromRaw(raw,owner,event,division)
      return write
    }
    await manage(id(10),'waitlisted','Casey',20)
    expect(day.entries.find(e=>e.entryId===id(10))?.status).toBe('waitlisted')
    const confirmed=await manage(id(10),'confirmed','Jordan',21)
    await manage(id(11),'confirmed','Riley',22)
    expect(day.entrants).toContain('Morgan / Jordan')
    expect((await post(confirmed)).receipt).toBe(confirmed.request)
    await db.exec('reset role')
    const receipt=(await db.query<{result:Record<string,unknown>}>('select public.native_tournament_entry_receipt(e) as result from public.tiq_tournament_entries e where id=$1',[id(10)])).rows[0].result
    expect(receipt).toMatchObject({deskStatus:'confirmed',deskAdjusted:true,two:'Jordan',partnerRating:4,inDraw:true})
    const original=(await db.query<{native_registration:{two:string}}>('select native_registration from public.tiq_tournament_entries where id=$1',[id(10)])).rows[0].native_registration
    expect(original.two).toBe('Casey')
    await db.exec('set role service_role')
    const plan=await rpc('native_tournament_draw_plan($1,$2)',[owner,event])
    const published=await rpc('native_tournament_draw_plan($1,$2,$3,$4,$5)',[owner,event,'publish',plan.revision,division])
    expect(published.code).toBeUndefined()
    const slot=await rpc('native_tournament_save_slot($1,$2,$3,$4,$5,$6,$7,false)',[owner,event,published.revision,division,'r1-m1',JSON.stringify({date:'2099-06-06',time:'10:00',court:'Court 1'}),['Morgan / Jordan','Avery / Riley']])
    expect(slot.code).toBeUndefined()
    const updates=async(user:string)=>{
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user])
      const rows=(await db.query<{title:string;body:string;href:string}>('select title,body,href from private.native_tournament_schedule_updates() order by href')).rows
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner])
      await db.exec('set role service_role')
      return rows
    }
    await db.exec('begin;reset role')
    await db.query('insert into public.internal_notification_preferences(profile_id,schedule_alerts_enabled) values($1,false)',[rival])
    await db.exec('set role service_role')
    const moved=await rpc('native_tournament_save_slot($1,$2,$3,$4,$5,$6,$7,true)',[owner,event,slot.revision,division,'r1-m1',JSON.stringify({date:'2099-06-06',time:'10:00',court:'Court 7'}),['Morgan / Jordan','Avery / Riley']])
    expect(moved.code).toBeUndefined()
    expect(await updates(other)).toMatchObject([{title:'Your court changed',body:expect.stringContaining('Court 1 → Court 7')}])
    expect(await updates(rival)).toEqual([])
    await db.exec('reset role')
    await db.query("update public.tiq_tournaments set schedule=schedule||jsonb_build_object('r2-m1',jsonb_build_object('date','2099-06-06','time','12:00','court','Court 2')) where id=$1",[division])
    await db.exec('set role service_role')
    const batch=await get()
    const batchChanges=['r1-m1','r2-m1'].map((match,index)=>({division,match,sides:['Morgan / Jordan','Avery / Riley'],
      slot:{date:'2099-06-06',time:index?'12:30':'10:30',court:index?'Court 2':'Court 7'}}))
    const batchResult=await rpc('native_tournament_operations($1,$2,$3,$4,$5,$6)',[owner,event,'delay',batch.delayRevision,id(51),JSON.stringify({intent:{minutes:30,notify:true},division,changes:batchChanges})])
    expect(batchResult.code).toBeUndefined()
    const alerts=await updates(other)
    expect(alerts.map(a=>a.title)).toEqual(['Your match · 30 min delay','Your match · 30 min delay'])
    expect(alerts[0].href).toContain('r1-m1')
    expect(alerts[1].href).toContain('r2-m1')
    expect(await updates(rival)).toEqual([])
    expect(await updates(owner)).toEqual([])
    await db.exec('rollback')
    raw=await get();day=eventDayFromRaw(raw,owner,event,division)
    const locked=readEventDayWrite({action:'registration',request:id(23),revision:day.revision,division,id:day.entries[0].id,state:'withdrawn',partner:day.entries[0].two,partnerRating:4,note:'Withdraw',confirmed:true})
    expect(await post(locked,{entryId:day.entries[0].entryId,registrationId:day.entries[0].id})).toEqual({code:'closed'})
    const delayVersion=raw.delayRevision
    for(let n=0;n<day.entrants.length;n++){
      const write=readEventDayWrite({action:'arrival',request:id(30+n),revision:day.revision,division,name:day.entrants[n],checkedIn:true})
      raw=await post(write);expect(raw.code).toBeUndefined();day=eventDayFromRaw(raw,owner,event,division)
    }
    expect(raw.delayRevision).toBe(delayVersion)
    const weather=tournamentWeatherContext(raw as unknown as Parameters<typeof tournamentWeatherContext>[0],owner,event)
    const intent=readWeatherWrite({source:'tournament',id:event,revision:weather.revision,request:id(35),minutes:60,matches:[division+':r1-m1'],notify:true})
    const changes=tournamentDelayChanges(raw as unknown as Parameters<typeof tournamentDelayChanges>[0],reviewedWeatherDelay(weather,intent,null))
    const delayed=await rpc('native_tournament_operations($1,$2,$3,$4,$5,$6)',[owner,event,'delay',delayVersion,intent.request,JSON.stringify({intent,division,changes})])
    expect(delayed.code).toBeUndefined()
    expect((await rpc('native_tournament_operations($1,$2,$3,$4,$5,$6)',[owner,event,'delay',delayVersion,intent.request,JSON.stringify({intent})])).receipt).toBe(intent.request)
    day=eventDayFromRaw(delayed,owner,event,division)
    expect(await updates(other)).toMatchObject([{title:'Your match · 60 min delay',body:expect.stringContaining('11:00 AM')}])
    expect(day.plan.matches[0].time).toBe('11:00')
    const match=day.plan.matches[0]
    expect(eventMatchPhase(day,match)).toBe('ready')
    const call=readEventDayWrite({action:'court',request:id(40),revision:day.revision,division,match:match.id,status:'called'})
    raw=await post(call,{a:match.a,b:match.b,slot:[match.date,match.time,match.court].join('|'),version:null})
    expect(raw.code).toBeUndefined();day=eventDayFromRaw(raw,owner,event,division)
    expect(eventMatchPhase(day,day.plan.matches[0])).toBe('called')
    const undo=readEventDayWrite({action:'arrival',request:id(41),revision:day.revision,division,name:match.a,checkedIn:false})
    expect(await post(undo)).toEqual({code:'active'})
    expect((await get(call.request)).receipt).toBe(call.request)
    expect(await post({...undo,request:id(42),revision:call.revision})).toEqual({code:'stale'})
    await db.exec('reset role;set role authenticated')
    await expect(db.query('select * from private.native_event_operation_receipts')).rejects.toMatchObject({code:'42501'})
 }finally{await db.close()}
},30000)
