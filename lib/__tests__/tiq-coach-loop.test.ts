import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {coachMatchDraft,coachMatchProgress,linkedDrills,matchFocusFields,sameDrill} from '../../mobile/src/tiq-coach-loop'
import type {ReviewCard} from '../../mobile/src/tiq-match-review'
import type {TrainingCoachWork} from '../../mobile/src/training-inbox-data'
import {tiqSkills} from '../tiq-assessment-skills'
import {readCoachCreate} from '../native-coach-contract'

const owner='player',today='2026-12-24',updatedAt='2026-12-11T16:00:00Z'
const coach={id:'link-one',name:'Morgan Courts',updatedAt}
const check={recap:'Private recap',completedAt:updatedAt}
const work:TrainingCoachWork={links:[{id:coach.id,status:'active',identitySlug:''}],
 assignments:[{studentLinkId:coach.id,status:'completed',id:'test',title:'Private target',focus:'Private note',dueDate:null,
  assignment:{cardId:'serve-target-call',playerCheckIn:check},updatedAt}]}
const drill=linkedDrills(work,[coach],today)[0]
const store=new Map<string,string>()
function card(day:string,best='serve',need='net',id=day,format:ReviewCard['format']='singles'):ReviewCard{
 const score='3-6 3-6',outcome='Lost'
 store.set('tiq:match-check:v1:'+owner+':'+id,JSON.stringify({match:[day,format,outcome,score].join('|'),best,work:need}))
 return {id,match_date:day,score,outcome,format}
}
beforeEach(()=>{store.clear();vi.stubGlobal('localStorage',{getItem:(key:string)=>store.get(key)??null})})
afterEach(()=>vi.unstubAllGlobals())

describe('Coach Match Day priorities',()=>{
 it('preserves an exact drill through assignment review and lets the coach customize the wording',()=>{
  for(const skill of tiqSkills){
   const fields=matchFocusFields(skill.id,new Date(today+'T11:00:00'))
   const draft=readCoachCreate({...fields,title:'Next match',kind:'assignment',status:'assigned',student:coach.id,
    id:'11111111-1111-4111-8111-111111111111',expectedUpdatedAt:updatedAt})
   expect(draft).toMatchObject({assessmentDrill:skill.id,dueDate:'2026-12-31',title:'Next match'})
  }
  expect(matchFocusFields('unknown')).toBeUndefined()
 })
 it('excludes paused, missing, ambiguous and stale connections',()=>{
  expect(linkedDrills(work,[],today)).toEqual([])
  expect(linkedDrills(work,[coach,{...coach,id:'other',name:' MORGAN courts '}],today)).toEqual([])
  expect(linkedDrills({...work,links:[{...work.links[0],status:'paused'}]},[coach],today)).toEqual([])
  expect(sameDrill(drill,{...drill,coach:{...coach,updatedAt:'changed'}})).toBe(false)
  expect(sameDrill(drill,{...drill,row:{...drill.row,id:'changed'}})).toBe(false)
  expect(sameDrill(drill,linkedDrills(work,[coach],today)[0])).toBe(true)
 })
 it('requires a structured drill and an actual check-in before comparing results',()=>{
  const assigned={...work.assignments[0],status:'assigned' as const,assignment:{cardId:'serve-target-call'}}
  const assignments=[assigned,{...assigned,id:'fake',assignment:{detail:'Serve Target Call'}},
   {...assigned,id:'pack',assignment:{...assigned.assignment,levelUpPack:{}}},
   {...assigned,id:'no-check',status:'completed' as const}]
  const list=linkedDrills({...work,assignments},[coach],today)
  expect(list).toHaveLength(1)
  expect(coachMatchProgress(owner,[],today,'singles',list[0])).toBeUndefined()
  expect(linkedDrills(work,[coach],'2026-12-10')).toEqual([])
  expect(linkedDrills(work,[coach],'2027-03-11')).toEqual([])
 })
 it('counts explicit answers on each side of check-in once and drafts only selected totals',()=>{
  const one=card('2026-12-12')
  const cards=[card('2026-12-01','net','serve'),card('2026-12-11'),one,one,card('2026-12-13','serve','serve'),
   card('2026-12-14','','movement'),card('2026-12-15','net','serve','d','doubles'),card('2026-12-25'),
   card('2026-11-12'),{...card('2026-12-18'),score:'6-2 6-3'}]
  const progress=coachMatchProgress(owner,cards,today,'singles',drill)
  expect(progress).toMatchObject({before:{held:'0 of 1',work:'1 of 1'},after:{held:'1 of 1',work:'0 of 2'}})
  expect(coachMatchDraft('singles',drill,progress,[])).toBe('')
  const text=coachMatchDraft('singles',drill,progress,['held','hidden','held'])
  expect(text.split('\n')).toHaveLength(4)
  expect(text).toContain('Held up · 0 of 1 before, 1 of 1 after')
  expect(text).not.toMatch(/Needs work|Private|2026|Morgan|3-6|link-one/)
  expect(coachMatchProgress('other',cards,today,'singles',drill)?.highlights).toEqual([])
 })
 it('does not split a tournament day at the sample limit or invent a baseline',()=>{
  const cards=[12,13,14,15,16,16].map((d,i)=>card('2026-12-'+d,'serve','net',String(i)))
  const progress=coachMatchProgress(owner,cards,today,'singles',drill)
  expect(progress?.after.held).toBe('4 of 4')
  expect(coachMatchDraft('singles',drill,progress,['held'])).toContain('Held up · 4 of 4 after')
 })
})
