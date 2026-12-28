import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {openDayDrill} from '../../mobile/src/tiq-daily-link'
import {personalPracticePlan} from '../../mobile/src/personal-practice'
import {skillMonth} from '../../mobile/src/skill-month'
import {clearMonthlyGoal} from '../../mobile/src/monthly-goal'
import type {SelfAssessmentHistory} from '../../mobile/src/player-progress-model'
import type {CoachAssessment} from '../native-coach-assessment-contract'
import {dailyFocus} from '../../mobile/src/daily-focus'
import {clearReview,matchInsights,reviewWindow,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {comparePractice,countedPractices,drillComparison,progressMatches,practiceFollowUp} from '../../mobile/src/tiq-practice-progress'
import {newDrillPractice,drillSessionNote} from '../../mobile/src/drill-playbook'
import type {TrainingSession} from '../../mobile/src/level-up-data'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {readScorecardPractice} from '../level-up/scorecard-practice'
import {tiqSkills} from '../tiq-assessment-skills'
import {readPracticeBlock} from '../tiq-growth'
import {developmentWeek,developmentHtml} from '../../mobile/src/tiq-development'
import {tennisDna,dnaDrill} from '../../mobile/src/tiq-dna'
import {evolution} from '../../mobile/src/tiq-evolution'
import {coachDraft,coachHighlights,weekActivity,weekReport,weekPractice} from '../../mobile/src/tiq-week-report'
import {milestones} from '../../mobile/src/tiq-milestones'
import {practiceOutings,practiceImpact,scorecardPractices,weekOuting,weeklyDrillReport} from '../../mobile/src/tiq-practice-impact'
import {clearPracticeAwards} from '../../mobile/src/practice-awards'

const member='member'
const store=new Map<string,string>()
const card=(n:number,changes:Partial<ReviewCard>={}):ReviewCard=>({
 id:String(n),match_date:'2026-12-'+String(24-n).padStart(2,'0'),
 format:'singles',score:'6-4 6-3',outcome:'Won',...changes
})
function answer(m:ReviewCard,values:{best?:string;work?:string;pressure?:string}){
 store.set('tiq:match-check:v1:'+member+':'+m.id,JSON.stringify({
  match:[m.match_date,m.format,m.outcome,m.score].join('|'),...values
 }))
}
beforeEach(()=>{
 store.clear()
 vi.stubGlobal('localStorage',{getItem:(key:string)=>store.get(key)??null,removeItem:(key:string)=>store.delete(key),
  setItem:(key:string,value:string)=>store.set(key,value)})
})
afterEach(()=>{vi.unstubAllGlobals()})

describe('Match insights',()=>{
 it('selects the latest five of each format and does not count a private copy twice',()=>{
  const first=card(0,{calendar_match_id:'match'}),copy=card(1,{calendar_match_id:'match'})
  const cards=[first,copy,first,...Array.from({length:12},(_,i)=>card(i+2,{format:i%2?'singles':'doubles'}))]
  expect(reviewWindow(cards).map(r=>r.id)).toEqual(['0','2','3','4','5'])
  expect(reviewWindow(cards,'singles').map(r=>r.id)).toEqual(['0','3','5','7','9'])
  expect(reviewWindow(cards,'doubles').map(r=>r.id)).toEqual(['2','4','6','8','10'])
 })
 it('uses only answered questions and resolves tied frequencies by the latest answer',()=>{
  const cards=[0,1,2,3,4].map(n=>card(n))
  answer(cards[0],{best:'serve',work:'net'})
  answer(cards[1],{best:'serve',work:'return',pressure:'Composed'})
  answer(cards[2],{work:'return'})
  answer(cards[3],{best:'rally',work:'net'})
  const data=matchInsights(member,cards)
  expect(data.reviewed).toBe(4)
  expect(data.best).toMatchObject({value:{id:'serve'},total:3,count:2})
  expect(data.mood).toMatchObject({value:'Composed',total:1,count:1})
  expect(data.pick?.skill.id).toBe('net')
  expect(matchInsights('other',cards).reviewed).toBe(0)
 })
 it('ignores deleted reviews, corrected results, invalid choices and corrupt storage',()=>{
  const cards=[0,1,2,3,4].map(n=>card(n))
  answer(cards[0],{work:'net'})
  clearReview(member,cards[0].id)
  answer(cards[1],{best:'return',work:'net'})
  cards[1].outcome='Lost'
  answer(cards[2],{best:'<bad>',pressure:'unknown'})
  store.set('tiq:match-check:v1:member:3','{')
  answer(cards[4],{})
  expect(matchInsights(member,cards)).toMatchObject({reviewed:0,pick:undefined})
 })
 it('falls back to first sets and deciders without treating retirements as played sets',()=>{
  const cards=[card(0,{outcome:'Lost',score:'6-3 4-6 9-11'}),card(1,{outcome:'Lost',score:'6-4 3-6 10-5'}),
   card(2,{score:'W/O'}),card(3,{score:'RET'}),card(4)]
  const data=matchInsights(member,cards)
  expect(data.form).toMatchObject({scored:3,starts:2,deciders:2,closed:0})
  expect(data.pick?.skill.drill.id).toBe('30-30-pressure-game')
  expect(matchInsights(member,cards,'doubles').pick).toBeUndefined()
 })
 it('recommends a practice after one review and gives explicit warm-ups priority over recurring pressure',()=>{
  const cards=[card(0),card(1)]
  answer(cards[0],{pressure:'Rushed',work:'movement'})
  expect(matchInsights(member,cards).pick?.skill.id).toBe('movement')
  answer(cards[1],{pressure:'Rushed'})
  expect(matchInsights(member,cards).pick?.skill.id).toBe('points')
  const today='2026-12-24'
  // Insights summarizes the whole window. The next drill honors the
  // player's specific choice on the newest scorecard.
  expect(dailyFocus(cards,today,false,null,member).cardId).toBe('split-step-rhythm')
  answer(cards[0],{pressure:'Rushed'})
  expect(dailyFocus(cards,today,false,null,member).cardId).toBe('30-30-pressure-game')
  expect(dailyFocus(cards,today,false,'return-depth-lane',member).cardId).toBe('return-depth-lane')
  expect(dailyFocus(cards,today,true,null,member).label).toBe('First four points')
  expect(dailyFocus(cards,'2027-02-01',false,null,member).label).toBe('Rally rhythm')
 })
 it('uses one current scorecard and only earlier reviews in its format for the daily drill',()=>{
  const latest=card(0,{calendar_match_id:'posted'}),copy=card(1,{calendar_match_id:'posted'})
  const mixed=[card(2,{format:'doubles'}),card(3,{format:'doubles'})]
  const earlier=[card(4),card(5)]
  answer(copy,{work:'return'})
  for(const match of mixed)answer(match,{work:'movement'})
  for(const match of earlier)answer(match,{work:'net'})
  const cards=[latest,copy,...mixed,...earlier]
  const pick=()=>dailyFocus(cards,'2026-12-24',false,null,member)
  expect(pick().followUp).toMatchObject({format:'singles',title:'Volley Ready Split',fromReview:true})
  answer(latest,{best:'serve'})
  expect(pick().followUp).toMatchObject({title:'Serve Target Call',reason:'Keep it sharp'})
  answer(latest,{work:'return'})
  expect(pick().cardId).toBe('return-depth-lane')
  expect(dailyFocus(cards,'2026-12-24',false,null,'someone-else').followUp?.fromReview).toBe(false)
  latest.score='6-3 6-2'
  expect(pick().followUp?.title).toBe('Volley Ready Split')
 })
 it('keeps the scorecard window intact for players who compete once a month',()=>{
  const latest=card(0),earlier=[card(1,{match_date:'2026-11-17'}),card(2,{match_date:'2026-10-19'})]
  for(const match of earlier)answer(match,{work:'serve'})
  expect(dailyFocus([latest,...earlier],'2026-12-24',false,null,member).followUp?.title).toBe('Serve Target Call')
  expect(dailyFocus(earlier,'2026-12-24',false,null,member).followUp).toBeUndefined()
 })
 it('leaves space for the weekly drill on tied dates, stale reviews and unplayed matches',()=>{
  const first=card(0),second=card(1,{match_date:first.match_date})
  answer(first,{work:'net'})
  const pick=(cards:ReviewCard[],today='2026-12-24')=>dailyFocus(cards,today,false,null,member).followUp
  expect(pick([first,second])).toBeUndefined()
  expect(pick([first],'2026-12-23')).toBeUndefined()
  expect(pick([first],'2027-01-21')).toBeUndefined()
  expect(pick([{...first,score:'6-3'}])).toBeUndefined()
  expect(pick([{...first,score:'6-4 4-6 10-7'}])).toMatchObject({fromReview:false,title:'30–30 Pressure Game'})
  expect(dailyFocus([first],'2026-12-24',true,null,member).followUp).toBeUndefined()
  expect(dailyFocus([first],'2026-12-24',false,'serve-target-ladder',member).followUp).toBeUndefined()
 })
 it('offers strength maintenance without inventing a weakness',()=>{
  const cards=[card(0),card(1)]
  for(const row of cards)answer(row,{best:'net',pressure:'Composed'})
  const data=matchInsights(member,cards)
  expect(data.work).toBeUndefined()
  expect(data.pick).toMatchObject({title:'Build on a strength',skill:{id:'net'}})
  expect(matchInsights(member,[]).count).toBe(0)
 })
})


describe('Tennis DNA',()=>{
 const today='2026-12-24'
 function rated(n:number,best?:string,work?:string,fields:Partial<ReviewCard>={}){
  const match=card(n,fields)
  answer(match,{best,work})
  return match
 }
 const profile=(cards:ReviewCard[])=>tennisDna(member,cards,today,'singles')
 it('uses a recent TiQ focus on an open day and only prefers a repeated, unambiguous match priority',()=>{
  const focus={id:'serve-target-call',date:today}
  const matches=[0,1,2].map(i=>rated(i,'rally','return'))
  const daily=(rows:ReviewCard[])=>openDayDrill(member,today,rows,[],focus)
  expect(daily([])?.id).toBe(focus.id)
  expect(daily(matches)?.id).toBe('return-depth-lane')
  expect(daily([card(8,{match_date:matches[0].match_date,format:'doubles'}),...matches])?.id).toBe(focus.id)
  expect(openDayDrill('other',today,matches,[])).toBeUndefined()
  for(const date of ['2027-01-01','2026-01-01',''])expect(openDayDrill(member,today,[],[],{...focus,date})).toBeUndefined()
 })
 it('compares consecutive groups in one format without putting a match day on both sides',()=>{
  const cards=Array.from({length:8},(_,i)=>rated(i,i<4?'serve':'return','net',i===4?{match_date:'2026-12-21'}:{}))
  const trend=evolution(member,cards,today,'singles')!
  expect(trend.recent).toBe(3)
  expect(trend.earlier).toBe(5)
  expect(trend.shift).toMatchObject({previous:{id:'return'},current:{id:'serve'}})
  expect(trend.changes[0]).toMatchObject({column:'held',earlier:{hits:1,total:5},recent:{hits:3,total:3},difference:.8})
  expect(evolution(member,cards,today,'doubles')).toBeUndefined()
  expect(evolution('other',cards,today,'singles')).toBeUndefined()
  expect(evolution(member,cards.slice(0,5),today,'singles')).toBeUndefined()
  expect(evolution(member,cards.slice(0,5).flatMap(c=>[c,c]),today,'singles')).toBeUndefined()
 })
 it('withholds thin evidence and discards the partial match day at the sample limit',()=>{
  const cards=Array.from({length:13},(_,i)=>rated(i,'net',undefined,i===12?{match_date:'2026-12-13'}:{}))
  const trend=evolution(member,cards,today,'singles')!
  expect(trend.earlier+trend.recent).toBe(11)
  expect(trend.changes[0].difference).toBe(0)
  expect(trend.shift).toBeUndefined()
  const busy=[0,1,2,3,4,5].map(n=>rated(n,'net','serve',{match_date:n<3?today:'2026-12-22'}))
  expect(evolution(member,busy,today,'singles')).toBeUndefined()
  const few=[0,1,2,3,4,5].map(n=>rated(n,'net',n<3?'serve':undefined))
  expect(evolution(member,few,today,'singles')!.changes.map(c=>c.column)).toEqual(['held'])
  expect(evolution(member,[...few.slice(0,5),{...few[5],score:'7-6 6-3'}],today,'singles')).toBeUndefined()
 })
 it('compares rolling local weeks without counting retirements, future results or duplicate courts',()=>{
  const cards=[0,1,6,7,13,14].map(n=>rated(n,'net','serve'))
  cards.push(card(2,{format:'doubles'}),card(3,{score:'RET'}),card(4,{match_date:'2026-12-25'}),card(0))
  expect(weekActivity(cards,today).week.count).toBe(4)
  const report=weekReport(member,cards,today,'singles')
  expect(report).toMatchObject({week:{count:3},prior:{count:2},reviewed:3,priority:{id:'serve'},strength:{id:'net'}})
  const items=coachHighlights(report)
  expect(coachDraft(report,items,[])).toBe('')
  expect(coachDraft(report,items,['names','notes'])).toBe('')
  const text=coachDraft(report,items,['priority','priority','notes'])
  expect(text.split('\n')).toEqual(['My Tennis DNA · Singles · Dec 24, 2026','Next practice · Serve · Serve Target Call','What should I focus on in our next session?'])
  expect(coachHighlights(weekReport(member,[],today,'singles'))).toEqual([])
 })
 it('keeps each of the six skill patterns private and separates formats and answer counts',()=>{
  for(const [index,skill] of tiqSkills.entries()){
   const need=tiqSkills[(index+1)%tiqSkills.length]
   const singles=[rated(0,skill.id,need.id),rated(1,skill.id,need.id),rated(2,skill.id),rated(3,need.id,'points'===need.id?'net':'points')]
   const doubles=[4,5,6].map(n=>rated(n,need.id,skill.id,{format:'doubles'}))
   const cards=[...singles,...doubles]
   const dna=profile(cards)
   expect(dna).toMatchObject({style:skill,priority:need,focus:need,played:4,reviewed:4,held:4,work:3,missing:singles[2]})
   expect(dna.rows[index].held).toBe(3)
   expect(tennisDna(member,cards,today,'doubles').style).toBe(need)
   expect(tennisDna('another',cards,today,'singles').reviewed).toBe(0)
  }
 })
 it('holds back a style on sparse, tied, contradictory and same-day answers',()=>{
  const pair=[rated(0,'serve'),rated(1,'serve')]
  expect(profile(pair).style).toBeUndefined()
  expect(profile([...pair,rated(2,'net'),rated(3,'net')]).style).toBeUndefined()
  expect(profile([...pair,rated(2,'serve','serve')])).toMatchObject({held:2,work:0,reviewed:2})
  expect(profile([0,1,2].map(n=>rated(n,'serve',undefined,{match_date:today}))).style).toBeUndefined()
  const mixed=profile([rated(0,'net','return'),rated(1,'net','serve'),rated(2,'serve','net'),rated(3,'rally','net')])
  expect(mixed).toMatchObject({mixed:true,style:undefined,priority:{id:'net'}})
 })
 it('uses no more than 12 eligible matches within 90 days, including the first day',()=>{
  const many=Array.from({length:15},(_,n)=>rated(n,n<12?'net':'return'))
  expect(profile(many.reverse())).toMatchObject({played:12,held:12,style:{id:'net'}})
  const cards=['2026-09-25','2026-09-26','2026-12-24','2026-12-25'].map((match_date,n)=>rated(n,'serve',undefined,{match_date}))
  expect(profile(cards)).toMatchObject({played:2,held:2})
 })
 it('skips unplayed results and cannot reuse a superseded or corrected review',()=>{
  const played=rated(1,'return','movement',{calendar_match_id:'court'})
  const posted=card(0,{calendar_match_id:'court'})
  const edited={...rated(2,'return','movement'),score:'7-6 6-4'}
  const cards=[posted,played,edited,rated(3,'net','serve',{score:'W/O'}),rated(4,'net','serve',{score:'RET'})]
  expect(profile(cards)).toMatchObject({played:2,held:0,work:0,missing:posted})
  vi.stubGlobal('localStorage',{getItem(){throw Error()}})
  expect(profile([played]).style).toBeUndefined()
 })
})

describe('Practice progress',()=>{
 const now=new Date(2026,11,24,12)
 const date='2026-12-24'
 function session(changes:Partial<TrainingSession>={}):TrainingSession{
  const cardId=changes.cardId??'serve-target-call'
  const drill=LEVEL_UP_CARDS.find(c=>c.id===cardId)!
  const practice=newDrillPractice(drill)!
  practice.results.fill('1')
  return {id:'drill',cardId,playerUserId:member,focusId:cardId,focusTitle:drill.title,drillTitle:drill.title,rating:3,
   elapsedSeconds:300,completedAt:new Date(2026,11,16,10).toISOString(),note:drillSessionNote(drill,practice,''),
   context:'alone',feeling:'ready',accessMode:'player_plus',sharedWithCoach:false,workType:'court',...changes}
 }
 const practice=()=>countedPractices(member,[session()],now)[0]
 describe('Personal practice plan',()=>{
  const self:SelfAssessmentHistory={history:{current:{date,answers:{serve:0,return:1,rally:2,movement:1,net:1,points:1}},previous:null},legacy:undefined}
  const coach:CoachAssessment={id:'focus',coach:'Sam',createdAt:'2026-12-15T12:00:00Z',
   observation:{context:'lesson',focus:'serve',skills:{serve:1},note:'Private observation'}}
  const plan=(cards:ReviewCard[],owner=member)=>personalPracticePlan(owner,cards,null,undefined,[],now).steps
  it('combines matching sources once and keeps the coach assignment and counted score',()=>{
   const match=card(0)
   answer(match,{work:'serve'})
   const {steps}=personalPracticePlan(member,[match],self,coach,[
    session({id:'wrong',playerUserId:'other',completedAt:now.toISOString()}),
    session({id:'partial',note:'practice',completedAt:now.toISOString()}),
    session({id:'future',completedAt:'2027-01-10T12:00:00Z'}),session()
   ],now)
   expect(steps).toHaveLength(1)
   expect(steps[0].assessment).toBe(coach)
   expect(steps[0].reasons).toHaveLength(3)
   expect(steps[0].reasons.join(' ')).not.toContain(coach.observation.note)
   expect(steps[0].last?.day).toBe('2026-12-16')
  })
  it('ranks the coach, latest format and TiQ separately without cross-linking assignments',()=>{
   const match=card(0,{format:'doubles'}),older=card(1)
   answer(match,{work:'return'});answer(older,{work:'net'})
   const {steps}=personalPracticePlan(member,[older,match],self,{...coach,observation:{...coach.observation,focus:'movement'}},[],now)
   expect(steps.map(row=>row.drill.id)).toEqual(['split-step-rhythm','return-depth-lane','serve-target-call'])
   expect(steps.map(row=>row.assessment?.id)).toEqual(['focus',undefined,undefined])
  })
  it('drops outdated, wrong-player, changed and ambiguous match signals',()=>{
   const match=card(0)
   answer(match,{work:'serve'})
   expect(plan([match],'other')).toEqual([])
   expect(plan([{...match,score:'6-0 6-1'}])).toEqual([])
   expect(plan([match,card(1,{match_date:date,format:'doubles'})])).toEqual([])
   for(const match_date of ['2026-12-25','2026-09-25']){
    const outside={...match,match_date}
    answer(outside,{work:'serve'})
    expect(plan([outside])).toEqual([])
   }
  })
  it('uses two deciding-set losses for pressure practice without counting copies twice',()=>{
   const first=card(0,{calendar_match_id:'a',outcome:'Lost',score:'6-3 2-6 3-6'})
   expect(plan([first,{...first,id:'copy'}])).toEqual([])
   expect(plan([first,{...first,id:'other',calendar_match_id:'b',match_date:'2026-12-23'}])[0].drill.id).toBe('30-30-pressure-game')
  })
  it('does not invent a plan for new players or surface a future coach focus',()=>{
   expect(plan([])).toEqual([])
   expect(personalPracticePlan(member,[],null,{...coach,createdAt:'2027-01-01T12:00:00Z'},[],now).steps).toEqual([])
  })
 })
 it('uses the first later match in that format even when unanswered and separates feedback from wins',()=>{
  const same=card(8),other=card(7,{format:'doubles'}),first=card(6,{outcome:'Lost',score:'3-6 1-6'}),latest=card(0)
  const cards=[same,other,latest,first],p=practice()
  const check=()=>practiceOutings(member,cards,[p],date,'singles')[0]
  answer(latest,{best:'serve'})
  expect(check()).toMatchObject({state:'To review',match:first})
  answer(first,{best:'serve'})
  expect(check().state).toBe('Held up')
  expect(practiceOutings('elsewhere',cards,[p],date,'singles')[0].state).toBe('To review')
  answer(first,{best:'serve',work:'serve'})
  expect(check().state).toBe('Mixed')
  expect(comparePractice(member,progressMatches([first],date),p).after.work.total).toBe(0)
  answer(first,{best:'net',work:'return'})
  expect(check().state).toBe('Other skills')
  answer(first,{work:'serve'})
  expect(check().state).toBe('Needs work')
  cards.push(card(6,{id:'two'}))
  expect(check()).toMatchObject({state:'Same day',match:undefined})
  expect(practiceOutings(member,cards,[p],date,'doubles')[0].match).toBe(other)
 })
 it('links completed drills without a prior review and keeps first-set scores on the player side',()=>{
  const before=card(10,{score:'6-2 7-5',outcome:'Lost'}),after=card(2,{score:'6-7 6-3 10-8'}),cards=[after,before]
  const check=()=>scorecardPractices(member,cards,[practice()],after,date)
  expect(check()).toMatchObject([{before:{opener:'2–6',outcome:'Lost',state:'To review'},after:{opener:'6–7',outcome:'Won',state:'To review'}}])
  answer(before,{work:'serve'});answer(after,{best:'serve'})
  expect(check()[0]).toMatchObject({before:{state:'Needs work'},after:{state:'Held up'}})
  expect(scorecardPractices('elsewhere',cards,[practice()],after,date)[0].after.state).toBe('To review')
  answer(after,{work:'serve',best:'serve'})
  expect(check()[0].after.state).toBe('Mixed')
  answer(after,{work:'return',best:'net'})
  expect(check()[0].after.state).toBe('Other skills')
  expect(scorecardPractices(member,cards,[practice()],{...after,score:'6-4 6-3'},date)).toEqual([])
 })
 it('uses only the first unambiguous result per format and refuses stale personal copies',()=>{
  const first=card(6,{outcome:'Lost',score:'3-6 4-6',calendar_match_id:'captain'}),later=card(0)
  const copy=card(7,{calendar_match_id:'captain'}),other=card(7,{id:'other',format:'doubles'})
  const rows=[first,copy,other,later]
  const check=(current:ReviewCard,items=rows)=>scorecardPractices(member,items,[practice()],current,date)
  expect(check(first)).toHaveLength(1)
  expect(check(other)).toHaveLength(1)
  expect(check(copy)).toEqual([])
  expect(check(later)).toEqual([])
  expect(check(first,[...rows,{...first,id:'duplicate',calendar_match_id:null}])).toEqual([])
  expect(check(copy,[{...first,score:'RET'},copy])).toEqual([])
  expect(check({...first,match_date:'invalid'})).toEqual([])
  expect(check(first,[card(9),card(9,{id:'tied'}),first])[0].before).toBeUndefined()
  expect(check(first,[card(8),first])[0].before).toBeUndefined()
 })
 it('keeps the newest full attempt in each practiced skill and caps the recap at four weeks',()=>{
  const p=practice(),first=card(0)
  const recent={...p,day:'2026-12-17',time:p.time+86400000}
  const sessions=[p,{...p,skill:tiqSkills[1]},recent,{...p,context:'doubles' as const,skill:tiqSkills[2]}]
  const list=scorecardPractices(member,[first],sessions,first,date)
  expect(list.map(row=>row.practice.skill.id)).toEqual(['serve','return'])
  expect(list[0].practice).toBe(recent)
  for(const day of ['2026-11-25','2026-12-24','2026-12-25']){
   expect(scorecardPractices(member,[first],[{...p,day}],first,date)).toEqual([])
  }
  expect(scorecardPractices(member,[first],[{...p,day:'2026-11-26'}],first,date)).toHaveLength(1)
 })
 it('keeps a single follow-up per skill and match across repeated sessions without combining formats',()=>{
  const p=practice(),earlier={...p,day:'2026-12-15',time:p.time-86400000},later={...p,day:'2026-12-20',time:p.time+4*86400000}
  const cards=[card(6),card(3),card(1)]
  answer(cards[0],{best:'serve'});answer(cards[1],{work:'serve'})
  const rows=practiceOutings(member,cards,[earlier,p,later,{...later,skill:tiqSkills[1]},{...later,context:'doubles'}],date,'singles')
  expect(rows).toHaveLength(4)
  const summary=practiceImpact(rows,rows[1],date)
  expect(summary).toMatchObject({held:1,work:1,other:0})
  expect(summary.history.map(h=>h.practice)).toEqual([later,p])
  expect(weekOuting(rows,'2026-12-20')?.match).toBe(cards[1])
  expect(weekOuting(rows,'2026-12-22')).toBeUndefined()
  expect(practiceImpact(rows,rows[3],date)).toMatchObject({held:0,work:0,other:1})
  expect(practiceImpact(rows,rows[1],'2027-04-02').history).toHaveLength(0)
 })
 describe('Monthly skill goals',()=>{
  const drill=(day:number,id=String(day))=>session({id,completedAt:new Date(2026,11,day,10).toISOString()})
  const current=(rows:TrainingSession[]=[],today=date)=>skillMonth(member,countedPractices(member,rows,now),today)!
  it('counts one day per completed drill and awards each tier once as the history window moves',()=>{
   expect(current().set('serve',4)).toBe(true)
   const rows=[drill(21),drill(21,'repeat'),drill(25),{...drill(11),note:''},
    {...drill(12),playerUserId:'other'},session({id:'rally',cardId:'wall-rally-rhythm'})]
   const first=current(rows)
   expect(first.record()?.tier).toBe('Bronze')
   expect(first.record()).toBeUndefined()
   expect(current(rows).record()).toBeUndefined()
   expect(current().goal?.days).toEqual(['2026-12-21'])
   expect(current([drill(22)]).record()?.tier).toBe('Silver')
   expect(current([drill(23)]).record()).toBeUndefined()
   expect(current([drill(24)]).record()?.tier).toBe('Gold')
   expect(current().goal).toMatchObject({count:4,tier:'Gold',target:4})
   expect(current().clear()).toBe(false)
   expect(current().set('return',2)).toBe(false)
   const january=current([],'2027-01-01')
   expect(january.goal).toBeUndefined()
   expect(january.past).toMatchObject([{month:'2026-12',tier:'Gold',count:4}])
   expect(january.set('return',3)).toBe(true)
   expect(skillMonth('other',[],'2027-01-01')?.goal).toBeUndefined()
   clearMonthlyGoal(member)
   expect(current([],'2027-01-01')).toMatchObject({goal:undefined,past:[]})
  })
  it('uses calendar days left, handles leap years and prevents already achieved or impossible targets',()=>{
   const item=current([drill(21),drill(24)])
   expect(item.options.find(row=>row.skill.id==='serve')).toMatchObject({count:2,max:9,suggested:3})
   expect(item.set('serve',2)).toBe(false)
   expect(item.set('serve',10)).toBe(false)
   expect(item.set('serve',3.5)).toBe(false)
   const last=current([],'2028-02-29')
   expect(last.options[0]).toMatchObject({max:1,suggested:1})
   expect(last.set('serve',1)).toBe(true)
  })
  it('limits feedback to the selected goal and preserves saved practice on edits and removal',()=>{
   const stale=current()
   expect(current().set('serve',4)).toBe(true)
   expect(stale.set('net',3)).toBe(false)
   const state=current([drill(21)])
   const report=weekReport(member,[],date,'singles')
   const items=coachHighlights(report,undefined,state)
   expect(coachDraft(report,items,[])).toBe('')
   const text=coachDraft(report,items,['skill-month'])
   expect(text).toContain('December 2026 goal · Serve Target Call · 1 of 4 practice days')
   expect(text).not.toMatch(/2026-12-21|member|private|R1 /)
   expect(state.set('rally',2)).toBe(true)
   expect(current().goal?.count).toBe(0)
   expect(current().clear()).toBe(true)
   expect(current([drill(21)]).options.find(row=>row.skill.id==='serve')?.count).toBe(1)
  })
  it('rejects malformed dates and storage failures without replacing a saved goal',()=>{
   store.set('tiq:skill-month:v1:'+member,JSON.stringify({'2026-12':{skill:'serve',target:3,
    days:['2026-12-32','2026-12-25','2026-12-01','2026-12-01','2026-11-30']}}))
   expect(current().goal?.count).toBe(1)
   vi.stubGlobal('localStorage',{getItem:()=>null,setItem:()=>{throw Error('full')}})
   expect(current().set('serve',3)).toBe(false)
   vi.stubGlobal('localStorage',{getItem:()=>{throw Error('blocked')}})
   expect(current()).toBeNull()
  })
 })
 describe('Weekly improvement',()=>{
  const week={format:'singles' as const,start:'2026-12-18',today:date}
  const include=(day:number,clean:number)=>{
   const sample=practice()
   return {...sample,day:'2026-12-'+day,time:new Date(2026,11,day,10).getTime(),
    result:{...sample.result,clean,attempts:30,percent:Math.round(clean/30*100)}}
  }
  it('pools full repetitions across the two seven-day windows and compares the newest setup',()=>{
   const recent=include(24,24),prior=include(12,21)
   const rows=[include(10,30),include(25,2),include(18,22),include(11,18),include(17,18),recent,
    {...prior,context:'partner'}, {...prior,result:{...prior.result,version:'pressure' as const}},
    {...prior,result:{...prior.result,attempts:40}},{...prior,context:'doubles'}]
   const result=weeklyDrillReport(member,[],rows,week)
   expect(result.drills[0].accuracy).toMatchObject({latest:recent,changedSetup:true,change:17,
    recent:{sessions:2,clean:46,attempts:60,percent:77},previous:{sessions:2,clean:36,attempts:60,percent:60}})
  })
  it('shows a baseline after a setup change and no drill trend for an earlier session alone',()=>{
   const latest=include(21,18),prior={...include(17,27),context:'partner'}
   const after=card(1)
   const {drills}=weeklyDrillReport(member,[after],[latest,prior],week)
   expect(drills[0].accuracy).toMatchObject({recent:{percent:60},previous:undefined,change:undefined,changedSetup:true})
   expect(weeklyDrillReport(member,[after],[prior],week).drills[0].accuracy).toBeUndefined()
  })
  it('treats zero as a score and reports a decline, no change and recovery',()=>{
   const change=(before:number,after:number)=>weeklyDrillReport(member,[],[include(17,before),include(21,after)],week).drills[0].accuracy?.change
   expect(change(12,0)).toBe(-40)
   expect(change(0,0)).toBe(0)
   expect(change(0,12)).toBe(40)
  })
  it('keeps a drill score with ambiguous next matches and never skips to a better review',()=>{
   const first=card(2),later=card(1),rows=[include(17,18),include(20,24)]
   answer(later,{best:'serve'})
   const ambiguous=weeklyDrillReport(member,[first,{...first,id:'second'},later],rows,week)
   expect(ambiguous.drills[0]).toMatchObject({latest:{state:'Same day'},accuracy:{change:20,followUp:undefined}})
   expect(ambiguous.matchCount).toBe(0)
   const unreviewed=weeklyDrillReport(member,[first,later],rows,week)
   expect(unreviewed.drills[0].accuracy?.followUp).toMatchObject({match:first,state:'To review'})
   answer(first,{work:'serve'})
   expect(weeklyDrillReport(member,[first,later],rows,week).drills[0].accuracy?.followUp?.state).toBe('Needs work')
   expect(weeklyDrillReport('another', [first,later],rows,week).drills[0].accuracy?.followUp?.state).toBe('To review')
   expect(weeklyDrillReport(member,[first,later],rows,{...week,format:'doubles'}).drills[0].accuracy?.followUp).toBeUndefined()
  })
 })
 it('counts each match once across weekly drills and separates player feedback from opening sets',()=>{
  const before=card(10,{score:'6-3 6-2',outcome:'Lost'}),first=card(6,{score:'6-3 4-6 7-10',outcome:'Lost'}),last=card(1)
  const cards=[last,first,before]
  answer(before,{work:'serve',best:'return'})
  answer(first,{best:'serve',work:'return'})
  answer(last,{work:'serve',best:'return'})
  const p=practice(),later={...p,day:'2026-12-20',time:p.time+4*86400000}
  const rows=[p,{...p,time:p.time-60000},{...p,skill:tiqSkills[1]},later,{...later,context:'doubles' as const,skill:tiqSkills[2]}]
  const week=weekReport(member,cards,date,'singles')
  const result=weeklyDrillReport(member,cards,rows,week)
  expect(result.matchCount).toBe(2)
  expect(result.drills).toHaveLength(2)
  expect(result.drills[0]).toMatchObject({latest:{match:last,practice:later},held:1,work:1,unclear:0,
   paired:2,beforeWins:1,afterWins:2})
  expect(result.drills[0].changes).toEqual(new Map([[first.id,'Needs work → Held up'],[last.id,'Held up → Needs work']]))
  expect(result.drills[1]).toMatchObject({held:0,work:1,unclear:0,paired:1,beforeWins:0,afterWins:1})
  expect(result.drills[1].changes.get(first.id)).toBe('Held up → Needs work')
  expect(weeklyDrillReport('someone-else',cards,rows,week).drills[0]).toMatchObject({held:0,work:0,unclear:2,changes:new Map()})
 })
 it('surfaces an earlier unanswered match even after a subsequent review, without counting mixed feedback as progress',()=>{
  const first=card(6),next=card(1),cards=[next,first],p=practice()
  const week=weekReport(member,cards,date,'singles')
  const run=()=>weeklyDrillReport(member,cards,[p,{...p,day:'2026-12-20',time:p.time+4*86400000}],week).drills[0]
  answer(next,{best:'serve'})
  expect(run()).toMatchObject({pending:first,latest:{match:next},unclear:1,held:1,changes:new Map()})
  answer(first,{best:'serve',work:'serve'})
  expect(run()).toMatchObject({pending:first,unclear:1,held:1,changes:new Map()})
  answer(first,{best:'movement',work:'net'})
  expect(run().pending).toBeUndefined()
  expect(run().changes.size).toBe(0)
  answer(first,{work:'serve'})
  expect(run().changes.get(next.id)).toBe('Needs work → Held up')
 })
 it('excludes earlier weeks, same-day ambiguity and stale captain copies, retaining unplayed practice',()=>{
  const p=practice(),posted=card(5,{calendar_match_id:'team'}),copy=card(6,{calendar_match_id:'team'})
  const check=(cards:ReviewCard[])=>weeklyDrillReport(member,cards,[p],weekReport(member,cards,date,'singles'))
  expect(check([card(7),card(2)]).drills).toEqual([])
  expect(check([posted,{...posted,id:'two',calendar_match_id:null}]).drills).toEqual([])
  expect(check([{...posted,score:'RET'},copy]).drills).toEqual([])
  expect(check([posted,copy]).drills[0].latest.match).toBe(posted)
  expect(check([card(9),card(9,{id:'same-day'}),posted]).drills[0].paired).toBe(0)
  const waiting=weeklyDrillReport(member,[],[{...p,day:date}],weekReport(member,[],date,'singles'))
  expect(waiting).toMatchObject({matchCount:0,drills:[{held:0,work:0,unclear:0,latest:{state:'Waiting'}}]})
 })
 it('honors the 28-day limit, current captain score and active session when waiting for a result',()=>{
  const p=practice(),last=card(0,{match_date:'2027-01-13',calendar_match_id:'team'})
  answer(last,{best:'serve'})
  const run=(cards:ReviewCard[],today:string)=>practiceOutings(member,cards,[p],today,'singles')[0]
  expect(run([last],'2027-01-12').state).toBe('Waiting')
  expect(run([last],'2027-01-13').state).toBe('Held up')
  expect(run([{...last,match_date:'2027-01-14'}],'2027-01-14').state).toBe('No match')
  expect(run([{...last,score:'RET'},last],'2027-01-14').state).toBe('No match')
  const waiting=run([],date)
  expect(weekOuting([waiting],'2026-12-16')).toBe(waiting)
  expect(weekOuting([waiting],'2026-12-18')).toBeUndefined()
 })
 it('separates specific sessions, counts shared drill days once and keeps scores out of drafts',()=>{
  const report=weekReport(member,[],date,'singles'),p=practice()
  const data=weekPractice(report,[p,{...p,day:date},{...p,day:date,context:'partner'},{...p,day:date,context:'doubles'},{...p,day:'2026-12-25'}])
  expect(data.days).toBe(1)
  expect(data.rows).toHaveLength(2)
  expect(coachHighlights(report,data)).toEqual([{id:'practice',text:'Last 7 days · 2 full drill sessions across 1 day'}])
 })
 it('keeps earned milestones per player, clears them with practice awards and works without storage',()=>{
  vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)})
  const p=practice(),later={...p,day:'2026-12-18',result:{...p.result,clean:p.result.clean+2}}
  const cards=[0,1,4,10,11,12].map(n=>card(n))
  for(const m of cards)answer(m,Number(m.id)<10?{best:'serve',work:'net'}:{best:'return',work:'serve'})
  const awarded=milestones(member,cards,date,[later,{...p,day:'2026-12-17'},p])
  expect(awarded.filter(a=>a.earned)).toHaveLength(4)
  expect(milestones(member,[],date,[])).toEqual(awarded)
  expect(milestones('other',[],date,[]).some(a=>a.earned)).toBe(false)
  clearPracticeAwards(member)
  expect(milestones(member,[],date,[]).some(a=>a.earned)).toBe(false)
  vi.stubGlobal('localStorage',{getItem(){throw Error()},setItem(){throw Error()}})
  expect(milestones(member,[],date,[later,p]).filter(a=>a.earned).map(a=>a.id)).toEqual(['improvement'])
  expect(milestones(member,[],date,[{...later,context:'partner'},p,p]).some(a=>a.earned)).toBe(false)
 })
 it('shows only recent counted practice in a compatible setting for the selected DNA skill',()=>{
  const data=tennisDna(member,[card(0)],date,'singles')
  const drill=practice()
  expect(dnaDrill(data,'serve',[{...drill,context:'doubles'},{...drill,day:'2025-12-24'}])).toBeUndefined()
  expect(dnaDrill(data,'serve',[drill])).toBe(drill)
  expect(dnaDrill(data,'net',[drill])).toBeUndefined()
  expect(data.style).toBeUndefined()
 })
 it('follows all six skills into the next match in the same format, independently of wins',()=>{
  for(const skill of tiqSkills){
   const before=card(9),after=card(6,{outcome:'Lost',score:'2-6 3-6'}),cards=[after,card(7,{format:'doubles'}),before]
   answer(before,{work:skill.id})
   answer(after,{best:skill.id})
   const practices=countedPractices(member,[session({cardId:skill.drill.id})],now)
   const result=practiceFollowUp(member,cards,practices,before,date)
   expect(result.next).toMatchObject({after,answer:'Held up',focus:skill})
   expect(practiceFollowUp(member,cards,practices,after,date).previous).toEqual(result.next)
   expect(practiceFollowUp('other',cards,practices,after,date).previous).toBeUndefined()
  }
 })
 it('shows a logged drill while waiting, without inferring an answer or skipping to a better result',()=>{
  const before=card(9),after=card(7),latest=card(6)
  answer(before,{work:'serve'})
  answer(latest,{best:'serve'})
  const check=(cards:ReviewCard[])=>practiceFollowUp(member,[before,...cards],[practice()],before,date).next
  expect(check([])?.drill.day).toBe('2026-12-16')
  expect(check([])?.after).toBeUndefined()
  expect(check([latest,after])).toMatchObject({after,answer:undefined})
  answer(after,{work:'serve'})
  expect(check([latest,after])?.answer).toBe('Needs work')
  answer(after,{best:'serve',work:'serve'})
  expect(check([latest,after])?.answer).toBe('Mixed')
  answer(after,{best:'return'})
  expect(check([latest,after])?.answer).toBeUndefined()
  clearReview(member,before.id)
  expect(check([after])).toBeUndefined()
 })
 it('requires a matching full drill strictly between matches and skips ambiguous dates',()=>{
  const before=card(9),after=card(7)
  answer(before,{work:'serve'})
  const check=(rows=[practice()],extra:ReviewCard[]=[])=>practiceFollowUp(member,[before,after,...extra],rows,before,date).next
  expect(check([])).toBeUndefined()
  for(const day of [before.match_date,after.match_date,date])expect(check([{...practice(),day}])).toBeUndefined()
  expect(check([{...practice(),context:'doubles'}])).toBeUndefined()
  expect(check([{...practice(),skill:tiqSkills[2]}])).toBeUndefined()
  expect(check(undefined,[{...after,id:'second'}])).toBeUndefined()
  expect(check(undefined,[{...before,id:'first'}])).toBeUndefined()
  expect(check(undefined,[card(8,{score:'RET'})])?.after).toEqual(after)
  expect(check(undefined,[before,after])?.after).toEqual(after)
 })
 it('respects corrections, captain precedence and the four-week windows on both sides',()=>{
  const before=card(9,{calendar_match_id:'fixture'}),after=card(7)
  answer(before,{work:'serve'})
  const corrected={...before,score:'6-2 6-3'}
  const run=(cards:ReviewCard[],anchor=after)=>practiceFollowUp(member,cards,[practice()],anchor,'2027-02-01')
  expect(run([corrected,before,after]).previous).toBeUndefined()
  expect(run([before,after],corrected).next).toBeUndefined()
  const old={...before,match_date:'2026-11-17'}
  answer(old,{work:'serve'})
  expect(run([old,after]).previous).toBeUndefined()
  answer(before,{work:'serve'})
  expect(run([before,{...after,match_date:'2027-01-14'}],before).next).toBeUndefined()
  expect(run([before,{...after,match_date:'2027-01-13'}],before).next?.after?.id).toBe(after.id)
 })
 it('makes a seven-day draft for each TiQ drill without inventing a starting score',()=>{
  for(const skill of tiqSkills){
   const week=developmentWeek(skill.drill.id,'Assessment',[],'2026-12-29')!
   expect(week.steps.map(s=>s.day)).toEqual(['2026-12-29','2027-01-01','2027-01-04'])
   expect(week.reps).toBe(skill.id==='points'?20:30)
   expect(week.block.target).toContain('first score out of '+week.reps)
   expect(readPracticeBlock(week.block)).toMatchObject({skill:skill.id,sessions:3,reviewDate:'2027-01-05'})
   expect(week.previous).toBeUndefined()
  }
  expect(developmentWeek('unknown','',[],date)).toBeUndefined()
 })
 it('can book a single session for every weekly drill with the same goal as the plan and no review details',()=>{
  for(const {drill:{id:cardId}} of tiqSkills){
   const card=LEVEL_UP_CARDS.find(item=>item.id===cardId)!
   for(const mode of ['control','pressure'] as const){
    const drill=newDrillPractice(card,mode)!
    drill.results.fill('5')
    const history=countedPractices(member,[session({cardId,note:drillSessionNote(card,drill,'My private note')})],now)
    for(const sessions of [[],history]){
     const week=developmentWeek(cardId,'Private rival',sessions,date)!
     const {target}=week.block
     expect(readScorecardPractice({cardId,target})).toEqual({cardId,target})
     expect(target.startsWith('Add pressure · ')).toBe(mode==='pressure'&&sessions.length>0)
     if(cardId==='split-step-rhythm')expect(week.players).toBe(mode==='pressure'&&sessions.length?2:1)
     expect(target).toContain(week.metric)
     expect(target).toContain('of '+week.reps)
     expect(target).not.toMatch(/private|final practice/i)
    }
   }
  }
 })
 it('uses recent counted reps, caps the new goal, and keeps the reason private',()=>{
  const {result,...base}=practice()
  const build=(n:number)=>developmentWeek('serve-target-call','<Private match>',[{...base,result:{...result,clean:n}}],date)!
  expect(build(0).target).toBe(1)
  expect(build(21).block.target).toContain('22 of 30')
  expect(build(30).block.target).toContain('Repeat 30 of 30')
  expect(build(21).block.target).not.toContain('Private match')
  expect(developmentHtml(build(21))).not.toContain('<Private match>')
  expect(developmentWeek('serve-target-call','',[practice()],'2027-01-13')!.previous).toBeUndefined()
  expect(developmentWeek('return-depth-lane','',[practice()],date)!.previous).toBeUndefined()
 })
 it('keeps pressure practice in pressure mode without carrying over any personal notes',()=>{
  const drill=LEVEL_UP_CARDS.find(c=>c.id==='serve-target-call')!
  const pressure=newDrillPractice(drill,'pressure')!
  pressure.results.fill('8')
  const rows=countedPractices(member,[session({note:drillSessionNote(drill,pressure,'Private note')})],now)
  const week=developmentWeek(drill.id,'From your last match',rows,date)!
  expect(week.block.target).toMatch(/^Add pressure · Serves on target.*25 of 30/)
  expect(week.block.target).not.toContain('Private note')
 })
 it('recognizes all six TiQ practice drills and ignores partial, foreign, future and duplicate sessions',()=>{
  const sessions=tiqSkills.map(s=>session({id:s.id,cardId:s.drill.id}))
  const counts=countedPractices(member,[...sessions,...sessions,session({playerUserId:'other'}),
   session({completedAt:'2026-12-29T16:00:00Z'}),session({completedAt:'invalid'}),
   session({note:'Good serve day'}),session({note:'Build control · Serves on target: R1 7/10. Total 7/10.'})],now)
  expect(counts.map(c=>c.skill.id)).toEqual(tiqSkills.map(s=>s.id))
  expect(counts[0].day).toBe('2026-12-16')
 })
 it('compares completed drills only in the same setting and difficulty',()=>{
  const latest=practice(),prior={...latest,time:latest.time-4000}
  const changed={...latest,result:{...latest.result,version:'pressure' as const}}
  const drills=[latest,{...latest,context:'partner'},changed,prior]
  expect(drillComparison(drills,'serve-target-call')).toEqual({latest,prior})
  expect(drillComparison(drills,'return-depth-lane').latest).toBeUndefined()
 })
 it('uses the nearest five played matches on either side, excluding the practice date',()=>{
  const matches=progressMatches(Array.from({length:17},(_,i)=>card(i,{outcome:i===1||i===15?'Won':'Lost'})),date)
  const {before,after}=comparePractice(member,matches,practice())
  expect(before).toMatchObject({played:5,won:0,starts:0})
  expect(after).toMatchObject({played:5,won:0,starts:0})
 })
 it('bounds play by local dates and excludes superseded copies, invalid scores and future matches',()=>{
  const first=card(2,{calendar_match_id:'one',score:'RET'})
  const cards=[first,card(3,{calendar_match_id:'one'}),card(4,{score:'W/O'}),card(5,{score:'6-3 4-2'}),
   card(6,{match_date:'2026-12-25'}),card(7,{match_date:'2026-11-31'}),
   card(8,{match_date:'2026-11-18'}),card(9,{match_date:'2026-11-17'})]
  const matches=progressMatches(cards,date)
  expect(matches.map(m=>m.id)).toEqual(['8','9'])
  const report=comparePractice(member,matches,practice())
  expect(report.before.played).toBe(1)
  expect(report.after.played).toBe(0)
  expect(report.insight).toContain('No completed scorecards')
 })
 it('counts each answered question separately and offers the most recent missing follow-up',()=>{
  const matches=progressMatches([2,3,4,5,9,10,11,12].map(n=>card(n)),date)
  matches.forEach((m,i)=>answer(m,i===1?{best:'serve'}:{work:i>=4?'serve':'return'}))
  const result=comparePractice(member,matches,practice())
  expect(result.before.work).toEqual({hits:4,total:4})
  expect(result.after.held).toEqual({hits:1,total:1})
  expect(result.after.work).toEqual({hits:0,total:3})
  expect(result.missing?.id).toBe('3')
  expect(result.insight).toContain('less often')
  expect(comparePractice('other',matches,practice()).after.work.total).toBe(0)
  clearReview(member,matches[0].id)
  expect(comparePractice(member,matches,practice()).insight).toContain('three answers')
 })
 it('compares shares rather than raw totals and avoids interpreting a mixed-format sample',()=>{
  const cards=[2,3,4,9,10,11,12].map(n=>card(n))
  cards.forEach((m,i)=>answer(m,{work:i===2||i>=5?'serve':'return'}))
  const compare=()=>comparePractice(member,progressMatches(cards,date),practice())
  expect(compare().insight).toContain('less often')
  answer(cards[1],{work:'serve'})
  // Two mentions on each side, but 2/3 after is more frequent than 2/4 before.
  expect(compare().insight).toContain('more often')
  answer(cards[0],{work:'serve'})
  answer(cards[3],{work:'serve'})
  answer(cards[4],{work:'serve'})
  expect(compare().insight).toContain('just as often')
  cards[2].format='doubles'
  expect(compare().insight).toContain('Singles or Doubles')
  expect(comparePractice(member,progressMatches(cards,date),practice(),'doubles').before.played).toBe(0)
 })
})
