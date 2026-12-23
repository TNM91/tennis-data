import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {calendarRows,calendarWindow,needsReview,weekStart,shiftDay} from './schools/season-calendar.mjs'
import {departureChange,reviseSchedule,scheduleChange} from './schools/schedule-change.mjs'
import {replyToEvent,travelLabel} from './schools/personal-week.mjs'
import {programPractices,programWeek,coverage,practiceProposal} from './schools/program-coverage.mjs'
import {practiceWindow} from './schools/season-plans.mjs'

function sample(){
 const views=JSON.parse(readFileSync(new URL('./schools/varsity-demo.json',import.meta.url),'utf8'))
 const d=views.coach
 const bus=d.events.find(e=>e.travel==='School bus'&&!e.started)
 const practice=programWeek(d)[1]
 const tools={openLines:()=>[1,2],staff:()=>null}
 const agenda=(drafts=[])=>calendarRows(d,drafts,tools)
 return {views,d,bus,practice,tools,agenda}
}

test('Private practice planning covers the last week and stops at the final hour',()=>{
 const {d}=sample()
 assert.equal(practiceWindow(d).length,31)
 assert.equal(practiceWindow(d).at(-1),'2027-05-15')
 d.expires=Date.parse('2027-05-15T00:59Z')
 assert.equal(practiceWindow(d).at(-1),'2027-05-14')
})

test('Coach calendar orders events and never returns private plans for a player or guardian',()=>{
 const {d,views,tools,agenda,bus}=sample()
 const rows=agenda()
 assert(rows.every((r,i)=>i===0||r.day>=rows[i-1].day))
 assert.equal(rows.find(r=>r.event===bus).issues[0],'3 lineup spots open')
 assert.equal(rows.filter(needsReview).length,3)
 assert.deepEqual(calendarWindow(d,rows),{first:'2027-04-02',last:'2027-05-15'})
 assert.equal(weekStart('2027-04-18'),'2027-04-12')
 assert.equal(shiftDay('2027-04-26',7),'2027-05-03')
 for(const viewer of [views.athlete,views.guardian,{...d,supervised:false}])assert.deepEqual(calendarRows(viewer,[{}],tools),[])
})

test('Bus times are shared and require fresh guardian review while preserving match commitments and lineup revision',()=>{
 const {views,d,bus,agenda}=sample()
 const old=bus.rev
 const players=bus.answers.filter(a=>a.role==='athlete')
 assert(replyToEvent(views,'guardian',bus.id,old,'Acknowledged'))
 const update=departureChange(d,bus,'14:15').change
 assert(reviseSchedule(views,update))
 assert(!reviseSchedule(views,update))
 assert.deepEqual(bus.answers.filter(a=>a.role==='athlete'),players)
 for(const view of Object.values(views)){
  const match=view.events.find(e=>e.id===bus.id)
  assert.equal(match.rev,old)
  assert.match(travelLabel(match),/2:15 PM CT/)
  assert(!match.answers.some(a=>a.role==='guardian'))
 }
 const travel=()=>agenda().find(r=>r.event===bus).travel
 assert.deepEqual(travel(),{total:8,reviewed:0})
 assert(replyToEvent(views,'guardian',bus.id,old,'Acknowledged'))
 assert.equal(travel().reviewed,1)
 assert(!replyToEvent(views,'guardian',bus.id,old,'Acknowledged'))
 assert(reviseSchedule(views,scheduleChange(d,bus,'reschedule','2027-04-22T17:30').change))
 assert.equal(bus.departure,undefined)
 assert(!reviseSchedule(views,update))
})

test('A departure must precede the match and cannot overlap another team event',()=>{
 const {d,practice,bus,views}=sample()
 for(const value of ['','24:00','16:01','16:00','11:60','9:3'])assert(departureChange(d,bus,value).error)
 assert(departureChange(views.athlete,bus,'13:45').error)
 assert(departureChange(d,practice,'13:45').error)
 assert(reviseSchedule(views,departureChange(d,bus,'14:30').change))
 assert.match(scheduleChange(d,practice,'reschedule','2027-04-20T13:01').error,/Overlaps/)
 assert(reviseSchedule(views,scheduleChange(d,practice,'reschedule','2027-04-20T13:00').change))
 assert.match(departureChange(d,bus,'14:29').error,/Overlaps/)
})

test('Conflicts distinguish travel time, live matches and courts from a private draft of the same practice',()=>{
 const {d,views,practice,bus,tools,agenda}=sample()
 assert(reviseSchedule(views,departureChange(d,bus,'14:00').change))
 const conflicts=(starts,courts=3)=>agenda([{kind:'Draft',starts,courts,minutes:60}]).find(r=>r.draft).conflicts
 assert.deepEqual(conflicts('2027-04-20T13:00'),[])
 assert.match(conflicts('2027-04-20T14:00')[0],/bus trip/)
 assert.match(conflicts('2027-04-20T16:00')[0],/Westfield/)
 assert.deepEqual(conflicts('2027-04-20T18:00'),[])
 assert.deepEqual(conflicts(practice.starts),[])
 tools.staff=()=>({open:[1,4],help:1})
 assert.match(conflicts(practice.starts)[0],/2 available/)
 assert.match(agenda().find(r=>r.event===practice).issues[0],/Cover/)
 assert(reviseSchedule(views,scheduleChange(d,bus,'weather').change))
 assert.deepEqual(conflicts('2027-04-20T16:00'),[])
})

test('Coaches can plan staff and courts beyond this week without duplicating the practice',()=>{
 const {d,views,practice}=sample()
 assert(reviseSchedule(views,scheduleChange(d,practice,'reschedule','2027-05-01T12:30').change))
 assert(!programWeek(d).includes(practice))
 assert(programPractices(d).includes(practice))
 const groups=[d.roster.slice(0,4),d.roster.slice(4)]
 assert.deepEqual(coverage(d,practice,groups,practiceProposal(d,practice,groups)).issues,[])
})
