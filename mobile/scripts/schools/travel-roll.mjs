import {travelRoster,tripBook,tripLineupReview,outsideTravelRoster,unlistedPlayers} from './team-travel.mjs'
const phases=['departure','return']
export const rollLabels={bus:'On bus',meet:'Meeting at venue',absent:'Not traveling',pickup:'Guardian pickup'}

export function travelRoll(d,event,phase,guardianFor){
 if(!phases.includes(phase))return null
 const roster=travelRoster(d,event)
 if(!roster.length)return null
 const book=tripBook(d,event)
 const rows=[]
 for(const r of roster){
  const first=book.departure.get(r.child),last=book.return.get(r.child)
  const recheck=first?.status==='absent'&&first.reply!==r.reply
  if(phase==='return'&&first?.status==='absent'&&!recheck)continue
  const guardian=phase==='return'&&r.choice==='pickup'&&!r.request?guardianFor?.(event,r.child):null
  const mark=phase==='departure'?first:last
  const version=JSON.stringify([r.version,r.reply,r.request,phase,guardian?.id,book.entries.length])
  rows.push({...r,version,guardian,mark,first,recheck,
   needsDeparture:phase==='return'&&(!first||recheck),locked:phase==='departure'&&!!last,
   checked:!!mark&&!recheck})
 }
 rows.sort((a,b)=>Number(a.checked)-Number(b.checked)||Number(!!b.guardian)-Number(!!a.guardian)||
  Number(b.needsDeparture)-Number(a.needsDeparture)||a.name.localeCompare(b.name))
 const total=rows.length,done=rows.filter(r=>r.checked).length
 const count=status=>rows.filter(r=>r.checked&&r.mark.status===status).length
 return {phase,rows,done,total,remaining:total-done,bus:count('bus'),pickup:count('pickup'),
  meet:count('meet'),absent:count('absent'),history:book.entries.slice().reverse()}
}

// Count responses separately from players. A staff addition has no linked
// response to chase and a recorded boarding is never a guardian reply.
export function departureSummary(d,event){
 const roll=travelRoll(d,event,'departure')
 if(!roll)return null
 const families=[],manual=[]
 let replies=0,pickups=0
 for(const r of roll.rows){
  if(r.request)pickups++
  if(!r.total)manual.push(r.name)
  else if(r.confirmed<r.total){
   const due=r.total-r.confirmed
   replies+=due
   families.push({name:r.name,due})
  }
 }
 const changes=tripLineupReview(d,event)?.changes??[]
 const outside=outsideTravelRoster(d,event,changes)
 const timesMissing=!event.started&&(!event.departure||!event.returnAt)
 return {...roll,families,manual,replies,pickups,changes,outside,timesMissing}
}

// Count each player against their recorded outbound arrangement. A requested
// pickup or a match check-in never settles a return. An invalidated absence
// must be checked again before the player can enter either return group.
export function returnSummary(d,event,guardianFor){
 const roll=travelRoll(d,event,'return',guardianFor)
 if(!roll)return null
 const groups=['bus','meet','unknown'].map(key=>({key,total:0,due:0}))
 for(const r of roll.rows){
  r.outbound=r.needsDeparture?'unknown':r.first.status
  const group=groups.find(g=>g.key===r.outbound)
  group.total++
  if(!r.checked)group.due++
 }
 // Keep checked players together at the end for corrections.
 const rank={bus:0,meet:1,unknown:2}
 roll.rows.sort((a,b)=>(a.checked?3:rank[a.outbound])-(b.checked?3:rank[b.outbound]))
 const changes=tripLineupReview(d,event)?.changes??[]
 const outside=unlistedPlayers(d,event,changes).map(p=>p.display)
 const reviewNeeded=!!(outside.length||changes.length)
 return {...roll,groups:groups.filter(g=>g.total),outside,reviewNeeded}
}

export function recordTravelCheck(d,event,phase,guardianFor,action){
 const view=travelRoll(d,event,phase,guardianFor)
 const row=view?.rows.find(r=>r.child===action.child)
 if(!row||row.version!==action.version||row.locked||row.needsDeparture)return false
 const {status}=action
 const undo=status==='undo'
 if(undo){
  if(!row.mark)return false
 }else{
  if(row.checked)return false
  if(status==='pickup'){
   if(phase!=='return'||!row.guardian||action.school!==true||action.identity!==true||action.handoff!==true)return false
  }else if(status==='absent'||status==='meet'){
   if(phase!=='departure'||action.confirmed!==true)return false
  }else if(status!=='bus')return false
 }
 const book=tripBook(d,event)
 const entry=Object.freeze({child:row.child,name:row.name,phase,status,reply:row.reply,
  at:Date.now(),coach:d.me.display,staff:d.me.id,fixture:book.scope,
  ...(undo?{previous:row.mark.status}:{}),
  ...(status==='pickup'?{guardian:row.guardian.name,adult:row.guardian.id,
   school:true,identity:true,handoff:true,request:row.version}:{})})
 book.entries.push(entry)
 if(undo)book[phase].delete(row.child)
 else book[phase].set(row.child,entry)
 return true
}
