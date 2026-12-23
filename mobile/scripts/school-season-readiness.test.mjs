import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {nextDual,seasonReadiness,squadCheck} from './schools/season-readiness.mjs'
import {combinedRoster} from './schools/school-roster.mjs'
import {standard} from './schools/smart-lineup.mjs'
import {createPrepBook,packingList} from './schools/match-prep.mjs'
import {departureChange,reviseSchedule,scheduleChange} from './schools/schedule-change.mjs'

function demo(){
 const views=JSON.parse(readFileSync(new URL('./schools/varsity-demo.json',import.meta.url),'utf8'))
 const d=views.coach,event=nextDual(d)
 const groups=[d.roster,combinedRoster(d).slice(d.roster.length),[]]
 const decisions=new Map()
 const book=createPrepBook()
 const tools={rules:()=>[standard,standard],openLines:()=>[0,0]}
 const prep=()=>book.read(d,event,tools)
 const revision=event.rev
 const lineup=groups.slice(0,2).map(g=>g.filter(p=>!prep().pending.includes(p)&&!prep().out.includes(p)).slice(0,6).map(p=>p.id))
 const sides=()=>groups.slice(0,2).map((g,i)=>{
  const saved=event.rev===revision?lineup[i]:[]
  return squadCheck(g,g.filter(p=>saved.includes(p.id)),standard,saved)
 })
 const read=()=>seasonReadiness(d,groups,event,prep(),sides(),decisions)
 const confirm=()=>{for(const row of read().reviews)decisions.set(row.player.id,row.side)}
 return {d,views,event,groups,book,read,prep,confirm}
}

test('The coach sees the earliest upcoming dual, even if a later match is listed first',()=>{
 const {d,event,views,groups}=demo()
 const other={...event,id:'other',starts:'2027-04-18T09:00'}
 d.events.push(other)
 assert.equal(nextDual(d),other)
 assert.equal(d.events.at(-1),other)
 for(const flag of ['cancelled','closed','started','pastDay']){
  other[flag]=true
  assert.equal(nextDual(d),event)
  other[flag]=false
 }
 other.dual={final:true}
 assert.equal(nextDual(d),event)
 other.dual=null
 other.starts='2027-04-01T10:00'
 assert.equal(nextDual(d),event)
 for(const user of [views.athlete,views.guardian,{...d,supervised:false}]){
  assert.equal(nextDual(user),undefined)
  assert.equal(seasonReadiness(user,groups),null)
 }
 assert.equal(seasonReadiness(d,groups,{...event}),null)
})

test('Without a scheduled dual, show placements and team updates without false match readiness',()=>{
 const {d,groups,event}=demo()
 event.cancelled=true
 assert.equal(nextDual(d),undefined)
 const report=seasonReadiness(d,groups)
 assert.deepEqual(report.checks,[{key:'roster',ready:false}])
 assert.equal(report.reviews.length,3)
 assert.equal(report.guardians.team[0].waiting.length,8)
 assert.equal(report.guardians.match.length,0)
})

test('Moving a reviewed player reopens their placement and leaves the old court vacant',()=>{
 const {read,confirm,groups}=demo()
 assert.equal(read().next,'roster')
 confirm()
 assert.equal(read().next,'players')
 const [ana]=groups[1].splice(4,1)
 groups[2].push(ana)
 assert.equal(read().next,'roster')
 assert.equal(read().reviews[0].player.id,ana.id)
 assert.equal(read().sides[1].open,1)
 assert.equal(read().checks.find(c=>c.key==='lineup').ready,false)
})

test('Both formats enforce roster membership, line limits and distinct confirmed players',()=>{
 const roster=['a','b','c','d','e','f'].map(id=>({id}))
 const available=roster.slice(0,4).concat({id:'a'},{id:'unknown'})
 const plan=['a','b','a','b','c','d']
 assert.deepEqual(squadCheck(roster,available,standard,plan),{size:6,minimum:6,available:4,short:2,open:2,slots:6})
 const both={...standard,both:true}
 assert.equal(squadCheck(roster,available,both,plan).open,0)
 assert.equal(squadCheck(roster,available,both,['a','b','a','a','c','unknown']).open,2)
})

test('A follow-up advances the coach action without treating silence as an RSVP',()=>{
 const {d,event,read,confirm,book,prep}=demo()
 confirm()
 const left=read().left
 assert.equal(read().next,'players')
 assert.ok(book.change(d,event,'followed',prep().pending[0].id,true))
 assert.equal(read().left,left)
 assert.equal(read().next,'family')
 assert.equal(read().busTimes,true)
 assert.equal(read().prep.pending.length,1)
})

test('Only guardian replies to the current match revision affect this dual',()=>{
 const {d,event,read}=demo()
 event.travel='No group travel'
 const make=(revision,role='guardian')=>({event:event.id,revision,kind:'announce',body:'Change',
  tracking:[{role,total:1,waiting:['Avery Fox']}]})
 d.notices.unshift(make(event.rev-1),make(event.rev,'athlete'),{...make(event.rev),event:'other'})
 const ready=()=>read().checks.find(c=>c.key==='family').ready
 assert.ok(ready())
 const latest=make(event.rev)
 d.notices.unshift(latest)
 assert.equal(ready(),false)
 assert.equal(read().guardians.match.length,1)
 latest.tracking[0].waiting=[]
 assert.ok(ready())
 assert.equal(read().guardians.team[0].waiting.length,8)
})

test('Travel, supplies and confirmations can complete the checklist, then reopen on reschedule',()=>{
 const {d,event,read,confirm,book,views,prep}=demo()
 confirm()
 assert.ok(reviseSchedule(views,departureChange(d,event,'14:00','19:15').change))
 for(const row of event.travelReplies)row.confirmed=row.total
 event.answers.push({role:'athlete',actor:prep().pending[0].id,answer:'Going'})
 assert.equal(read().next,'kit')
 assert.ok(book.change(d,event,'courts',3))
 for(const item of packingList)assert.ok(book.change(d,event,'gear',item,true))
 assert.equal(read().left,0)
 assert.equal(read().next,undefined)
 assert.ok(reviseSchedule(views,scheduleChange(d,event,'reschedule','2027-04-21T16:30').change))
 assert.equal(read().left,4)
 assert.deepEqual(read().sides.map(s=>s.open),[6,6])
 assert.equal(read().prep.courts,0)
 assert.equal(read().prep.pending.length,8)
})
