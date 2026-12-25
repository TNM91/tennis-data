import {uuid} from './school-practice'
import type {Matches} from './school-match'
import type {Roster} from './school-squads'

export type CourtNotice={post:string;ticket:string;state:'assigned'|'changed'|'removed';confirmed:boolean}
export type CourtReceipt={line:string;seat:'player'|'partner';confirmed:boolean}
export type CourtUpdates={myJersey:number|null;courtNotices:CourtNotice[];courtReceipts:CourtReceipt[]}
export const jerseyNumber=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=999
export function jerseyLabel(roster:Roster|null,handle:string){
 const number=roster?.members.find(m=>m.handle===handle)?.jersey
 return (number==null?'':'#'+number+' · ')+handle.slice(0,8).toUpperCase()
}

export function courtView(data:Partial<CourtUpdates>,staff:boolean,m:Matches,roster:Roster|null,
 posts:{id:string;topic:string;cancelled:boolean}[]):CourtUpdates{
 const {myJersey=null,courtNotices=[],courtReceipts=[]}=data
 const d=m.detail
 if(!Array.isArray(courtNotices)||courtNotices.length>41||!Array.isArray(courtReceipts)||courtReceipts.length>20||
    (myJersey!==null&&!jerseyNumber(myJersey))||((myJersey!==null||courtNotices.length>0)&&(staff||!m.shared))||
    (courtReceipts.length&&(!staff||!roster?.locked||!d?.editable||d.started||d.closed)))throw Error('Court updates unavailable')
 const valid=new Set(posts.filter(p=>p.topic==='match'&&!p.cancelled).map(p=>p.id))
 const seen=new Set<string>()
 return {myJersey,courtNotices:courtNotices.map(({post,ticket,state,confirmed})=>{
  if(!uuid(post)||!uuid(ticket)||!['assigned','changed','removed'].includes(state)||typeof confirmed!=='boolean'||seen.has(post)||
     (d?.post===post?d.started||d.closed||d.lines.length!==(state==='removed'?0:1):!valid.has(post)))throw Error('Unknown assignment')
  seen.add(post)
  return {post,ticket,state,confirmed}
 }),courtReceipts:courtReceipts.map(({line,seat,confirmed})=>{
  if(!uuid(line)||(seat!=='player'&&seat!=='partner')||typeof confirmed!=='boolean'||seen.has(line+seat)||
     !d?.lines.find(l=>l.id===line)?.[seat])throw Error('Unknown player')
  seen.add(line+seat)
  return {line,seat,confirmed}
 })}
}
