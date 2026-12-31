import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {tiqSkills} from '../tiq-assessment-skills'
import type {CalendarOccurrence} from '../../mobile/src/calendar-data'
import {changeover,planSkills} from '../../mobile/src/game-plan-card'
import {alternatives,plays} from '../../mobile/src/match-tactics'
import {matchDayPlan} from '../../mobile/src/tiq-game-plan'
import {eventBrief} from '../../mobile/src/player-intelligence'
import {saveMatchFocus} from '../../mobile/src/tiq-match-focus'
import {matchIQ,opponentReport} from '../../mobile/src/match-iq'
import {strategyChange} from '../../mobile/src/strategy-review'
import {matchInsights,readReview,scorecardRecommendation,reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {reviewKey} from '../../mobile/src/tiq-progress-keys'

const owner='player',today='2026-12-24',store=new Map<string,string>()
beforeEach(()=>{
 store.clear()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v)})
})
afterEach(()=>vi.unstubAllGlobals())

const fixture:CalendarOccurrence={
 key:'round',id:'m1',title:'Winter Cup',source:'competition',kind:'tournament',date:'2026-12-25',time:'15:30',
 location:'Court 1',detail:'',recurring:false,readiness:'Available',scorecardFormat:'singles',competitionMatch:{opponent:'Morgan Ray'}
}
function meeting(day:number,changes:Partial<ReviewCard>={}):ReviewCard{
 const row:ReviewCard={id:String(day),opponent:' Morgan  RAY ',match_date:'2026-12-'+day,format:'singles',score:'6-4 6-1',outcome:'Won',...changes}
 store.set(reviewKey(owner,row.id),JSON.stringify({match:reviewFingerprint(row),best:'serve',work:'return',detail:'return/work/late',extra:'Private note'}))
 return row
}
const prep=(cards:ReviewCard[],event=fixture,user=owner)=>eventBrief(user,cards,today,event,'singles',[])!.routine

it('carries the reviewed strength and a matching adjustment while honoring a different saved opener',()=>{
 const cards=[meeting(20),meeting(21,{outcome:'Lost'}),meeting(22,{format:'doubles'}),meeting(23,{opponent:'Morgan Ray Jr.'})]
 saveMatchFocus(owner,fixture.date,'singles','movement')
 const before=[...store]
 const plan=prep(cards)
 expect(plan.record).toEqual({wins:1,losses:1})
 expect(plan.strength).toEqual({name:'Serve',days:2})
 expect(plan.first).toBe(plays.movement.singles)
 const review=changeover(plan)
 expect(review.id).toBe('return')
 expect(review.cue).toContain('Shorten the backswing')
 expect(review.source).toBe('From 2 match days')
 expect(changeover(plan,'serve').cue).toBe(alternatives.serve.singles)
 expect(changeover(plan)).toEqual(review)
 expect(plan.first).toBe(plays.movement.singles)
 expect([...store]).toEqual(before)
 expect(JSON.stringify(plan)).not.toMatch(/Private note|return\/work|match_date|Morgan Ray Jr|6-4/)
})
it('respects a preview without changing the court plan and preserves its follow-up',()=>{
 const cards=[meeting(21)]
 const source={owner,cards,today,competition:fixture,matchDate:fixture.date,takeaway:()=>null}
 const preview=matchDayPlan(source,'singles','net')
 expect(preview.routine.focus).toBe('net')
 expect(preview.routine.follow).toEqual(preview.priorities[1])
 expect(preview.routine.first).toBe(preview.priorities[0].cue)
 expect(preview.routine.reset).toBe(preview.priorities[2].cue)
 expect(changeover(preview.routine).source).toBe('From a matchup review')
 expect(matchDayPlan(source,'singles').routine.focus).toBe('serve')
})
it('avoids invented strengths and keeps anonymous matches separate',()=>{
 const row=meeting(21)
 for(const rival of ['Morgan','Winner of pool B','Unknown']){
  const plan=prep([row],{...fixture,competitionMatch:{opponent:rival}})
  expect(plan.record).toBeUndefined()
  expect(plan.strength).toBeUndefined()
  expect(changeover(plan).source).toBe('Your match focus')
 }
 const corrected=prep([{...row,score:'6-1 6-3'}])
 expect(corrected.strength).toBeUndefined()
 expect(corrected.adjustment).toBeUndefined()
 expect(prep([row],fixture,'other').adjustment).toBeUndefined()
 expect(prep([row],{...fixture,scorecardFormat:undefined}).opponent).toBeUndefined()
})
it('has a distinct fallback for every area in singles and doubles',()=>{
 expect(Object.keys(planSkills).sort()).toEqual(tiqSkills.map(s=>s.id).sort())
 for(const {id} of tiqSkills){
  const source={owner,today,cards:[],takeaway:()=>null}
  const solo=matchDayPlan(source,'singles',id).routine
  const pair=matchDayPlan(source,'doubles',id).routine
  expect(changeover(solo).cue).not.toBe(solo.first)
  expect(changeover(solo).check).toContain('?')
  expect(changeover(pair).cue).not.toBe(changeover(solo).cue)
  expect(changeover(pair).check).toBe(plays[id].pair)
  expect(changeover(pair).id).toBe(id)
 }
})

function changeResult(match:ReviewCard,result:'best'|'work'){
 const change={from:'serve',area:'return',result}
 const detail=result==='best'?'return/best/timing':'return/work/late'
 store.set(reviewKey(owner,match.id),JSON.stringify({match:reviewFingerprint(match),[result]:'return',detail,change}))
}

it('lets a changed tactic help in a loss without counting the opener as a weakness',()=>{
 const row=meeting(23,{outcome:'Lost',score:'3-6 5-7'})
 changeResult(row,'best')
 const insight=matchInsights(owner,[row])
 expect(insight.reviewed).toBe(1)
 expect(insight.best?.value.id).toBe('return')
 expect(insight.work).toBeUndefined()
 const next=scorecardRecommendation(owner,row,[row])
 expect(next.target).toContain('vary serve speed')
 expect(next.reason).toContain('adjustment helped')
 saveMatchFocus(owner,fixture.date,'singles','net')
 const card=prep([row])
 expect(card.focus).toBe('net')
 expect(changeover(card)).toMatchObject({id:'return',source:'Helped last time',cue:next.debrief?.selected?.court})
 expect(changeover(card,'net').source).toBe('Your match focus')
 expect(opponentReport(owner,matchIQ(owner,[row],'singles',today,[]),0)?.lastChange).toEqual(card.lastChange)
})
it('recommends working on an adjustment even after a win and keeps doubles separate',()=>{
 const row=meeting(22,{format:'doubles'})
 changeResult(row,'work')
 const next=scorecardRecommendation(owner,row,[row])
 expect(next.reason).toContain('Practice your adjustment')
 expect(next.target).toContain('shorter backswing')
 const pair=eventBrief(owner,[row],today,{...fixture,scorecardFormat:'doubles'},'doubles',[])!.routine
 expect(changeover(pair)).toMatchObject({id:'return',source:'Work on this again',check:plays.return.pair})
 expect(changeover(pair).cue).toContain('Shorten the backswing')
 expect(prep([row]).lastChange).toBeUndefined()
})
it('never attributes a strategy to ambiguous, newer, corrected, or unrelated meetings',()=>{
 const row=meeting(21)
 changeResult(row,'best')
 const sameDay=meeting(21,{id:'also'})
 const later=meeting(23)
 expect(prep([row,sameDay]).lastChange).toBeUndefined()
 expect(prep([later,row]).lastChange).toBeUndefined()
 expect(prep([{...row,score:'6-1 6-1'}]).lastChange).toBeUndefined()
 expect(prep([row],fixture,'someone-else').lastChange).toBeUndefined()
 expect(prep([row],{...fixture,competitionMatch:{opponent:'Morgan Ray Jr.'}}).lastChange).toBeUndefined()
 expect(prep([row],{...fixture,scorecardFormat:undefined}).lastChange).toBeUndefined()
})
it('treats strategy as optional context and removes it when its answer changes',()=>{
 const row=meeting(21)
 const valid={area:'net',result:'work'}
 expect(strategyChange(valid,'','net')).toEqual(valid)
 for(const bad of [{},null,'net',[],{...valid,from:'unknown'},{...valid,result:'other'},{...valid,area:'constructor'}]){
  expect(strategyChange(bad,'','net')).toBeUndefined()
 }
 expect(strategyChange(valid,'net','net')).toBeUndefined()
 expect(strategyChange(valid,'net','')).toBeUndefined()
 store.set(reviewKey(owner,row.id),JSON.stringify({match:reviewFingerprint(row),work:'return',change:valid}))
 expect(readReview(owner,row)?.change).toBeUndefined()
 expect(readReview(owner,row)?.work?.id).toBe('return')
})
