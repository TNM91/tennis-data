import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {departureChange,reviseSchedule,scheduleChange} from './schools/schedule-change.mjs'
import {replyToEvent} from './schools/personal-week.mjs'
import {familyPlan,chooseReturn,markPickupSeen,pickupGuardian,lineupTravel,travelRoster,removeAddedTraveler,trackTripLineup,tripLineupReview} from './schools/team-travel.mjs'
import {departureSummary,recordTravelCheck,returnSummary,travelRoll} from './schools/travel-roll.mjs'
import {calendarRows} from './schools/season-calendar.mjs'

function sample(){
 const views=JSON.parse(readFileSync(new URL('./schools/varsity-demo.json',import.meta.url),'utf8'))
 const d=views.coach,event=d.events.find(e=>e.travel==='School bus'&&!e.started)
 const child=views.athlete.me.id
 const guardian=(e,id)=>pickupGuardian(views,'coach',e,id)
 const roll=phase=>travelRoll(d,event,phase,guardian)
 const player=(phase,id=child)=>roll(phase)?.rows.find(r=>r.child===id)
 const mark=(phase,status,id=child,extra={})=>recordTravelCheck(d,event,phase,guardian,
  {child:id,version:player(phase,id)?.version,status,...extra})
 const times=value=>reviseSchedule(views,departureChange(d,event,'14:00',value).change)
 const choose=value=>chooseReturn(views,'guardian',event.id,familyPlan(views,'guardian',event.id).version,value)
 const request=()=>{
  assert(times('19:15'))
  assert(replyToEvent(views,'guardian',event.id,event.rev,'Acknowledged'))
  assert(choose('pickup'))
 }
 const seen=()=>markPickupSeen(d,event,child,familyPlan(views,'guardian',event.id).version)
 return {views,d,event,child,guardian,roll,player,mark,times,request,choose,seen}
}

const lineup=[{players:['jv0','jv1']},{players:['jv0']}]
test('Departure shows outstanding replies, manual verification and physical checks independently',()=>{
 const {d,event,views,mark,request,seen}=sample()
 const read=()=>departureSummary(d,event)
 assert.equal(read().remaining,8)
 assert.equal(read().replies,4)
 assert(read().timesMissing)
 request()
 assert(!read().timesMissing)
 assert.equal(read().pickups,1)
 assert(seen())
 assert.equal(read().pickups,0)
 const multiple=event.travelReplies.find(r=>!r.confirmed)
 multiple.total=2
 assert.equal(read().replies,8)
 assert.equal(read().families.length,7)
 assert(lineupTravel(d,event,lineup)(['jv0']))
 const before=structuredClone(views)
 for(const row of read().rows)assert(mark('departure','bus',row.child))
 assert.equal(read().remaining,0)
 assert.equal(read().bus,9)
 assert.equal(read().replies,8)
 assert.deepEqual(read().manual,['Ada Bell'])
 assert.deepEqual(views,before)
 assert(mark('departure','undo'))
 assert.equal(read().remaining,1)
 assert.equal(read().replies,8)
})

test('Departure finds unlisted players once and leaves substitutions in their own review',()=>{
 const {d,event,views,child,mark}=sample()
 const read=()=>departureSummary(d,event)
 const initial=[[child],['jv0','jv1','jv1']]
 trackTripLineup(d,event,initial)
 const {outside}=read()
 assert.deepEqual(outside.map(r=>r.name),['Ada Bell','Lily Ross'])
 assert(mark('departure','bus'))
 assert(!outside[0].add())
 const old=read().outside[0]
 trackTripLineup(d,event,[[child],['jv2','jv1']])
 assert(!old.add())
 assert.equal(read().changes.length,2)
 assert.deepEqual(read().outside.map(r=>r.name),['Lily Ross'])
 const add=read().outside[0].add
 assert(add())
 assert(!add())
 assert.equal(read().outside.length,0)
 assert.equal(read().remaining,8)
 assert.equal(read().changes.length,2)
 assert.equal(read().bus,1)
 for(const other of [views.athlete,views.guardian,{...d,supervised:false},{...d,events:[]}]){
  assert.equal(departureSummary(other,event),null)
 }
 event.cancelled=true
 assert.equal(read(),null)
})

test('Roster reminders follow net changes, not court order, extra lines, unfinished squads or reverted swaps',()=>{
 const {d,event,child}=sample()
 const save=plans=>trackTripLineup(d,event,plans)
 const review=()=>tripLineupReview(d,event)
 save([[child],['jv0','jv1']])
 save([[child,child],['jv1','jv0','jv1']])
 assert.equal(review(),null)
 save([[child],['jv0','']])
 assert.equal(review(),null)
 save([[child],['jv2','jv0']])
 const first=review()
 assert.deepEqual(first.changes.map(c=>c.id),['jv2','jv1'])
 save([[child],['jv3','jv0']])
 assert(!first.finish())
 assert(!first.add('jv2'))
 assert.deepEqual(review().changes.map(c=>c.id),['jv3','jv1'])
 save([[child],['jv0','jv1']])
 assert.equal(review(),null)
})

test('A saved substitution never removes a rider or assumes travel, check-in or family consent',()=>{
 const {d,event,views,child,mark,roll}=sample()
 assert(mark('departure','bus'))
 const original=JSON.stringify(views)
 trackTripLineup(d,event,[['jv1']],[[child]])
 const pending=tripLineupReview(d,event)
 assert.equal(pending.changes[1].mark,'bus')
 assert.equal(roll('departure').total,8)
 assert(!pending.add(child))
 assert(!pending.add('jv3'))
 assert(pending.add('jv1'))
 assert(!pending.add('jv1'))
 assert(!pending.finish())
 const updated=tripLineupReview(d,event)
 assert(!updated.changes[0].canAdd)
 assert(updated.finish())
 assert(!updated.finish())
 assert.equal(tripLineupReview(d,event),null)
 assert.equal(roll('departure').total,9)
 assert.equal(roll('departure').done,1)
 assert.equal(roll('return').remaining,9)
 assert.equal(JSON.stringify(views),original)
 trackTripLineup(d,event,[['jv2']])
 assert(tripLineupReview(d,event).finish())
 assert.equal(roll('return').total,9)
 assert.equal(tripLineupReview(d,event),null)
})

test('Only supervised staff can resolve a current travel change on the correct trip',()=>{
 const {d,event,views,child,times,mark}=sample()
 trackTripLineup(d,event,[['jv1']],[[child]])
 const review=()=>tripLineupReview(d,event)
 for(const other of [views.athlete,views.guardian,{...d,supervised:false},{...d,events:[]}]){
  assert.equal(tripLineupReview(other,event),null)
 }
 const old=review()
 assert(times('19:15'))
 assert(!old.add('jv1'))
 assert(!old.finish())
 const stale=review()
 assert(mark('departure','bus'))
 assert(!stale.finish())
 const current=review()
 event.cancelled=true
 assert.equal(review(),null)
 assert(!current.add('jv1'))
 assert(!current.finish())
 event.cancelled=false
 assert(reviseSchedule(views,scheduleChange(d,event,'reschedule','2027-04-21T16:00').change))
 assert.equal(review(),null)
})

test('Only staff can add missing players, once, from the current lineup and trip',()=>{
 const {views,d,event,child,roll,times}=sample()
 const before=JSON.stringify(views)
 for(const invalid of [views.guardian,views.athlete,{...d,supervised:false},{...d,events:[]}]){
  assert.equal(lineupTravel(invalid,event,lineup),null)
  assert.deepEqual(travelRoster(invalid,event),[])
 }
 const add=lineupTravel(d,event,lineup)
 for(const invalid of [[],['jv0','jv0'],[child],['jv2'],['jv0','unknown']])assert.equal(add(invalid),false)
 assert.equal(roll('departure').total,8)
 assert(add(['jv0','jv1']))
 assert.equal(add(['jv0']),false)
 assert.equal(lineupTravel(d,event,lineup)(['jv1']),false)
 assert.equal(roll('departure').total,10)
 assert.equal(roll('return').remaining,10)
 assert.equal(JSON.stringify(views),before)
 const more=lineupTravel(d,event,[{players:['jv2']}])
 assert(times('19:15'))
 assert.equal(more(['jv2']),false)
 assert.equal(roll('departure').total,10)
 assert(reviseSchedule(views,scheduleChange(d,event,'reschedule','2027-04-21T16:00').change))
 assert.equal(roll('departure').total,8)
})

test('Coach additions do not imply a reply, boarding, a guardian link or pickup clearance',()=>{
 const {d,event,child,player,mark,roll}=sample()
 assert(lineupTravel(d,event,lineup)(['jv0','jv1']))
 const r=player('departure','jv0')
 assert.equal(r.name,'Ada Bell')
 assert.equal(r.reply,undefined)
 assert.equal(r.checked,false)
 assert.equal(r.total,0)
 assert.equal(r.confirmed,0)
 assert.equal(removeAddedTraveler(d,event,child,player('departure').version),false)
 assert(!mark('return','bus','jv0'))
 assert(mark('departure','bus','jv0'))
 assert.equal(removeAddedTraveler(d,event,'jv0',player('departure','jv0').version),false)
 assert(!mark('return','pickup','jv0',{school:true,identity:true,handoff:true}))
 assert(mark('return','bus','jv0'))
 assert.equal(roll('return').bus,1)
 assert.equal(roll('return').pickup,0)
 const undo=()=>travelRoster(d,event).find(m=>m.child==='jv1')
 const previous=player('departure','jv1')
 assert(removeAddedTraveler(d,event,'jv1',undo().version))
 assert.equal(roll('return').total,9)
 assert(lineupTravel(d,event,lineup)(['jv1']))
 assert(!recordTravelCheck(d,event,'departure',null,{child:'jv1',status:'bus',version:previous.version}))
 assert.equal(roll('departure').bus,1)
})
const verified={school:true,identity:true,handoff:true}

test('Return groups reconcile school riders, venue travel and missing records without treating pickup requests as handoffs',()=>{
 const {d,event,child,request,seen,guardian,mark,roll,views}=sample()
 const read=()=>returnSummary(d,event,guardian)
 const groups=()=>read().groups.map(g=>[g.key,g.total,g.due])
 request()
 assert.deepEqual(groups(),[['unknown',8,8]])
 const [venue,absent]=roll('departure').rows.filter(r=>r.child!==child)
 assert(mark('departure','meet',venue.child,{confirmed:true}))
 assert(mark('departure','absent',absent.child,{confirmed:true}))
 assert(mark('departure','bus'))
 assert(seen())
 assert.deepEqual(groups(),[['bus',1,1],['meet',1,1],['unknown',5,5]])
 assert.deepEqual(read().rows.slice(0,2).map(r=>r.child),[child,venue.child])
 assert(!read().rows.some(r=>r.child===absent.child))
 const before=structuredClone(views)
 assert(mark('return','pickup',child,verified))
 assert(mark('return','bus',venue.child))
 assert.deepEqual(groups(),[['bus',1,0],['meet',1,0],['unknown',5,5]])
 assert.equal(read().remaining,5)
 assert.equal(read().pickup,1)
 assert.equal(read().bus,1)
 assert(mark('return','undo'))
 assert.equal(read().pickup,0)
 assert.deepEqual(groups(),[['bus',1,1],['meet',1,0],['unknown',5,5]])
 assert.equal(read().rows[0].child,child)
 assert.deepEqual(views,before)
 for(const denied of [views.guardian,views.athlete,{...d,supervised:false},{...d,events:[]}]){
  assert.equal(returnSummary(denied,event,guardian),null)
 }
})

test('Every return total balances across corrections, staff additions and unlisted lineup players',()=>{
 const {d,event,mark,guardian}=sample()
 const read=()=>returnSummary(d,event,guardian)
 const check=()=>{
  const r=read()
  assert.equal(r.bus+r.pickup,r.done)
  assert.equal(r.groups.reduce((n,g)=>n+g.due,0),r.remaining)
  assert.equal(r.groups.reduce((n,g)=>n+g.total,0),r.total)
  assert.equal(r.remaining+r.done,r.total)
 }
 trackTripLineup(d,event,[['jv0','jv1','jv0']])
 assert.deepEqual(read().outside,['Ada Bell','Lily Ross'])
 assert(lineupTravel(d,event,lineup)(['jv0']))
 for(const row of read().rows){
  assert(mark('departure','bus',row.child))
  check()
  assert(mark('return','bus',row.child))
  check()
 }
 assert.equal(read().remaining,0)
 assert.equal(read().reviewNeeded,true)
 assert.deepEqual(read().outside,['Lily Ross'])
 assert(lineupTravel(d,event,lineup)(['jv1']))
 assert.equal(read().reviewNeeded,false)
 assert.equal(read().remaining,1)
 assert(mark('departure','absent','jv1',{confirmed:true}))
 assert.equal(read().total,9)
 assert.equal(read().remaining,0)
 assert(mark('return','undo'))
 assert(mark('departure','undo'))
 check()
 assert.equal(read().rows[0].outbound,'unknown')
 event.cancelled=true
 assert.equal(read(),null)
})

test('An empty return bus does not hide an unlisted player when scoring closes',()=>{
 const {d,event,mark}=sample()
 trackTripLineup(d,event,[['jv1']])
 for(const row of returnSummary(d,event).rows)assert(mark('departure','absent',row.child,{confirmed:true}))
 d.schoolDay=event.starts.slice(0,10)
 event.started=true
 event.closed=true
 const back=returnSummary(d,event)
 assert.equal(back.total,0)
 assert.equal(back.reviewNeeded,true)
 assert.deepEqual(back.outside,['Lily Ross'])
 assert.deepEqual(back.groups,[])
 assert.equal(lineupTravel(d,event,lineup),null)
 d.schoolDay='2027-04-21'
 assert.equal(returnSummary(d,event),null)
})

test('Only the supervising coach can record a check, and corrections keep a history outside all role data',()=>{
 const {d,views,event,child,guardian,roll,player,mark}=sample()
 const before=structuredClone(views)
 assert.equal(roll('departure').total,8)
 assert.equal(roll('departure').done,0)
 const action={child,status:'bus',version:player('departure').version}
 for(const user of [views.guardian,views.athlete,{...d,supervised:false}]){
  const fixture=user.events.find(e=>e.id===event.id)
  assert.equal(travelRoll(user,fixture,'departure',guardian),null)
  assert(!recordTravelCheck(user,fixture,'departure',guardian,action))
 }
 assert.equal(roll('wrong'),null)
 assert(mark('departure','bus'))
 assert(!recordTravelCheck(d,event,'departure',guardian,action))
 assert(mark('departure','undo'))
 const history=roll('departure').history
 assert.deepEqual(history.map(h=>h.status),['undo','bus'])
 assert.equal(history[0].previous,'bus')
 assert.equal(history[0].coach,d.me.display)
 assert.equal(roll('departure').remaining,8)
 assert.deepEqual(views,before)
})

test('Every invite needs an observed status. Only confirmed absences leave the return list',()=>{
 const {roll,mark}=sample()
 assert(!mark('return','bus'))
 assert(!mark('departure','absent'))
 assert(!mark('departure','meet'))
 const roster=roll('departure').rows
 for(const r of roster){
  assert(mark('departure',r.reply==='Going'?'bus':r.reply==='Unavailable'?'absent':'meet',r.child,{confirmed:true}))
 }
 assert.equal(roll('departure').bus,6)
 assert.equal(roll('departure').meet,1)
 assert.equal(roll('departure').absent,1)
 assert.equal(roll('departure').remaining,0)
 assert.equal(roll('return').remaining,7)
 for(const r of roll('return').rows)assert(mark('return','bus',r.child))
 assert.equal(roll('return').remaining,0)
 assert(!mark('departure','undo'))
 assert(mark('return','undo'))
 assert(mark('departure','undo'))
 assert.equal(roll('return').remaining,1)
})

test('A request alone never completes a handoff. Require the current guardian, approval, identity and sign-out',()=>{
 const {roll,mark,views,child,request,seen}=sample()
 request()
 assert(mark('departure','bus'))
 assert(!mark('return','pickup',child,verified))
 assert(seen())
 for(const field of Object.keys(verified))assert(!mark('return','pickup',child,{...verified,[field]:false}))
 const before=structuredClone(views)
 assert(mark('return','pickup',child,verified))
 assert.deepEqual(views,before)
 const back=roll('return')
 assert.equal(back.bus,0)
 assert.equal(back.pickup,1)
 assert.equal(back.remaining,7)
 assert.equal(back.history[0].guardian,views.guardian.me.display)
 assert.equal(back.history[0].adult,views.guardian.me.id)
 assert(back.history[0].at>0)
 assert(!mark('return','bus'))
})

test('Guardian withdrawal, revoked links and changed times invalidate pending handoffs without losing observed boardings',()=>{
 const {request,seen,mark,player,choose,views,child,times,roll,guardian,d,event}=sample()
 request()
 assert(seen())
 assert(mark('departure','bus'))
 const old={child,status:'pickup',version:player('return').version,...verified}
 assert(choose(''))
 assert(!recordTravelCheck(d,event,'return',guardian,old))
 assert(choose('pickup'))
 assert(seen())
 assert(!recordTravelCheck(d,event,'return',guardian,old))
 const granted=views.guardian.permission.granted
 views.guardian.permission.granted=null
 assert(!mark('return','pickup',child,verified))
 views.guardian.permission.granted=granted
 assert(times('20:00'))
 assert(!mark('return','pickup',child,verified))
 assert.equal(roll('departure').bus,1)
 assert(reviseSchedule(views,scheduleChange(d,event,'reschedule','2027-04-21T16:00').change))
 assert.equal(roll('departure').bus,0)
 assert.equal(roll('departure').history.length,1)
 assert(reviseSchedule(views,scheduleChange(d,event,'weather').change))
 assert.equal(roll('return'),null)
})

test('An RSVP change flags a confirmed absence for a fresh check instead of dropping the player',()=>{
 const {views,event,player,mark,roll,child,d,guardian}=sample()
 assert(mark('departure','absent',child,{confirmed:true}))
 assert.equal(roll('return').total,7)
 assert(replyToEvent(views,'athlete',event.id,event.rev,'Unavailable'))
 assert.equal(roll('return').total,8)
 assert(player('departure').recheck)
 const summary=returnSummary(d,event,guardian)
 assert.equal(summary.rows.find(r=>r.child===child).outbound,'unknown')
 assert.deepEqual(summary.groups,[{key:'unknown',total:8,due:8}])
 assert(!mark('return','bus'))
 assert(mark('departure','bus'))
 assert(mark('return','bus'))
})

test('The same-day roster survives final scoring without reopening family choices, then closes the following day',()=>{
 const {request,views,d,event,seen,mark,guardian,child}=sample()
 request()
 assert(seen())
 assert(mark('departure','bus'))
 d.schoolDay=event.starts.slice(0,10)
 for(const view of Object.values(views)){
  const trip=view.events.find(e=>e.id===event.id)
  trip.started=true
  trip.closed=true
 }
 const fixture={...event,dual:{final:true}}
 const projection={...d,events:[fixture]}
 assert(calendarRows(projection,[],{})[0].returnTrip)
 assert.equal(familyPlan(views,'guardian',event.id),null)
 const row=travelRoll(projection,fixture,'return',guardian).rows.find(r=>r.child===child)
 assert.equal(row.first.status,'bus')
 assert(recordTravelCheck(projection,fixture,'return',guardian,{child,version:row.version,status:'pickup',...verified}))
 assert.equal(travelRoll(d,event,'return',guardian).pickup,1)
 d.schoolDay='2027-04-21'
 assert.equal(travelRoll(d,event,'return',guardian),null)
})
