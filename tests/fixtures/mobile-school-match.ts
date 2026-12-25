import {scoreLine,type Line,type MatchAction,type Matches} from '../../lib/school-match'
import type {SeasonReport} from '../../lib/school-season'
import type {SchoolWeek} from '../../lib/school-week'
import type {PlanAction,Planning} from '../../lib/school-lineup'
import type {Roster,SquadAction} from '../../lib/school-squads'
import type {Arrival} from '../../lib/school-arrivals'

const enabled=new URL(location.href).searchParams.has('school-match')
export const testLineup=new URL(location.href).searchParams.has('school-lineup')
export const post='4e51802b-565e-409a-abf0-2129ac45ddc1'
export const starts=testLineup?'2028-03-16T21:00:00Z':'2028-03-11T21:00:00Z'
const members=Array.from({length:125},(_,i)=>({
 handle:(0xb31d02f8+i).toString(16)+'-0123-4123-9123-123456789012',hint:'Al•••',
}))
let revision=1,allowed=false,closed=false
let lines:Line[]=[{id:'ab83b580-a0ca-4293-bd3d-afd181e3a714',squad:'varsity',court:1,mode:'one',
 doubles:false,player:members[0].handle,partner:null,games:'00000'}]
export const testSeason=new URL(location.href).searchParams.has('school-season')
export const testWeek=new URL(location.href).searchParams.has('school-week')
const active='1c03c142-51b4-4bd4-802e-c71a038738c0'
export function weekFixture(last:string):SchoolWeek{
 return {asOf:'2028-03-12T22:00:00Z',
  finals:[{post,starts,squad:'varsity',sw:1,sl:0,dw:0,dl:3},{post,starts,squad:'jv',sw:0,sl:0,dw:2,dl:0}],
  pending:[{post:active,starts:'2028-03-12T20:00:00Z',total:1,remaining:1}],
  form:[{handle:members[8].handle,won:2,lost:0,previous_wins:1,previous_losses:1}],
  pairs:[{a:members[8].handle,b:members[9].handle,won:2,lost:0}],
  sessions:[{post:last,starts:'2028-03-10T21:00:00Z',here:23,away:1},
   {post:'a312a10b-aaaa-4aaa-9aaa-123456789012',starts:'2028-03-08T21:00:00Z',here:22,away:2}],
  missed:[{handle:members[2].handle,misses:2,post:last}]}
}
if(testSeason){
 closed=allowed=true
 lines[0].games='000000'
 for(let i=1;i<=4;i++)lines.push({id:crypto.randomUUID(),squad:i===4?'jv':'varsity',court:i+1,mode:'one',
  doubles:true,player:members[2*i].handle,partner:members[2*i+1].handle,games:i===4?'000000':'111111'})
 if(testWeek)lines.push({...lines[4],id:crypto.randomUUID(),court:6})
}
export function reportFixture(staff:boolean,match:boolean,practice:string|null):SeasonReport{
 const empty={sw:0,sl:0,dw:0,dl:0}
 return {teams:[
  {squad:'varsity',...empty,sw:1,dl:3,recent:[{post,starts,won:1,lost:3}]},
  {squad:'jv',...empty,dw:testWeek?2:1,recent:[{post,starts,won:testWeek?2:1,lost:0}]},
 ],players:members.slice(0,staff?125:match||practice?1:0).map(({handle,hint},i)=>{
  const pair=i>=2&&i<=9
  const won=i>=8?1:0
  return {handle:staff?handle:null,hint:staff?hint:null,
   results:!match?null:testWeek&&pair&&won?{...empty,dw:3,dl:1,form:'WWWL',pairs:[{partner:members[i^1].handle,won:2,lost:0}]}:pair?{...empty,dw:won,dl:1-won,form:won?'W':'L',
    pairs:[{partner:members[i^1].handle,won,lost:1-won}]}:{...empty,sw:i?0:1,form:i?'':'W',pairs:[]},
   training:practice?{here:3,away:i===2?2:0,medal:'effort',awards:1,drill:'wall-rally-rhythm',practice}:null}
 })}
}
if(enabled&&new URL(location.href).searchParams.has('ten-courts')){
 for(let court=2;court<=10;court++){
  const pair=court%3===0
  lines.push({id:crypto.randomUUID(),squad:court<=6?'varsity':'jv',court,mode:'best',doubles:pair,
   player:members[court*2].handle,partner:pair?members[court*2+1].handle:null,
   games:['','011010','00000011111101','0010001'][court%4]})
 }
}

let lineupAllowed=false
if(testLineup){lines=[];allowed=true}
const roster:Roster={revision:0,locked:false,members:members.map(m=>({...m,eligibility:'both'}))}
const trySquads=new URL(location.href).searchParams.has('school-squads')
const noticeCase=new URL(location.href).searchParams.get('court-notice')
const checkIn=new URL(location.href).searchParams.has('school-check-in')
const seatState=new Map<string,Arrival>()
if(checkIn){
 roster.members[0].jersey=17
 roster.members[4].jersey=41
 lines=Array.from({length:10},(_,i)=>({id:crypto.randomUUID(),court:i+1,
  squad:i>=6?'jv':'varsity',mode:'one',doubles:i===2,
  player:members[i===2?0:i+10].handle,partner:i===2?members[4].handle:null,games:''}))
 for(const line of lines)for(const seat of ['player','partner'] as const){
  if(line[seat])seatState.set(line[seat],{seat,line:line.id,mark:crypto.randomUUID(),
   status:line.court===10?'out':line.court===3&&seat==='player'?'late':line.court===2?'pending':'here'})
 }
}
export function arrivalFixture(role:'guardian'|'athlete'|'staff',event:SquadAction,matches:Matches){
 if(!checkIn||!matches.detail)return []
 const staff=role==='staff'
 if(event.intent==='arrival'){
  const entry=[...seatState].find(([,a])=>a.mark===event.mark&&a.line===event.line)
  if(!entry||role==='athlete'||!staff&&entry[0]!==members[0].handle)throw Error('Bad arrival')
  entry[1].status=event.status
  entry[1].mark=crypto.randomUUID()
 }
 return [...seatState].flatMap(([handle,a])=>staff?[a]:
  matches.shared&&handle===members[0].handle?[{...a,seat:'self',mark:role==='guardian'?a.mark:null}]:[])
}
const ticket='10d102f8-0123-4123-9123-123456789012'
let reviewed=false
if(noticeCase){
 roster.locked=true
 roster.members[0].jersey=17
 roster.members[4].jersey=41
 if(noticeCase!=='removed')lines=[{id:crypto.randomUUID(),squad:'varsity',court:3,mode:'one',doubles:true,
  player:members[0].handle,partner:members[4].handle,games:''}]
}
export function courtFixture(role:'athlete'|'staff'|'guardian',event:SquadAction,detail:boolean){
 if(!noticeCase)return {}
 if(role==='staff')return detail&&roster.locked?{courtReceipts:lines.flatMap(l=>[
  {seat:'player',line:l.id,confirmed:false},{seat:'partner',line:l.id,confirmed:true}])}:{}
 if(event.intent==='confirmCourt'){
  if(role!=='guardian'||event.post!==post||event.ticket!==ticket)throw Error('No receipt')
  reviewed=true
 }
 return {myJersey:17,courtNotices:[{post,ticket,state:noticeCase,confirmed:reviewed}]}
}
if(trySquads){
 lines=[{id:crypto.randomUUID(),squad:'varsity',court:3,mode:'one',doubles:true,player:members[0].handle,partner:members[4].handle,games:''}]
 roster.members[1].eligibility='hold'
 roster.members[2].eligibility='jv'
}
export function squadFixture(staff:boolean,event:SquadAction,detail:boolean){
 if(!staff||!testLineup)return null
 if(event.intent==='setJersey'){
  if(event.revision!==roster.revision)throw Error('Roster changed')
  roster.members.find(m=>m.handle===event.handle)!.jersey=event.jersey
  roster.revision++
  return {...roster,locked:false}
 }
 if(event.intent==='setSquad'){
  if(roster.revision!==event.revision)throw Error('Stale roster')
  for(const player of roster.members)if(event.handles.includes(player.handle))player.eligibility=event.eligibility
  roster.revision++
 }
 if(event.intent==='setSquad'||event.intent==='squadRoster')return {...roster,locked:false}
 return detail?roster:null
}
export function planFixture(role:'athlete'|'guardian'|'staff',event:MatchAction|PlanAction):Planning|null{
 if(!testLineup||!('post' in event)||event.post!==post)return null
 if(event.intent==='lineupConsent')lineupAllowed=event.enabled
 if(role!=='staff')return {kind:'family',revision:1,consent:role==='guardian'?lineupAllowed:null,ready:lineupAllowed}
 return {kind:'staff',players:members.map(({handle},i)=>({handle,sw:i<3?4:0,sl:i<3?1:0,dw:i===3||i===4?3:0,dl:0,
  form:i<3?'WWLWW':i===3||i===4?'WWW':''})).slice(trySquads?1:0),pairs:[{a:members[3].handle,b:members[4].handle,won:3,lost:0}]}
}
export function schoolMatchFixture(role:'athlete'|'guardian'|'staff',event:MatchAction|PlanAction|SquadAction):Matches{
 const staff=role==='staff'
 if(event.intent==='lockLineup'||event.intent==='substitute'){
  if(!staff||event.revision!==revision||event.post!==post)throw Error('Stale assignment')
  if(event.intent==='lockLineup')roster.locked=event.enabled
  else{
   const l=lines.find(l=>l.id===event.line)!
   if(checkIn){
    if(seatState.get(l[event.seat]!)?.mark!==event.mark)throw Error('Stale arrival')
    seatState.delete(l[event.seat]!)
    seatState.set(event.handle,{seat:event.seat,line:l.id,mark:crypto.randomUUID(),status:'pending'})
   }
   l[event.seat]=event.handle
  }
  revision++
 }
 if(event.intent==='saveLineup'){
  if(!testLineup||!staff||event.revision!==revision||event.post!==post)throw Error('Stale lineup')
  lines.push(...event.slots.map(s=>({...s,id:crypto.randomUUID(),squad:event.squad,mode:event.mode,doubles:!!s.partner,games:''})))
  revision++
 }
 if(event.intent==='matchConsent')allowed=event.enabled
 const shared=enabled&&(role==='athlete'||role==='guardian'&&allowed)
 const consent=role==='guardian'?shared:null
 if(!enabled)return {enabled,shared,consent,code:null,recent:[],personal:null,season:[],detail:null}
 if('revision' in event&&['lineup','game','removeLine','finish','reopen'].includes(event.intent)){
  if(!staff||event.revision!==revision||!('post' in event)||event.post!==post)throw Error('Stale match action')
  revision++
  if(event.intent==='lineup'){
   const {player,partner,squad,court,mode,line}=event
   const next={player,partner,squad,court,mode,doubles:!!partner,games:'',id:line??crypto.randomUUID()}
   lines=line?lines.map(l=>l.id===line?next:l):[...lines,next]
  }
  if(event.intent==='game'){
   const l=lines.find(l=>l.id===event.line)!
   l.games=event.side==='undo'?l.games.slice(0,-1):l.games+(event.side==='home'?'0':'1')
  }
  if(event.intent==='removeLine')lines=lines.filter(l=>l.id!==event.line)
  if(event.intent==='finish')closed=true
  if(event.intent==='reopen')closed=false
 }
 const item={post,starts,closed}
 const totals=(['varsity','jv'] as const).flatMap(squad=>{
  const results=lines.filter(l=>l.squad===squad).map(l=>scoreLine(l).result)
  const count=(outcome:string)=>results.filter(r=>r===outcome).length
  return results.length?[{squad,won:count('Won'),lost:count('Lost'),open:count('Pending')}]:[]
 })
 return {enabled,shared,consent,code:shared?'B31D02F8':null,recent:testLineup?[]:[item],
  season:closed?totals.map(({squad,won,lost})=>({squad,won:+(won>lost),lost:+(lost>won),tied:+(won===lost)})):[],
  personal:shared?{won:closed?1:0,lost:0}:null,
  detail:staff&&event.intent==='match'&&event.post===active?{post:active,starts:'2028-03-12T20:00:00Z',started:true,closed:false,
   revision,editable:true,members,lines:[{...lines[0],games:'0000'}],totals:[{squad:'varsity',won:0,lost:0,open:1}]}:
  'post' in event&&event.post===post?{...item,started:!testLineup,revision,editable:staff,members:staff?members:[],totals,
   lines:staff?lines:shared?lines.filter(l=>l.player===members[0].handle).map(l=>({...l,player:null,partner:null})):[]}:null}
}
