import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {departureChange,reviseSchedule,scheduleChange} from './schools/schedule-change.mjs'
import {calendarRows} from './schools/season-calendar.mjs'
import {replyToEvent} from './schools/personal-week.mjs'
import {chooseReturn,familyPlan,markPickupSeen,pickupCount,travelRoster} from './schools/team-travel.mjs'
import {createPrepBook} from './schools/match-prep.mjs'

function sample(){
 const views=JSON.parse(readFileSync(new URL('./schools/varsity-demo.json',import.meta.url),'utf8'))
 const d=views.coach
 const e=d.events.find(e=>e.travel==='School bus'&&!e.started)
 const change=time=>departureChange(d,e,'14:00',time).change
 const acknowledge=()=>replyToEvent(views,'guardian',e.id,e.rev,'Acknowledged')
 const plan=()=>familyPlan(views,'guardian',e.id)
 const pick=choice=>chooseReturn(views,'guardian',e.id,plan()?.version,choice)
 const tools={openLines:()=>[0,0],staff:()=>null,rules:()=>[{singles:2,doubles:2}]}
 return {d,e,views,change,acknowledge,plan,pick,tools}
}

test('Bus return must be after the event. The reserved window includes both trips and allows adjacent practices',()=>{
 const {d,views,change,tools}=sample()
 for(const t of ['18:00','18:75','17:55','24:00','tomorrow'])assert.equal(change(t),undefined)
 assert(reviseSchedule(views,change('19:15')))
 const practice=d.events.find(p=>!p.started&&p.kind==='Practice')
 assert.match(scheduleChange(d,practice,'reschedule','2027-04-20T19:14').error,/Overlaps/)
 const drafts=(time)=>calendarRows(d,[{starts:'2027-04-20T'+time,minutes:60}],tools).find(r=>r.draft).conflicts
 assert.match(drafts('18:20')[0],/return trip/)
 assert.deepEqual(drafts('19:15'),[])
 assert(reviseSchedule(views,scheduleChange(d,practice,'reschedule','2027-04-20T19:15').change))
 assert.equal(change('19:16'),undefined)
})

test('Only the linked guardian of a going athlete may choose after reviewing. No requests appear on athlete data',()=>{
 const {d,e,views,plan,change,acknowledge,pick}=sample()
 assert(reviseSchedule(views,change('19:00')))
 assert.equal(plan(),null)
 assert.equal(pick('pickup'),false)
 assert(acknowledge())
 const prior=structuredClone(views.athlete)
 for(const role of ['coach','athlete'])assert(!chooseReturn(views,role,e.id,plan().version,'pickup'))
 assert(!pick('unknown'))
 assert(pick('pickup'))
 assert.deepEqual(views.athlete,prior)
 assert.deepEqual(travelRoster(views.athlete,views.athlete.events.at(-1)),[])
 assert.deepEqual(travelRoster(views.guardian,views.guardian.events.at(-1)),[])
 assert.deepEqual(travelRoster({...d,supervised:false},e),[])
 assert.equal(pickupCount(e),1)
 views.guardian.permission.granted=null
 assert.equal(plan(),null)
 assert(!pick('bus'))
})

test('Changing or withdrawing a request prevents an older coach action from marking a replacement seen',()=>{
 const {d,e,views,change,plan,acknowledge,pick,tools}=sample()
 assert(reviseSchedule(views,change('19:00')))
 assert(acknowledge())
 for(const r of e.travelReplies)r.confirmed=r.total
 const prep=createPrepBook(),ready=()=>prep.read(d,e,tools).checks[0].ready
 assert(ready())
 assert(pick('pickup'))
 assert(!ready())
 const first=travelRoster(d,e)[0]
 assert.equal(first.child,views.athlete.me.id)
 assert(pick('bus'))
 assert(pick('pickup'))
 assert(!markPickupSeen(d,e,first.child,first.version))
 assert(markPickupSeen(d,e,first.child,plan().version))
 assert(ready())
 assert.equal(plan().seen,true)
 assert(pick(''))
 assert.equal(plan().choice,'')
 assert.equal(plan().seen,false)
})

test('A return-only change clears reviews and preferences while retaining athlete RSVPs, gear and lineup revision',()=>{
 const {d,e,views,change,acknowledge,plan,pick,tools}=sample()
 const before=e.rev
 const rsvps=e.answers.filter(a=>a.role==='athlete')
 const prep=createPrepBook()
 assert(prep.change(d,e,'gear','Match balls',true))
 assert(reviseSchedule(views,change('19:15')))
 assert(acknowledge())
 assert(pick('pickup'))
 const old=plan().version
 const stale=change('19:30')
 assert(reviseSchedule(views,change('20:00')))
 assert(!reviseSchedule(views,stale))
 assert.equal(e.rev,before)
 assert.deepEqual(e.answers.filter(a=>a.role==='athlete'),rsvps)
 assert.equal(prep.read(d,e,tools).gear.size,1)
 assert.equal(plan(),null)
 assert.equal(pickupCount(e),0)
 assert(e.travelReplies.every(r=>r.confirmed===0))
 assert(acknowledge())
 assert(!chooseReturn(views,'guardian',e.id,old,'pickup'))
 assert.equal(plan().choice,'')
 assert(reviseSchedule(views,scheduleChange(d,e,'weather').change))
 assert.equal(e.returnAt,undefined)
 assert.equal(plan(),null)
 assert.deepEqual(travelRoster(d,e),[])
})

test('Withdrawing from a match clears the pickup preference even if the player signs up again',()=>{
 const {e,views,change,acknowledge,plan,pick}=sample()
 assert(reviseSchedule(views,change('19:00')))
 assert(acknowledge())
 assert(pick('pickup'))
 assert(replyToEvent(views,'athlete',e.id,e.rev,'Unavailable'))
 assert.equal(plan(),null)
 assert.equal(pickupCount(e),0)
 assert(replyToEvent(views,'athlete',e.id,e.rev,'Going'))
 assert.equal(plan().choice,'')
})
