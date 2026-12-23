import test from 'node:test'
import assert from 'node:assert/strict'
import {resumePlan,setWeather,resumeWaiting} from './schools/match-weather.mjs'
import {courtPlan,matchShortcut} from './schools/match-operations.mjs'
import {dualTotal,reportedScore,setWinner,courtScore} from './schools/dual-score.mjs'
import {syncFinal,seasonView} from './schools/match-season.mjs'
import {lineupContext,seasonStats} from './schools/season-stats.mjs'
import {buildLineup} from './schools/smart-lineup.mjs'
import {assignCourtGoal,changeGoal,fromCourt,goalFor,matchCheck,matchPracticeGroups,matchProgress,targets} from './schools/player-insights.mjs'

const line=(id,key,side=0,result='Pending')=>({key,side,result,players:[id],format:'Singles',number:1})
const started={kind:'Dual',id:'live',rev:3,started:true,starts:'2026-04-02T17:30:00Z',title:'Home vs Lakewood'}
const courtCoach={me:{role:'coach'},supervised:true,events:[started],drills:[{id:'return-depth-lane'},{id:'switch-call-drill'}]}
const pair={players:['lead','partner'],title:'Doubles 1',key:'1-2',result:'Lost',games:'4–6 3–6'}
const athlete={me:{role:'athlete',id:'lead'}}
const assign=(d=courtCoach,event=started,court=pair,id='lead',station='return-depth-lane',strength='net',replace=false)=>
 assignCourtGoal(d,event,court,id,station,strength,replace)
test('follow-ups require a supervised coach and an actual completed court with a valid player and drill',()=>{
 for(const d of [athlete,{...courtCoach,supervised:false},{...courtCoach,me:{role:'guardian'}},{...courtCoach,events:[]},{...courtCoach,drills:[]}])assert.equal(assign(d),false)
 for(const options of [{started:false},{cancelled:true},{kind:'Practice'}]){
  const event={...started,...options}
  assert.equal(assign({...courtCoach,events:[event]},event),false)
 }
 assert.equal(assign(courtCoach,started,{...pair,result:'Pending'}),false)
 assert.equal(assign(courtCoach,started,pair,'other'),false)
 for(const command of ['remove','review','unknown'])assert.equal(assign(courtCoach,started,pair,'lead',command),false)
 for(const feedback of ['','other','constructor'])assert.equal(assign(courtCoach,started,pair,'lead','return-depth-lane',feedback),false)
 assert.equal(goalFor(courtCoach,'lead'),undefined)
})
test('independent partner goals share no partner or result details and wait for review before replacement',()=>{
 assert.ok(assign())
 const goal=goalFor(athlete,'lead')
 assert.equal(goal.match.strength,'Decisive volleys')
 assert.ok(fromCourt(goal,started,pair))
 assert.ok(!fromCourt(goal,{...started,rev:4},pair))
 assert.ok(!fromCourt(goal,started,{...pair,key:'0-1'}))
 assert.doesNotMatch(JSON.stringify(goal),/partner|4–6|Lost/)
 assert.equal(goalFor(courtCoach,'partner'),undefined)
 assert.ok(assign(courtCoach,started,pair,'partner','switch-call-drill','teamwork'))
 assert.equal(goalFor(athlete,'partner'),undefined)
 assert.equal(goalFor({me:{role:'guardian'}},'lead'),undefined)
 const replace=confirm=>assign(courtCoach,started,pair,'lead','switch-call-drill','depth',confirm)
 assert.equal(replace(false),false)
 assert.ok(changeGoal(athlete,'lead','practice'))
 assert.equal(changeGoal(courtCoach,'lead','remove',true),false)
 assert.equal(changeGoal(courtCoach,'lead','switch-call-drill',true),false)
 assert.equal(replace(true),false)
 assert.ok(changeGoal(courtCoach,'lead','review'))
 assert.equal(changeGoal(courtCoach,'lead','remove'),false)
 assert.equal(assign(courtCoach,started,pair,'lead','return-depth-lane','net',true),false)
 assert.equal(replace(false),false)
 assert.ok(replace(true))
 assert.equal(goalFor(athlete,'lead').match.strength,'Deep returns')
 assert.equal(goalFor(courtCoach,'partner').match.strength,'Clear partner calls')
 for(const id of pair.players)assert.ok(changeGoal(courtCoach,id,'remove',true))
})
test('counts use each match drill’s actual target, accept zero and ignore incomplete or invalid observations',()=>{
 const d={...courtCoach,drills:targets.map(([,id])=>({id}))}
 const expected=[[6,10],[6,10],[2,2],[8,10],[8,10],[5,5],[6,6]]
 for(const [i,[,station]] of targets.entries()){
  assert.ok(assign(d,started,pair,'lead',station,'movement',true))
  const {assignment,needed,total}=matchCheck(d,'lead',station).match
  assert.deepEqual([needed,total],expected[i])
  const note=hits=>({player:{id:'lead'},goalId:assignment,station,hits})
  const read=hits=>matchProgress(d,'lead',[[note(hits)]])
  for(const count of [undefined,null,-1,0.5,'1',total+1,NaN])assert.equal(read(count),null)
  assert.equal(read(0).latest,0)
  assert.equal(read(needed-1).met,false)
  assert.equal(read(needed).met,true)
  assert.equal(read(total).met,true)
  const corrected=matchProgress(d,'lead',[[note(0),note(1)],[note(null)],[note(total)]])
  assert.equal(corrected.prior,1)
  assert.equal(corrected.latest,total)
  assert.equal(corrected.count,2)
 }
 assert.ok(changeGoal(d,'lead','remove',true))
})
test('a match observation stays with its player, drill and assignment, including after reassignment',()=>{
 assert.ok(assign())
 const station='return-depth-lane'
 const goal=matchCheck(courtCoach,'lead',station)
 const note={player:{id:'lead'},station,hits:7,goalId:goal.match.assignment}
 for(const view of [athlete,{...courtCoach,supervised:false},{me:{role:'guardian'}}])
  assert.equal(matchCheck(view,'lead',station),null)
 assert.equal(matchCheck(courtCoach,'partner',station),null)
 assert.equal(matchCheck(courtCoach,'lead','switch-call-drill'),null)
 assert.equal(matchCheck(courtCoach,'lead',station,{...note,goalId:undefined}),null)
 for(const view of [{me:{role:'athlete',id:'partner'}},{me:{role:'guardian'}},{...courtCoach,supervised:false}])
  assert.equal(matchProgress(view,'lead',[[note]]),null)
 assert.equal(matchProgress(athlete,'lead',[[note]]).latest,7)
 assert.equal(matchProgress(courtCoach,'lead',[[{...note,player:{id:'partner'}},{...note,station:'switch-call-drill'}]]),null)
 assert.ok(assign(courtCoach,started,pair,'lead',station,'poise',true))
 assert.equal(matchProgress(athlete,'lead',[[note]]),null)
 assert.equal(matchCheck(courtCoach,'lead',station,note),null)
 assert.ok(changeGoal(courtCoach,'lead','remove',true))
})
test('practice suggestions use only current match goals and confirmed teammates in the same active squad',()=>{
 const names=ids=>ids.map(id=>({id,display:id}))
 const squads=[names(['a','b','c','e','f']),names(['j','k']),names(['alternate'])]
 const answers=['a','b','c','f','alternate'].map(actor=>({actor,role:'athlete',answer:actor==='b'?'Unavailable':'Going'}))
 answers.push({actor:'e',role:'guardian',answer:'Going'})
 const practice={kind:'Practice',starts:'2026-04-04T12:00',answers}
 const d={...courtCoach,drills:[{id:'switch-call-drill',players:3}],events:[
  started,{...practice,starts:'2026-04-05',answers:[]},{...practice,starts:'2026-04-03',cancelled:true,answers:[]},practice]}
 const ids=['a','b','c','j','alternate']
 for(const id of ids)assert.ok(assign(d,started,{...pair,players:[id]},id,'switch-call-drill'))
 const groups=(view=d,start='2026-04-01')=>matchPracticeGroups(view,squads,start,'2026-04-03')
 const [varsity,jv]=groups()
 assert.equal(groups().length,2)
 assert.deepEqual(varsity.focus,names(['a','c']))
 assert.deepEqual(varsity.players,names(['a','c','f']))
 assert.equal(varsity.missing,0)
 assert.equal(varsity.practice,practice.starts)
 assert.deepEqual(jv.players,names(['j']))
 assert.deepEqual(jv.unconfirmed,names(['j']))
 assert.equal(jv.missing,2)
 assert.deepEqual(groups(athlete),[])
 assert.deepEqual(groups({...d,supervised:false}),[])
 assert.deepEqual(groups(d,'2026-04-03'),[])
 assert.ok(changeGoal({me:{id:'a',role:'athlete'}},'a','practice'))
 assert.deepEqual(groups()[0].focus,names(['c']))
 assert.ok(changeGoal(d,'a','review'))
 assert.deepEqual(groups()[0].focus,names(['c']))
 for(const id of ids)assert.ok(changeGoal(d,id,'remove',true))
})
test('five doubles players need a sixth player for two three-person stations',()=>{
 const people=Array.from({length:6},(_,i)=>({id:'dbl'+i,display:'P'+i}))
 const d={...courtCoach,drills:[{id:'switch-call-drill',players:3}],events:[started,{kind:'Practice',starts:'2026-04-03',
  answers:[{actor:'dbl5',role:'athlete',answer:'Going'}]}]}
 for(const {id} of people.slice(0,5))assert.ok(assign(d,started,{...pair,players:[id]},id,'switch-call-drill'))
 const [group]=matchPracticeGroups(d,[people],'2026-04-01','2026-04-02')
 assert.equal(group.courts,2)
 assert.deepEqual(group.players,people)
 assert.equal(group.missing,0)
 assert.equal(goalFor(d,'dbl5'),undefined)
 for(const {id} of people.slice(0,5))assert.ok(changeGoal(d,id,'remove',true))
})
test('reported scores require complete sets and exactly one match winner',()=>{
 const split=[[6,4],[5,7],[7,6]]
 assert.equal(reportedScore(split).result,'Won')
 assert.equal(reportedScore([[4,6],[6,7]]).result,'Lost')
 assert.equal(reportedScore([[8,6]],'pro').result,'Won')
 assert.equal(reportedScore([[8,9]],'pro').result,'Lost')
 for(const sets of [[],[[6,0]],split.slice(0,2),[[6,2],[7,5],[6,4]],[[6,0],[5,5]],[[6,1],['6',2]]])assert.equal(reportedScore(sets),null)
 for(const score of [[9,6],[8,7],[7,5],[8,8]])assert.equal(reportedScore([score],'pro'),null)
 for(const score of [[6,5],[6,6],[7,4],[7,7],[-1,6],[6,null],[6,2.5]])assert.equal(reportedScore([score],'one'),null)
 assert.equal(reportedScore([[6,0],[6,0]],'one'),null)
 assert.equal(reportedScore([[6,0]],'other'),null)
})
test('all final set scores agree with legal live game sequences',()=>{
 for(const [mode,n] of [['one',6],['pro',8]]){
  for(let a=0;a<=n+1;a++)for(let b=0;b<=n+1;b++){
   const games=[],side=a>b?0:1
   const low=Math.min(a,b),high=Math.max(a,b)
   for(let i=0;i<low;i++)games.push(side,1-side)
   while(games.length<a+b)games.push(side)
   const end=high===n&&low<=n-2||high===n+1&&[n-1,n].includes(low)
   if(!end)assert.equal(setWinner([a,b],n),null)
   else assert.deepEqual(reportedScore([[a,b]],mode),courtScore(games,mode))
  }
 }
})
test('a set correction replaces one final and only projects the linked athlete’s score',()=>{
 const event={id:'quick',kind:'Dual',rev:1},rows=[{...line('a','0',0,'Won'),games:'6–3  6–2'},{...line('b','1',0,'Lost'),games:'0–6  4–6'}]
 const view=()=>seasonView({events:[event],me:{role:'athlete',id:'a'}})
 assert(syncFinal(event,0,rows))
 assert.equal(view().matchDay.stats.tied,1)
 assert.deepEqual(view().events[0].dual.lines,[{format:'Singles',result:'Won',number:1,games:'6–3  6–2'}])
 rows[0].games='6–4  6–2'
 assert(syncFinal(event,0,rows))
 assert.equal(view().matchDay.stats.tied,1)
 assert.equal(view().events[0].dual.lines[0].games,rows[0].games)
 rows[0].result='Lost'
 rows[0].games='4–6  2–6'
 assert(syncFinal(event,0,rows))
 assert.equal(view().matchDay.stats.tied,0)
 assert.equal(view().matchDay.stats.lost,1)
 rows[0].result='Pending'
 assert(syncFinal(event,0,rows))
 assert.equal(view().matchDay.stats.lost,0)
})
test('coach home opens only a playable court and respects a rain break or final',()=>{
 const lines=[line('a','a'),line('b','b',1),line('c','c',1)]
 const state={lines,spots:courtPlan(lines,2,new Map([['b',2]]))}
 const pick=()=>matchShortcut(state,[0,1].map(side=>dualTotal(lines.filter(l=>l.side===side))))
 assert.equal(pick().line.key,'a')
 state.waiting=new Set(['a'])
 assert.equal(pick().line.key,'b')
 state.paused=true
 assert.equal(pick().action,'weather')
 state.paused=false
 state.spots.get('b').wave=1
 assert.equal(pick().action,'scores')
 lines.forEach(l=>l.result='Won')
 assert.equal(pick().action,'recap')
})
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
