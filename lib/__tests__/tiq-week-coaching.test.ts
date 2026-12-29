import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {developmentWeek,followupWeek,toggleWeekMode} from '../../mobile/src/tiq-development'
import {newDrillPractice,drillSessionNote} from '../../mobile/src/drill-playbook'
import {countedPractices,type CountedPractice} from '../../mobile/src/tiq-practice-progress'
import {monthCoaching} from '../../mobile/src/month-coaching'
import type {ReviewCard} from '../../mobile/src/tiq-match-review'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {tiqSkills,type TiqSkillId} from '../tiq-assessment-skills'
import {readPracticeBlock} from '../tiq-growth'

const today='2026-12-24',now=new Date(today+'T17:00:00'),owner='member'
function played(day:number,counts:number[],skill:TiqSkillId='serve',version:'control'|'pressure'='control',context='alone'){
 const card=LEVEL_UP_CARDS.find(c=>c.id===tiqSkills.find(s=>s.id===skill)!.drill.id)!
 const drill=newDrillPractice(card,version)!
 drill.results=counts.map(String)
 const completedAt=new Date(2026,11,day,10).toISOString()
 return countedPractices(owner,[{id:'practice-'+day,playerUserId:owner,cardId:card.id,drillTitle:card.title,
  context,completedAt,workType:'court',sharedWithCoach:false,focusId:card.id,focusTitle:card.title,elapsedSeconds:600,
  accessMode:'player_plus',rating:4,feeling:'ready',note:drillSessionNote(card,drill,'Private court note')}],now)[0]
}
const week=(...rows:CountedPractice[])=>developmentWeek(rows[0].skill.drill.id,'Private review',rows,today)!

describe('Weekly coaching',()=>{
 it('needs two separate recent days in the same setting, drill and difficulty',()=>{
  const good=played(23,[9,8,7])
  for(const other of [good,played(-6,[8,7,9]),played(22,[8,8,9],'net'),played(22,[9,8,9],'serve','pressure'),
    played(22,[7,8,8],'serve','control','partner')]){
   const draft=week(good,other)
   expect(draft.advice).toBeUndefined()
   expect(draft.target).toBe(25)
   expect(draft.mode).toBe('Build control')
  }
 })
 it('follows each playbook and resets the score when the player changes difficulty',()=>{
  for(const skill of tiqSkills){
   const threshold=skill.id==='movement'||skill.id==='rally'?8:7
   const reps=skill.id==='points'?2:3
   const score=(day:number,count:number)=>played(day,Array(reps).fill(count),skill.id,'control','partner')
   const next=week(score(19,threshold),score(21,threshold))
   expect(next.advice?.kind).toBe('advance')
   const tip=monthCoaching(score(21,threshold),score(19,threshold),undefined,today)
   expect(tip.version).toBe('pressure')
   expect(tip.reason).toContain(threshold+'/10')
   expect(monthCoaching(score(21,threshold),score(19,threshold-1),undefined,today).version).toBe('control')
   expect(next.previous).toBeUndefined()
   expect(next.block.target).toMatch(/^Add pressure · /)
   expect(next.block.target).not.toContain('Private')
   expect(readPracticeBlock(next.block)).toEqual(next.block)
   const original=toggleWeekMode(next)
   expect(original.block.target).not.toMatch(/^Add pressure/)
   expect(original.target).toBe(threshold*reps)
   expect(toggleWeekMode(original)).toEqual(next)
   expect(week(score(19,threshold-1),score(21,threshold)).mode).toBe('Build control')
  }
 })
 it('does not assign partner cues to a solo split-step session',()=>{
  const tip=monthCoaching(played(23,[9,8,8],'movement'),played(20,[9,9,9],'movement'),undefined,today)
  expect(tip.version).toBe('control')
  expect(tip.reason).toContain('needs a partner')
  const next=week(played(20,[9,9,9],'movement'),played(23,[9,8,8],'movement'))
  expect(next.advice?.kind).toBe('hold')
  expect(next.mode).toBe('Build control')
  expect(next.alternative).toBeUndefined()
 })
 it('recommends an easier setup on two low scores, and goes back to control after two low pressure sessions',()=>{
  const pressure=week(played(20,[4,4,4],'serve','pressure'),played(23,[6,4,4],'serve','pressure'))
  expect(pressure.advice?.kind).toBe('reset')
  expect(pressure.mode).toBe('Build control')
  expect(pressure.target).toBeUndefined()
  expect(pressure.steps[0].copy).toContain('service box')
  expect(toggleWeekMode(pressure).block.target).toContain('Add pressure')
  const control=week(played(20,[4,4,4]),played(23,[4,4,4]))
  expect(control.advice?.kind).toBe('simplify')
  expect(control.block.target).toContain('easier')
 })
 it('finds a recurring weak round, holds a falling total, and progresses a rising one',()=>{
  const same=week(played(19,[9,4,5]),played(21,[5,5,9]))
  expect(same.advice?.title).toContain('round 2')
  expect(same.target).toBe(19)
  const lower=week(played(18,[8,9,9]),played(20,[6,6,8]))
  expect(lower.target).toBe(lower.previous)
  expect(week(played(22,[6,8,9]),played(20,[7,6,6])).target).toBe(24)
 })
})

describe('Choosing the next focus',()=>{
 const values=new Map<string,string>()
 beforeEach(()=>{values.clear();vi.stubGlobal('localStorage',{getItem:(key:string)=>values.get(key)??null})})
 afterEach(()=>vi.unstubAllGlobals())
 function match(id:string,changes:Partial<ReviewCard>={},work='net'):ReviewCard{
  const card:ReviewCard={id,format:'singles',match_date:today,outcome:'Lost',score:'3-6 4-6',...changes}
  values.set('tiq:match-check:v1:'+owner+':'+id,JSON.stringify({match:[card.match_date,card.format,card.outcome,card.score].join('|'),work}))
  return card
 }
 const next=(...cards:ReviewCard[])=>followupWeek(owner,cards,[],today,'serve')!
 it('a single need, an invalidated note, a walkover, a duplicate, or an old match cannot redirect the plan',()=>{
  const first=match('1')
  for(const other of [first,match('2',{match_date:'2026-11-26'}),match('3',{score:'W/O'}),{...match('4'),score:'2-6 3-6'}]){
   expect(next(first,other).skill.id).toBe('serve')
  }
  expect(next(first,match('5')).skill.id).toBe('net')
  expect(followupWeek('other',[first,match('5')],[],today,'serve')?.skill.id).toBe('serve')
 })
 it('uses a score pattern when reviews disagree and prioritizes a recurring focus',()=>{
  const cards=[match('1',{},'net'),match('2',{},'movement'),match('3',{},'return')]
  expect(next(...cards).skill.id).toBe('rally')
  expect(next(...cards,match('4')).skill.id).toBe('net')
  const deciding=[match('5',{score:'4-6 6-2 4-6'},''),match('6',{score:'3-6 7-5 2-6'},'')]
  expect(next(...deciding).skill.id).toBe('points')
 })
})
