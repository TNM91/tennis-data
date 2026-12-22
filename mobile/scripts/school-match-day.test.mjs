import test from 'node:test'
import assert from 'node:assert/strict'
import {courtPlan,canReopen,playingTime,replacements} from './schools/match-operations.mjs'
import {scheduleChange,reviseSchedule} from './schools/schedule-change.mjs'

const line=(key,players,side=0,result='Pending')=>({key,players,side,format:players.length===2?'Doubles':'Singles',result,number:Number(key.slice(-1))})
const nine=[...'abcdef'].map((p,i)=>line('s'+(i+1),[p])).concat(['ab','cd','ef'].map((pair,i)=>line('d'+(i+1),[...pair])))
const groups=[['a','b','c','d','e','f','g'],['j','k'],['r']].map(list=>list.map(id=>({id,display:id})))

test('six courts, nine lines and shared players across singles and doubles',()=>{
 const plan=courtPlan(nine,6,new Map())
 assert.equal(plan.size,9)
 assert.deepEqual(plan.get('d1').after,[1,2])
 const next=courtPlan(nine.slice(1),6,new Map(),'Singles',plan)
 assert.equal(next.get('d1').wave,1)
 assert.deepEqual(next.get('d1').after,[2])
 const advance=courtPlan(nine.slice(2),6,new Map(),'Singles',next)
 assert.equal(advance.get('d1').wave,0)
 assert.equal(advance.get('s3').court,3)
 assert.equal(courtPlan(nine,6,new Map(),'Doubles').get('d3').wave,0)
})

test('both squads share the pool and a playing court stays put on priority and capacity changes',()=>{
 const all=nine.concat([line('j1',['j'],1),line('j2',['k'],1)])
 for(const count of [1,2,3,5,6,8,12]){
  const locks=new Map([['j1',count]])
  const plan=courtPlan(all,count,locks,'Doubles')
  assert.equal(plan.get('j1').court,count)
  const booked=new Set()
  for(const l of all){
   const {court,wave}=plan.get(l.key)
   assert(court>0&&court<=count)
   for(const id of ['court'+court,...l.players]){
    assert(!booked.has(wave+id))
    booked.add(wave+id)
   }
  }
 }
 const one=courtPlan(all,1,new Map())
 assert.deepEqual(one.get('j1').after,[])
})

test('undo never displaces an active player or reopens a court that is in use',()=>{
 const before={...nine[0],result:'Won'}
 const locks=new Map([['s1',2],['j1',2],['d1',1]])
 assert(canReopen(before,[before],locks,2))
 assert(!canReopen(before,[before],locks,1))
 assert(!canReopen(before,[before,nine[6]],locks,2))
 assert(!canReopen(before,[before,line('j1',['j'],1)],locks,2))
})

test('playing time keeps prior squad results and counts scheduled lines separately',()=>{
 const rows=playingTime(groups,[line('d1',['a','b'],1,'Won'),line('s1',['a'],0,'Lost')],[line('s2',['b']),line('j2',['j'],1,'Lost')])
 const a=rows.find(p=>p.id==='a')
 assert.deepEqual([a.played,a.varsity,a.jv,a.singles,a.doubles],[2,1,1,1,1])
 assert.equal(rows.find(p=>p.id==='b').scheduled,1)
 assert.equal(rows.length,10)
 assert.equal(rows[0].played,0)
})

test('substitute a player across both formats, only on unstarted lines, respecting other squads, scratches and finals',()=>{
 const options={lines:[nine[0],nine[6],line('s4',['d'],0,'Won'),line('j1',['j'],1)],out:'a',side:0,
  locks:new Map(),rows:playingTime(groups,[]),going:new Set('abcdefghjr'),arrived:new Set(['c']),scratched:new Set(['e']),
  pairs:[{ids:['f','b'],Won:2}]}
 const {affected,choices}=replacements(options)
 assert.deepEqual(affected.map(l=>l.key),['s1','d1'])
 assert.deepEqual(choices.map(p=>p.id),['c','f','g','r'])
 options.locks.set('s1',1)
 assert.deepEqual(replacements(options).affected.map(l=>l.key),['d1'])
 options.locks.set('d1',2)
 assert.equal(replacements(options).choices.length,0)
 assert.equal(replacements({...options,locks:new Map(),going:new Set()}).choices.length,0)
})

test('schedule changes reject overlaps, stale revisions, invalid times and unauthorised roles',()=>{
 const e={id:'p',rev:1,starts:'2027-04-15T12:00',venue:'School courts',minutes:90,answers:[{answer:'Going'}],travelReplies:[{confirmed:1,total:1}]}
 const d={me:{role:'coach'},supervised:true,events:[e,{...e,id:'q',starts:'2027-04-15T16:00'}],schoolDay:'2027-04-15',expires:Date.parse('2027-05-31T00:00Z'),notices:[{event:'p',revision:1}]}
 for(const time of ['','2027-04-14T16:00','2027-04-15T15:30','2027-04-15T12:00','2027-06-01T10:00'])assert(scheduleChange(d,e,'reschedule',time).error)
 assert(scheduleChange({...d,me:{role:'athlete'}},e,'weather').error)
 assert(scheduleChange(d,{...e,started:true},'weather').error)
 assert(scheduleChange(d,e,'move',null,'Unknown venue').error)
 const {change}=scheduleChange(d,e,'reschedule','2027-04-15T17:30')
 const views={coach:d,athlete:structuredClone(d),guardian:structuredClone(d)}
 assert(reviseSchedule(views,change))
 assert(!reviseSchedule(views,change))
 for(const role of Object.values(views)){
  assert.equal(role.events[1].rev,2)
  assert.equal(role.events[1].answers.length,0)
  assert.equal(role.events[1].travelReplies[0].confirmed,0)
  assert.equal(role.notices.length,0)
 }
 assert(reviseSchedule(views,scheduleChange(d,e,'weather').change))
 assert(views.athlete.events[1].cancelled)
})
