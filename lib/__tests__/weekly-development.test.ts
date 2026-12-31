import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {tiqSkills} from '../tiq-assessment-skills'
import {readScorecardPractice} from '../level-up/scorecard-practice'
import {reviewKey} from '../../mobile/src/tiq-progress-keys'
import {reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import type {CountedPractice} from '../../mobile/src/tiq-practice-progress'
import {weekReport,weekPractice,weeklyExercise,weekGain,coachHighlights,coachDraft} from '../../mobile/src/tiq-week-report'
import {weeklyDrillReport} from '../../mobile/src/tiq-practice-impact'
import {developmentWeek} from '../../mobile/src/tiq-development'

const owner='player',today='2026-12-24',store=new Map<string,string>()
beforeEach(()=>{
 store.clear()
 vi.stubGlobal('localStorage',{getItem:(key:string)=>store.get(key)??null})
})
afterEach(()=>vi.unstubAllGlobals())
const card=(day:number,best='',work='',detail='',id=String(day),format:ReviewCard['format']='singles')=>{
 const match:ReviewCard={id,match_date:'2026-12-'+day,format,score:'3-6 3-6',outcome:'Lost',opponent:'Private opponent'}
 store.set(reviewKey(owner,id),JSON.stringify({match:reviewFingerprint(match),best,work,detail}))
 return match
}
const report=(...rows:ReviewCard[])=>weekReport(owner,rows,today,'singles')
const practice=(day:number,clean=21,context='alone'):CountedPractice=>({
 sessionId:'rep-'+day,day:'2026-12-'+day,context,skill:tiqSkills.find(s=>s.id==='serve')!,
 time:Date.parse('2026-12-'+day+'T16:00:00Z'),
 result:{version:'control',label:'Build control',counts:[7,7,clean-14],clean,attempts:30,recorded:3,rounds:3,percent:Math.round(clean*100/30)}
})

it('summarizes the current skill answers separately from match outcome and lifetime form',()=>{
 const latest=card(24,'serve','return','return/work/late')
 const data=report(card(17,'net','serve'),card(20,'return','serve'),latest,card(18,'serve','return'),latest,
  card(26,'points','serve'),card(21,'movement','serve','','other','doubles'))
 expect(data.reviewed).toBe(3)
 expect(data.week.wins).toBe(0)
 expect(data.kept).toMatchObject({skill:{id:'serve'},count:2,match:latest})
 expect(data.workOn).toMatchObject({skill:{id:'return'},count:2,match:latest})
 expect(data.detail?.label).toBe('Late contact')
 expect(data.priority?.id).toBe('return')
 expect(report(card(24,'serve'),card(20,'net','serve')).workOn).toBeUndefined()
})
it('ignores stale or mixed reviews and avoids guessed links on a doubleheader',()=>{
 const first=card(24,'return','serve','serve/work/toss')
 expect(report({...first,score:'6-3 6-3'}).detail).toBeUndefined()
 expect(weekReport('other',[first],today,'singles').workOn).toBeUndefined()
 const mixed=report(first,card(24,'serve','return','','other'))
 expect(mixed.kept).toBeUndefined()
 expect(mixed.workOn).toBeUndefined()
 expect(mixed.priority).toBeUndefined()
 const two=report(first,card(24,'return','serve','serve/work/aim','second'))
 expect(two.workOn?.count).toBe(2)
 expect(two.workOn?.match).toBeUndefined()
 expect(two.detail).toBeUndefined()
 expect(report(card(22,'rally','rally')).reviewed).toBe(0)
 expect(report().priority).toBeUndefined()
})
it('carries a private debrief into the drill, editable plan and calendar until a later compatible session',()=>{
 const data=report(card(23,'return','serve','serve/work/toss'))
 const reps=[practice(22,23),practice(21,22)]
 const recommendation=weeklyExercise(data,weekPractice(data,reps))!
 const plan=developmentWeek(data.priority!.drill.id,data.reason,reps,today,recommendation.target)!
 expect(plan.mode).toBe('Build control')
 expect(plan.block.target).toContain('Catch three tosses')
 expect(plan.steps[1].copy).toBe(plan.block.target)
 expect(readScorecardPractice({cardId:plan.skill.drill.id,target:plan.block.target}).target).toBe(plan.block.target)
 expect(weeklyExercise(data,weekPractice(data,[practice(23)]))).toMatchObject({label:'Toss'})
 expect(weeklyExercise(data,weekPractice(data,[practice(24,18,'doubles')]))).toBeDefined()
 expect(weeklyExercise(data,weekPractice(data,[practice(24)]))).toBeUndefined()
 expect(developmentWeek(plan.skill.drill.id,data.reason,reps,today)?.mode).toBe('Add pressure')
 const allowed=coachHighlights(data,weekPractice(data,reps))
 expect(coachDraft(data,allowed,allowed.map(item=>item.id))).not.toMatch(/toss|private opponent|serve\/work/i)
})
it('only shows a positive comparison for equivalent completed drills in adjacent weeks',()=>{
 const data=report()
 const gain=(...rows:CountedPractice[])=>weekGain(weeklyDrillReport(owner,[],rows,data).drills)
 expect(gain(practice(24,24),practice(15,18))).toMatchObject({from:60,to:80})
 expect(gain(practice(24,24),practice(15,18,'partner'))).toBeUndefined()
 expect(gain(practice(24,24),practice(15,18,'doubles'))).toBeUndefined()
 expect(gain(practice(24,18),practice(15,24))).toBeUndefined()
 expect(gain(practice(24,24),practice(15,24))).toBeUndefined()
 expect(gain(practice(24,24))).toBeUndefined()
 expect(gain(practice(24,24),practice(10,18))).toBeUndefined()
})
