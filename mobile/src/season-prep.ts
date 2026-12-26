import type {SeasonContact,SeasonDesk,SeasonMember} from '../../lib/team-season-hub'
import {maxTeamLineupCourts} from '../../lib/team-match-lineup-contract'
import {possibleName} from './season-plan'
import {eventCalendarStart} from '../../lib/calendar-date'
import {readSeasonSetup} from '../../lib/captain-season-setup'
import type {SeasonRow} from '../../lib/team-season-contract'
import type {seasonStats} from './team-season'

export function rosterGroups(desk:SeasonDesk){
 const joined=desk.contacts.filter(c=>c.memberId)
 const invited=desk.contacts.filter(c=>!c.memberId&&c.invited)
 const unsent=desk.contacts.filter(c=>!c.memberId&&!c.invited)
 const used=new Set(joined.map(c=>c.memberId))
 const available=desk.members.filter(m=>!used.has(m.id))
 const suggestions=(contact:SeasonContact)=>available.filter(m=>possibleName(contact.player,m.name))
 return {joined,invited,unsent,available,suggestions}
}

// An actual venue is sufficient. A team can play on several courts at the same club.
export function needsVenue(facility:string){
 const place=facility.split('·')[0].trim()
 return !/[\p{L}\p{N}]/u.test(place)||/^(?:t[. ]?b[. ]?[adc]\.?|pending|unknown|to be (?:confirmed|determined|announced)|n\/?a|home|away|location pending)(?:$|[\s,;:-])/i.test(place)||
  /^(?:courts?(?:\s*(?:#|no\.?)?\s*[\da-z][\d,\s&/-]*)?|#?\d+)$/i.test(place)
}

export function locationChange(row:SeasonRow,value:string,notify:boolean){
 const facility=value.trim()
 if(needsVenue(facility)||!row.match.time)return null
 return readSeasonSetup({confirmed:true,notify,players:[],fixtures:[
  {id:row.id,expected:row.match,match:{...row.match,facility}}
 ]})
}

export function seasonReadiness(desk:SeasonDesk,owner:string,now=new Date()){
 const groups=rosterGroups(desk)
 const dates=desk.rows.flatMap(row=>{
  const {date,time,timeZone,facility}=row.match
  const start=eventCalendarStart(date,time||'23:59',timeZone)
  if(!start||start<=now)return []
  const {available,awaiting,maybe}=prepareDate(desk,row.id,0,0)
  return [{row,start:start.valueOf(),needsVenue:needsVenue(facility),available,maybe,
   awaiting:awaiting.filter(m=>m.id!==owner),ownReplyNeeded:awaiting.some(m=>m.id===owner)}]
 }).sort((a,b)=>a.start-b.start)
 return {dates,groups,memberCount:desk.members.length,contactCount:desk.contacts.length}
}

export function singlesOptions(target:number){
 const result:number[]=[]
 for(let n=target%2;n<=target&&(target+n)/2<=maxTeamLineupCourts;n+=2)result.push(n)
 return result
}

export type LineupHistory=Pick<ReturnType<typeof seasonStats>,'pairs'|'starts'>&{rows?:ReturnType<typeof seasonStats>['rows']}
export type Position='singles'|'doubles'
type Court={players:SeasonMember[];record?:string;size:1|2}

// A position is a soft preference. Only a confirmed roster link can supply it.
export function linkedPositions(desk:SeasonDesk,contacts:ReadonlyArray<{id:string;player:string;role:string}>){
 const byId=new Map(contacts.map(c=>[c.id,c]))
 const result=new Map<string,Position>()
 for(const link of desk.contacts){
  const entry=byId.get(link.id)
  if(!link.memberId||!entry||entry.player!==link.player)continue
  const match=/^(?:#?\d{1,2}\s*[-.]?\s*)?(singles?|doubles?|[sd])(?:\s*[-#]?\s*\d{1,2})?$/i.exec(entry.role.trim())
  if(match)result.set(link.memberId,match[1][0].toLowerCase()==='s'?'singles':'doubles')
 }
 return result
}

export function prepareDate(desk:SeasonDesk,id:string,target:number,singles:number,history?:LineupHistory,
 positions:ReadonlyMap<string,Position>=new Map(),rotate=false){
 if(!singlesOptions(target).includes(singles))throw Error('Check court format.')
 const choices=new Map(desk.replies.filter(r=>r.matchId===id).map(r=>[r.memberId,r.choice]))
 const available=desk.members.filter(m=>choices.get(m.id)==='in')
 const maybe=desk.members.filter(m=>choices.get(m.id)==='maybe')
 const awaiting=desk.members.filter(m=>!choices.has(m.id))
 const starts=(m:SeasonMember)=>history?.starts.get(m.id)??0
 available.sort((a,b)=>starts(a)-starts(b)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
 const doubles=(target-singles)/2
 const courts:Court[]=[]
 const rotating=rotate&&target>0&&available.length>target&&starts(available[0])<starts(available[available.length-1])
 const pool=new Map((rotating?available.slice(0,target):available).map(m=>[m.id,m]))
 const preference=(m:SeasonMember)=>positions.get(m.id)
 const count=(role:Position)=>[...pool.values()].filter(m=>preference(m)===role).length
 const keepSingles=Math.min(singles,count('singles'))
 let keepDoubles=Math.min(doubles*2,count('doubles'))
 // Keep space for the best possible position fit before locking in partners.
 const records=new Map<string,string>()
 for(const pair of history?.pairs??[]){
  if(pair.ids.length!==2)continue
  const key=[...pair.ids].sort().join('/')
  records.set(key,pair.wins+'W · '+(pair.played-pair.wins)+'L')
  if(courts.length===doubles||pair.wins*2<=pair.played)continue
  const [first,second]=pair.ids.map(key=>pool.get(key))
  if(!first||!second||first.id===second.id)continue
  const players=[first,second]
  const solo=players.filter(p=>preference(p)==='singles').length
  const team=players.filter(p=>preference(p)==='doubles').length
  if(solo&&count('singles')-solo<keepSingles)continue
  if(keepDoubles-team>(doubles-courts.length-1)*2)continue
  pool.delete(first.id);pool.delete(second.id)
  keepDoubles=Math.max(0,keepDoubles-team)
  courts.push({players,size:2})
 }
 const take=(role:Position)=>{
  const remaining=[...pool.values()]
  const member=remaining.find(p=>preference(p)===role)??remaining.find(p=>!preference(p))??remaining[0]
  if(member)pool.delete(member.id)
  return member
 }
 const solo:Court[]=[]
 for(let i=0;i<singles;i++){
  const member=pool.size>keepDoubles?take('singles'):undefined
  solo.push({players:member?[member]:[],size:1})
 }
 while(courts.length<doubles){
  const players=[take('doubles'),take('doubles')].filter((p):p is SeasonMember=>!!p)
  courts.push({players,size:2})
 }
 for(const court of courts){
  const record=records.get(court.players.map(p=>p.id).sort().join('/'))
  if(record)court.record=record
 }
 const bench=[...pool.values(),...(rotating?available.slice(target):[])]
 return {courts:[...solo,...courts],bench,available,maybe,awaiting,short:Math.max(0,target-available.length)}
}
