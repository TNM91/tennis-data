import {enrolled,linked,response} from './personal-week.mjs'
import {combinedRoster} from './school-roster.mjs'

const open=e=>e?.travel==='School bus'&&!e.started&&!e.pastDay&&!e.cancelled&&!e.closed
// Match scoring may be closed while the team is still at the venue.
const today=(e,day)=>e?.travel==='School bus'&&e.started&&!e.pastDay&&!e.cancelled&&e.starts.slice(0,10)===day
export const staffTrip=(d,e)=>d.me.role==='coach'&&d.supervised&&(open(e)||today(e,d.schoolDay))&&d.events.includes(e)
const answer=(e,id)=>e.answers.find(a=>a.actor===id&&a.role==='athlete')?.answer
const version=(e,row)=>[e.id,e.rev,e.tripRev??0,row.planRev??0].join(':')
const pending=r=>r.plan?.choice==='pickup'&&!r.plan.seen
export const pickupCount=e=>e.travelReplies?.filter(pending).length??0

// Season projections share the original trip replies. Keep the roll and
// coach-only additions separate from those replies and all family views.
const books=new WeakMap()
export function tripBook(d,event){
 if(!staffTrip(d,event)||!event.travelReplies?.length)return null
 let book=books.get(event.travelReplies)
 if(!book){
  book={entries:[],departure:new Map(),return:new Map(),added:new Map(),revision:0}
  books.set(event.travelReplies,book)
 }
 const scope=JSON.stringify([event.id,event.rev,event.starts,event.venue])
 if(book.scope!==scope){
  book.scope=scope
  book.departure.clear()
  book.return.clear()
  book.added.clear()
  book.lineup=null
  book.revision++
 }
 return book
}
const staffVersion=(event,book)=>JSON.stringify([book.scope,event.tripRev??0,book.revision,book.entries.length])

// Compare people across both squads, not court slots. Only a saved, complete
// squad can replace its last reviewed list. Rehearsals never write here.
const complete=plan=>plan?.length&&plan.every(Boolean)
export function trackTripLineup(d,event,plans,beforeCover=[]){
 const book=tripBook(d,event)
 if(!book||event.started||event.kind!=='Dual'||event.dual?.final)return
 const reviewed=plans.map((plan,i)=>book.lineup?.reviewed[i]??
  (complete(beforeCover[i])?beforeCover[i].slice():complete(plan)?plan.slice():null))
 book.lineup={plans,reviewed}
}

// A full headcount cannot tell us about a player who never made the bus list.
// A substitution under review already has a separate action for its new rider.
export function unlistedPlayers(d,event,changes=[]){
 const book=tripBook(d,event)
 if(!book?.lineup||event.kind!=='Dual')return []
 const assigned=new Set(book.lineup.plans.filter(complete).flat())
 const covered=new Set([...event.travelReplies.map(r=>r.child),...book.added.keys(),...changes.map(c=>c.id)])
 return combinedRoster(d).filter(p=>assigned.has(p.id)&&!covered.has(p.id)&&answer(event,p.id)!=='Unavailable')
}
export function outsideTravelRoster(d,event,changes){
 if(event.started||event.dual?.final)return []
 const missing=unlistedPlayers(d,event,changes)
 if(!missing.length)return []
 const book=tripBook(d,event),{lineup}=book
 const plans=lineup.plans.filter(complete)
 const add=lineupTravel(d,event,plans.map(players=>({players})))
 return missing.map(({id,display})=>({name:display,add:()=>book.lineup===lineup&&
  plans.some(plan=>complete(plan)&&plan.includes(id))&&add([id])}))
}

export function tripLineupReview(d,event){
 const book=tripBook(d,event)
 if(!book?.lineup||event.started||event.kind!=='Dual'||event.dual?.final)return null
 const {plans,reviewed}=book.lineup
 const current=plans.map((plan,i)=>complete(plan)?plan.slice():reviewed[i])
 const previous=new Set(reviewed.flat().filter(Boolean)),next=new Set(current.flat().filter(Boolean))
 const changes=[]
 const people=new Map(combinedRoster(d).map(p=>[p.id,p.display]))
 for(const [joined,from,to] of [[true,next,previous],[false,previous,next]]){
  for(const id of from){
   if(to.has(id)||!people.has(id))continue
   const onRoster=book.added.has(id)||event.travelReplies.some(r=>r.child===id)
   const mark=book.return.get(id)??book.departure.get(id)
   changes.push({id,name:people.get(id),joined,onRoster,mark:mark?.status,returned:book.return.has(id),
    canAdd:joined&&!onRoster&&answer(event,id)!=='Unavailable'})
  }
 }
 if(!changes.length)return null
 const expected=staffVersion(event,book),lineup=book.lineup
 const snapshot=JSON.stringify(plans)
 const valid=()=>tripBook(d,event)===book&&!event.started&&!event.dual?.final&&book.lineup===lineup&&
  expected===staffVersion(event,book)&&JSON.stringify(plans)===snapshot
 const add=lineupTravel(d,event,plans.filter(complete).map(players=>({players})))
 return {changes,
  add:id=>valid()&&changes.some(c=>c.id===id&&c.canAdd)&&add([id]),
  finish:()=>{
   if(!valid())return false
   book.lineup={plans,reviewed:current}
   return true
  }
 }
}

// Only complete lineups supplied by Match prep can offer new names. The UI
// sends IDs, never display names, approvals or guardian links.
export function lineupTravel(d,event,lines){
 const book=tripBook(d,event)
 if(!book||event.started||event.kind!=='Dual'||event.dual?.final)return null
 const replies=event.travelReplies
 const expected=staffVersion(event,book)
 const people=new Map(combinedRoster(d).map(m=>[m.id,m.display]))
 const candidates=()=>new Set(lines.flatMap(line=>line.players).filter(id=>people.has(id)&&
  !replies.some(r=>r.child===id)&&!book.added.has(id)&&answer(event,id)!=='Unavailable'))
 const offered=candidates()
 return ids=>{
  if(!staffTrip(d,event)||event.started||event.dual?.final||replies!==event.travelReplies||
    book!==tripBook(d,event)||staffVersion(event,book)!==expected)return false
  const current=candidates()
  if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||!ids.every(id=>offered.has(id)&&current.has(id)))return false
  for(const id of ids)book.added.set(id,people.get(id))
  book.revision++
  return true
 }
}
export function removeAddedTraveler(d,event,child,expected){
 const book=tripBook(d,event)
 if(!book||event.started||!book.added.has(child)||book.departure.has(child)||book.return.has(child)||
  staffVersion(event,book)!==expected)return false
 book.added.delete(child)
 book.revision++
 return true
}

// A request and a coach receipt never confer school authorization.
function linkedTrip(views,role,id,forPickup=false){
 if(role!==(forPickup?'coach':'guardian')||!enrolled(views)||!linked(views))return null
 const {athlete,guardian,coach}=views
 const event=coach.events.find(e=>e.id===id)
 if(!staffTrip(coach,event)||(!forPickup&&!open(event))||!event.departure||!event.returnAt)return null
 const family=guardian.events.find(e=>e.id===id)
 const player=athlete.events.find(e=>e.id===id)
 if([family,player].some(e=>!(open(e)||forPickup&&today(e,coach.schoolDay))||e.rev!==event.rev||e.starts!==event.starts||e.venue!==event.venue||
  e.tripRev!==event.tripRev||e.departure!==event.departure||e.returnAt!==event.returnAt))return null
 const row=event.travelReplies?.find(r=>r.child===guardian.me.child)
 if(!row||!row.confirmed||response(guardian,family)!=='Acknowledged'||answer(event,row.child)!=='Going'||
  response(athlete,player)!=='Going')return null
 return {event,row}
}
export function familyPlan(views,role,id){
 const trip=linkedTrip(views,role,id)
 if(!trip)return null
 const {row,event}=trip
 const plan=row.plan?.by===views.guardian.me.id?row.plan:null
 return {choice:plan?.choice??'',seen:!!plan?.seen,version:version(event,row)}
}
export function pickupGuardian(views,role,event,child){
 if(role!=='coach'||child!==views.athlete.me.id)return null
 const trip=linkedTrip(views,role,event.id,true)
 const plan=trip?.row.plan,guardian=views.guardian.me
 if(!trip||trip.event.travelReplies!==event.travelReplies||trip.event.rev!==event.rev||trip.event.tripRev!==event.tripRev||
  plan?.choice!=='pickup'||!plan.seen||plan.by!==guardian.id)return null
 return {id:guardian.id,name:guardian.display}
}
export function chooseReturn(views,role,id,expected,choice){
 const trip=linkedTrip(views,role,id)
 if(!trip||!['pickup','bus',''].includes(choice))return false
 const {event,row}=trip
 if(version(event,row)!==expected||(row.plan&&row.plan.by!==views.guardian.me.id)||(row.plan?.choice??'')===choice)return false
 row.planRev=(row.planRev??0)+1
 if(choice)row.plan={choice,by:views.guardian.me.id,seen:false}
 else delete row.plan
 return true
}

export function travelRoster(d,event){
 const book=tripBook(d,event)
 if(!book)return []
 const invited=event.travelReplies.map(r=>{
  const reply=answer(event,r.child)
  const plan=reply==='Going'?r.plan:null
  const request=!!plan&&pending(r)
  const follow=request||!reply||r.confirmed<r.total
  return {child:r.child,name:d.roster.find(m=>m.id===r.child)?.display??'Invited player',reply,
   total:r.total,confirmed:r.confirmed,choice:plan?.choice,request,follow,version:version(event,r)}
 })
 for(const [child,name] of book.added){
  if(invited.some(r=>r.child===child))continue
  const checked=book.departure.has(child)||book.return.has(child)
  invited.push({child,name,added:true,confirmed:0,total:0,follow:!checked,request:false,
   removable:!event.started&&!checked,version:staffVersion(event,book)})
 }
 return invited.sort((a,b)=>Number(b.request)-Number(a.request)||Number(b.follow)-Number(a.follow)||a.name.localeCompare(b.name))
}
export function markPickupSeen(d,event,child,expected){
 if(!staffTrip(d,event)||!event.returnAt||answer(event,child)!=='Going')return false
 const row=event.travelReplies?.find(r=>r.child===child)
 if(!row||!row.confirmed||!pending(row)||version(event,row)!==expected)return false
 row.plan.seen=true
 return true
}
