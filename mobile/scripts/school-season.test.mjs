import test from 'node:test'
import assert from 'node:assert/strict'
import {allocateSquads,seasonDates,seasonLineup,practiceDrafts} from './schools/season-plans.mjs'
import {standard} from './schools/smart-lineup.mjs'
import {changeGoal,goalFor,playerInsights} from './schools/player-insights.mjs'

const groups=[['a','b','c'],['d','e'],['f']].map(ids=>ids.map(id=>({id})))
const drills=[{id:'return-depth-lane',title:'Return Depth Lane'},{id:'serve-target-call',title:'Serve Target Call'}]
const coach={me:{role:'coach'},supervised:true,drills,development:{levels:['Starting','Building','Ready']},records:[]}

test('season preview keeps existing squads first and only reopens ineligible or removed lines',()=>{
 const next=allocateSquads(groups,5,2)
 assert.deepEqual(next.map(g=>g.map(p=>p.id)),[['a','b'],['d','e','c'],['f']])
 assert.throws(()=>allocateSquads(groups,7,3))
 const saved={plans:[['a','c','','b','',''],['d','e','','','','']],rules:[standard,standard],available:new Set(['a'])}
 const {draft,changes}=seasonLineup(saved,next,[{...standard,singles:1,doubles:1},standard])
 assert.equal(changes,1)
 assert.deepEqual(draft.plans,[['a','','b'],saved.plans[1]])
 assert.equal(saved.plans[0][1],'c')
 assert.equal(groups[0].length,3)
})

test('repeated private plans respect attendance, calendar conflicts and manual edits',()=>{
 const dates=seasonDates('2027-04-15',4)
 assert.equal(dates.at(-1),'2027-05-12')
 const d={schoolDay:dates[0],drills,events:[
  {kind:'Practice',starts:dates[0],answers:[{actor:'a',answer:'Unavailable'}]},
  {kind:'Dual',starts:dates[7]},
  {kind:'Practice',starts:dates[14],answers:'abcd'.split('').map(actor=>({actor,answer:'Unavailable'}))}
 ]}
 const manual={time:'12:00'}
 const existing=new Map([[dates[21],manual],[dates[1],{fromSetup:true}]])
 const result=practiceDrafts(d,groups,{days:[dates[0]],weeks:4,time:'15:30',minutes:75,courts:2},existing)
 assert.deepEqual(result.drafts.get(dates[0]).ids,['b','c','d','e'])
 assert.equal(result.drafts.get(dates[7]).time,'15:30')
 assert.deepEqual(result.conflicts.map(c=>c.date),[dates[7],dates[14]])
 assert.equal(result.drafts.has(dates[14]),false)
 assert.equal(result.drafts.get(dates[21]),manual)
 assert.equal(result.drafts.has(dates[1]),false)
 assert.equal(existing.size,2)
})

test('only supervised coaches can set and review a goal, only the assigned athlete can mark it practiced',()=>{
 const player={...coach,me:{role:'athlete',id:'a'},supervised:false}
 const other={...player,me:{role:'athlete',id:'b'}}
 const family={...player,me:{role:'guardian',id:'a'}}
 assert.equal(changeGoal({...coach,supervised:false},'a',drills[0].id),false)
 assert.equal(changeGoal(coach,'a',drills[0].id),true)
 assert.equal(changeGoal(coach,'a','review'),false)
 assert.equal(changeGoal(other,'a','practice'),false)
 assert.equal(goalFor(family,'a'),undefined)
 assert.equal(playerInsights(other,'a',[]),null)
 assert.equal(changeGoal(player,'a','practice'),true)
 assert.equal(changeGoal(player,'a','review'),false)
 assert.equal(changeGoal(coach,'a','review'),true)
 assert.equal(goalFor(player,'a').stage,'reviewed')
 assert.equal(changeGoal(coach,'a','remove'),true)
})

test('player insights compare like skills and drills and prioritize an outstanding follow-up',()=>{
 const d={...coach,records:['Ready','Starting'].map(level=>({student:'a',kind:'Assessment',skill:'Return',level}))}
 const rep=(station,rating,id='a')=>({player:{id},station:drills[station].id,rating})
 const insight=playerInsights(d,'a',[[rep(0,0),rep(1,2)],[{...rep(0,1),follow:drills[1].id,cue:'Toss ahead'},rep(0,0,'b')]])
 assert.deepEqual(Object.fromEntries(insight.trends.map(t=>[t.title,t.direction])),{Return:'Improved','Return Depth Lane':'Improved','Serve Target Call':'First rating'})
 assert.equal(insight.drill.id,drills[1].id)
 assert.equal(insight.feedback,'Toss ahead')
})
