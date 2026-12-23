import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {applyPrepCourts,courtLimit,createPrepBook,packingList,waveEstimate} from './schools/match-prep.mjs'
import {departureChange,reviseSchedule,scheduleChange} from './schools/schedule-change.mjs'
import {calendarRows,needsReview} from './schools/season-calendar.mjs'
import {trackTripLineup,tripLineupReview} from './schools/team-travel.mjs'

function sample(){
 const views=JSON.parse(readFileSync(new URL('./schools/varsity-demo.json',import.meta.url),'utf8'))
 const d=views.coach,e=d.events.find(e=>e.kind==='Dual'&&!e.started)
 const book=createPrepBook()
 const tools={rules:()=>[{singles:2,doubles:2},{singles:2,doubles:2}],openLines:()=>[0,1],staff:()=>null,readiness:event=>book.read(d,event,tools)}
 const view=()=>tools.readiness(e)
 const row=()=>calendarRows(d,[],tools).find(r=>r.event===e)
 return {d,e,views,book,tools,view,row}
}

test('Match prep is private to supervised coaches and excludes active, old, cancelled and unrelated events',()=>{
 const {d,e,views,book}=sample()
 for(const other of [views.athlete,views.guardian,{...d,supervised:false}]){
  const event=other.events.find(a=>a.id===e.id)
  assert.equal(book.read(other,event,{}),null)
  assert.equal(book.change(other,event,'courts',2),false)
 }
 for(const event of [{...e},d.events.find(a=>a.kind==='Practice')])assert.equal(book.read(d,event,{}),null)
 for(const key of ['started','pastDay','cancelled','closed']){
  e[key]=true
  assert.equal(book.read(d,e,{}),null)
  e[key]=false
 }
})

test('Only real athlete replies count. Coach follow-up and travel acknowledgments never imply availability',()=>{
 const {book,d,e,view}=sample()
 const waiting=view().pending
 assert.deepEqual(waiting.map(m=>m.display),['Sofia Quinn'])
 assert.deepEqual(view().out.map(m=>m.display),['Grace Chen'])
 const before=structuredClone(e)
 assert(book.change(d,e,'followed',waiting[0].id,true))
 assert.deepEqual(e,before)
 e.answers.push({actor:waiting[0].id,role:'guardian',answer:'Acknowledged'})
 assert.equal(view().pending.length,1)
 e.answers.push({actor:waiting[0].id,role:'athlete',answer:'Unavailable'})
 assert.equal(view().pending.length,0)
 assert.equal(view().done,1)
})

test('Match prep follows the current fixture and only leaves Needs attention when all five checks pass',()=>{
 const {book,d,e,views,tools,view,row}=sample()
 assert.equal(view().done,0)
 assert(book.change(d,e,'courts',3))
 for(const item of packingList)assert(book.change(d,e,'gear',item,true))
 assert.equal(view().done,2)
 assert(reviseSchedule(views,departureChange(d,e,'14:00','19:15').change))
 assert.equal(view().done,2)
 assert.equal(view().awaiting.length,8)
 for(const r of e.travelReplies)r.confirmed=r.total
 e.answers.push({actor:view().pending[0].id,role:'athlete',answer:'Going'})
 assert.equal(view().done,4)
 assert(needsReview(row()))
 tools.openLines=()=>[0,0]
 assert.equal(view().done,5)
 assert(!needsReview(row()))
 trackTripLineup(d,e,[['jv1']],[['jv0']])
 assert.equal(view().done,4)
 assert.equal(view().tripChanges,2)
 assert.match(view().checks[0].detail,/Review travel/)
 assert(needsReview(row()))
 assert(tripLineupReview(d,e).finish())
 assert.equal(view().done,5)
 assert(!needsReview(row()))
 assert(book.change(d,e,'gear',packingList[0],false))
 assert(needsReview(row()))
 assert(reviseSchedule(views,scheduleChange(d,e,'reschedule','2027-04-21T16:30').change))
 assert.equal(view().courts,0)
 assert.equal(view().gear.size,0)
 assert.equal(view().pending.length,8)
})

test('Courts respect the venue and reservations, and rehearsal counts are isolated by fixture',()=>{
 const {book,d,e,view}=sample()
 assert.equal(waveEstimate(view().lines,3),'8 lines · At least 3 waves')
 assert.equal(waveEstimate(8,8),'8 lines · At least 1 wave')
 for(const n of [-1,1.5,13,NaN])assert(!book.change(d,e,'courts',n))
 assert(!book.change(d,e,'gear','unknown',true))
 assert(book.change(d,e,'courts',6))
 assert.equal(book.courts(d,e),6)
 const another={...e,id:'other',venue:'Indoor tennis center'}
 d.events.push(another)
 assert.equal(book.courts(d,another),undefined)
 assert(!book.change(d,another,'courts',4))
 assert.equal(courtLimit({...e,firstCourt:2,lastCourt:4}),3)
 assert(book.change(d,e,'courts',0))
 assert.equal(book.courts(d,e),undefined)
})

test('Revised court counts apply before play without resetting manual court choices or moving active games',()=>{
 const state={count:6,spots:new Map([['singles',{}]]),locks:new Map()}
 applyPrepCourts(state,3)
 assert.equal(state.count,3)
 assert.equal(state.spots.size,0)
 state.count=5
 applyPrepCourts(state,3)
 assert.equal(state.count,5)
 applyPrepCourts(state,4)
 assert.equal(state.count,4)
 state.locks.set('singles',4)
 applyPrepCourts(state,2)
 assert.equal(state.count,4)
 state.locks.clear()
 state.venue='Indoor tennis center'
 applyPrepCourts(state,2)
 assert.equal(state.count,4)
})
