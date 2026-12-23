import {minimumPlayers,capacity,uniqueSlots} from './smart-lineup.mjs'
import {tryoutRows} from './season-center.mjs'

const coach=d=>d.supervised&&d.me.role==='coach'
export function nextDual(d){
 if(!coach(d))return
 return d.events.filter(e=>e.kind==='Dual'&&!e.started&&!e.closed&&!e.pastDay&&!e.cancelled&&!e.dual?.final&&
  e.starts.slice(0,10)>=d.schoolDay).sort((a,b)=>a.starts.localeCompare(b.starts))[0]
}

// The same confirmed players and format used by the lineup editor. Count a
// returning player on two lines only when the coach enabled that format.
export function squadCheck(group,confirmed,rule,plan=[]){
 const ids=new Set(group.map(p=>p.id))
 const available=new Set(confirmed.filter(p=>ids.has(p.id)).map(p=>p.id))
 const slots=capacity(rule),minimum=minimumPlayers(rule)
 const filled=uniqueSlots(plan.slice(0,slots),rule).filter(id=>available.has(id)).length
 return {size:ids.size,minimum,available:available.size,short:Math.max(0,minimum-available.size),open:slots-filled,slots}
}

function guardianUpdates(d,event){
 const match=[],team=[]
 let busSeen=false
 for(const note of d.notices){
  if(note.kind!=='announce')continue
  if(note.event){
   const rev=note.revision??note.rev
   if(!event||note.event!==event.id||rev!=null&&rev!==event.rev)continue
   // A revised bus time replaces the previous request for that same dual.
   if(note.busUpdate&&busSeen)continue
   if(note.busUpdate)busSeen=true
  }
  for(const g of note.tracking??[]){
   if(g.role!=='guardian'||!g.total)continue
   const list=note.event?match:team
   list.push({title:note.preview?.title||note.body,total:g.total,waiting:g.waiting})
  }
 }
 return {match,team}
}

// Each check reflects an existing coach action. No parallel "mark ready" flag.
export function seasonReadiness(d,groups,event,prep,sides,decisions){
 if(!coach(d)||event!==nextDual(d)||event&&(!prep||sides?.length!==2))return null
 const reviews=tryoutRows(groups,decisions).filter(r=>!r.reviewed)
 const guardians=guardianUpdates(d,event)
 const roster=groups.map(g=>g.length)
 const checks=[{key:'roster',ready:!!(roster[0]+roster[1])&&!reviews.length&&
  (!event||sides.every(s=>s.size>=s.minimum))}]
 if(event){
  checks.push(
   {key:'players',ready:!prep.pending.length&&sides.every(s=>!s.short)},
   {key:'family',ready:prep.checks.find(c=>c.id==='travel').ready&&!guardians.match.some(n=>n.waiting.length)},
   {key:'lineup',ready:sides.every(s=>s.slots>0&&!s.open)},
   {key:'kit',ready:['courts','gear'].every(key=>prep.checks.find(c=>c.id===key).ready)}
  )
 }
 const outstanding=checks.filter(c=>!c.ready)
 // A coach can move on to the lineup while waiting for a player or a guardian.
 // Follow-up never changes the completion count.
 const busTimes=prep?.bus&&(!event.departure||!event.returnAt)
 const actionable=outstanding.find(({key})=>{
  if(key==='players')return sides.some(s=>s.short)||prep.pending.some(p=>!prep.followed.has(p.id))
  if(key==='family')return busTimes||prep.tripChanges||prep.pickups
  return true
 })
 const next=(actionable??outstanding[0])?.key
 return {event,prep,sides,roster,reviews,guardians,checks,left:outstanding.length,next,busTimes}
}
