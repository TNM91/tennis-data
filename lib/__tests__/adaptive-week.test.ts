import {afterEach,expect,it,vi} from 'vitest'
import {drillRequest,requestedDrill,requestedDrillFields} from '../../mobile/src/coach-practice-request'
import {coachMessageHistory} from '../../mobile/src/coach-message-history'
import {dailyProgression} from '../../mobile/src/daily-progression'
import {adaptiveWeek,weekCalendarTarget} from '../../mobile/src/adaptive-week'
import {practiceReminder,revisitTiming} from '../../mobile/src/weekly-match-focus'
import {drillWeek} from '../../mobile/src/weekly-drill-goal'
import {drillSessionNote,newDrillPractice} from '../../mobile/src/drill-playbook'
import {reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {matchDayPlan} from '../../mobile/src/tiq-game-plan'
import {countedPractices} from '../../mobile/src/tiq-practice-progress'
import {matchFocusKey,reviewKey,takeawayKey} from '../../mobile/src/tiq-progress-keys'
import type {TrainingSession} from '../../mobile/src/level-up-data'
import {tiqPlayer,tiqAnswers} from '../../tests/fixtures/tiq-account-server'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {tiqSkills} from '../tiq-assessment-skills'
import {retryTarget} from '../../mobile/src/match-tactics'
import {readScorecardPractice} from '../level-up/scorecard-practice'

const now=new Date(2027,0,15,12)
function serve(day:number,count:number,settings:Partial<TrainingSession>={},version:'control'|'pressure'='control'):TrainingSession{
 const card=LEVEL_UP_CARDS.find(c=>c.id==='serve-target-call')!
 const drill=newDrillPractice(card,version)!
 drill.results.fill(String(count))
 return {id:'run-'+day+'-'+count,playerUserId:tiqPlayer,cardId:card.id,focusId:card.id,
  focusTitle:card.title,drillTitle:card.title,rating:4,note:drillSessionNote(card,drill,'Private practice note'),
  elapsedSeconds:420,completedAt:new Date(2027,0,day,10).toISOString(),context:'alone',feeling:'ready',
  accessMode:'player_plus',sharedWithCoach:false,workType:'court',...settings}
}

const plan=(rows:TrainingSession[],matches:ReviewCard[]=[],partial=false)=>
 adaptiveWeek(tiqPlayer,rows,now,drillWeek(tiqPlayer,rows,now),matches,partial)
const loss=(day:number):ReviewCard=>({id:'match-'+day,match_date:'2027-01-'+day,
 format:'singles',score:'4-6 3-6',outcome:'Lost'})
const saved=(values:Record<string,string>)=>vi.stubGlobal('localStorage',{getItem:(key:string)=>values[key]??null})
afterEach(()=>{vi.unstubAllGlobals()})

it('keeps open-day practice consistent with the weekly plan on comparable days only',()=>{
 const latest=serve(15,8)
 const sessions=[serve(15,9),serve(14,5),serve(14,9,{context:'partner'}),serve(14,8,{},'pressure'),
  serve(14,9,{playerUserId:'other'}),serve(16,8),serve(-14,9),serve(14,8,{note:'No count'}),serve(14,7)]
 for(const earlier of sessions){
  const rows=[latest,earlier]
  const suggestion=dailyProgression(tiqPlayer,rows,now)!
  expect(suggestion.pressure).toBe(plan(rows).next?.version==='pressure')
  expect(suggestion.pressure).toBe(earlier.id==='run-14-7')
  expect(JSON.stringify(suggestion)).not.toContain('Private practice note')
 }
 const recent=dailyProgression(tiqPlayer,[latest,serve(14,7),serve(14,6,{completedAt:new Date(2027,0,14,9).toISOString()})],now)
 expect(recent?.trend?.totals).toEqual([21,24])
 expect(dailyProgression(tiqPlayer,[serve(15,5,{note:'Unscored'}),serve(14,9),serve(13,9)],now)).toBeNull()
})

it('brings back the actual retry target without turning it into pressure work',()=>{
 const latest=serve(15,8)
 latest.note='Practice target: Add pressure · Call the wide serve.\n\n'+latest.note
 saved({['tiq:practice-goals:'+tiqPlayer]:JSON.stringify([[latest.id,'close']])})
 expect(dailyProgression(tiqPlayer,[latest,serve(14,7)],now)).toMatchObject({
  reason:'Retry your target',pressure:false,cue:'Call the wide serve.'
 })
})

it('resets after two low pressure days and offers a fresh drill only for a genuine plateau',()=>{
 const daily=(...history:TrainingSession[])=>dailyProgression(tiqPlayer,history,now)!
 const pressure=(day:number)=>serve(day,4,{},'pressure')
 expect(daily(pressure(15),pressure(14))).toMatchObject({pressure:false,reason:'Rebuild control'})
 expect(daily(pressure(15),pressure(15))).toMatchObject({pressure:true,variation:undefined})
 expect(daily(serve(15,4),serve(14,4),serve(13,4))).toMatchObject({reason:'Simplify the first round',variation:undefined})
 const rows=[serve(14,6),serve(13,6),serve(12,6)]
 expect(daily(...rows).variation).toMatchObject({title:'Serve Target Ladder',setup:'Solo court'})
 expect(daily(...rows,serve(15,5,{cardId:'serve-target-ladder'})).variation).toBeUndefined()
 expect(daily(serve(15,6),serve(14,6),serve(14,6)).variation).toBeUndefined()
 expect(daily(serve(15,6),serve(14,6),serve(13,6,{playerUserId:'other'})).variation).toBeUndefined()
})

it('uses each rated skill’s own benchmark and respects partner-only pressure work',()=>{
 for(const skill of tiqSkills){
  const card=LEVEL_UP_CARDS.find(c=>c.id===skill.drill.id)!
  const scored=(day:number,count:number,solo=false)=>{
   const drill=newDrillPractice(card)!
   drill.results.fill(String(count))
   return serve(day,count,{cardId:card.id,focusId:card.id,context:solo?'alone':'partner',note:drillSessionNote(card,drill,'')})
  }
  const choice=(count:number,solo=false)=>dailyProgression(tiqPlayer,[scored(15,count,solo),scored(14,count,solo)],now)
  expect(choice(7)?.pressure).toBe(!['movement','rally'].includes(skill.id))
  expect(choice(8)?.pressure).toBe(true)
  if(skill.id==='movement')expect(choice(8,true)?.pressure).toBe(false)
  const variation=dailyProgression(tiqPlayer,[scored(15,6),scored(14,6),scored(13,6)],now)?.variation
  expect(variation?.title,skill.id).toBeTruthy()
  expect(variation?.id).not.toBe(card.id)
 }
})

it('only raises difficulty after two qualifying days in the same setup and keeps evidence private',()=>{
 const latest=serve(15,8)
 for(const prior of [serve(15,9),serve(14,5),serve(14,9,{context:'partner'}),serve(14,8,{},'pressure'),
  serve(14,9,{playerUserId:'other'}),serve(16,8),serve(-14,9),serve(14,8,{note:'Private incomplete session'})]){
  expect(plan([latest,prior]).next?.version).toBe('control')
 }
 const pick=plan([latest,serve(9,7)]).next!
 expect(pick).toMatchObject({version:'pressure',action:'Add pressure',completed:1,evidence:'21/30 → 24/30'})
 const draft=readScorecardPractice({cardId:pick.id,target:weekCalendarTarget(pick)})
 expect(draft.target).toBe('Add pressure · Call wide or T before you start your service motion.')
})

it('separates week-to-week comparisons from the two practice days used to set difficulty',()=>{
 const latest=serve(15,8),prior=serve(14,5)
 expect(plan([latest,prior,serve(10,9)]).next).toMatchObject({
  evidence:'15/30 → 24/30',weekEvidence:'27/30 → 24/30',version:'control'
 })
 expect(plan([latest,prior,serve(3,9)]).next?.weekEvidence).toBeUndefined()
 expect(plan([latest,prior,serve(10,9,{context:'partner'})]).next?.weekEvidence).toBeUndefined()
})

it('keeps the exact requested cue but resets after two difficult pressure days',()=>{
 const latest=serve(15,8)
 latest.note='Practice target: Call the wide serve.\n\n'+latest.note
 const low=serve(15,4,{},'pressure')
 low.note='Practice target: Add pressure · Play faster.\n\n'+low.note
 saved({['tiq:practice-goals:'+tiqPlayer]:JSON.stringify([[latest.id,'close'],[low.id,'retry']])})
 expect(plan([latest,serve(12,8)]).next).toMatchObject({target:'Call the wide serve.',action:'Retry drill',version:'control'})
 const reset=plan([low,serve(12,3,{},'pressure')]).next!
 expect(reset).toMatchObject({reason:'Rebuild control',version:'control',action:'Build control'})
 expect(weekCalendarTarget(reset)).not.toContain('Play faster')
})

it('updates match priorities only for complete trends and distinct recent results',()=>{
 const first={...loss(11),calendar_match_id:'court'}
 const two=[first,{...loss(11),calendar_match_id:'court',id:'copy'},loss(12),loss(16),{...loss(14),match_date:'2026-11-01'}]
 expect(plan([],two).next).toBeUndefined()
 const three=[...two,loss(13)]
 expect(plan([],three,true).next).toBeUndefined()
 const result=plan([],three)
 expect(result.next?.id).toBe('wall-rally-rhythm')
 expect(result.recent.map(row=>row.id)).toEqual(['match-13','match-12','match-11'])
 expect(new Set(result.suggestions.map(s=>s.id)).size).toBe(result.suggestions.length)
 const deciders=[loss(11),loss(12)].map(m=>({...m,score:'4-6 6-3 2-6'}))
 expect(plan([],deciders).next?.context).toContain('lost 2 deciders')
})

it('honors a current match review until a later practice, ignores outdated reviews and prioritizes saved takeaways',()=>{
 const match=loss(13)
 const keys={[reviewKey(tiqPlayer,match.id)]:JSON.stringify({match:reviewFingerprint(match),best:'net',work:'serve'})}
 saved(keys)
 expect(plan([],[match]).next?.reason).toContain('Match review')
 expect(plan([],[{...match,score:'3-6 2-6'}]).next).toBeUndefined()
 expect(plan([serve(15,8)],[match]).next?.reason).not.toContain('Match review')
 saved({...keys,[takeawayKey(tiqPlayer,match.id)]:'return-depth-lane'})
 expect(plan([serve(15,8)],[match]).next).toMatchObject({reason:'Your match takeaway',id:'return-depth-lane'})
})

const saveFocus=(match:ReviewCard,answers:Record<string,string>={work:'serve'})=>({
 [reviewKey(tiqPlayer,match.id)]:JSON.stringify({match:reviewFingerprint(match),...answers})
})

it('links an explicit post-practice review to the next drill even after a win and high practice counts',()=>{
 const match={...loss(14),outcome:'Won' as const,score:'6-3 6-3',opponent:'Private rival'}
 const runs=[serve(13,8),serve(12,9)]
 saved(saveFocus(match))
 const result=plan(runs,[match])
 expect(result.impact).toMatchObject({day:match.match_date,verdict:'Needs work',practice:{day:'2027-01-13',clean:24,attempts:30}})
 expect(result.next).toMatchObject({id:'serve-target-call',action:'Build control',version:'control',target:retryTarget('serve','singles')})
 expect(JSON.stringify(result.impact)).not.toMatch(/Private|6-3|match-14|run-13|Won/)
 expect(weekCalendarTarget(result.next!)).not.toMatch(/24|needs work|6-3|Private|2027/i)
 saved({})
 expect(plan(runs,[match]).impact).toBeUndefined()
})
it('rests a skill the player says held up and keeps the same drill available in rotation',()=>{
 const first=loss(11),match=loss(14)
 saved({...saveFocus(first),...saveFocus(match,{best:'serve'})})
 const result=plan([serve(12,8)],[first,match])
 expect(result.impact).toMatchObject({verdict:'Held up',previous:{day:first.match_date,answer:'Needs work'}})
 expect(result.next).toBeDefined()
 expect(result.next?.id).not.toBe('serve-target-call')
 expect(result.suggestions.map(p=>p.id).filter(id=>id==='serve-target-call')).toHaveLength(1)
 saved({...saveFocus(first),...saveFocus(match,{best:'serve'}),[takeawayKey(tiqPlayer,match.id)]:'return-depth-lane'})
 const savedPlan=plan([serve(12,8)],[first,match])
 expect(savedPlan.impact).toBeUndefined()
 expect(savedPlan.next?.id).toBe('return-depth-lane')
})
it('counts one review per first match, in the same format, even with multiple drill runs',()=>{
 const a=loss(10),b=loss(12),c=loss(14),d={...loss(13),format:'doubles' as const}
 saved({...saveFocus(a,{best:'serve'}),...saveFocus(b,{work:'serve',best:'serve'}),...saveFocus(c),...saveFocus(d)})
 const rows=[serve(8,9),serve(9,7),serve(11,7),serve(13,5)]
 const result=plan(rows,[a,b,d,c])
 expect(result.impact?.history).toEqual([{day:b.match_date,answer:'Mixed'},{day:a.match_date,answer:'Held up'}])
 expect(result.impact?.practice.clean).toBe(15)
 expect(result.next?.version).toBe('control')
})
it('takes the chosen debrief cue into the right drill or match without copying the review',()=>{
 const before=loss(10),after=loss(14)
 const run=()=>plan([serve(12,8)],[after,before])
 saved({...saveFocus(before),...saveFocus(after,{work:'serve',detail:'serve/work/toss'})})
 expect(weekCalendarTarget(run().next!)).toMatch(/^Catch three tosses/)
 saved({...saveFocus(before),...saveFocus(after,{best:'serve',detail:'serve/best/placement'})})
 expect(run().impact?.detail).toMatch(/^Pick the spot/)
 saved({...saveFocus(before),...saveFocus(after,{work:'serve',detail:'Private note'})})
 expect(run().impact?.detail).toBeUndefined()
 expect(weekCalendarTarget(run().next!)).toBe(retryTarget('serve','singles'))
})
it('suppresses ambiguous, partial, superseded and stale drill comparisons',()=>{
 const match=loss(14)
 saved(saveFocus(match))
 const rows=[serve(12,7)]
 for(const cards of [[match,loss(13)],[match,{...match,id:'other'}],[{...match,score:'2-6 2-6'}],
  [{...match,id:'posted',calendar_match_id:'same'},{...match,calendar_match_id:'same'}]]){
  expect(plan(rows,cards).impact).toBeUndefined()
 }
 for(const row of [serve(12,7,{playerUserId:'other'}),serve(12,7,{context:'doubles'}),serve(12,7,{note:'unfinished'})]){
  expect(plan([row],[match]).impact).toBeUndefined()
 }
 expect(plan(rows,[match],true).impact).toBeUndefined()
 expect(plan([...rows,serve(14,7)],[match]).impact).toBeUndefined()
 expect(plan([...rows,serve(15,7)],[match]).impact).toBeUndefined()
 expect(adaptiveWeek(tiqPlayer,rows,now,drillWeek(tiqPlayer,rows,now),[match],false,undefined,'','2027-01-12').impact).toBeUndefined()
 saved(saveFocus(match,{best:'serve',work:'serve'}))
 expect(plan(rows,[match]).impact).toBeUndefined()
})
it('retains an intentional retry and the player’s own setting ahead of a suggested reset',()=>{
 const match=loss(14),row=serve(12,9,{context:'partner'})
 row.note='Practice target: Call the wide serve.\n\n'+row.note
 saved({...saveFocus(match),['tiq:practice-goals:'+tiqPlayer]:JSON.stringify([[row.id,'close']])})
 const result=plan([row],[match])
 expect(result.impact?.verdict).toBe('Needs work')
 expect(result.next).toMatchObject({action:'Retry drill',target:'Call the wide serve.',setting:'partner'})
})

it('revisits a recurring need after a drill without treating a win as a rating',()=>{
 const old=loss(10),latest={...loss(14),opponent:'Private rival',score:'6-4 6-2',outcome:'Won' as const}
 const matches=[old,latest]
 saved({...saveFocus(old),...saveFocus(latest)})
 const result=plan([serve(11,9),serve(12,9)],matches)
 const request=drillRequest(practiceReminder(result.matchPlan)!)
 const question='Could you assign Serve Target Call for singles?'
 expect(request.draft([])).toBe(question)
 expect(request.draft(['pattern'])).toBe(question+'\nI flagged my serve in 2 singles matches.')
 expect(request.draft(['result','opponent'])).toBe(question+'\nMy last drill score was 27/30.')
 expect(requestedDrill('Coach, '+question)).toBeUndefined()
 expect(requestedDrill('Could you assign <script> for doubles?')).toBeUndefined()
 const body=question+'\r\nPrivate rival'
 const preset=requestedDrillFields(requestedDrill(body)!)
 expect(preset.assessmentDrill).toBe('serve')
 expect(JSON.stringify(preset)).not.toContain('Private rival')
 const message={id:'one',mine:false,body,createdAt:'2027-01-14T14:00:00Z'}
 expect(coachMessageHistory([message],'Sam')).not.toContain('data-plan-request')
 expect(coachMessageHistory([{...message,mine:true}],'Sam','',true)).not.toContain('data-plan-request')
 expect(coachMessageHistory([message],'Sam','',true)).toContain('data-plan-request')
 expect(result.matchPlan).toMatchObject({step:'practice',revisit:{reason:'You flagged your serve in 2 singles matches.',last:{clean:27,attempts:30}}})
 expect(result.next).toMatchObject({version:'control',id:'serve-target-call'})
 expect(weekCalendarTarget(result.next!)).toContain('ten second serves')
 expect(weekCalendarTarget(result.next!)).not.toMatch(/review|Private|6-4|needs work/i)
 expect(JSON.stringify(result.matchPlan)).not.toMatch(/Private|6-4|3-6|2027-01-10/)
 const rows=[serve(15,7)]
 const follow=plan(rows,matches)
 const reminder=practiceReminder(follow.matchPlan)!
 expect(reminder).toMatchObject({step:'play',result:{clean:21,attempts:30},revisit:{due:'2027-01-22'}})
 expect(revisitTiming(reminder)).toContain('Jan 22')
 expect(follow.next?.id).not.toBe('serve-target-call')
 const later=new Date(2027,0,22,12)
 const revisit=adaptiveWeek(tiqPlayer,rows,later,drillWeek(tiqPlayer,rows,later),matches,false)
 expect(revisit.matchPlan?.step).toBe('practice')
 expect(revisit.next?.id).toBe('serve-target-call')
 expect(revisitTiming(practiceReminder(revisit.matchPlan)!)).toContain('Last drill · 21/30 on Jan 15')
 const stale=new Date(2027,1,18,12)
 expect(adaptiveWeek(tiqPlayer,rows,stale,drillWeek(tiqPlayer,rows,stale),matches,false).matchPlan).toBeUndefined()
})

it('carries only the adjusted drill and cue into Calendar for every skill and format',()=>{
 for(const format of ['singles','doubles'] as const){
  const a={...loss(10),format},b={...loss(14),format}
  for(const skill of tiqSkills){
   const card=LEVEL_UP_CARDS.find(c=>c.id===skill.drill.id)!
   const drill=newDrillPractice(card,'control')!
   drill.results.fill('2')
   const run=serve(12,2,{cardId:card.id,focusId:skill.id,focusTitle:skill.skill,drillTitle:card.title,
    context:format,note:drillSessionNote(card,drill,'Private coaching notes')})
   saved({...saveFocus(a,{work:skill.id}),...saveFocus(b,{work:skill.id})})
   const pick=plan([run],[b,a]).next!
   expect(pick.id).toBe(card.id)
   const target=weekCalendarTarget(pick)
   expect(target).toBe(retryTarget(skill.id,format))
   expect(target).not.toMatch(/private|flagged|needs work|2027|match review/i)
   expect(readScorecardPractice({cardId:pick.id,target})).toEqual({cardId:card.id,target})
  }
 }
})

it('only counts clear feedback in one format on distinct days and respects a positive reset',()=>{
 const a=loss(10),b=loss(12),c=loss(14)
 const repeat=(cards:ReviewCard[])=>practiceReminder(plan([],cards).matchPlan)
 saved({...saveFocus(a),...saveFocus(b,{best:'serve'}),...saveFocus(c)})
 expect(repeat([c,b,a])).toBeUndefined()
 saved({...saveFocus(a),...saveFocus(b,{best:'serve',work:'serve'}),...saveFocus(c)})
 expect(repeat([c,b,a])).toBeUndefined()
 expect(repeat([a,c])).toBeDefined()
 expect(repeat([a,{...c,id:'same'},c])).toBeUndefined()
 expect(repeat([a,{...c,score:'2-6 4-6'}])).toBeUndefined()
 expect(repeat([{...a,calendar_match_id:'same'},{...c,calendar_match_id:'same'}])).toBeUndefined()
 const pair={...a,format:'doubles' as const}
 saved({...saveFocus(pair),...saveFocus(c)})
 expect(repeat([pair,c])).toBeUndefined()
 saved({...saveFocus(a),...saveFocus(c)})
 expect(practiceReminder(plan([],[a,c],true).matchPlan)).toBeUndefined()
 expect(practiceReminder(plan([serve(14,8)],[a,c]).matchPlan)).toBeUndefined()
 expect(practiceReminder(plan([serve(15,8,{context:'doubles'})],[a,c]).matchPlan)?.step).toBe('practice')
 saved({...saveFocus(a),...saveFocus(c),[takeawayKey(tiqPlayer,c.id)]:'return-depth-lane'})
 expect(plan([],[a,c])).toMatchObject({next:{id:'return-depth-lane'},matchPlan:undefined})
})

it('brings a completed weekly drill into the right match while respecting explicit choices',()=>{
 const prior=loss(11)
 const source={owner:tiqPlayer,practices:countedPractices(tiqPlayer,[serve(14,8)],now),
  cards:[prior],today:'2027-01-15',takeaway:()=>null}
 saved(saveFocus(prior))
 const opening=matchDayPlan(source,'singles')
 expect(opening).toMatchObject({personalized:true,weeklyResult:{clean:24,attempts:30},skill:{id:'serve'}})
 expect(opening.priorities[1].label).toBe('Next ball')
 expect(matchDayPlan(source,'doubles').weeklyResult).toBeUndefined()
 expect(matchDayPlan({...source,matchDate:'2027-01-22'},'singles').weeklyResult).toBeUndefined()
 expect(matchDayPlan({...source,cards:[loss(15),prior]},'singles').weeklyResult).toBeUndefined()
 expect(matchDayPlan({...source,practices:[]},'singles').weeklyResult).toBeUndefined()
 expect(matchDayPlan({...source,takeaway:()=>'return-depth-lane'},'singles').skill.id).toBe('return')
 expect(matchDayPlan(source,'singles','return').weeklyResult).toBeUndefined()
 saved({...saveFocus(prior),[matchFocusKey(tiqPlayer)]:JSON.stringify([{day:source.today,format:'singles',skill:'return'}])})
 expect(matchDayPlan(source,'singles')).toMatchObject({saved:'return',weeklyResult:undefined})
 expect(matchDayPlan({...source,matchDate:'2027-01-16'},'singles').weeklyResult).toEqual(opening.weeklyResult)
 expect(matchDayPlan({...source,owner:'another',practices:[],cards:[]},'singles').personalized).toBe(false)
})

it('keeps a Sunday review on Monday while leaving the weekly count and calendar private',()=>{
 const sunday={...loss(10),opponent:'Private opponent',venue:'Private club'}
 saved(saveFocus(sunday))
 const pending=plan([],[sunday])
 expect(pending.matchPlan).toMatchObject({step:'practice',date:sunday.match_date,skill:{id:'serve'}})
 expect(pending.next).toMatchObject({id:'serve-target-call',completed:0})
 expect(weekCalendarTarget(pending.next!)).not.toMatch(/review|opponent|club|singles/i)
 expect(JSON.stringify(pending.matchPlan)).not.toContain('Private')
 const monday=new Date(2027,0,11,12)
 expect(adaptiveWeek(tiqPlayer,[],monday,drillWeek(tiqPlayer,[],monday),[sunday],false).matchPlan?.step).toBe('practice')
 const later=new Date(2027,0,17,12)
 expect(adaptiveWeek(tiqPlayer,[],later,drillWeek(tiqPlayer,[],later),[sunday],false).matchPlan).toBeUndefined()
})

it('requires a completed drill on a later day in a compatible setting before advancing',()=>{
 const before=loss(11)
 saved(saveFocus(before))
 for(const row of [serve(11,6),serve(12,6,{context:'doubles'}),serve(12,6,{note:'Partial drill'}),
  serve(12,6,{playerUserId:'someone else'}),serve(16,6)]){
  expect(plan([row],[before]).matchPlan?.step).toBe('practice')
 }
 const practiced=plan([serve(12,8)],[before]).matchPlan
 expect(practiced).toMatchObject({step:'play',result:{day:'2027-01-12',clean:24,attempts:30}})
 expect(JSON.stringify(practiced)).not.toContain('Private practice note')
})

it('asks about the next matching format and only reports success after the player says so',()=>{
 const before=loss(11),after={...loss(14),opponent:'Private opponent'}
 const other={...loss(13),format:'doubles' as const}
 const week=()=>plan([serve(12,7)],[other,after,before])
 saved(saveFocus(before))
 const check=week().matchPlan
 expect(check).toMatchObject({step:'review',card:{id:after.id}})
 expect(JSON.stringify(check)).not.toContain('Private opponent')
 saved({...saveFocus(before),...saveFocus(after,{best:'serve'})})
 expect(week().matchPlan).toMatchObject({step:'held',day:after.match_date})
 saved({...saveFocus(before),...saveFocus(after,{work:'return'})})
 expect(week().matchPlan).toMatchObject({step:'practice',skill:{id:'return'}})
 expect(week().next?.id).toBe('return-depth-lane')
})

it('does not use superseded, incomplete, stale or ambiguous scorecard evidence',()=>{
 const copy={...loss(11),calendar_match_id:'court'}
 const after=loss(14)
 saved(saveFocus(copy))
 expect(plan([],[{...copy,id:'posted'},copy]).matchPlan).toBeUndefined()
 expect(plan([],[copy],true).matchPlan).toBeUndefined()
 expect(plan([],[{...copy,score:'3-6 3-6'}]).matchPlan).toBeUndefined()
 expect(plan([serve(12,6)],[copy,after,{...after,id:'other'}]).matchPlan).toBeUndefined()
 expect(plan([serve(14,6)],[copy,after]).matchPlan).toBeUndefined()
 const posted={...copy,id:'posted'}
 saved(saveFocus(posted))
 expect(plan([],[posted,copy]).matchPlan?.step).toBe('practice')
 saved({...saveFocus(copy),[takeawayKey(tiqPlayer,copy.id)]:'return-depth-lane'})
 expect(plan([],[copy]).matchPlan).toBeUndefined()
})

it('rotates the rest of the week and supplies valid calendar cues even without a previous practice',()=>{
 const picks=adaptiveWeek(tiqPlayer,[],now,drillWeek(tiqPlayer,[],now),[],false,{...tiqAnswers,net:1})
 expect(picks.next?.reason).toContain('Self-rated')
 expect(picks.next?.id).toBe('volley-ready-split')
 expect(picks.suggestions).toHaveLength(6)
 for(const pick of picks.suggestions)expect(readScorecardPractice({cardId:pick.id,target:weekCalendarTarget(pick)}).target).toBe(pick.target)
})
