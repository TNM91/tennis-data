import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {seasonView,syncFinal} from './schools/match-season.mjs'
import {changeGoal} from './schools/player-insights.mjs'
import {confirmTryout} from './schools/season-center.mjs'
import {playerTimeline} from './schools/player-timeline.mjs'

const demo=()=>JSON.parse(readFileSync(new URL('./schools/varsity-demo.json',import.meta.url),'utf8'))
const rows=(groups,kind)=>groups.flatMap(g=>g.rows.filter(r=>r.kind===kind))

test('Only the supervised coach sees practice attendance and tryout decisions',()=>{
 const {coach,athlete,guardian}=demo()
 const id=athlete.me.id
 const staff=playerTimeline(coach,id)
 assert.equal(rows(staff,'Attendance').length,6)
 assert.equal(rows(staff,'Matches').length,2)
 assert.deepEqual(playerTimeline(guardian,id),[])
 assert.deepEqual(playerTimeline({...coach,supervised:false},id),[])
 assert.deepEqual(playerTimeline(athlete,coach.roster[0].id),[])
 const squads=[[],[{id:'jv4'}],[]]
 const trial=()=>rows(playerTimeline(coach,'jv4',{squads}),'Tryouts')[0]
 assert.equal(trial().status,'To review')
 confirmTryout('jv4',1)
 assert.equal(trial().status,'Confirmed')
 squads[0].push(squads[1].pop())
 assert.equal(trial().status,'Recheck')
 const own=playerTimeline({...athlete,events:coach.events,me:{...athlete.me,id:'jv4'}},'jv4',{squads})
 assert.deepEqual(rows(own,'Tryouts'),[])
 assert.deepEqual(rows(playerTimeline({...athlete,events:coach.events},id),'Attendance'),[])
})

test('Only final results appear and corrections replace old scores',()=>{
 const {coach,athlete}=demo()
 const id=athlete.me.id,event=coach.events.find(e=>e.dual&&!e.dual.final)
 const lines=structuredClone(event.dual.lines)
 const results=()=>rows(playerTimeline(seasonView(athlete),id),'Matches')
 assert.equal(results().length,2)
 try{
  lines[2].result='Won'
  lines[0].games='6–0 6–1'
  syncFinal(event,0,lines)
  assert.equal(results().length,3)
  assert.equal(results()[0].detail,'Singles 1 · 6–0 6–1')
  lines[0].result='Lost'
  lines[0].games='2–6 5–7'
  syncFinal(event,0,lines)
  assert.equal(results().length,3)
  assert.equal(results()[0].status,'Lost')
  assert.equal(results()[0].detail,'Singles 1 · 2–6 5–7')
  lines[2].result='Pending'
  syncFinal(event,0,lines)
  assert.equal(results().length,2)
 }finally{syncFinal(event,0,[])}
})

test('Session evidence stays with its player and coach goal updates without invented dates',()=>{
 const {coach,athlete}=demo()
 const id=athlete.me.id
 const note={station:'return-depth-lane',player:{id},hits:7,rating:1,cue:'Find the baseline'}
 const sessions=[[{...note,hits:4}],[note,{...note,player:coach.roster[0],cue:'Another player'}]]
 const awards=[{honor:'On target',practice:2},{honor:'Other medal',student:coach.roster[0].id}]
 const read=()=>playerTimeline(athlete,id,{sessions,awards})
 assert.equal(read()[0].label,'Practice 2')
 assert.match(read()[0].rows[0].context,/7\/10/)
 assert.deepEqual(rows(read(),'Awards').map(a=>a.title),['On target'])
 assert.doesNotMatch(JSON.stringify(read()),/Another player/)
 assert.ok(changeGoal(coach,id,note.station))
 assert.equal(read()[0].label,'Current goal')
 assert.ok(changeGoal(athlete,id,'practice'))
 assert.equal(read()[0].rows[0].status,'Practiced')
 assert.ok(changeGoal(coach,id,'review'))
 assert.equal(read()[0].rows[0].status,'Reviewed')
 assert.ok(changeGoal(coach,id,'remove'))
 assert.equal(rows(read(),'Goals').length,0)
})

test('Records use Central dates, cancelled practices are excluded and empty players have no events',()=>{
 const {coach,athlete}=demo()
 const id=athlete.me.id
 coach.records=[{student:id,kind:'Feedback',body:'High finish',at:Date.parse('2027-04-16T02:00Z')}]
 const practice=coach.events.find(e=>e.attendance.length)
 practice.cancelled=true
 const log=playerTimeline(coach,id)
 assert.equal(log[0].label,'Apr 15, 2027')
 assert.equal(rows(log,'Attendance').length,5)
 assert.deepEqual(playerTimeline(coach,'jv7'),[])
})
