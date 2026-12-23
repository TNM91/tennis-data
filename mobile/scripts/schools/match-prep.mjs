import {hasTravel,travelLabel} from './personal-week.mjs'
import {pickupCount,tripLineupReview} from './team-travel.mjs'

export const packingList=['Match balls','Scorecards & pens','Water & first-aid kit','Lineup sheets']
const eligible=(d,e)=>d.supervised&&d.me.role==='coach'&&d.events.includes(e)&&e?.kind==='Dual'&&
 !e.started&&!e.closed&&!e.pastDay&&!e.cancelled&&!e.dual?.final

// The host can offer fewer courts than requested. Never count a booking from a draft.
export function courtLimit(e){
 if(e.firstCourt&&e.lastCourt)return Math.min(12,e.lastCourt-e.firstCourt+1)
 return e.venue==='Indoor tennis center'?3:12
}
export function waveEstimate(lines,courts){
 const waves=Math.ceil(lines/courts)
 return lines+' lines · At least '+waves+(waves===1?' wave':' waves')
}

// Reopening the same rehearsal should use a revised court count without moving
// a player mid-match, overriding a weather move, or undoing a manual schedule.
export function applyPrepCourts(state,count){
 if(!count){delete state.prepCourts;return}
 if(state.prepCourts===count||state.paused||state.venue||state.locks.size||state.waiting?.size)return
 state.prepCourts=count
 state.count=count
 state.spots.clear()
}

// Local to the fictional program. Only coach notes are stored here. Read replies,
// travel reviews and lineup vacancies from the current match every time.
export function createPrepBook(){
 const notes=new Map()
 const key=e=>JSON.stringify([e.id,e.rev,e.starts,e.venue,e.firstCourt,e.lastCourt])
 function record(d,e){
  if(!eligible(d,e))return null
  if(!notes.has(key(e)))notes.set(key(e),{gear:new Set(),followed:new Set(),courts:0})
  return notes.get(key(e))
 }
 function change(d,e,field,value,checked){
  const note=record(d,e)
  if(!note)return false
  if(field==='courts'&&Number.isInteger(value)&&value>=0&&value<=courtLimit(e)){
   note.courts=value
   return true
  }
  if(typeof checked!=='boolean')return false
  if((field==='gear'&&packingList.includes(value))||(field==='followed'&&d.roster.some(m=>m.id===value))){
   if(checked)note[field].add(value)
   else note[field].delete(value)
   return true
  }
  return false
 }
 function read(d,e,tools){
  const note=record(d,e)
  if(!note)return null
  const answers=new Map(e.answers.filter(a=>a.role==='athlete').map(a=>[a.actor,a.answer]))
  const pending=d.roster.filter(m=>!['Going','Unavailable'].includes(answers.get(m.id)))
  const out=d.roster.filter(m=>answers.get(m.id)==='Unavailable')
  const going=d.roster.length-pending.length-out.length
  const travel=hasTravel(e),bus=e.travel==='School bus'
  const reviews=travel?(e.travelReplies??[]):[]
  const total=reviews.reduce((n,r)=>n+r.total,0)
  const reviewed=reviews.reduce((n,r)=>n+r.confirmed,0)
  const missingBus=bus&&(!e.departure||!e.returnAt)
  const pickups=pickupCount(e)
  const tripChanges=tripLineupReview(d,e)?.changes.length??0
  const alerts=[]
  if(tripChanges)alerts.push('Lineup changed · Review travel')
  if(pickups)alerts.push(pickups+' pickup request'+(pickups===1?'':'s')+' to review')
  const trip=bus&&!e.departure?'Set bus departure':travel?travelLabel(e):'No group travel'
  const open=tools.openLines(e)
  const lines=tools.rules(e).reduce((n,r)=>n+r.singles+r.doubles,0)
  const checks=[
   {id:'travel',label:'Transportation',ready:!missingBus&&reviewed===total&&!alerts.length,
    detail:alerts.length?alerts.join(' · '):trip+(total&&!missingBus?' · '+reviewed+'/'+total+' reviewed':'')},
   {id:'replies',label:'Player RSVPs',ready:!pending.length,detail:going+' going · '+out.length+' out · '+pending.length+' waiting'},
   {id:'lineup',label:'Lineups',ready:open.every(n=>n===0),detail:open.map((n,i)=>(i?'JV':'Varsity')+(n?' · '+n+' open':' filled')).join('  /  ')},
   {id:'courts',label:'Court availability',ready:!!note.courts,detail:note.courts?note.courts+(note.courts===1?' court':' courts')+' confirmed':lines+' lines · Confirm court count'},
   {id:'gear',label:'Equipment',ready:note.gear.size===packingList.length,detail:note.gear.size+' of '+packingList.length+' packed'}
  ]
  return {checks,done:checks.filter(c=>c.ready).length,lines,bus,travel,tripChanges,pickups,pending,out,
   awaiting:reviews.filter(r=>r.confirmed<r.total).map(r=>d.roster.find(m=>m.id===r.child)?.display??'Linked family'),
   courts:note.courts,gear:new Set(note.gear),followed:new Set(note.followed)}
 }
 return {read,change,courts:(d,e)=>record(d,e)?.courts||undefined}
}
export const matchPrep=createPrepBook()
