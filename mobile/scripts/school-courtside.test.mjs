import test from 'node:test'
import assert from 'node:assert/strict'
import {resumePlan,setWeather,resumeWaiting} from './schools/match-weather.mjs'
import {courtPlan} from './schools/match-operations.mjs'
import {lineupContext,seasonStats} from './schools/season-stats.mjs'
import {buildLineup} from './schools/smart-lineup.mjs'

const line=(id,key,side=0,result='Pending')=>({key,side,result,players:[id],format:'Singles',number:1})
test('a rain break keeps scores, waits for an occupied indoor court and resumes in order',()=>{
 const state={count:6,lines:[line('a','a'),line('b','b',1),line('c','c',1),line('d','d',0,'Won')],
  games:new Map([['a',[1,1]],['b',[0]]]),locks:new Map([['a',3],['b',4],['d',5]]),spots:new Map()}
 const saved=structuredClone(state.games)
 assert.equal(resumePlan(state,'School courts',4),null)
 assert(setWeather(state))
 assert(!setWeather(state,'Unverified location',1))
 assert(!setWeather(state,'School courts',0))
 assert(state.paused)
 assert(setWeather(state,'Indoor tennis center',1))
 assert.deepEqual(state.games,saved)
 assert.equal(state.locks.get('a'),1)
 assert.equal(state.locks.get('d'),5)
 assert(state.waiting.has('b'))
 assert(!state.paused)
 const redraw=()=>{state.spots=courtPlan(state.lines,state.count,state.locks,'Singles',state.spots,state.waiting);resumeWaiting(state)}
 redraw()
 assert.equal(state.spots.get('b').wave,1)
 state.lines[0].result='Won'
 redraw()
 assert.equal(state.spots.get('b').court,1)
 assert(state.spots.get('b').active)
 assert.equal(state.waiting.size,0)
 assert.deepEqual(state.games.get('b'),[0])
 state.lines.forEach(l=>l.result='Won')
 assert(!setWeather(state))
})

const roster=['a','b','c'].map(id=>({id,display:id}))
const coach={me:{role:'coach'},supervised:true,roster,matchDay:{ladder:{positions:['a','b','c']}},
 events:[
 {starts:'2027-04-12',kind:'Practice',started:true,attendance:[{student:'a',status:'Late'},{student:'b',status:'Absent'}]},
 {starts:'2027-04-13',kind:'Dual',dual:{final:true,lines:[line('a','a',0,'Won'),line('b','b',0,'Won')]}},
 {starts:'2027-04-14',kind:'Dual',cancelled:true,dual:{final:true,lines:[line('a','a',0,'Lost')]}},
 {starts:'2027-04-18',kind:'Dual',dual:{final:true,lines:[line('a','a',0,'Lost')]}}
 ]}
const event={kind:'Dual',starts:'2027-04-15',answers:roster.map(m=>({actor:m.id,answer:'Going'}))}
const rules={singles:1,doubles:0,both:false}
test('lineup evidence respects cutoff, availability, manual picks and participation priority',()=>{
 const record=seasonStats(coach,'a',event.starts)
 assert.deepEqual(record.form,{won:1,played:1})
 assert.deepEqual(record.attendance,{present:1,total:1})
 assert.match(lineupContext(coach,event,['a'])[0].detail,/1\/1 practices/)
 assert.deepEqual(buildLineup(coach,event,[''],false,rules),['a'])
 assert.deepEqual(buildLineup(coach,event,[''],false,rules,true),['c'])
 assert.deepEqual(buildLineup(coach,event,['b'],false,rules,true),['b'])
 assert.deepEqual(buildLineup(coach,{...event,answers:event.answers.slice(0,2)},[''],false,rules,true),['a'])
})
test('evidence and player history never project another athlete or coach data to a guardian',()=>{
 const family={...coach,me:{role:'guardian'}}
 assert.deepEqual(lineupContext(family,event,['a']),[])
 assert.equal(seasonStats(family,'a'),null)
 assert.equal(seasonStats({...coach,me:{role:'athlete',id:'a'}},'b'),null)
 assert.equal(seasonStats({...coach,supervised:false},'a'),null)
})
