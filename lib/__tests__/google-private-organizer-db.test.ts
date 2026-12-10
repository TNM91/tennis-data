import { afterAll,afterEach,beforeAll,beforeEach,expect,it,vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readFile } from 'node:fs/promises'
const entryRoute=vi.hoisted(()=>({auth:vi.fn(),service:vi.fn(),registration:vi.fn()}))
vi.mock('server-only',()=>({}))
vi.mock('../player-api-auth',()=>({getSignedInPlayerApiAuth:entryRoute.auth}))
vi.mock('../mobile-account-auth',async original=>({
  ...await original<typeof import('../mobile-account-auth')>(),accountClient:entryRoute.service,
}))
import {GET as reviewEntries,POST as decideEntry} from '../../app/api/mobile/first-party/tournaments/entry/route'
import { googleOrganizerDb } from '../../tests/fixtures/google-organizer-db'
import { nativeTournamentPlan } from '../native-tournament-draw-plan'
import { tournamentEntryPublication } from '../native-tournament-approvals'
import { eventDayFromRaw, eventMatchPhase, readEventDayWrite, type EventDayWrite } from '../native-tournament-operations'
import { leagueScoreLine } from '../native-league-score-contract'
import { fulfillGoogleEvent } from '../google-event-fulfillment'
import { googleEventStore } from '../google-event-store'
import { verifiedGooglePurchase } from '../google-play-verification'

const id=(n:number)=>'70000000-0000-4000-8000-'+String(n).padStart(12,'0')
const owner=id(1),other=id(2),event=id(3),revision=id(4),token=id(5),venue=id(6)
let fixture:Awaited<ReturnType<typeof googleOrganizerDb>>
const rpc=async<T=Record<string,unknown>>(fn:string,args:unknown[]=[]) =>
  (await fixture.db.query<{result:T}>('select public.'+fn+' as result',args)).rows[0].result
const seed=(kind:string,resource:unknown,actor=owner)=>rpc('native_sandbox_add_sample_entries($1,$2,$3)',[actor,kind,resource])
type RawPlan=Parameters<typeof nativeTournamentPlan>[0]
const plan=()=>rpc<RawPlan>('native_tournament_draw_plan($1,$2)',[owner,event])

beforeAll(async () => {
  fixture = await googleOrganizerDb()
  await fixture.migration('20261210000100_native_tournament_confirmations')
  await fixture.migration('20261210000200_native_tournament_confirmation_access')
}, 30000)
async function setupOwners(){
  vi.stubEnv('GOOGLE_PLAY_LIFECYCLE_ENABLED','true')
  vi.stubEnv('GOOGLE_PLAY_TOKEN_ENCRYPTION_KEY','1'.repeat(64))
  await fixture.db.exec('begin')
  for(const actor of [owner,other]){
    await fixture.db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[actor,actor+'@example.test'])
    await fixture.db.query("insert into profiles(id,email,role) values($1,$2,'member')",[actor,actor+'@example.test'])
  }
  await fixture.db.exec('set role service_role')
}
beforeEach(setupOwners)
afterEach(async()=>{await fixture.db.exec('rollback;reset role');vi.unstubAllEnvs()})
afterAll(async()=>{await fixture.close();vi.unstubAllEnvs()})


const deliveries = new Map<string,{run:()=>Promise<Record<string,unknown>>;refund:()=>void}>()
async function payGoogle(kind:'league'|'tournament',environment='Sandbox',legacy=false) {
  const test=environment==='Sandbox',productId='com.tenaceiq.app.'+kind+'.publish'
  await rpc('google_purchase_account($1,true)',[owner])
  await fixture.db.exec('reset role')
  await fixture.db.query('update tenaceiq_google.accounts set test_enabled=$2,production_enabled=true where owner_id=$1',[owner,test])
  await fixture.db.exec('set role service_role')
  const account=await rpc<{accountId:string}>('google_purchase_account($1)',[owner])
  const prepared=await rpc<{profileId:string}>('google_event_checkout($1,$2,$3,$4,$5,$6,$7)',[owner,productId,event,'prepare',kind==='league'?event:revision,token,revision])
  expect(prepared).toMatchObject({ok:true,start:true,environment:test?'Test':'Production'})
  const purchaseToken='synthetic-google-private-'+kind+'-'+crypto.randomUUID()
  const purchasedAt=new Date(Date.now()-1000).toISOString()
  let consumed=false,refunded=false
  const failures:string[]=[]
  const service={async rpc(name:string,args:Record<string,unknown>={}) {
    const keys=Object.keys(args)
    try{return {data:await rpc(name+'('+keys.map((key,i)=>key+'=>$'+(i+1)).join(',')+')',keys.map(key=>args[key])),error:null}}
    catch(error){failures.push(name+': '+(error as Error).message);throw error}
  }} as unknown as SupabaseClient
  const store=googleEventStore(service)
  const context={ownerId:owner,accountId:account.accountId,environment:test?'Test' as const:'Production' as const,service,config:{mode:'production' as const,email:'synthetic',key:'synthetic'}}
  const run=()=>fulfillGoogleEvent(context,{productId,targetId:event,operationId:crypto.randomUUID(),purchaseToken},store,{
    verify:async expected=>verifiedGooglePurchase({regionCode:'US',...(test?{testPurchaseContext:{fopType:'TEST'}}:{}),
      obfuscatedExternalAccountId:account.accountId,obfuscatedExternalProfileId:prepared.profileId,
      acknowledgementState:consumed?'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED':'ACKNOWLEDGEMENT_STATE_PENDING',
      purchaseStateContext:{purchaseState:refunded?'CANCELLED':'PURCHASED'},purchaseCompletionTime:purchasedAt,
      productLineItem:[{productId,productOfferDetails:{purchaseOptionId:'standard',quantity:1,refundableQuantity:refunded?0:1,
      consumptionState:consumed?'CONSUMPTION_STATE_CONSUMED':'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}]},expected),
    consume:async()=>{
      let pending:Record<string,unknown>
      try{pending=await rpc('google_event_checkout($1,$2,$3,$4,null,null,null)',[owner,productId,event,'status'])}
      catch(error){failures.push('consumption preflight: '+(error as Error).message);throw error}
      expect(pending).toMatchObject({state:'paid',settled:false,publicId:null,...(legacy?{}:{privateId:null})})
      consumed=true
    },
  })
  let paid:Awaited<ReturnType<typeof run>>
  try{paid=await run()}catch(error){expect(failures).toEqual([]);throw error}
  expect(paid).toMatchObject({active:true,consumed:true,settled:true})
  deliveries.set(kind,{run:run as unknown as ()=>Promise<Record<string,unknown>>,refund:()=>{refunded=true}})
  return {state:'paid',publicId:paid.publicId??null,privateId:paid.privateId}
}
async function tournament(environment='Sandbox',store='Google'){
  const draft={name:'Private test open',date:'2099-06-06',venue:'Sample Tennis Club',division:'Singles',discipline:'singles',format:'round_robin'}
  await rpc('save_native_tournament_draft($1,null,$2,$3)',[owner,event,JSON.stringify(draft)])
  await rpc('prepare_native_tournament($1,$2)',[owner,event])
  await rpc('save_native_tournament_settings($1,$2,null,$3,$4)',[owner,event,revision,JSON.stringify({
    timeZone:'UTC',registrationClosesOn:'2099-06-04',divisions:[
      {id:id(7),name:'Singles',discipline:'singles',format:'round_robin'},
      {id:id(8),name:'Doubles',discipline:'doubles',format:'single_elimination'},
    ],
  })])
  if(store==='Google')return payGoogle('tournament',environment)
  await rpc('native_tournament_checkout($1,$2,$3,$4,$5,$6,$7)',[owner,event,environment,'prepare',token,revision,revision])
  return rpc('complete_native_tournament_purchase($1,$2,$3,$4,$5,false,$6)',[owner,token,environment,'1001','2026-12-07T12:00:00Z',event])
}

for(const store of ['Apple','Google'])for(const environment of ['Sandbox','Production'])it('reads current schedule confirmations and closes refunded access: '+store+' '+environment,async()=>{
 const paid=await tournament(environment,store),resource=paid.privateId??paid.publicId
 let raw=await plan();const division=raw.divisions.find(d=>d.name==='Singles')!
 await fixture.db.exec('reset role')
 await fixture.db.query("update public.tiq_tournaments set entrants=array['Player A','Player B'] where id=$1",[division.id])
 await fixture.db.exec('set role service_role');raw=await plan()
 raw=await rpc<RawPlan>('native_tournament_draw_plan($1,$2,$3,$4,$5)',[owner,event,'publish',raw.revision,division.id])
 const match=nativeTournamentPlan(raw,division.id).plan!.matches[0],sides=[match.a,match.b]
 await rpc('native_tournament_save_slot($1,$2,$3,$4,$5,$6,$7,false)',[owner,event,raw.revision,division.id,match.id,JSON.stringify({date:'2099-06-06',time:'10:00',court:'1'}),sides])
 await fixture.db.exec('reset role')
 const version=(await fixture.db.query<{version:string}>('select updated_at::text as version from public.tiq_tournaments where id=$1',[division.id])).rows[0].version
 await fixture.db.exec('set role service_role')
 const args=[owner,'tournament',division.id+':'+match.id,'read',null,JSON.stringify({version,sides})]
 expect(await rpc('native_schedule_acknowledgement($1,$2,$3,$4,$5,$6)',args)).toMatchObject({manager:true,canAcknowledge:false,groups:sides.map(name=>({name,linked:false,acknowledged:false}))})
 expect(await rpc('native_schedule_acknowledgement($1,$2,$3,$4,$5,$6)',[other,...args.slice(1)])).toMatchObject({code:environment==='Sandbox'?'missing':'forbidden'})
 await fixture.db.exec('reset role')
 expect((await fixture.db.query('select owner_id from private.native_schedule_acknowledgements')).rows).toEqual([])
 await fixture.db.exec('set role service_role')
 if(store==='Google'){const delivery=deliveries.get('tournament')!;delivery.refund();expect(await delivery.run()).toMatchObject({active:false})}
 else{await fixture.db.exec('reset role');await fixture.db.query("update private.native_tournament_purchases set status='refunded' where public_id=$1",[resource]);await fixture.db.exec('set role service_role')}
 expect(await rpc('native_schedule_acknowledgement($1,$2,$3,$4,$5,$6)',args)).toEqual({code:'missing'})
})

async function league(format:string,environment='Sandbox'){
  const {date,start}= (await fixture.db.query<{date:string;start:string}>("select (current_date+1)::text as date,(current_date-7)::text as start")).rows[0]
  await rpc('save_native_league_draft($1,null,$2,$3)',[owner,event,JSON.stringify({
    name:'Private test season',format,startsOn:start,weeks:4,location:'Sample Tennis Club',timeZone:'UTC',
  })])
  const paid=await payGoogle('league',environment)
  await fixture.db.exec('reset role')
  const row=(await fixture.db.query<{id:string;version:string}>('select id,updated_at::text as version from public.tiq_leagues where id=$1',[paid.privateId??paid.publicId])).rows[0]
  await fixture.db.query("insert into calendar_venue_directory(id,facility_name,name_keys,city,state_code,street_address) values($1,'Sample Tennis Club',array['sample tennis club'],'St. Louis','MO','100 Sample Court')",[venue])
  await fixture.db.exec('set role service_role')
  return { ...row,date }
}

/** Execute the route's selected columns as the real caller role, including RLS. */
function registrationCaller(actor:string){
  const from=vi.fn((table:string)=>{
    expect(table).toBe('tiq_tournaments')
    let fields='',ids:string[]=[],statuses:string[]=[],owned=false
    const query={
      select(value:string){expect(value).toMatch(/^[a-z_,]+$/);fields=value;return query},
      in(column:string,value:string[]){if(column==='id')ids=value;else if(column==='status')statuses=value;else throw Error('Unexpected registration filter');return query},
      eq(column:string,value:boolean){expect([column,value]).toEqual(['is_public',true]);return query},
      or(filter:string){expect(filter).toBe('is_public.eq.true,and(native_purchase_environment.eq.Sandbox,created_by_user_id.eq.'+actor+')');owned=true;return query},
      async abortSignal(){
        await fixture.db.exec('savepoint caller_read')
        try{
          await fixture.db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor])
          await fixture.db.exec('set local role authenticated')
          const result=await fixture.db.query('select '+fields+' from public.tiq_tournaments where id=any($1) and status=any($2) and '+
            (owned?"(is_public or native_purchase_environment='Sandbox' and created_by_user_id=$3)":'is_public'),owned?[ids,statuses,actor]:[ids,statuses])
          return {data:result.rows,error:null}
        }catch(error){
          await fixture.db.exec('rollback to savepoint caller_read')
          return {data:null,error}
        }finally{await fixture.db.exec('set local role service_role;release savepoint caller_read')}
      },
    }
    return query
  })
  entryRoute.auth.mockResolvedValue({ok:true,userId:actor,emailVerified:true,supabase:{from}})
  entryRoute.registration.mockImplementation((_name:string,args:Record<string,unknown>)=>({retry:async()=>({
    data:await rpc('native_first_party_tournament_registration($1,$2,$3,$4,$5,$6)',[
      args.p_actor,args.p_action,args.p_parent,args.p_division,JSON.stringify(args.p_publication),JSON.stringify(args.p_data),
    ]),error:null,
  })}))
  entryRoute.service.mockReturnValue({rpc:entryRoute.registration})
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic-route-key')
  return from
}

function entrySelection(raw:RawPlan){
  const parent=raw.id,division=raw.divisions.find(item=>item.name==='Singles')!.id
  return {parent,division,url:'https://example.test/api/mobile/first-party/tournaments/entry?'+new URLSearchParams({parent,division,organizer:'1'})}
}

it('reproduces missing metadata grants and reviews/approves a paid Google Test entry through the HTTP route',async()=>{
  entryRoute.registration.mockClear()
  await tournament();await seed('tournament',(await plan()).id)
  const selection=entrySelection(await plan())
  registrationCaller(owner)
  await fixture.db.exec('reset role;revoke select(native_purchase_environment) on public.tiq_tournaments from anon,authenticated;set local role service_role')
  expect((await reviewEntries(new Request(selection.url))).status).toBe(503)
  expect(entryRoute.registration).not.toHaveBeenCalled()
  const fix=(await readFile('supabase/migrations/20261208000300_native_tournament_environment_read.sql','utf8'))
    .replaceAll('\r\n','\n').replace('begin;\n','').replace(/\ncommit;\n$/,'\n')
  await fixture.db.exec('reset role');await fixture.db.exec(fix);await fixture.db.exec('set local role service_role')
  const response=await reviewEntries(new Request(selection.url)),body=await response.json()
  expect(response.status).toBe(200)
  expect(body).toMatchObject({ok:true,scope:'first-party',context:{owner,canManage:true},queue:[{name:'Sample Jordan',status:'pending'}]})
  const args=entryRoute.registration.mock.calls[0][1]
  for(const publication of Object.values(args.p_publication) as Record<string,unknown>[]){
    expect(publication).not.toHaveProperty('native_purchase_environment')
    expect(publication).not.toHaveProperty('created_by_user_id')
    expect(publication).not.toHaveProperty('contacts')
  }
  const request=body.queue[0]
  const decision=await decideEntry(new Request(selection.url.split('?')[0],{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    parent:selection.parent,division:selection.division,action:'decide',data:{revision:body.context.revision,entryId:request.id,updatedAt:request.updatedAt,
      decision:'approve',note:'Confirmed fictional test entry.',confirmed:true},
  })}))
  expect(decision.status).toBe(200)
  expect(await decision.json()).toMatchObject({ok:true,receipt:{status:'approved',inDraw:true}})
  expect((await plan()).divisions.find(item=>item.id===selection.division)).toMatchObject({pending:0,entrants:['Sample Avery','Sample Casey','Sample Jordan']})
  await fixture.db.exec('reset role')
  expect((await fixture.db.query("select has_table_privilege('authenticated','public.tiq_tournaments','SELECT') as table_read,has_column_privilege('authenticated','public.tiq_tournaments','contacts','SELECT') as contacts,has_column_privilege('authenticated','public.tiq_tournaments','native_purchase_environment','SELECT') as metadata")).rows)
    .toEqual([{table_read:false,contacts:false,metadata:true}])
})

it('keeps another account and a refunded owner out of private tournament entry review',async()=>{
  await tournament();await seed('tournament',(await plan()).id)
  const selection=entrySelection(await plan())
  entryRoute.registration.mockClear();registrationCaller(other)
  expect((await reviewEntries(new Request(selection.url))).status).toBe(404)
  expect(entryRoute.registration).not.toHaveBeenCalled()
  deliveries.get('tournament')!.refund();await deliveries.get('tournament')!.run()
  registrationCaller(owner)
  expect((await reviewEntries(new Request(selection.url))).status).toBe(404)
})

it('keeps Production registration and its exact snapshot working with column-restricted reads',async()=>{
  await tournament('Production')
  const selection=entrySelection(await plan())
  entryRoute.registration.mockClear();registrationCaller(owner)
  const response=await reviewEntries(new Request(selection.url))
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ok:true,context:{canManage:true},queue:[]})
  for(const publication of Object.values(entryRoute.registration.mock.calls[0][1].p_publication) as Record<string,unknown>[]){
    expect(publication.is_public).toBe(true)
    expect(publication).not.toHaveProperty('native_purchase_environment')
  }
})

it('opens the paid private tournament, approves an entry and saves its draw, court, results and private trophy',async()=>{
  const paid=await tournament()
  const resource=paid.privateId
  expect(paid).toMatchObject({state:'paid',publicId:null,privateId:expect.any(String)})
  expect(await rpc('native_tournament_setup($1,$2)',[owner,event])).toMatchObject({publicId:resource})
  expect(await rpc('native_tournament_draw_plan($1,$2)',[other,event])).toEqual({code:'missing'})
  expect(await seed('tournament',resource,other)).toEqual({code:'missing'})
  expect(await seed('tournament',resource)).toEqual({seeded:true})
  expect(await seed('tournament',resource)).toEqual({seeded:true})
  let raw=await plan()
  expect(raw).toMatchObject({testMode:true,divisions:expect.arrayContaining([
    expect.objectContaining({entrants:['Sample Avery','Sample Casey'],pending:1}),
  ])})
  const division=raw.divisions.find(row=>row.name==='Singles')!
  await fixture.db.exec('reset role')
  const records=(await fixture.db.query<Record<string,unknown>>('select * from public.tiq_tournaments where id=$1 or id=$2',[resource,division.id])).rows
  const publication=Object.fromEntries(records.map(row=>[row.id,tournamentEntryPublication(row)]))
  await fixture.db.exec('set role service_role')
  const context=await rpc<{context:{revision:string};queue:{id:string;updatedAt:string}[]}>(
    'native_first_party_tournament_registration($1,$2,$3,$4,$5,$6)',
    [owner,'queue',resource,division.id,JSON.stringify(publication),'{}'])
  expect(context.queue).toHaveLength(1)
  expect(await rpc('native_first_party_tournament_registration($1,$2,$3,$4,$5,$6)',[owner,'decide',resource,division.id,
    JSON.stringify(publication),JSON.stringify({revision:context.context.revision,entryId:context.queue[0].id,
      updatedAt:context.queue[0].updatedAt,decision:'approve',note:'Confirmed sample entry for this private test.',confirmed:true})]))
    .toMatchObject({ok:true,receipt:{status:'approved',inDraw:true}})
  raw=await plan()
  expect(raw.divisions.find(row=>row.id===division.id)).toMatchObject({pending:0,entrants:['Sample Avery','Sample Casey','Sample Jordan']})
  raw=await rpc<RawPlan>('native_tournament_draw_plan($1,$2,$3,$4,$5)',[owner,event,'publish',raw.revision,division.id])
  const match=nativeTournamentPlan(raw,division.id).plan!.matches[0]
  const slot={date:'2099-06-06',time:'10:00',court:'Sample Court 1'}
  raw=await rpc<RawPlan>('native_tournament_save_slot($1,$2,$3,$4,$5,$6,$7,false)',
    [owner,event,raw.revision,division.id,match.id,JSON.stringify(slot),[match.a,match.b]])
  expect(nativeTournamentPlan(raw,division.id).plan?.matches[0]).toMatchObject(slot)
  let desk=eventDayFromRaw(await rpc('native_tournament_operations($1,$2)',[owner,event]),owner,event,division.id)
  const selection=JSON.stringify([{division:division.id,match:match.id,sides:[match.a,match.b]}])
  expect(await rpc('native_tournament_confirmations($1,$2,$3,$4)',[owner,event,desk.revision,selection]))
    .toMatchObject({revision:desk.revision,matches:[{division:division.id,match:match.id,groups:[{name:match.a},{name:match.b}]}]})
  expect(await rpc('native_tournament_confirmations($1,$2,$3,$4)',[other,event,desk.revision,selection])).toEqual({code:'missing'})
  const deskWrite=async(action:Omit<Extract<EventDayWrite,{action:'arrival'}>,'request'|'revision'|'division'>|Omit<Extract<EventDayWrite,{action:'court'}>,'request'|'revision'|'division'>)=>{
    const intent=readEventDayWrite({...action,request:crypto.randomUUID(),revision:desk.revision,division:division.id})
    const current=desk.plan.matches.find(row=>intent.action==='court'&&row.id===intent.match)
    const data={...intent,intent,...(current?{a:current.a,b:current.b,slot:[current.date,current.time,current.court].join('|'),version:desk.calls.find(call=>call.match===current.id)?.version??null}:{})}
    const saved=await rpc('native_tournament_operations($1,$2,$3,$4,$5,$6)',[owner,event,intent.action,intent.revision,intent.request,JSON.stringify(data)])
    expect(saved.code).toBeUndefined();desk=eventDayFromRaw(saved,owner,event,division.id)
    expect(desk.receipt).toBe(intent.request)
    const replay=await rpc('native_tournament_operations($1,$2,$3,$4,$5,$6)',[owner,event,intent.action,intent.revision,intent.request,JSON.stringify({intent})])
    expect(replay).toEqual(saved)
  }
  for(const name of [match.a,match.b])await deskWrite({action:'arrival',name,checkedIn:true})
  expect(eventMatchPhase(desk,desk.plan.matches[0])).toBe('ready')
  await deskWrite({action:'court',match:match.id,status:'called'})
  expect(eventMatchPhase(desk,desk.plan.matches[0])).toBe('called')
  await deskWrite({action:'court',match:match.id,status:'on_court'})
  expect(eventMatchPhase(desk,desk.plan.matches[0])).toBe('on_court')
  await deskWrite({action:'court',match:match.id,status:'queued'})
  expect(eventMatchPhase(desk,desk.plan.matches[0])).toBe('ready')
  await deskWrite({action:'court',match:match.id,status:'called'})
  await deskWrite({action:'court',match:match.id,status:'on_court'})
  const write={action:'result' as const,division:division.id,revision:raw.revision,match:match.id,
    sides:[match.a,match.b] as [string,string],result:{outcome:'played' as const,score:'6-4, 6-3',side:'A' as const}}
  const change=nativeTournamentPlan(raw,division.id,write).change!
  raw=await rpc<RawPlan>('native_tournament_save_result($1,$2,$3,$4,$5,$6,$7)',
    [owner,event,raw.revision,division.id,match.id,JSON.stringify(change.result),change.complete])
  expect(nativeTournamentPlan(raw,division.id).plan?.matches[0]).toMatchObject({winner:match.a,score:'6-4, 6-3'})
  for(const remaining of nativeTournamentPlan(raw,division.id).plan!.matches.filter(row=>!row.winner)){
    const next=nativeTournamentPlan(raw,division.id,{
      action:'result',division:division.id,revision:raw.revision,match:remaining.id,sides:[remaining.a,remaining.b],
      result:{outcome:'played',score:'6-4, 6-3',side:remaining.a==='Sample Jordan'?'A':'B'},
    }).change!
    raw=await rpc<RawPlan>('native_tournament_save_result($1,$2,$3,$4,$5,$6,$7)',
      [owner,event,raw.revision,division.id,remaining.id,JSON.stringify(next.result),next.complete])
  }
  await fixture.db.exec('reset role')
  expect((await fixture.db.query('select status from public.tiq_tournaments where id=$1',[resource])).rows)
    .toEqual([{status:'open'}]) // The other private division still accepts entries.
  await fixture.db.exec('set role service_role')
  expect(await rpc('native_tournament_title($1,$2,$3,$4,$5,$6)',[owner,event,division.id,'award',raw.revision,'Sample Jordan']))
    .toMatchObject({award:{id:expect.any(String),champion:'Sample Jordan'}})
  expect(await rpc('native_tournament_account_trophies($1)',[owner])).toEqual([])
  expect(await rpc('native_tournament_operations($1,$2)',[owner,event])).toMatchObject({plan:{testMode:true}})
  desk=eventDayFromRaw(await rpc('native_tournament_operations($1,$2)',[owner,event]),owner,event,division.id)
  expect(desk.plan.divisions.find(row=>row.id===division.id)?.status).toBe('completed')
  const closed=readEventDayWrite({action:'arrival',request:crypto.randomUUID(),revision:desk.revision,division:division.id,name:match.a,checkedIn:false})
  expect(await rpc('native_tournament_operations($1,$2,$3,$4,$5,$6)',[owner,event,closed.action,closed.revision,closed.request,JSON.stringify({...closed,intent:closed})])).toEqual({code:'closed'})
  await fixture.db.exec('reset role')
  expect((await fixture.db.query('select id from public.tiq_tournaments where is_public')).rows).toEqual([])
  expect((await fixture.db.query('select id from public.matches')).rows).toEqual([])
  expect((await fixture.db.query('select id from public.internal_notifications')).rows).toEqual([])
  for(const actor of [owner,other]){
    await fixture.db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor])
    await fixture.db.exec('set role authenticated')
    expect((await fixture.db.query('select id from public.tiq_tournaments')).rows).toHaveLength(actor===owner?3:0)
    await fixture.db.exec('reset role')
  }
  await fixture.db.exec("select set_config('request.jwt.claim.sub','',false);set role anon")
  expect((await fixture.db.query('select id from public.tiq_tournaments')).rows).toEqual([])
})

for(const format of ['team','individual'])it('schedules a paid private '+format+' league and reviews its sample entry',async()=>{
  const season=await league(format)
  expect(await seed('league',season.id,other)).toEqual({code:'missing'})
  expect(await seed('league',season.id)).toEqual({seeded:true})
  expect(await seed('league',season.id)).toEqual({seeded:true})
  const table=format==='team'?'tiq_team_league_entries':'tiq_player_league_entries'
  await fixture.db.exec('reset role')
  const entries=(await fixture.db.query<{id:string;entry_status:string;version:string}>(
    'select id,entry_status,updated_at::text as version from public.'+table+' where league_id=$1 order by id',[season.id])).rows
  await fixture.db.exec('set role service_role')
  const applicant=entries.find(row=>row.entry_status==='pending')!
  expect(await rpc('native_first_party_league_decision($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [owner,season.id,format,season.version,applicant.id,applicant.version,'active','Confirmed sample entry for this private test.','needs_confirmation']))
    .toMatchObject({entry_status:'active',notified:false})
  const schedule=await rpc('native_first_party_league_schedule_review($1,$2,$3)',[owner,season.id,season.version])
  expect(schedule).toMatchObject({entries:expect.arrayContaining([expect.objectContaining({id:applicant.id})])})
  const opponent=entries.find(row=>row.entry_status==='active')!
  const saved=await rpc('native_first_party_save_league_match($1,$2,$3,$4,null,null,$5,$6,$7,$8,$9,$10,60,false)',
    [owner,season.id,season.version,id(10),applicant.id,opponent.id,season.date,'10:00',venue,'1'])
  expect(saved).toMatchObject({code:'saved',match:{id:expect.any(String)}})
  expect(await rpc('native_first_party_league_matches($1,$2)',[season.id,season.version]))
    .toEqual(expect.arrayContaining([expect.objectContaining({match:expect.objectContaining({date:season.date})})]))
  // Advance only this local fixture to the post-match state. Production
  // scheduling still rejects times in the past; no clock bypass ships.
  await fixture.db.exec('reset role')
  await fixture.db.query('update public.tiq_league_schedule_items set scheduled_date=current_date-1,updated_at=clock_timestamp() where league_id=$1',[season.id])
  await fixture.db.query('update private.native_league_match_operations op set match_version=f.updated_at,match_digest=private.native_league_fixture_digest(f) from public.tiq_league_schedule_items f where op.match_id=f.id and f.league_id=$1',[season.id])
  const match=(await fixture.db.query<{id:string;version:string}>('select id,updated_at::text as version from public.tiq_league_schedule_items where league_id=$1',[season.id])).rows[0]
  await fixture.db.exec('set role service_role')
  const lines=[leagueScoreLine('singles','6-4, 6-3')]
  const submitted=await rpc<{code:string;card:{revision:string;state:string}}>(
    'native_league_save_score($1,$2,$3,$4,$5,null,$6,$7,$8,$9,true,null,null)',
    [owner,season.id,season.version,match.id,match.version,id(20),'submit',JSON.stringify(lines),''])
  expect(submitted).toMatchObject({code:'saved',card:{state:'pending'}})
  const approved=await rpc('native_league_save_score($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,null,null)',
    [owner,season.id,season.version,match.id,match.version,submitted.card.revision,id(21),'approve',JSON.stringify(lines),''])
  expect(approved).toMatchObject({code:'saved',card:{state:'approved'}})
  const results=await rpc<unknown[]>((format==='team'?'native_league_approved_results':'native_individual_league_approved_results')+'($1,$2)',[season.id,season.version])
  expect(results).toHaveLength(1)
  expect(results[0]).toMatchObject({a:format==='team'?'Sample Your Team':'Sample Your Player',winner:format==='team'?'Sample Your Team':'Sample Your Player'})
  if(format==='individual'){
    expect(await rpc('native_individual_league_match_day($1,$2,array[$3]::uuid[],$4,true)',[season.id,season.version,match.id,owner]))
      .toMatchObject({matches:[{id:match.id,official:{winner:'Sample Your Player'}}],canReview:true})
    expect(await rpc('native_individual_league_match_day($1,$2,array[$3]::uuid[],$4,true)',[season.id,season.version,match.id,other]))
      .toEqual({matches:[],canReview:false})
  }
  await fixture.db.exec('reset role')
  expect((await fixture.db.query('select id from public.tiq_leagues where is_public')).rows).toEqual([])
  expect((await fixture.db.query('select id from public.matches')).rows).toEqual([])
  const notices=(await fixture.db.query<{recipient_profile_id:string}>('select recipient_profile_id from public.internal_notifications')).rows
  expect(notices.every(row=>row.recipient_profile_id===owner)).toBe(true)
  // Exercise actual root/child read policies and a deliberately permissive
  // legacy writer. Restrictive Sandbox policies must still refuse that writer.
  await fixture.db.exec('grant insert,update,delete on public.tiq_league_schedule_items to authenticated;'+
    'create policy "Fixture legacy schedule insert" on public.tiq_league_schedule_items for insert to authenticated with check(true);'+
    'create policy "Fixture legacy schedule update" on public.tiq_league_schedule_items for update to authenticated using(true) with check(true);'+
    'create policy "Fixture legacy schedule delete" on public.tiq_league_schedule_items for delete to authenticated using(true)')
  await fixture.db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner])
  await fixture.db.exec('set role authenticated')
  expect((await fixture.db.query('select id from public.tiq_leagues')).rows).toHaveLength(1)
  expect((await fixture.db.query('update public.tiq_league_schedule_items set notes=notes where id=$1 returning id',[match.id])).rows).toEqual([])
  expect((await fixture.db.query('delete from public.tiq_league_schedule_items where id=$1 returning id',[match.id])).rows).toEqual([])
  await fixture.db.exec('savepoint blocked_client_write')
  await expect(fixture.db.query('insert into public.tiq_league_schedule_items select (jsonb_populate_record(null::public.tiq_league_schedule_items,to_jsonb(f)||jsonb_build_object(\'id\',$2::text))).* from public.tiq_league_schedule_items f where id=$1',[match.id,id(99)]))
    .rejects.toThrow(/row-level security/)
  await fixture.db.exec('rollback to savepoint blocked_client_write;reset role')
  for(const actor of [owner,other]){
    await fixture.db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor])
    await fixture.db.exec('set role authenticated')
    expect((await fixture.db.query('select id from public.tiq_leagues')).rows).toHaveLength(actor===owner?1:0)
    expect((await fixture.db.query('select id from public.'+table)).rows).toHaveLength(actor===owner?3:0)
    expect((await fixture.db.query('select id from public.tiq_league_schedule_items')).rows).toHaveLength(actor===owner?1:0)
    const resultTable=format==='team'?'tiq_team_league_match_events':'tiq_individual_league_results'
    expect((await fixture.db.query('select id from public.'+resultTable)).rows).toHaveLength(actor===owner?1:0)
    await fixture.db.exec('reset role')
  }
  await fixture.db.exec("select set_config('request.jwt.claim.sub','',false);set role anon")
  expect((await fixture.db.query('select id from public.tiq_leagues')).rows).toEqual([])
})

for(const kind of ['league','tournament'])it('refuses sample entries in Production '+kind+' competitions',async()=>{
  const paid=kind==='league'?await league('team','Production'):await tournament('Production')
  const resource=kind==='league'?(paid as {id:string}).id:(paid as Record<string,unknown>).publicId
  expect(await seed(kind,resource)).toEqual({code:'missing'})
})

for(const kind of ['league','tournament'] as const)it(kind+': reopens one Test workspace and closes access after a canonical refund',async()=>{
  const paid=kind==='league'?await league('team'):await tournament()
  const resource=kind==='league'?(paid as {id:string}).id:(paid as {privateId:string}).privateId
  const delivery=deliveries.get(kind)!
  expect(await delivery.run()).toMatchObject({active:true,consumed:true,settled:true,privateId:resource})
  expect(await seed(kind,resource)).toEqual({seeded:true})
  delivery.refund()
  expect(await delivery.run()).toMatchObject({active:false,settled:true,privateId:resource})
  expect(await seed(kind,resource)).toEqual({code:'missing'})
  if(kind==='tournament')expect(await rpc('native_tournament_draw_plan($1,$2)',[owner,event])).toEqual({code:'missing'})
  await fixture.db.exec('reset role')
  expect((await fixture.db.query('select count(*)::int n from tenaceiq_google_lifecycle.publications')).rows).toEqual([{n:1}])
  await fixture.db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner])
  await fixture.db.exec('set role authenticated')
  expect((await fixture.db.query('select id from public.'+(kind==='league'?'tiq_leagues':'tiq_tournaments'))).rows).toEqual([])
})

for(const kind of ['league','tournament'] as const)it(kind+': retains private visibility and immutable workspace environment',async()=>{
  const paid=kind==='league'?await league('team'):await tournament()
  const resource=kind==='league'?(paid as {id:string}).id:(paid as {privateId:string}).privateId
  await fixture.db.exec('reset role')
  const table=kind==='league'?'tiq_leagues':'tiq_tournaments'
  for(const expression of ['is_public=true',"native_purchase_environment='Production'"]){
    await fixture.db.exec('savepoint visibility_guard')
    await expect(fixture.db.query('update public.'+table+' set '+expression+' where id=$1',[resource])).rejects.toThrow()
    await fixture.db.exec('rollback to savepoint visibility_guard')
  }
  expect((await fixture.db.query('select is_public,native_purchase_environment from public.'+table+' where id=$1',[resource])).rows)
    .toEqual([{is_public:false,native_purchase_environment:'Sandbox'}])
})

it('cascades Google recovery records when the test owner account is erased',async()=>{
  await tournament()
  await fixture.db.exec('reset role')
  await fixture.db.query('delete from auth.users where id=$1',[owner])
  for(const table of ['tenaceiq_google_events.checkouts','tenaceiq_google_events.purchases','tenaceiq_google_lifecycle.tokens','tenaceiq_google_lifecycle.publications']){
    expect((await fixture.db.query('select count(*)::int n from '+table)).rows).toEqual([{n:0}])
  }
  await fixture.db.query("select set_config('request.jwt.claim.sub',$1,false)",[other])
  await fixture.db.exec('set role authenticated')
  expect((await fixture.db.query('select id from tiq_tournaments')).rows).toEqual([])
})

for(const changed of [false,true])it('legacy Test tournament recovery '+(changed?'preserves changed settings without granting access':'creates one private workspace from retained canonical proof'),async()=>{
  const main=fixture
  const legacy=await googleOrganizerDb(false)
  try{
    fixture=legacy;await setupOwners()
    await rpc('save_native_tournament_draft($1,null,$2,$3)',[owner,event,JSON.stringify({name:'Legacy Google Open',date:'2099-06-06',venue:'Sample Tennis Club',division:'Singles',discipline:'singles',format:'round_robin'})])
    await rpc('prepare_native_tournament($1,$2)',[owner,event])
    await rpc('save_native_tournament_settings($1,$2,null,$3,$4)',[owner,event,revision,JSON.stringify({timeZone:'UTC',registrationClosesOn:'2099-06-04',divisions:[{id:id(7),name:'Singles',discipline:'singles',format:'round_robin'}]})])
    expect(await payGoogle('tournament','Sandbox',true)).toMatchObject({publicId:null,privateId:undefined})
    await fixture.db.exec('reset role')
    if(changed)await fixture.db.query("update private.native_tournament_setups set draft=jsonb_set(draft,'{name}','\"Updated organizer draft\"') where owner_id=$1",[owner])
    await fixture.db.exec('commit')
    await fixture.migration('20261208000100_google_private_organizers')
    await fixture.db.exec('set role service_role')
    const status=await rpc('google_event_checkout($1,$2,$3,$4,null,null,null)',[owner,'com.tenaceiq.app.tournament.publish',event,'status'])
    expect(status).toMatchObject({state:'paid',publicId:null,privateId:changed?null:expect.any(String)})
    const setup=await rpc('native_tournament_setup($1,$2)',[owner,event])
    if(changed)expect(setup).not.toHaveProperty('publicId')
    else expect(setup).toMatchObject({publicId:status.privateId,testMode:true})
    if(!changed)expect(await deliveries.get('tournament')!.run()).toMatchObject({privateId:status.privateId})
  }finally{await legacy.close();fixture=main}
},30000)

it('keeps an ordinary Apple Sandbox tournament usable after Google activation',async()=>{
  await rpc('save_native_tournament_draft($1,null,$2,$3)',[owner,event,JSON.stringify({name:'Apple regression open',date:'2099-06-06',venue:'Sample Tennis Club',division:'Singles',discipline:'singles',format:'round_robin'})])
  await rpc('prepare_native_tournament($1,$2)',[owner,event])
  await rpc('save_native_tournament_settings($1,$2,null,$3,$4)',[owner,event,revision,JSON.stringify({timeZone:'UTC',registrationClosesOn:'2099-06-04',divisions:[{id:id(7),name:'Singles',discipline:'singles',format:'round_robin'}]})])
  expect(await rpc('native_tournament_checkout($1,$2,$3,$4,$5,$6,$7)',[owner,event,'Sandbox','prepare',token,revision,revision])).toMatchObject({state:'pending'})
  const paid=await rpc('complete_native_tournament_purchase($1,$2,$3,$4,$5,false,$6)',[owner,token,'Sandbox','1001','2026-12-07T12:00:00Z',event])
  expect(paid).toMatchObject({state:'paid',publicId:null,privateId:expect.any(String)})
  expect(await seed('tournament',paid.privateId)).toEqual({seeded:true})
  expect(await plan()).toMatchObject({testMode:true,divisions:expect.any(Array)})
})

for(const environment of ['Sandbox','Production'])it(environment+': starts a new league setup without reusing or changing the settled season',async()=>{
  const previous=await league('team',environment),next=id(90)
  const draft={name:'Next Google season',format:'team',startsOn:'2099-06-06',weeks:4,location:'Sample Tennis Club',timeZone:'UTC'}
  expect(await rpc('save_native_league_draft($1,$2,$3,$4)',[owner,event,next,JSON.stringify(draft)])).toMatchObject({revision:next})
  expect(await rpc('google_event_checkout($1,$2,$3,$4,null,null,null)',[owner,'com.tenaceiq.app.league.publish',event,'status']))
    .toMatchObject({state:'paid',settled:true,[environment==='Sandbox'?'privateId':'publicId']:previous.id})
  expect(await rpc('google_event_checkout($1,$2,$3,$4,$3,$5,$6)',[owner,'com.tenaceiq.app.league.publish',next,'prepare',id(91),id(92)]))
    .toMatchObject({state:'pending',start:true})
})
