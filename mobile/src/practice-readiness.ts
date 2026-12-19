import type {CoverOffer} from './practice-cover'
import type {NativePracticePerson} from './captain-practices-data'
import {html} from './html'
import type {PracticeCourt} from './practice-rotations'

export function arrivalMarks(rows:unknown,ids:string[]){
 if(!Array.isArray(rows)||rows.length>250)throw Error()
 const marks=new Map<string,boolean|null>()
 for(const row of rows){
  if(typeof row?.id!=='string'||marks.has(row.id)||![true,false,null].includes(row.present))throw Error()
  marks.set(row.id,row.present)
 }
 if(ids.some(id=>!marks.has(id)))throw Error()
 return marks
}

export function courtReadiness(courts:PracticeCourt[],marks:Map<string,boolean|null>,reports=new Map<string,string>()){
 const list=courts.map(c=>{
  const absent=c.players.filter(p=>marks.get(p.id)===false)
  const unknown=c.players.filter(p=>marks.get(p.id)==null)
  const here=c.players.length-absent.length-unknown.length
  const reported=c.players.filter(p=>['here','late'].includes(reports.get(p.id)||'')&&marks.get(p.id)!==true)
   .map(p=>'<small class="reported-arrival">'+html(p.name)+' reports: '+(reports.get(p.id)==='here'?'Here':'Running late')+'</small>').join('')
  const detail=[absent,unknown].map((group,i)=>group.length?
   '<small>'+(i?'Unmarked':'Absent')+' &middot; '+group.map(p=>html(p.name)).join(', ')+'</small>':'').join('')
  return {priority:absent.length?0:unknown.length?1:2,markup:`<div data-state="${absent.length?'short':unknown.length?'pending':'ready'}">
   <strong>Court ${c.number||'?'} &middot; ${here}/${c.players.length} here</strong>${detail||'<small>All here</small>'}${reported}</div>`}
 }).sort((a,b)=>a.priority-b.priority)
 return list.map(x=>x.markup).join('')
}

type CoverPlayer=Pick<NativePracticePerson,'id'|'name'|'displayStatus'|'respondedAt'|'confirmedAt'>

// An attendance mark never releases an RSVP. Only suggest temporary cover.
export function practiceCover(courts:PracticeCourt[],marks:Map<string,boolean|null>,roster:CoverPlayer[],reports=new Map<string,string>(),offers?:CoverOffer[]){
 const assigned=new Set(courts.flatMap(c=>c.players.map(p=>p.id)))
 const signedIn=roster.filter(p=>p.displayStatus==='in')
 if(new Set(roster.map(p=>p.id)).size!==roster.length||courts.reduce((sum,c)=>sum+c.players.length,0)!==assigned.size||
    signedIn.length!==assigned.size||signedIn.some(p=>!assigned.has(p.id))||
    roster.some(p=>!marks.has(p.id)))return 'Sign-ups changed. Reopen practice to check the courts.'
 if(courts.some(c=>!c.number)||new Set(courts.map(c=>c.number)).size!==courts.length)
  return 'Give each court a different number to find cover.'
 const reserved=offers?.filter(o=>o.status==='accepted'||o.status==='pending')??[]
 const history=offers?.map(o=>{
  const name=roster.find(p=>p.id===o.reserve)?.name
  const label={pending:'Awaiting reply',accepted:'Accepted',declined:'Declined',expired:'Expired',void:'Closed'}[o.status]
  return name?'<p class="cover-status">Court '+o.court+' &middot; '+html(name)+' &middot; '+label+'</p>':''
 }).join('')||''
 const needs=courts.map(c=>({
  court:c.number,
  late:c.players.find(p=>marks.get(p.id)==null&&reports.get(p.id)==='late'),
  here:c.players.filter(p=>marks.get(p.id)===true).length+reserved.filter(o=>o.court===c.number&&o.status==='accepted').length,
  absent:c.players.filter(p=>marks.get(p.id)===false&&!reserved.some(o=>o.absent===p.id))
   .sort((a,b)=>Number(!!reports.get(a.id))-Number(!!reports.get(b.id)))
 }))
 const openings=needs.reduce((sum,c)=>sum+c.absent.length,0)
 if(!openings)return history||'No assigned players are marked absent.'
 const queue=roster.filter(p=>p.displayStatus==='waitlist'&&!offers?.some(o=>o.reserve===p.id)&&!p.confirmedAt&&!assigned.has(p.id)&&marks.get(p.id)!==false)
 if(queue.some(p=>!p.respondedAt||!Number.isFinite(Date.parse(p.respondedAt))))
  return 'Check the waitlist. Reply order is unavailable.'
 queue.sort((a,b)=>Date.parse(a.respondedAt!)-Date.parse(b.respondedAt!)||a.id.localeCompare(b.id))
 if(!queue.length)return history+'No waitlisted players available. Check with the team before changing courts.'
 // Stop at the first unmarked reserve. Never skip ahead or send one player to an empty court.
 const firstUnknown=queue.findIndex(p=>marks.get(p.id)!==true)
 const ready=firstUnknown<0?queue.length:firstUnknown
 const rank=(n:number)=>n===1?0:n===3?1:n===0?2:3
 const suggestions:string[]=[]
 let placed=0
 while(placed<ready&&placed<openings){
  const court=needs.filter(c=>c.absent.length&&(c.here||c.absent.length>=2&&ready-placed>=2))
   .sort((a,b)=>rank(a.here)-rank(b.here)||a.court-b.court)[0]
  if(!court)break
  const pair=court.here===0
  const reason=pair?'Start singles together':court.here===1?'Give a player an opponent':court.here===3?'Complete doubles':'Rotate three players'+(court.late?' until '+html(court.late.name)+' arrives':'')
  for(const absent of court.absent.splice(0,pair?2:1)){
   const reserve=queue[placed++]
   const report=reports.get(absent.id)
   suggestions.push(`<div role="listitem"><span class="cover-reason">${reason}</span>
    <strong>Court ${court.court} &middot; ${html(reserve.name)}</strong>
    <small>Waitlist &middot; Can cover for ${html(absent.name)}</small>
    ${report==='late'?'<small>Temporary until the late player arrives.</small>':report==='here'?'<small>Player checked in. Verify the absence first.</small>':''}
    ${offers&&report!=='here'&&placed===1&&!reserved.some(o=>o.status==='pending')?'<button data-offer-cover data-reserve="'+html(reserve.id)+'" data-absent="'+html(absent.id)+'" data-court="'+court.court+'">Offer to '+html(reserve.name)+'</button>':''}</div>`)
   court.here++
  }
 }
 const remaining=openings-placed
 const pending=remaining&&firstUnknown>=0?queue[firstUnknown]:null
 const followUp=pending?'<small>Check arrival first &middot; '+html(pending.name)+' is next on the waitlist.</small>':
  remaining&&placed<ready?'<small>Wait for an opponent before sending another player.</small>':''
 return `${history}<strong>Temporary cover &middot; ${placed} of ${openings} ${openings===1?'spot':'spots'}</strong>
 ${placed?'<div role="list">'+suggestions.join('')+'</div>':''}
 ${followUp}
 ${remaining&&!followUp?'<small>'+remaining+' more '+(remaining===1?'spot needs':'spots need')+' cover.</small>':''}
 <small>${offers?'Private offer in Updates. Five minutes to reply. Refresh to check replies.':'Confirm in person. Share courts to send private offers.'}</small>`
}
