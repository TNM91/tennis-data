import type {SeasonContact,SeasonDesk,SeasonMember} from '../../lib/team-season-hub'
import {maxTeamLineupCourts} from '../../lib/team-match-lineup-contract'
import {possibleName} from './season-plan'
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

export function singlesOptions(target:number){
 const result:number[]=[]
 for(let n=target%2;n<=target&&(target+n)/2<=maxTeamLineupCourts;n+=2)result.push(n)
 return result
}

type Court={players:SeasonMember[];record?:string;size:1|2}
export function prepareDate(desk:SeasonDesk,id:string,target:number,singles:number,history?:Pick<ReturnType<typeof seasonStats>,'pairs'|'starts'>){
 const choices=new Map(desk.replies.filter(r=>r.matchId===id).map(r=>[r.memberId,r.choice]))
 const available=desk.members.filter(m=>choices.get(m.id)==='in')
 const maybe=desk.members.filter(m=>choices.get(m.id)==='maybe')
 const awaiting=desk.members.filter(m=>!choices.has(m.id))
 const starts=(m:SeasonMember)=>history?.starts.get(m.id)??0
 const pool=new Map(available.sort((a,b)=>starts(a)-starts(b)||a.name.localeCompare(b.name)).map(m=>[m.id,m]))
 const courts:Court[]=[]
 if(!singlesOptions(target).includes(singles))throw Error('Check court format.')
 const doubles=(target-singles)/2
 for(const pair of history?.pairs??[]){
  if(courts.length===doubles)break
  const [first,second]=pair.ids.map(key=>pool.get(key))
  if(!first||!second||first.id===second.id||!pair.wins)continue
  pool.delete(first.id);pool.delete(second.id)
  courts.push({players:[first,second],size:2,record:pair.wins+'W · '+(pair.played-pair.wins)+'L'})
 }
 const bench=[...pool.values()]
 const solo=Array.from({length:singles},():Court=>({players:bench.splice(0,1),size:1}))
 while(courts.length<doubles) courts.push({players:bench.splice(0,2),size:2})
 return {courts:[...solo,...courts],bench,available,maybe,awaiting,short:Math.max(0,target-available.length)}
}
