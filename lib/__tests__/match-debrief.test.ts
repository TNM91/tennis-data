import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {tiqSkills} from '../tiq-assessment-skills'
import {matchTargetLimit,readScorecardPractice} from '../level-up/scorecard-practice'
import {practiceDebrief} from '../../mobile/src/match-debrief'
import {dailyFocus,pendingDebrief} from '../../mobile/src/daily-focus'
import {reviewFingerprint,scorecardRecommendation,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {saveMatchFocus} from '../../mobile/src/tiq-match-focus'
import {matchDayPlan} from '../../mobile/src/tiq-game-plan'
import {courtReplay,scorecardPractices} from '../../mobile/src/tiq-practice-impact'
import type {CountedPractice} from '../../mobile/src/tiq-practice-progress'
import {reviewKey,takeawayKey} from '../../mobile/src/tiq-progress-keys'
import {canSaveOpener,eventBrief} from '../../mobile/src/player-intelligence'
import type {CalendarOccurrence} from '../../mobile/src/calendar-data'

const owner='player',today='2026-12-26'
const match:ReviewCard={id:'one',match_date:'2026-12-25',format:'singles',outcome:'Won',score:'6-3 6-4'}
const slot={key:'one',date:match.match_date,time:'14:00',source:'competition',readiness:'Available',scorecardFormat:'singles',
 competitionMatch:{opponent:'Rival'},title:'Semifinal'} as CalendarOccurrence
const store=new Map<string,string>()
beforeEach(()=>{
 store.clear()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k)??null,
  setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)})
})
afterEach(()=>vi.unstubAllGlobals())
const answer=(detail:string,best='',work='serve')=>store.set(reviewKey(owner,match.id),
 JSON.stringify({match:reviewFingerprint(match),best,work,detail}))

it('keeps each cue short, schedulable and specific to the answer',()=>{
 for(const skill of tiqSkills)for(const format of ['singles','doubles'] as const){
  const options=['work','best'] as const
  const all=options.flatMap(a=>practiceDebrief(skill.id,format,a).choices)
  expect(new Set(all.map(c=>c.target)).size).toBe(4)
  expect(new Set(all.map(c=>c.id)).size).toBe(4)
  for(const choice of all){
   expect(choice.court.length).toBeLessThan(100)
   expect(choice.target.length).toBeLessThanOrEqual(matchTargetLimit)
   expect(readScorecardPractice({cardId:skill.drill.id,target:choice.target}).target).toBe(choice.target)
  }
 }
})
it('offers to save only a confirmed, current and unambiguous date and format',()=>{
 const available=(...rows:CalendarOccurrence[])=>canSaveOpener(rows,slot,'2026-12-24')
 expect(available(slot)).toBe(true)
 expect(available(slot,{...slot,key:'two',scorecardFormat:'doubles'})).toBe(true)
 expect(available(slot,{...slot,key:'two'})).toBe(false)
 expect(available(slot,{...slot,key:'two',scorecardFormat:undefined})).toBe(false)
 expect(available({...slot,time:'10:00'})).toBe(false)
 expect(available({...slot,matchNeedsReply:true})).toBe(false)
 expect(canSaveOpener([slot],slot,today)).toBe(false)
})
it('offers a private review only on one recent, complete scorecard in the saved format',()=>{
 const check=(rows:ReviewCard[]= [match])=>pendingDebrief(owner,rows,today)
 expect(check()).toBeUndefined()
 saveMatchFocus(owner,match.match_date,'singles','serve')
 expect(check()?.focus.id).toBe('serve')
 expect(pendingDebrief('someone else',[match],today)).toBeUndefined()
 expect(pendingDebrief(owner,[match],today,match.match_date)).toBeUndefined()
 expect(pendingDebrief(owner,[match],'2027-01-01')).toBeUndefined()
 expect(check([match,{...match,id:'other'}])).toBeUndefined()
 expect(check([{...match,format:'doubles'}])).toBeUndefined()
 expect(check([{...match,score:'W/O'}])).toBeUndefined()
 expect(check([{...match,score:'6-1 RET'}])).toBeUndefined()
 expect(check([{...match,match_date:'2026-12-28'}])).toBeUndefined()
 answer('serve/work/toss')
 expect(check()).toBeUndefined()
})
it('keeps the exercise consistent on the scorecard and in My Lab, independent of winning',()=>{
 answer('serve/work/toss')
 const score=scorecardRecommendation(owner,match,[match])
 const lab=dailyFocus([match],today,false,null,owner)
 expect(score.target).toContain('Catch three tosses')
 expect(lab.cue).toBe(score.target)
 expect(lab.followUp?.detail).toBe('Toss')
 expect(dailyFocus([match],today,false,'return-depth-lane',owner).cardId).toBe('return-depth-lane')
 answer('serve/best/rhythm','serve','')
 expect(dailyFocus([match],today,false,null,owner).cue).toContain('Bounce twice')
})
it('drops private details on an unrelated answer, stale score, account change or ambiguous feedback',()=>{
 answer('serve/work/toss')
 const check=(row=match,who=owner)=>scorecardRecommendation(who,row,[row]).debrief?.selected
 expect(check({...match,score:'6-3 6-2'})).toBeUndefined()
 expect(check({...match,format:'doubles'})).toBeUndefined()
 expect(check(match,'different')).toBeUndefined()
 answer('serve/work/toss','serve','')
 expect(check()).toBeUndefined()
 answer('serve/work/toss','serve','serve')
 expect(check()).toBeUndefined()
 answer('return/work/late')
 expect(check()).toBeUndefined()
 answer('injected text')
 expect(check()).toBeUndefined()
})

const drill:CountedPractice={
 sessionId:'session',day:today,context:'alone',skill:tiqSkills.find(s=>s.id==='serve')!,time:Date.parse(today+'T10:00:00Z'),
 result:{version:'control',label:'Build control',counts:[7,8,6],clean:21,attempts:30,recorded:3,rounds:3,percent:70}
}
const tomorrow='2026-12-27'
const fixture={...slot,date:tomorrow}
const after={...match,id:'after',match_date:tomorrow}
it('uses a recent counted drill only after the reviewed match and for the same format',()=>{
 answer('serve/work/toss')
 const next=(p=drill,cards=[match],who=owner)=>courtReplay(who,cards,[p],today,'singles',tomorrow)
 expect(next()?.detail.court).toContain('toss drifts')
 expect(next()?.proof.practice.result.clean).toBe(21)
 expect(next({...drill,day:match.match_date})).toBeUndefined()
 expect(next({...drill,day:tomorrow})).toBeUndefined()
 expect(next({...drill,skill:tiqSkills.find(s=>s.id==='return')!})).toBeUndefined()
 expect(next({...drill,context:'doubles'})).toBeUndefined()
 expect(next(drill,[{...match,score:'6-2 6-1'}])).toBeUndefined()
 expect(next(drill,[match,{...match,id:'second'}])).toBeUndefined()
 expect(next(drill,[match],'other')).toBeUndefined()
 expect(courtReplay(owner,[match],[drill],today,'doubles')).toBeUndefined()
 expect(courtReplay(owner,[match],[drill],today,'singles','2027-01-24')).toBeUndefined()
 expect(courtReplay(owner,[match],[],today,'singles')).toBeUndefined()
 answer('serve/best/rhythm','serve','')
 expect(next()?.detail.court).toContain('two bounces')
 answer('serve/work/toss','serve','serve')
 expect(next()).toBeUndefined()
})
it('agrees across prep and match day, preserving player choices',()=>{
 answer('serve/work/toss')
 const prep=()=>eventBrief(owner,[match],today,fixture,'singles',[drill])
 const data={owner,today,cards:[match],practices:[drill],competition:fixture,matchDate:tomorrow,takeaway:()=>null}
 const plan=()=>matchDayPlan(data,'singles')
 expect(prep()?.opener).toContain('toss drifts')
 expect(plan().priorities[0].cue).toBe(prep()?.opener)
 expect(matchDayPlan({...data,competition:undefined},'singles').priorities[0].cue).toBe(prep()?.opener)
 expect(matchDayPlan(data,'singles','net').replay).toBeUndefined()
 expect(eventBrief(owner,[match],today,{...fixture,scorecardFormat:undefined},'singles',[drill])?.replay).toBeUndefined()
 saveMatchFocus(owner,tomorrow,'singles','serve')
 expect(prep()?.opener).toContain('toss drifts')
 saveMatchFocus(owner,tomorrow,'singles','return')
 expect(prep()?.replay).toBeUndefined()
 expect(plan().skill.id).toBe('return')
 expect(plan().replay).toBeUndefined()
 saveMatchFocus(owner,tomorrow,'singles',null)
 store.set(takeawayKey(owner,match.id),'return-depth-lane')
 expect(prep()?.focus.id).toBe('return')
 expect(prep()?.replay).toBeUndefined()
})
it('asks once on the first later singles result, never inferring success from the score',()=>{
 answer('serve/work/toss')
 const rows=[after,{...match,id:'other',match_date:today,format:'doubles' as const},match]
 const reminder=(cards=rows,cutoff='')=>pendingDebrief(owner,cards,tomorrow,cutoff,[drill])
 const check=()=>scorecardPractices(owner,rows,[drill],after,tomorrow)[0]
 expect(reminder()?.focus.id).toBe('serve')
 expect(check().replay?.label).toBe('Toss')
 expect(check().after.state).toBe('To review')
 expect(courtReplay(owner,rows,[drill],tomorrow,'singles')).toBeUndefined()
 expect(reminder(rows,match.match_date)).toBeUndefined()
 expect(reminder([{...after,id:'other-result'},...rows])).toBeUndefined()
 expect(reminder([...rows,{...match,id:'earlier-result'}])).toBeUndefined()
 expect(reminder([after,{...match,id:'other-match',match_date:today},match])).toBeUndefined()
 saveMatchFocus(owner,tomorrow,'singles','net')
 expect(reminder()?.focus.id).toBe('net')
 store.set(reviewKey(owner,after.id),JSON.stringify({match:reviewFingerprint(after),work:'serve'}))
 expect(reminder()).toBeUndefined()
 expect(check().after.state).toBe('Needs work')
})
