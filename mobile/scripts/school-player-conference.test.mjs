import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {assignCourtGoal,changeGoal,goalFor} from './schools/player-insights.mjs'
import {checkIns,checkInChanged,conferenceFor,conferenceState,conferenceQueue,conferenceSummary,updateConference} from './schools/player-conference.mjs'

function demo(season){
 const {coach,athlete,guardian}=JSON.parse(readFileSync(new URL('./schools/varsity-demo.json',import.meta.url),'utf8'))
 for(const d of [coach,athlete,guardian])d.season=season
 athlete.drills=coach.drills
 const id=athlete.me.id
 const read=()=>conferenceFor(coach,id)
 const act=(user,action,skill,date='season')=>updateConference(user,id,read(),action,skill,date)
 return {coach,athlete,guardian,id,act,read}
}
const serve='serve-target-call',returns='return-depth-lane'

test('A goal requires both roles. A change request cannot approve an old proposal',()=>{
 const {coach,athlete,id,act,read}=demo('A')
 assert.equal(act(athlete,'propose',serve),false)
 assert.equal(act(coach,'propose','made-up'),false)
 assert.ok(act(coach,'propose',serve))
 const first=read()
 assert.equal(act(coach,'agree'),false)
 assert.equal(act(coach,'assign'),false)
 assert.equal(act(athlete,'request',serve),false)
 assert.ok(act(athlete,'request',returns))
 assert.equal(act(athlete,'agree'),false)
 assert.equal(conferenceQueue(coach,coach.roster)[0].player.id,id)
 assert.ok(act(coach,'propose',returns))
 assert.equal(updateConference(athlete,id,first,'agree'),false)
 assert.ok(act(athlete,'agree'))
 assert.equal(act(coach,'withdraw'),false)
 assert.equal(act(athlete,'assign'),false)
 assert.equal(goalFor(athlete,id),undefined)
 assert.ok(act(coach,'assign'))
 assert.equal(goalFor(athlete,id).station,returns)
 assert.equal(act(coach,'assign'),false)
 assert.ok(changeGoal(athlete,id,'practice'))
 assert.equal(conferenceState(coach,id),'practiced')
 assert.ok(changeGoal(coach,id,'review'))
 assert.equal(conferenceState(athlete,id),'reviewed')
 assert.ok(changeGoal(coach,id,'remove'))
})

test('Only the current player and supervised staff can see the plan in this school season',()=>{
 const {coach,athlete,guardian,id,act,read}=demo('B')
 assert.ok(act(coach,'propose',serve))
 for(const user of [guardian,{...coach,supervised:false},{...athlete,supervised:false},
  {...athlete,school:'Another school'},{...athlete,season:'Another season'},
  {...athlete,me:{...athlete.me,id:coach.roster[0].id}}]){
  assert.equal(conferenceFor(user,id),null)
  assert.equal(act(user,'agree'),false)
 }
 assert.equal(updateConference(coach,'unlisted',null,'propose',serve,'season'),false)
 assert.equal(conferenceSummary(guardian,id,[]),null)
 assert.equal(conferenceQueue(athlete,coach.roster).length,0)
 assert.ok(act(coach,'withdraw'))
 assert.equal(read(),null)
})

test('Moved or cancelled practices block stale acceptance and allow a replacement check-in',()=>{
 const {coach,athlete,id,act,read}=demo('C')
 const [first,second]=checkIns(coach)
 assert.ok(act(coach,'propose',returns,first.id))
 for(const view of [coach,athlete])view.events.find(e=>e.id===first.id).starts='2027-04-16T09:00'
 assert.equal(conferenceState(coach,id),'reschedule')
 assert.equal(act(athlete,'agree'),false)
 assert.ok(act(coach,'propose',returns,second.id))
 assert.ok(act(athlete,'agree'))
 second.cancelled=true
 assert.ok(checkInChanged(coach,read()))
 assert.equal(act(coach,'reschedule',null,second.id),false)
 assert.equal(act(athlete,'reschedule',null,first.id),false)
 assert.ok(act(coach,'reschedule',null,first.id))
 assert.equal(read().practice,first.id)
 assert.equal(read().station,returns)
 assert.equal(conferenceState(coach,id),'agreed')
})

test('A different agreed goal never overwrites a match assignment or its pending review',()=>{
 const {coach,athlete,id,act}=demo('D')
 const match=coach.events.find(e=>e.dual&&e.started&&!e.pastDay)
 const line={...match.dual.lines[0],key:'0-0',title:'Singles 1'}
 assert.ok(assignCourtGoal(coach,match,line,id,serve,'poise'))
 const existing=goalFor(coach,id)
 assert.ok(act(coach,'propose',returns))
 assert.ok(act(athlete,'agree'))
 assert.equal(act(coach,'assign'),false)
 assert.ok(changeGoal(athlete,id,'practice'))
 assert.equal(act(coach,'assign'),false)
 assert.ok(changeGoal(coach,id,'review'))
 assert.equal(act(coach,'assign'),false)
 assert.equal(goalFor(coach,id),existing)
 assert.ok(changeGoal(coach,id,'remove',true))
})

test('Summary includes only that player’s evidence and makes no claims for an unrated player',()=>{
 const {coach,id}=demo('E')
 const summary=conferenceSummary(coach,id,[[{player:coach.roster[0],cue:'Another player',station:serve,rating:2}]])
 assert.match(summary.strength,/Building consistency → Match ready/)
 assert.match(summary.focus,/wide serve/)
 assert.doesNotMatch(JSON.stringify(summary),/Another player/)
 const unscored=conferenceSummary(coach,'jv7',[])
 assert.ok(!unscored.strength&&!unscored.focus&&!unscored.suggested)
})
