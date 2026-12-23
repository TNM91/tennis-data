import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {coverage,developmentRows,practiceProposal,programWeek} from './schools/program-coverage.mjs'
import {changeGoal} from './schools/player-insights.mjs'

function sample(){
 const {coach:d,guardian,athlete}=JSON.parse(readFileSync(new URL('./schools/varsity-demo.json',import.meta.url),'utf8'))
 const groups=[d.roster.slice(),Array.from({length:16},(_,i)=>({id:'jv'+i,display:'JV '+i})),[]]
 const e=programWeek(d)[1]
 return {d,guardian,athlete,groups,e,plan:practiceProposal(d,e,groups)}
}

test('Practice coverage and program insights are limited to supervised coaches',()=>{
 const {d,guardian,athlete,groups,e,plan}=sample()
 assert.deepEqual(programWeek(d).map(r=>r.title),['Serve + first ball','Doubles movement'])
 for(const user of [guardian,athlete,{...d,supervised:false}]){
  assert.deepEqual(programWeek(user),[])
  assert.equal(practiceProposal(user,e,groups),null)
  assert.equal(coverage(user,e,groups,plan),null)
  assert.deepEqual(developmentRows(user,groups,()=>assert.fail()),[])
 }
})

test('A court belongs to one squad only. Closures preserve actual court numbers and flag extra players',()=>{
 const {d,groups,e,plan}=sample()
 for(let bits=0;bits<64;bits++){
  plan.closed=[1,2,3,4,5,6].filter(n=>bits&(1<<(n-1)))
  const {issues,sides}=coverage(d,e,groups,plan)
  const available=[1,2,3,4,5,6].filter(n=>!plan.closed.includes(n))
  assert.deepEqual(sides.flatMap(s=>s.courts),available)
  assert.equal(issues.length,available.length<2?1:0)
  if(!issues.length)assert(sides.every(s=>s.courts.length>0))
 }
 plan.closed=[4]
 const {sides}=coverage(d,e,groups,plan)
 assert.deepEqual(sides.map(s=>s.courts),[[1,2],[3,5,6]])
 assert.equal(sides[1].waiting,4)
 plan.split=1
 assert.deepEqual(coverage(d,e,groups,plan).sides[1].courts,[2,3,5,6])
})

test('Reject duplicate or unknown staff and overlapping events, allow adjacent sessions',()=>{
 const {d,groups,e,plan}=sample()
 const errors=()=>coverage(d,e,groups,plan).issues.join(' ')
 plan.staff[1]=plan.staff[0]
 assert.match(errors(),/different coach/)
 plan.staff[1]='other'
 assert.match(errors(),/Choose a coach for JV/)
 plan.staff[1]=d.coaches[1].id
 d.events.push({...e,id:'other',starts:'2027-04-17T11:29'})
 assert.match(errors(),/Overlaps/)
 d.events.at(-1).starts='2027-04-17T11:30'
 assert.equal(errors(),'')
})

test('Recheck court coverage after an RSVP, a move or a venue change without mutating the roster',()=>{
 const {d,groups,e,plan}=sample()
 plan.closed=[2]
 const player=groups[0][0]
 e.answers.push({actor:player.id,role:'athlete',answer:'Unavailable'})
 assert.equal(coverage(d,e,groups,plan),null)
 const updated=practiceProposal(d,e,groups,plan)
 assert.deepEqual(updated.closed,[2])
 assert.equal(coverage(d,e,groups,updated).sides[0].players.length,7)
 assert.equal(d.roster.length,8)
 groups[2].push(groups[1].pop())
 assert.equal(coverage(d,e,groups,updated),null)
 e.rev++
 e.venue='Indoor tennis center'
 const indoor=practiceProposal(d,e,groups,updated)
 assert.deepEqual(indoor.closed,[])
 assert.deepEqual(coverage(d,e,groups,indoor).courts,[1,2,3])
 e.cancelled=true
 assert.equal(coverage(d,e,groups,indoor),null)
})

test('Development follows current squads, keeps unrated players separate and puts practiced goals first',()=>{
 const {d,athlete,groups}=sample()
 const rows=()=>developmentRows(d,groups,()=>[])
 assert.equal(rows().filter(r=>r.rated).length,8)
 assert.equal(rows().filter(r=>r.improved).length,3)
 const id=athlete.me.id
 const index=groups[0].findIndex(p=>p.id===id)
 groups[1].push(...groups[0].splice(index,1))
 assert(changeGoal(d,id,'serve-target-call'))
 assert(changeGoal(athlete,id,'practice'))
 assert.equal(rows()[0].player.id,id)
 assert.equal(rows()[0].side,1)
 assert.equal(rows()[0].needs,true)
 assert(changeGoal(d,id,'review'))
 assert.equal(rows().find(r=>r.player.id===id).review,false)
})
