import {validArrival,type ArrivalAction} from './school-arrivals'
import {uuid} from './school-practice'
import {jerseyNumber} from './school-courts'
import type {Line,Matches,Meet} from './school-match'
import {appearances,openings,pairKey,type Pool} from './school-lineup'

export const groups={varsity:'Varsity',jv:'JV',both:'Both',hold:'On hold'}
export type Group=keyof typeof groups
export type Roster={revision:number;locked:boolean;members:{handle:string;hint:string;eligibility:Group;jersey?:number|null}[]}
export type SquadAction=
 | ArrivalAction
 | {intent:'squadRoster'}
 | {intent:'setJersey';revision:number;handle:string;jersey:number|null}
 | {intent:'confirmCourt';post:string;ticket:string}
 | {intent:'setSquad';revision:number;eligibility:Group;handles:string[]}
 | {intent:'lockLineup';revision:number;post:string;enabled:boolean}
 | {intent:'substitute';revision:number;post:string;line:string;seat:'player'|'partner';handle:string;mark?:string}
export const rosterIntent=(op:string)=>op==='squadRoster'||op==='setSquad'||op==='setJersey'
const group=(g:unknown):g is Group=>typeof g==='string'&&Object.hasOwn(groups,g)
const version=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<2147483647

export function squadAction(input:Record<string,unknown>):SquadAction|null{
 const {intent,post,enabled,revision,eligibility,handles,line,seat,handle}=input
 const n=Object.keys(input).length
 if(intent==='arrival'&&n===7&&uuid(post)&&uuid(line)&&uuid(input.mark)&&validArrival(input.status))
   return {intent,post,line,mark:input.mark,status:input.status}
 if(intent==='squadRoster'&&n===3)return {intent}
 if(intent==='confirmCourt'&&n===5&&uuid(post)&&uuid(input.ticket))return {intent,post,ticket:input.ticket}
 if(!version(revision))return null
 if(intent==='setJersey'&&n===6&&uuid(handle)&&(input.jersey===null||jerseyNumber(input.jersey)))
  return {intent,handle,revision,jersey:input.jersey}
 if(intent==='setSquad'&&n===6&&group(eligibility)&&Array.isArray(handles)&&handles.length>0&&handles.length<=32&&
   handles.every(uuid)&&new Set(handles).size===handles.length)return {intent,revision,eligibility,handles}
 if(!uuid(post))return null
 if(intent==='lockLineup'&&n===6&&typeof enabled==='boolean')return {intent,post,revision,enabled}
 if(intent==='substitute'&&uuid(handle)&&uuid(line)&&(seat==='player'||seat==='partner')){
  if(n===8)return {intent,post,revision,line,handle,seat}
  if(n===9&&uuid(input.mark))return {intent,post,revision,line,handle,seat,mark:input.mark}
 }
 return null
}

export function rosterView(r:Roster|null,staff:boolean,m:Matches,standalone:boolean):Roster|null{
 if(!r&&!standalone)return null
 const d=m.detail
 if(!staff||!m.enabled||!r||!version(r.revision)||typeof r.locked!=='boolean'||!Array.isArray(r.members)||
   (standalone?!!d||r.locked:!d?.editable||d.closed||r.members.length!==d.members.length))throw Error('Roster unavailable')
 const allowed=new Map(d?.members.map(p=>[p.handle,p.hint]))
 const seen=new Set<string>()
 const numbers=new Set<number>()
 const members=r.members.map(({handle,hint,eligibility,jersey})=>{
  if(!uuid(handle)||seen.has(handle)||typeof hint!=='string'||!/^.{0,2}•••$/u.test(hint)||!group(eligibility)||
    (d&&allowed.get(handle)!==hint))throw Error('Invalid squad member')
  seen.add(handle)
  if(jersey!=null){
   if(!jerseyNumber(jersey)||numbers.has(jersey))throw Error('Invalid jersey')
   numbers.add(jersey)
  }
  return {handle,hint,eligibility,jersey}
 })
 return {revision:r.revision,locked:r.locked,members}
}

export function eligible(r:Roster|null,squad:Line['squad'],handle:string|null){
 if(!handle)return false
 if(!r)return true
 const access=r.members.find(m=>m.handle===handle)?.eligibility
 return access==='both'||access===squad
}
export function squadOpenings(d:Meet,p:Pool,r:Roster|null,squad:Line['squad']){
 const free=openings(d,p)
 return {...free,players:free.players.filter(v=>eligible(r,squad,v.handle))}
}

// Suggestions only use shared Going replies. An absent reply is never interpreted as a decline.
export function coverOptions(d:Meet,p:Pool,r:Roster,l:Line,seat:'player'|'partner'){
 if(d.started||d.closed||!d.editable||r.locked||l.games||(seat==='partner'&&!l.doubles))return []
 const teammate=seat==='player'?l.partner:l.player
 if(l.doubles&&!eligible(r,l.squad,teammate))return []
 const free=squadOpenings(d,p,r,l.squad)
 return free.players.map(v=>{
  const pair=teammate?free.pairs.get(pairKey(teammate,v.handle)):undefined
  const won=l.doubles?v.dw:v.sw,lost=l.doubles?v.dl:v.sl
  const rate=(won+1)/(won+lost+2)
  const chemistry=pair?(pair.won+1)/(pair.won+pair.lost+2):0.5
  const score=rate+chemistry+0.25/(1+appearances(v))
  return {handle:v.handle,score,won,lost,pair}
 }).sort((a,b)=>b.score-a.score||a.handle.localeCompare(b.handle)).slice(0,3)
}
