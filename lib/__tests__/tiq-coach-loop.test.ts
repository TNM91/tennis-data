import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {coachMatchDraft,coachMatchProgress,matchPracticeCue,linkedDrills,matchFocusFields,sameDrill} from '../../mobile/src/tiq-coach-loop'
import type {ReviewCard} from '../../mobile/src/tiq-match-review'
import type {TrainingCoachWork} from '../../mobile/src/training-inbox-data'
import {tiqSkills} from '../tiq-assessment-skills'
import {requestedDrill,requestedDrillFields} from '../../mobile/src/coach-practice-request'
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
 it('compares rates by question on different days, with no deduction from wins or the check-in day',()=>{
  const before=[card('2026-12-08','serve','net'),card('2026-12-09','return','serve')]
  const sameDay=[card('2026-12-13','serve','net','x'),card('2026-12-13','serve','net','y')]
  const trend=(rows:ReviewCard[])=>coachMatchProgress(owner,[...before,card('2026-12-11'),...rows],today,'singles',drill)
  expect(trend([])?.trend).toBe('pending')
  expect(trend(sameDay)?.trend).toBe('early')
  expect(trend([...sameDay,card('2026-12-14')])?.trend).toBe('up')
  const after=[card('2026-12-14','return','serve'),card('2026-12-15','movement','serve')]
  expect(trend(after)?.trend).toBe('down')
  expect(trend([...after,...sameDay])?.trend).toBe('steady')
  const open=card('2026-12-16','serve','')
  expect(trend([open])?.after.missing).toBe(open)
  expect(trend([open])?.after.work).toBe('')
 })
 it('keeps conflicting strength and priority signals distinct and checks the full follow-up before offering a plan',()=>{
  const progress=coachMatchProgress(owner,[card('2026-12-08','net','return'),card('2026-12-09','return','net'),
   card('2026-12-12'),card('2026-12-13','net','serve')],today,'singles',drill)
  expect(progress?.trend).toBe('mixed')
  const body=coachMatchDraft('singles',drill,progress,['held','work'])
  const request=requestedDrill(body)!
  expect(request).toMatchObject({skill:{id:'serve'},format:'singles',followUp:true})
  expect(requestedDrillFields(request).instructions).toBe('Pick one big target for ten second serves. Call it before the toss and count how many land in.')
  expect(requestedDrill(body.replace('1 of 2','5 of 2'))).toBeUndefined()
  expect(requestedDrill(body+' extra')).toBeUndefined()
  expect(requestedDrill(body.replace('Needs work','Held up'))).toBeUndefined()
 })
 it('carries only recent, comparable evidence from an active coach into the right fixture',()=>{
  const rows=[card('2026-12-08','net','serve'),card('2026-12-10','return','serve'),
   card('2026-12-18'),card('2026-12-22')]
  const cue=matchPracticeCue(owner,rows,today,'singles','2026-12-25',work,[coach])
  expect(cue).toMatchObject({format:'singles',metric:'held',trend:'up',before:'0 of 2',after:'2 of 2'})
  expect(JSON.stringify(cue)).not.toMatch(/Private|Morgan|link-one|3-6/)
  const pick=(data=work,matches=rows,date=today)=>matchPracticeCue(owner,matches,today,'singles',date,data,[coach])
  expect(pick({...work,links:[{...work.links[0],status:'paused'}]})).toBeUndefined()
  expect(pick(work,rows.slice(1))).toBeUndefined()
  expect(pick(work,rows,'2026-12-31')).toBeUndefined()
  expect(pick(work,rows,'2026-12-23')).toBeUndefined()
  expect(matchPracticeCue(owner,rows,today,'singles',today,work,[coach],'2026-12-07')).toBeUndefined()
  expect(matchPracticeCue('other',rows,today,'singles',today,work,[coach])).toBeUndefined()
  expect(matchPracticeCue(owner,rows,today,'doubles',today,work,[coach])).toBeUndefined()
  const another={...work.assignments[0],id:'two',assignment:{...work.assignments[0].assignment,cardId:'return-depth-lane'}}
  expect(pick({...work,assignments:[...work.assignments,another]})).toBeUndefined()
 })
 it('does not split a tournament day at the sample limit or invent a baseline',()=>{
  const cards=[12,13,14,15,16,16].map((d,i)=>card('2026-12-'+d,'serve','net',String(i)))
  const progress=coachMatchProgress(owner,cards,today,'singles',drill)
  expect(progress?.after.held).toBe('4 of 4')
  expect(coachMatchDraft('singles',drill,progress,['held'])).toContain('Held up · 4 of 4 after')
 })
})
