import {it,expect,vi} from 'vitest'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {tiqSkills} from '../tiq-assessment-skills'
import {drillSessionNote,newDrillPractice} from '../../mobile/src/drill-playbook'
import type {TrainingSession} from '../../mobile/src/level-up-data'
import {developmentProgress,developmentStore,planStagesFrom,type DevelopmentPlan} from '../../mobile/src/development-plan'
import {developmentKey} from '../../mobile/src/tiq-progress-keys'
import {clearMonthlyGoal} from '../../mobile/src/monthly-goal'

const at=(offset:number,hour=12)=>new Date(2026,11,20+offset,hour)
const plan:DevelopmentPlan={start:'2026-12-20',startedAt:at(0,9).getTime(),pace:2,skill:'serve'}
function saved(day:number,score='8',mode:'control'|'pressure'='control',extra:Partial<TrainingSession>={}):TrainingSession{
 const card=LEVEL_UP_CARDS.find(c=>c.id===(extra.cardId??'serve-target-call'))!
 const practice=newDrillPractice(card,mode)!
 const results=practice.results.map(()=>score)
 return {id:String(day),playerUserId:'alice',cardId:card.id,focusId:card.id,focusTitle:card.title,drillTitle:card.title,
  rating:2,note:drillSessionNote(card,{...practice,results},'Private note'),elapsedSeconds:300,completedAt:at(day).toISOString(),
  context:'partner',feeling:'ready',accessMode:'player_plus',sharedWithCoach:false,workType:'court',...extra}
}
const progress=(rows:TrainingSession[],day=0)=>developmentProgress(plan,'alice',rows,at(day,17),new Map())

it('covers four seven-day periods and a two-day retest over the year boundary',()=>{
 expect(planStagesFrom(plan.start).map(s=>[s.from,s.to])).toEqual([
  ['2026-12-20','2026-12-26'],['2026-12-27','2027-01-02'],['2027-01-03','2027-01-09'],
  ['2027-01-10','2027-01-16'],['2027-01-17','2027-01-18']
 ])
 expect(progress([],6)).toMatchObject({stage:0,day:7})
 expect(progress([],7)).toMatchObject({stage:1,day:8})
 expect(progress([],29)).toMatchObject({stage:4,day:30})
 expect(progress([],30)).toMatchObject({stage:-1,next:null})
 expect(progress([],-1).next).toBeNull()
 expect(planStagesFrom('2028-02-28')[0].to).toBe('2028-03-05')
})

it('counts only distinct focus days with full rounds saved by the owner after starting',()=>{
 const card=LEVEL_UP_CARDS.find(c=>c.id==='serve-target-call')!
 const partial=drillSessionNote(card,{...newDrillPractice(card,'control')!,results:['8','','6']},'')
 const rows=[saved(0,'7','control',{completedAt:at(0,8).toISOString()}),saved(1,'7','control',{note:partial}),
  saved(2,'8','control',{playerUserId:'bob'}),saved(3,'8','control',{cardId:'return-depth-lane'}),
  saved(4),saved(4,'5','control',{id:'twice'}),saved(5,'6','control',{id:'4'}),saved(6)]
 const result=progress(rows,5)
 expect(result.current).toMatchObject({days:1,met:false})
 expect(result.first?.date).toBe('2026-12-24')
 expect(result.latest?.date).toBe('2026-12-24')
})

it('uses the saved target, pressure reset and a complementary drill after the goal',()=>{
 expect(progress([]).next).toMatchObject({version:'control',id:'serve-target-call'})
 expect(progress([saved(0)]).next).toMatchObject({version:'pressure',id:'serve-target-call'})
 expect(developmentProgress(plan,'alice',[saved(0)],at(0,17),new Map([['0','retry']])).next?.version).toBe('control')
 const rows=[saved(0,'3','pressure'),saved(1,'4','pressure')]
 expect(progress(rows,1)).toMatchObject({current:{met:true},next:{extra:true,id:'30-30-pressure-game'}})
 expect(progress(rows,7)).toMatchObject({current:{days:0},met:1,next:{version:'control',extra:false}})
})

it('supports each TiQ skill and offers a schedulable target for its companion',()=>{
 for(const skill of tiqSkills){
  const session=saved(0,'8','control',{cardId:skill.drill.id})
  const result=developmentProgress({...plan,skill:skill.id,pace:1},'alice',[session],at(0,16))
  expect(result.current?.met,skill.id).toBe(true)
  expect(result.next?.id).not.toBe(skill.drill.id)
  expect(result.next?.target).toBeTruthy()
 }
})

it('compares the opening run only with a matching retest in the final two days',()=>{
 const rows=[saved(29,'10'),saved(28,'7','control',{context:'alone'}),saved(25,'5'),saved(0,'6'),saved(28,'8','pressure',{id:'p'})]
 const waiting=progress(rows,28)
 expect(waiting.next).toMatchObject({version:'control',extra:false})
 expect(waiting.retest).toBeUndefined()
 const complete=progress(rows,30)
 expect(complete.next).toBeNull()
 expect(complete.first?.result.clean).toBe(18)
 expect(complete.retest?.result.clean).toBe(30)
 const noBaseline=progress([saved(28)],29)
 expect(noBaseline.retest).toBeUndefined()
 expect(noBaseline.finalRun?.date).toBe('2027-01-17')
 expect(noBaseline.next).toBeNull()
 expect(progress(Array(80).fill(saved(0)),29).first).toBeUndefined()
})

it('keeps the start date and pace private to the device account and rejects stale or invalid writes',()=>{
 const values=new Map<string,string>()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,s:string)=>values.set(k,s),removeItem:(k:string)=>values.delete(k)})
 try{
  const stale=developmentStore('alice'),fresh=developmentStore('alice')
  expect(fresh.update({...plan,pace:0})).toBe(false)
  expect(fresh.update({...plan,start:'2026-02-30'})).toBe(false)
  expect(fresh.update(plan)).toBe(true)
  expect(stale.update(null)).toBe(false)
  expect(developmentStore('alice').plan).toEqual(plan)
  expect(developmentStore('bob').plan).toBeNull()
  values.set(developmentKey('bob'),'{')
  expect(developmentStore('bob').plan).toBeNull()
  clearMonthlyGoal('alice')
  expect(developmentStore('alice').plan).toBeNull()
  expect(values.has(developmentKey('bob'))).toBe(true)
  vi.stubGlobal('localStorage',{getItem:()=>{throw Error()}})
  expect(developmentStore('alice').update(plan)).toBe(false)
 }finally{vi.unstubAllGlobals()}
})
