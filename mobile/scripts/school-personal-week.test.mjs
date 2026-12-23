import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {completeAssignment,replyToEvent,response,snapshotPreview,updateSnapshot,weekEvents} from './schools/personal-week.mjs'
import {reviseSchedule} from './schools/schedule-change.mjs'

const sample=()=>JSON.parse(readFileSync(new URL('./schools/varsity-demo.json',import.meta.url),'utf8'))
test('Seven school dates, ordered, omit cancellations, past and started events',()=>{
 const {athlete,guardian,coach}=sample()
 const events=weekEvents(athlete,coach.schoolDay)
 assert.equal(events.length,3)
 assert.deepEqual(weekEvents(guardian,coach.schoolDay).map(e=>e.id),events.map(e=>e.id))
 assert.deepEqual(weekEvents(coach,coach.schoolDay),[])
 athlete.events=[{starts:'2028-01-07T00:00'},{starts:'2028-01-06T23:59'},{starts:'2028-01-02T14:30',cancelled:true},{starts:'2028-01-01T10:00',started:true},{starts:'2027-12-31T08:00'}]
 assert.deepEqual(weekEvents(athlete,'2027-12-31').map(e=>e.starts),['2027-12-31T08:00','2028-01-06T23:59'])
})

test('The latest event revision owns the reply. Travel review and athlete status remain independent',()=>{
 const v=sample(),{athlete,guardian,coach}=v
 const event=weekEvents(athlete,coach.schoolDay).find(e=>e.kind==='Dual')
 const {id,rev}=event
 const staff=coach.events.find(e=>e.id===id)
 const family=guardian.events.find(e=>e.id===id)
 const bus=staff.travelReplies.find(r=>r.child===athlete.me.id)
 assert.equal(replyToEvent(v,'guardian',id,rev,'Going'),false)
 assert.equal(replyToEvent(v,'coach',id,rev,'Unavailable'),false)
 assert.equal(replyToEvent(v,'athlete',id,rev,'Acknowledged'),false)
 assert.equal(replyToEvent(v,'guardian',id,rev,'Acknowledged'),true)
 assert.equal(replyToEvent(v,'guardian',id,rev,'Acknowledged'),false)
 assert.equal(bus.confirmed,1)
 assert.equal(replyToEvent(v,'athlete',id,rev,'Unavailable'),true)
 for(const e of [event,staff,family]){
  assert.equal(response(athlete,e),'Unavailable')
  assert.equal(e.answers.filter(a=>a.actor===athlete.me.id).length,1)
 }
 assert.equal(response(guardian,family),'Acknowledged')
 assert.equal(reviseSchedule(v,{id,rev,starts:event.starts,venue:'Indoor tennis center',cancelled:false}),true)
 assert.equal(replyToEvent(v,'athlete',id,rev,'Going'),false)
 assert.equal(replyToEvent(v,'guardian',id,rev,'Acknowledged'),false)
 assert.equal(bus.confirmed,0)
 assert.deepEqual(family.answers,[])
 assert.equal(replyToEvent(v,'athlete',id,rev+1,'Going'),true)
 assert.equal(response(guardian,family),undefined)
 staff.cancelled=true
 assert.equal(replyToEvent(v,'athlete',id,rev+1,'Unavailable'),false)
 assert.equal(response(athlete,event),'Going')
})

test('Completing a drill is reversible, visible to the coach and excluded from an existing family snapshot',()=>{
 const v=sample(),{athlete,guardian,coach}=v
 const item=athlete.records.find(r=>r.kind==='Assignment'),uid=guardian.me.id
 const record=coach.records.find(r=>r.id===item.id)
 const original=structuredClone(guardian.snapshot)
 assert.equal(completeAssignment(v,athlete.records.find(r=>r.kind==='Assessment').id,true),false)
 assert.equal(completeAssignment(v,item.id,true),true)
 assert.equal(completeAssignment(v,item.id,true),false)
 assert.ok(record.completed&&item.completed===record.completed)
 assert.deepEqual(guardian.snapshot,original)
 athlete.preview.notes='Private'
 athlete.preview.skills.push('Private')
 assert.equal(snapshotPreview(guardian),null)
 assert.deepEqual(snapshotPreview(athlete),{skills:['Serve'],drills:1,awards:1})
 assert.equal(updateSnapshot(v,'wrong-link',true),false)
 assert.equal(updateSnapshot(v,uid,true),true)
 assert.equal(athlete.familyLinks[0].shareResults,false)
 assert.equal(updateSnapshot(v,uid,true,true),true)
 assert.equal(athlete.familyLinks[0].shareResults,true)
 const snapshot=structuredClone(guardian.snapshot)
 assert.deepEqual(Object.keys(snapshot).sort(),['awards','drills','shared','skills'])
 assert.equal(completeAssignment(v,item.id,false),true)
 assert.equal(record.completed,null)
 assert.deepEqual(guardian.snapshot,snapshot)
 assert.equal(updateSnapshot(v,uid,false),true)
 assert.equal(guardian.snapshot,null)
 assert.equal(athlete.familyLinks[0].shared,null)
 assert.equal(athlete.familyLinks[0].shareResults,false)
 guardian.permission=null
 assert.equal(updateSnapshot(v,uid,true),false)
 coach.supervised=false
 assert.equal(completeAssignment(v,item.id,true),false)
})
