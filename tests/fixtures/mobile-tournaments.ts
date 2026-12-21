import {competitionOperationsFixture} from './competition-operations-data'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {ScenarioSend} from '../../mobile/src/captain-scenarios-data'
import {openCompetitions} from '../../mobile/src/competitions-view'
import {mountSetupTrophyCase} from '../../mobile/src/setup-trophy-case'
import {competitionSnapshot} from './competitions-data'
import type {TournamentEntryReceipt} from '../../lib/native-tournament-entry-contract'
import {tournamentEntrySnapshot,tournamentReceipt} from './native-tournament-entry'
import {tournamentOwner as owner,tournamentSnapshot,tournamentSummary} from './native-tournaments'
import {firstPartyBuild} from '../../mobile/src/build-scope'
import type {SavedTournamentDraft, TournamentDraft} from '../../lib/native-tournament-draft-contract'
import type {NativeTournamentSetup, TournamentSettingsWrite} from '../../lib/native-tournament-setup-contract'
import type {TournamentPlan, TournamentPlanWrite} from '../../lib/native-tournament-plan-contract'
import type {ScheduleChanges} from '../../lib/native-schedule-change-contract'
import {buildSingleEliminationPreview} from '../../lib/tournament-draw'
import {nativeTournamentDraw} from '../../lib/native-tournament-draw'
import type {TiqTournamentMatchResult} from '../../lib/tiq-tournament-registry'
import type {TournamentTrophy, TournamentTrophyWrite} from '../../lib/native-tournament-trophy-contract'
const mode=new URL(location.href).searchParams.get('view')||''
const nativePass=mode==='event-pass-native'
const nativeEvent='tiq-native-event-10000000-0000-4000-8000-000000000001',nativeDivision='tiq-native-division-10000000-0000-4000-8000-000000000002'
const state={owner,bracketChanged:false,bracketRemoved:false,historyMatchRemoved:false,active:true,offline:false,delay:false,calls:0,planCallRace:false,planWrites:[] as TournamentPlanWrite[],planReads:[] as (string|null)[],losePlanReply:true,operationsEnabled:false,entryPosts:0,entrySaved:false,entryLostReply:false,entryConflict:false,decisionSaved:false,declined:false,removeEntrant:false,prependStanding:false,removeGroup:false,withholdDraw:false,reorderCards:false,release:()=>{}}
const pass={entry:'approved',court:'1',date:'2026-11-15',time:'10:00',drawUnavailable:false,knockout:false,calendarMissing:false,calendarReads:0,calendarWrites:0,divisionVenue:'',divisionAddress:'',courtStatus:'' as ''|'called'|'on_court',courtStatusAvailable:nativePass?true:undefined as boolean|undefined,
 earlierRound:false,
 ackSaved:'earlier',ackReads:0,ackWrites:[] as string[],ackFailure:false,ackMismatch:false,ackDelay:false,ackRelease:()=>{},ackRace:false,changes:undefined as ScheduleChanges|undefined}
const passRevision=()=>((pass.court==='1'&&pass.date==='2026-11-15'&&pass.time==='10:00')?'a':'b').repeat(32)
const tournamentDraft = {
 saved: null as SavedTournamentDraft | null, prepared: null as string | null, writes: [] as string[], loseReply: false,
 events: [] as NativeTournamentSetup[], prepares: [] as string[], losePrepareReply: false,
 settingsWrites: [] as string[], loseSettingsReply: false,
}
const publish = { token: '', state: 'ready', cancelKey: '', prepares: 0, reconciles: 0, loseReceipt: true, canceledTokens: [] as string[],
 readFailures: 0, lookups: [] as string[],privateWorkspace:false }
const plan: TournamentPlan = {
 id:'tiq-native-event-10000000-0000-4000-8000-000000000001',name:'Winter Open',date:'2026-12-12',zone:'America/Chicago',
 revision:'1'.repeat(32),division:'tiq-native-division-10000000-0000-4000-8000-000000000002',
 divisions:[],matches:[{id:'r1-m1',label:'Round 1',round:1,a:'Morgan Serve',b:'Casey Court',winner:'',score:'',date:'',time:'',court:''}],
}
plan.divisions=[{id:plan.division,name:'Open Singles',format:'single_elimination',status:'open',entries:2,pending:0,drawNotice:''}]
const bracketEntrants=['Morgan Serve','Casey Court','Sam Spin','Riley Return']
const bracketResults: Record<string,TiqTournamentMatchResult> = {}
const awardId='10000000-0000-4000-8000-000000000004', partnerCode='10000000-0000-4000-8000-000000000005'
let award: TournamentTrophy|null=null
let claimedTrophy=false
function refreshScorePlan() {
 const previous=new Map(plan.matches.map(match=>[match.id,match]))
 plan.matches=buildSingleEliminationPreview(bracketEntrants,bracketResults).map(match=>({
  id:match.id,label:match.label,round:match.round,a:match.sideA,b:match.sideB,winner:match.result?.winner??'',
  score:match.result?.score??'',date:previous.get(match.id)?.date??'',time:previous.get(match.id)?.time??'',court:previous.get(match.id)?.court??'',...(match.ready===false?{ready:false as const}:{}),
  ...(match.result?.outcome?{outcome:match.result.outcome}:{}),
 }))
 plan.divisions[0].status=plan.matches.every(match=>match.winner)?'completed':'scheduled'
}
if(mode==='plan-results'||mode==='plan-trophy'){
 plan.divisions[0].entries=4
 if(mode==='plan-trophy')for(const [match,winner] of [['r1-m1','Morgan Serve'],['r1-m2','Casey Court'],['r2-m1','Morgan Serve']]){
  bracketResults[match]={winner,score:'6-4, 6-4',updatedAt:''}
 }
 refreshScorePlan()
}
if(['settings','publish','plan','plan-results','plan-trophy','plan-operations'].includes(mode))tournamentDraft.events.push({
 revision:'99999999-9999-4999-8999-999999999999', settings:null, settingsRevision:null,
 draft:{ name:'Winter Open', date:'2026-12-12', venue:'Northside Tennis', division:'Open Singles', discipline:'singles', format:'single_elimination' },
})
if(['publish','plan','plan-results','plan-trophy','plan-operations'].includes(mode))Object.assign(tournamentDraft.events[0], {
 ...(mode.startsWith('plan')?{publicId:plan.id}:{}),
 settingsRevision:'99999999-9999-4999-8999-999999999998',
 settings:{registrationClosesOn:'2026-12-11',timeZone:'America/Chicago',
  divisions:[{id:'99999999-9999-4999-8999-999999999997',name:'Open Singles',discipline:'singles',format:'single_elimination'}]},
})
const originalFetch=window.fetch.bind(window)
window.fetch=async(input,init)=>{
 const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href)
 if(mode==='claim-trophy' && url.origin==='https://www.tenaceiq.com'){
  if(url.pathname.endsWith('/tournaments/trophy/claim')){
   const result=JSON.parse(String(init?.body??'{}'))
   if(result.code!==partnerCode)return Response.json({ok:false,scope:'first-party'},{status:404})
   claimedTrophy=true
   return Response.json({ok:true,scope:'first-party',owner,trophyId:'tiq-title-'+awardId})
  }
  if(url.pathname.endsWith('/first-party/setup'))return Response.json({ok:true,owner,releaseScope:'first-party',
   tracks:[{tier:'free',done:['account']}],competitionProfileLinked:false,
   competitionTrophies:claimedTrophy?[{id:'tiq-title-'+awardId,kind:'tournament',placement:'first',
    name:'Winter Open',division:'Open Doubles',awardedOn:'2026-12-12'}]:[]})
 }
 if(url.origin!=='https://www.tenaceiq.com'||!['/api/mobile/calendar','/api/mobile/calendar/practices','/api/mobile/first-party/calendar','/api/mobile/first-party/calendar/practices'].includes(url.pathname))return originalFetch(input,init)
 if(init?.method&&init.method!=='GET'){pass.calendarWrites++;return Response.json({ok:false},{status:405})}
 const range={from:url.searchParams.get('from')!,to:url.searchParams.get('to')!}
 if(url.pathname.endsWith('/practices'))return Response.json({ok:true,owner:state.owner,releaseScope:'first-party',range,practices:[]})
 pass.calendarReads++
 const match={id:`tournament:${nativePass?nativeDivision:'division-one'}:r2-m1`,kind:'tournament',eventType:'match',competitionId:nativePass?nativeDivision:'division-one',competitionName:'4.0 Doubles',title:'4.0 Doubles: vs Jordan Serve',date:pass.date,time:pass.time,
  location:`Northside Tennis Center · Court ${pass.court}`,opponent:'Jordan Serve',detail:`Round 2 · Court ${pass.court}`,href:'',status:'Scheduled',responseStatus:'',responseUpdatedAt:'',responseIsStale:false,
  publishedView:{id:nativePass?nativeEvent:'event-one',divisionId:nativePass?nativeDivision:'division-one'},
 }
 const other={...match,id:'tournament:division-one:r3-m3',opponent:'Someone Else',title:'4.0 Doubles: vs Someone Else'}
 const competitions=[...(pass.calendarMissing?[]:[match]),other].filter(item=>item.date>=range.from&&item.date<=range.to)
 return Response.json({ok:true,owner:state.owner,releaseScope:'first-party',range,personal:[],competitions,coach:[],warnings:[]})
}
const operations=competitionOperationsFixture(owner,plan,'99999999-9999-4999-8999-999999999999',new URL(location.href).searchParams.has('entry'))
const client={auth:{getSession:async()=>({data:{session:{user:{id:state.owner},access_token:'fixture-only'}}})}} as unknown as SupabaseClient
const send:ScenarioSend=async o=>{
 state.calls++;if(state.delay)await new Promise<void>(resolve=>{state.release=resolve});if(state.offline)throw Error('Offline')
 const u=new URL(o.url);let data:unknown
 if(mode==='plan-operations'||state.operationsEnabled){const response=await operations.send(o);if(response)return response}
 if(nativePass&&u.pathname.endsWith('/competitions/acknowledgement')){
  pass.ackReads++
  if(pass.ackDelay)await new Promise<void>(resolve=>{pass.ackRelease=resolve})
  if(pass.ackFailure)throw Error('Confirmation unavailable')
  const resource=nativeDivision+':r2-m1'
  if(u.searchParams.get('resource')!==resource||u.searchParams.get('source')!=='tournament')return {status:404,data:{ok:false,scope:'first-party'},headers:{},url:o.url}
  if(o.method==='POST'){
   const revision=(o.data as {revision:string}).revision;pass.ackWrites.push(revision)
   if(pass.ackRace){pass.ackRace=false;pass.court='7'}
   if(revision!==passRevision())return {status:409,data:{ok:false,scope:'first-party',code:'stale'},headers:{},url:o.url}
   pass.ackSaved=revision
  }
  data={ok:true,scope:'first-party',confirmation:{owner:state.owner,source:'tournament',resource,title:tournamentReceipt().name+' vs Jordan Serve',revision:passRevision(),
   snapshot:{date:pass.date,time:pass.time,endTime:'',facility:'Northside Tennis Center',status:'scheduled',court:pass.ackMismatch?'Other court':pass.court,zone:'America/Chicago'},
   open:pass.entry==='approved',canAcknowledge:pass.entry==='approved',manager:false,acknowledged:pass.ackSaved===passRevision(),previouslyAcknowledged:!!pass.ackSaved,acknowledgedAt:pass.ackSaved?'2026-11-14T14:00:00Z':null,groups:[],...(pass.changes?{changes:pass.changes}:{})}}
 }else if(u.pathname.endsWith('/tournaments/trophy')){
  const write=o.data as TournamentTrophyWrite|undefined
  const base={ok:true,scope:'first-party',owner:state.owner,event:tournamentDraft.events[0].revision,division:plan.division}
  const champion=plan.matches.at(-1)?.winner??''
  if(write?.action==='award')award={id:awardId,champion:write.champion,paired:false,partnerCode:null,partnerClaimed:false}
  if(write?.action==='withdraw')award=null
  data=write ? {...base,award} : {...base,preview:{eventName:plan.name,division:plan.division,divisionName:plan.divisions[0].name,
   contenders:champion?[champion]:[],tied:false,revision:plan.revision,award}}
 }else if(u.pathname.endsWith('/tournaments/plan')){
  const write=o.data as TournamentPlanWrite|undefined
  if(write)state.planWrites.push(structuredClone(write))
  else state.planReads.push(u.searchParams.get('division'))
  if(write?.action==='publish'){
   plan.divisions[0].status='scheduled';plan.revision='2'.repeat(32)
  }else if(write?.action==='slot'){
   if(write.slot?.court==='Court 9')return {status:409,data:{ok:false,scope:'first-party',code:'court'},headers:{},url:o.url}
   const selected=operations.extraDays.find(day=>day.plan.division===write.division)??operations.day,selectedPlan=selected.plan
   const match=selectedPlan.matches.find(match=>match.id===write.match)
   if(!match||match.winner||selectedPlan.divisions.find(d=>d.id===write.division)?.status!=='scheduled')return {status:409,data:{ok:false,scope:'first-party',code:'closed'},headers:{},url:o.url}
   const same=[match.date,match.time,match.court].every((v,i)=>v===(write.slot?[write.slot.date,write.slot.time,write.slot.court][i]:''))
   if(!same){
    if(state.planCallRace){state.planCallRace=false;selected.calls.push({match:match.id,status:'called',a:match.a,b:match.b,slot:[match.date,match.time,match.court].join('|'),version:'race'})}
    if(selected.calls.some(c=>c.match===match.id&&c.a===match.a&&c.b===match.b&&c.slot===[match.date,match.time,match.court].join('|')&&c.status!=='queued'))return {status:503,data:{ok:false,scope:'first-party',code:'unavailable'},headers:{},url:o.url}
    if(write.revision!==selectedPlan.revision)return {status:409,data:{ok:false,scope:'first-party',code:'stale'},headers:{},url:o.url}
    Object.assign(match,write.slot??{date:'',time:'',court:''});selectedPlan.revision='3'.repeat(32)
   }
   if(state.losePlanReply){state.losePlanReply=false;throw Error('Lost reply')}
  }else if(write?.action==='result'){
   const {outcome,score,side}=write.result
   bracketResults[write.match]={winner:write.sides[side==='A'?0:1],score,updatedAt:'',...(outcome!=='played'?{outcome}:{})}
   refreshScorePlan()
   plan.revision=String(Object.keys(bracketResults).length+3).repeat(32)
   if(state.losePlanReply){state.losePlanReply=false;throw Error('Lost result reply')}
  }
  data={ok:true,scope:'first-party',owner:state.owner,event:tournamentDraft.events[0].revision,
   plan:{...operations.extraDays.find(day=>day.plan.division===(write?.division??u.searchParams.get('division')))?.plan??plan,...(publish.privateWorkspace?{testMode:true as const}:{})}}
 }else if(u.pathname.endsWith('/tournaments/publish')){
  publish.lookups.push(u.searchParams.get('event')??'')
  if(!o.data && publish.readFailures>0){publish.readFailures--;throw Error('Checkout temporarily unavailable')}
  const action=o.data as {action?:string;token:string;cancelKey:string;expected:string;signedTransaction:string}|undefined
  const setup=tournamentDraft.events[0]
  let start=false
  let transactionId=''
  if(action?.action==='prepare' && publish.state==='ready' && action.expected===setup.settingsRevision){
   publish.prepares++;publish.state='pending';publish.token=action.token;publish.cancelKey=action.cancelKey;start=true
  }
  if(action?.action==='cancel'){
   publish.canceledTokens.push(action.token)
   if(publish.state==='pending' && action.token===publish.token && action.cancelKey===publish.cancelKey){
    publish.state='ready';publish.token=''
   }
  }
  if(action?.action==='reconcile' && action.signedTransaction==='fixture.purchase.'+publish.token){
   publish.reconciles++;publish.state='paid';transactionId='101'
   if(publish.loseReceipt){publish.loseReceipt=false;throw Error('Lost receipt acknowledgment')}
  }
  data={ok:true,scope:'first-party',owner:state.owner,event:setup.revision,available:true,environment:'Sandbox',
   productId:'com.tenaceiq.app.tournament.publish',checkout:{state:publish.state,token:publish.token,...(start?{start:true}:{}),
    ...(publish.privateWorkspace&&publish.state==='paid'?{publicId:null,privateId:plan.id}:{})},
   ...(transactionId?{transactionId}:{})}
 }else if(u.pathname.endsWith('/tournaments/desk')){
  if(o.method==='POST'){
   const {revision}=o.data as {revision:string}
   tournamentDraft.prepares.push(revision)
   let event=tournamentDraft.events.find(item=>item.revision===revision)
   if(!event&&tournamentDraft.saved?.revision===revision){
    event={...tournamentDraft.saved,settings:null,settingsRevision:null}
    tournamentDraft.saved=null
    tournamentDraft.prepared=revision
    tournamentDraft.events.unshift(event)
   }
   if(!event)return {status:409,data:{ok:false,scope:'first-party',code:'stale'},headers:{},url:o.url}
   if(tournamentDraft.losePrepareReply){tournamentDraft.losePrepareReply=false;throw Error('Lost reply')}
   data={ok:true,scope:'first-party',owner:state.owner,event}
  }else if(o.method==='PATCH'){
   const write=o.data as TournamentSettingsWrite
   const setup=tournamentDraft.events.find(item=>item.revision===write.event)
   tournamentDraft.settingsWrites.push(write.revision)
   if(!setup || (setup.settingsRevision!==write.revision && setup.settingsRevision!==write.expected)){
    return {status:409,data:{ok:false,scope:'first-party',code:'stale'},headers:{},url:o.url}
   }
   setup.settings=write.settings
   setup.settingsRevision=write.revision
   if(tournamentDraft.loseSettingsReply){tournamentDraft.loseSettingsReply=false;throw Error('Lost reply')}
   data={ok:true,scope:'first-party',owner:state.owner,setup}
  }else if(u.searchParams.has('event')){
   const setup=tournamentDraft.events.find(item=>item.revision===u.searchParams.get('event'))
   data={ok:true,scope:'first-party',owner:state.owner,setup}
  }else data={ok:true,scope:'first-party',owner:state.owner,events:tournamentDraft.events,next:null}
 }else if(u.pathname.endsWith('/tournaments/draft')){
  if(o.method==='POST'){
   const write=o.data as {draft:TournamentDraft;revision:string;expected:string|null}
   tournamentDraft.writes.push(write.revision)
   if(tournamentDraft.saved?.revision!==write.revision && (tournamentDraft.saved?.revision??tournamentDraft.prepared)!==write.expected){
    return {status:409,data:{ok:false,scope:'first-party',code:'stale'},headers:{},url:o.url}
   }
   tournamentDraft.saved={draft:write.draft,revision:write.revision}
   if(tournamentDraft.loseReply){tournamentDraft.loseReply=false;throw Error('Lost reply')}
  }
  data={ok:true,scope:'first-party',owner:state.owner,saved:tournamentDraft.saved,expected:tournamentDraft.prepared}
 }else if(u.pathname.endsWith('/tournaments/entry')){
  const s=tournamentEntrySnapshot();if(mode==='entry-manager'||mode==='entry-manager-long')s.context.canManage=true
  if(nativePass){s.context.parent=nativeEvent;s.context.division=nativeDivision}
  if(mode==='entry-manager-long'){s.context.name='ChampionshipDivision'.repeat(10);s.context.playerName='AlexServer'.repeat(8)}
  if(mode==='entry-director'){s.context.mode='director';s.context.director='director@example.test'}
  if(mode==='entry-closed')s.context.mode='closed'
  if(mode==='entry-singles')s.context.paired=false
  const receipt:TournamentEntryReceipt=tournamentReceipt()
  if(o.method==='POST'){state.entryPosts++;if(state.entryConflict)return {status:409,data:{message:'The division changed. Refresh registration.'},headers:{},url:o.url};const a=o.data as {action:string;data:{decision?:string}};if(a.action==='decide'){state.decisionSaved=true;state.declined=a.data.decision==='decline';receipt.status=(state.declined?'declined':'approved');receipt.inDraw=!state.declined}else state.entrySaved=true;s.receipt=receipt;if(state.entryLostReply)throw Error('Lost reply');return {status:200,data:{ok:true,...s,alreadySubmitted:false},headers:{},url:o.url}}
  if(u.searchParams.get('organizer')==='1'){s.queue=state.decisionSaved?[]:[receipt];if(mode==='entry-manager-long')s.queue[0].name='AlexServer'.repeat(8)+' / '+'SamReturn'.repeat(8)}
  else if(mode==='event-pass'||nativePass)s.receipt={...receipt,status:pass.entry==='pending'?'pending':'approved',inDraw:pass.entry==='approved'}
  else if(state.entrySaved)s.receipt=receipt
  data={ok:true,...s,...(firstPartyBuild?{scope:'first-party'}:{})}
 }else if(u.pathname.endsWith('/tournaments')){
  const selected=u.searchParams.get('tournament')||'',selectedDivision=u.searchParams.get('division')||''
  const s=tournamentSnapshot(nativePass&&selected===nativeEvent?'event-one':selected,nativePass&&selectedDivision===nativeDivision?'division-one':selectedDivision);s.query=u.searchParams.get('q')||''
  if(mode==='registration-deadlines'){
   const event=s.tournaments[0]
   event.status='open'
   event.details.registrationClosesOn='2026-11-12'
   if(s.detail){
    const division=s.detail.divisions[0]
    division.status='open'
    division.details.registrationClosesOn='2026-11-13'
   }else{
    s.tournaments.push(
     {...event,id:'closed',name:'Southside Open',registrationClosed:true},
     {...event,id:'scheduled',name:'Eastside Open',status:'scheduled'},
     {...event,id:'undated',name:'Westside Open',details:{}},
    )
   }
  }
  if(mode==='division-comparison'&&s.detail){
   const doubles=s.detail.divisions[0]
   doubles.entrantType='teams'
   const singles={...tournamentSummary('division-two','event-one'),name:'3.5 Singles',format:'single_elimination',formatLabel:'Single elimination',date:'2026-11-15',location:'Westside Courts'}
   s.detail.divisions.push(singles)
   if(s.detail.active)s.detail.active=s.division===singles.id?singles:doubles
  }
  if((mode==='event-pass'||nativePass)&&s.detail?.active){
   if(pass.drawUnavailable)throw Error('Draw unavailable')
   const d=s.detail,entrant=tournamentReceipt().name
   d.root.details.venueName='Northside Tennis Center'
   d.root.details.venueAddress='123 Center Court'
   d.active!.details.venueName=pass.divisionVenue
   d.active!.details.venueAddress=pass.divisionAddress
   d.active!.details.timeZone=undefined
   const [result,next]=d.matches
   d.matches=[{...result,a:entrant,winner:entrant},{...next,a:entrant,date:pass.time?pass.date:'',court:pass.court,time:pass.time},
    {...next,id:'other-player',a:entrant+' Jr',b:'Unrelated Player'}]
   if(pass.courtStatusAvailable!==undefined){d.courtStatusAvailable=pass.courtStatusAvailable;if(pass.courtStatusAvailable&&pass.courtStatus)d.matches[1].courtStatus=pass.courtStatus}
   if(pass.earlierRound){
    d.active!.format='round_robin'
    d.matches.push({...next,id:'r3-m1',a:entrant,b:'Another Opponent',round:3,date:pass.date,time:'10:15',court:'9'})
   }
   if(pass.knockout){
    d.active!.format='single_elimination'
    d.matches.push({...next,id:'r3-m1',a:entrant,b:'Winner R2.2',label:'Final',round:3,date:'2026-11-16',court:'9'})
   }
  }
  if(mode==='browse-return'&&!s.division){
   const parent=s.detail?.root.id||'',cards=s.detail?s.detail.divisions:s.tournaments
   const others=Array.from({length:6},(_,index)=>({...tournamentSummary('extra-'+index,parent),name:(parent?'Division ':'Open ')+(index+1)}))
   cards.splice(0,0,...others.slice(0,5))
   cards.splice(state.reorderCards?5:6,0,others[5])
  }
  if(mode==='long'){s.tournaments[0].name='NorthsideChampionship'.repeat(12);if(s.detail){s.detail.root.name=s.tournaments[0].name;s.detail.divisions[0].name='DoublesDivision'.repeat(15);if(s.detail.active)s.detail.active.name=s.detail.divisions[0].name;s.detail.matches.forEach(m=>{m.a='AlexServe'.repeat(25);if(m.winner)m.winner=m.a;m.court='Court'.repeat(25)});s.detail.standings.forEach(r=>{r.name='AlexServe'.repeat(25)})}}
  if(mode.startsWith('bracket')&&s.detail?.active){
   const d=s.detail,names=['Alex Ace','Casey Court','Jordan Serve','Morgan Spin','Taylor Net','Drew Return','Riley Rally','Sam Volley'].map((name,i)=>mode==='bracket-long'?name+' '+('Championship'.repeat(4))+' / Partner '+i+' '+('Baseline'.repeat(3)):name)
   Object.assign(d.active!,{format:'single_elimination',formatLabel:'Single elimination'});d.standings=[]
   Object.assign(d,nativeTournamentDraw({format:'single_elimination',entrants:state.bracketRemoved?names.slice(0,2):names,results:{
    'r1-m1':{winner:state.bracketChanged?names[7]:names[0],score:state.bracketChanged?'4-6, 3-6':'6-4, 6-3'},
    'r1-m2':{winner:names[6],score:'',outcome:'walkover'},
   },schedule:{'r1-m1':{date:'2026-12-19',time:'09:00',court:'1'},'r2-m1':{date:'2026-12-20',time:'10:00',court:'2'}}}))
   d.courtStatusAvailable=true
   const onCourt=d.matches.find(match=>match.id==='r2-m1');if(onCourt&&!state.bracketChanged)onCourt.courtStatus='on_court'
  }
  if(mode.startsWith('standings')&&s.detail){
   if(mode==='standings-divisions')s.detail.divisions.push({...tournamentSummary('division-two','event-one'),name:'Second flight'})
   if(s.detail.active){const d=s.detail,base={...d.standings[0],group:'Pool A'},unplayed={...base,played:0,wins:0,losses:0,gamesWon:0,gamesLost:0,gameDiff:0,winPct:0};d.standings=[base,{...base,group:'Pool B',wins:0,losses:1,gamesWon:7,gamesLost:12,gameDiff:-5,winPct:0},{...unplayed,name:'Jordan Serve'},{...base,name:'Casey Court',group:''},{...base,name:'Alex Ace Jr',group:'Pool B'}];d.entrants=4
    if(mode.includes('history')){d.standings.push(...Array.from({length:20},(_,i)=>({...unplayed,name:'Player '+i})));d.entrants+=20}
    if(mode.includes('long')){const name='AlexServe'.repeat(25),group='Pool '+('Championship'.repeat(35));d.standings[0].name=name;for(const row of d.standings)if(row.group==='Pool A')row.group=group;for(const row of d.matches){if(row.a==='Alex Ace')row.a=name;if(row.winner==='Alex Ace')row.winner=name}}
    if(state.removeGroup)d.standings=d.standings.filter(row=>row.group!=='Pool A')
    if(d.active?.id==='division-two')for(const row of d.standings)if(row.group==='Pool A')row.group='Pool C'
    if(mode.includes('history')&&state.prependStanding){d.standings.unshift(...Array.from({length:20},(_,i)=>({...unplayed,name:'New entry '+i})));d.entrants+=20}
   }
  }
  if(mode.startsWith('stage-')&&s.detail?.active){
   const d=s.detail,format=mode.includes('pools')?'group_playoffs':'round_robin'
   const entrants=['Alex Ace','Casey Court','Jordan Serve','Morgan Spin','Taylor Net','Drew Return'].map((name,i)=>mode.includes('long')?name+' / Partner '+i+' '+('Championship'.repeat(6)):name)
   const initial=nativeTournamentDraw({format,entrants,results:{},schedule:{}}),first=initial.matches[0]
   const schedule=Object.fromEntries(initial.matches.map((match,i)=>[match.id,{date:'2026-12-20',time:'09:00',court:String(i%4+1)}]))
   const results=first?{[first.id]:{winner:state.bracketChanged?first.b:first.a,sideA:first.a,sideB:first.b,score:state.bracketChanged?'4-6, 3-6':'6-4, 6-3'}}:{}
   Object.assign(d.active!,{format,formatLabel:format==='group_playoffs'?'Groups & playoffs':'Round robin'})
   Object.assign(d,nativeTournamentDraw({format,entrants,results,schedule}))
  }
  if(mode==='entrant-history'&&s.detail?.active){
   const d=s.detail,first=d.matches[0];d.entrants=11
   d.matches.push(...Array.from({length:8},(_,index)=>({...first,id:'history-match-'+index,b:'Opponent '+(index+1),label:'Round '+(index+3),round:index+3})))
   Object.assign(d.standings[0],{played:9,wins:9,gamesWon:108,gamesLost:63,gameDiff:45})
   if(state.prependStanding)d.matches.reverse()
   if(state.historyMatchRemoved)d.matches=d.matches.filter(match=>match.id!=='history-match-4')
  }
  if(s.detail?.active){if(state.removeEntrant)s.detail.standings=[];else if(state.prependStanding&&!mode.includes('history'))s.detail.standings.unshift({...s.detail.standings[0],name:'Casey Court',wins:0,losses:1,winPct:0,gamesWon:7,gamesLost:12,gameDiff:-5})}
  if((mode==='limited'||state.withholdDraw)&&s.detail?.active){s.detail.drawNotice='This draw exceeds the app’s current display limit. No partial standings are shown.';s.detail.matches=[];s.detail.standings=[];s.detail.entrants=0}
  if(mode==='empty'||!s.selected&&s.query==='nothing')s.tournaments=[]
  if(nativePass){
   s.selected=selected;s.division=selectedDivision
   s.tournaments.forEach(item=>{item.id=nativeEvent})
   if(s.detail){s.detail.entryAvailable=true;s.detail.root.id=nativeEvent;s.detail.divisions.forEach(item=>{item.id=nativeDivision;item.parentId=nativeEvent});if(s.detail.active){s.detail.active.id=nativeDivision;s.detail.active.parentId=nativeEvent}}
  }
  data={ok:true,...s,...(firstPartyBuild?{scope:'first-party'}:{})}
 }else{const s=competitionSnapshot();s.owner=owner;data={ok:true,...s}}
 return {status:200,data,headers:{},url:o.url}
}
document.querySelector('#app')!.innerHTML='<h1>My Lab</h1><button type="button" id="open">Your competitions</button>'
let panel:ReturnType<typeof openCompetitions>|null=null
document.querySelector<HTMLButtonElement>('#open')!.onclick=()=>{panel=openCompetitions(client,owner,()=>state.active,'mine',undefined,send)}
if(mode==='claim-trophy'){
 const host=document.createElement('div')
 document.querySelector('#app')!.append(host)
 mountSetupTrophyCase(host,client,owner,()=>state.active,()=>{},true)
}
Object.assign(window,{tournamentFixture:{operations,state,pass,tournamentDraft,publish,back:()=>panel?.back(),dispose:()=>panel?.dispose()}})
