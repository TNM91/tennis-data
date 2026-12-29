import {afterEach,expect,it,vi} from 'vitest'
import {adaptiveWeek,weekCalendarTarget} from '../../mobile/src/adaptive-week'
import {drillWeek} from '../../mobile/src/weekly-drill-goal'
import {drillSessionNote,newDrillPractice} from '../../mobile/src/drill-playbook'
import {reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {reviewKey,takeawayKey} from '../../mobile/src/tiq-progress-keys'
import type {TrainingSession} from '../../mobile/src/level-up-data'
import {tiqPlayer,tiqAnswers} from '../../tests/fixtures/tiq-account-server'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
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

it('rotates the rest of the week and supplies valid calendar cues even without a previous practice',()=>{
 const picks=adaptiveWeek(tiqPlayer,[],now,drillWeek(tiqPlayer,[],now),[],false,{...tiqAnswers,net:1})
 expect(picks.next?.reason).toContain('Self-rated')
 expect(picks.next?.id).toBe('volley-ready-split')
 expect(picks.suggestions).toHaveLength(6)
 for(const pick of picks.suggestions)expect(readScorecardPractice({cardId:pick.id,target:weekCalendarTarget(pick)}).target).toBe(pick.target)
})
