import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {matchDayPlan} from '../../mobile/src/tiq-game-plan'
import {readMatchFocus,saveMatchFocus} from '../../mobile/src/tiq-match-focus'
import {clearMonthlyGoal} from '../../mobile/src/monthly-goal'
import type {ReviewCard} from '../../mobile/src/tiq-match-review'
import {countedPractices} from '../../mobile/src/tiq-practice-progress'
import {tiqSkills} from '../tiq-assessment-skills'

const owner='player',today='2026-12-24',store=new Map<string,string>()
const card=(id:string,changes:Partial<ReviewCard>={}):ReviewCard=>({
 id,format:'doubles',match_date:'2026-12-22',score:'6-4 6-3',outcome:'Won',...changes
})
function review(c:ReviewCard,work:string){
 const match=[c.match_date,c.format,c.outcome,c.score].join('|')
 store.set('tiq:match-check:v1:'+owner+':'+c.id,JSON.stringify({match,work}))
 return c
}
const source={owner,today,cards:[] as ReviewCard[],takeaway:()=>null}
beforeEach(()=>{
 store.clear()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)})
})
afterEach(()=>vi.unstubAllGlobals())

describe('Match Day coaching',()=>{
 it('gives each skill three distinct priorities, a warm-up and an appropriate drill in each format',()=>{
  for(const skill of tiqSkills){
   const singles=matchDayPlan(source,'singles',skill.id),doubles=matchDayPlan(source,'doubles',skill.id)
   for(const plan of [singles,doubles]){
    expect(new Set(plan.priorities.map(p=>p.cue)).size).toBe(3)
    expect(plan.drillId).toBe(skill.drill.id)
    expect(plan.warm.length).toBeGreaterThan(20)
   }
   expect(singles.priorities.map(p=>p.cue).join(' ')).not.toContain('partner')
   expect(doubles.priorities[1].label).toBe('With your partner')
  }
  expect(store.size).toBe(0)
 })
 it('prioritizes an explicit choice over the saved focus, a takeaway and repeated feedback',()=>{
  const cards=[review(card('a'),'net'),review(card('b'),'net'),review(card('c',{format:'singles'}),'serve')]
  const input={...source,cards}
  expect(matchDayPlan(input,'singles').skill.id).toBe('serve')
  expect(matchDayPlan(input,'doubles').reason).toContain('2 matches')
  const chosen={...input,takeaway:()=> 'doubles-return-first-move'}
  expect(matchDayPlan(chosen,'doubles').drillId).toBe('doubles-return-first-move')
  expect(matchDayPlan(chosen,'singles').drillId).toBe('serve-target-call')
  expect(saveMatchFocus(owner,today,'doubles','points')).toBe(true)
  expect(matchDayPlan(chosen,'doubles').skill.id).toBe('points')
  expect(matchDayPlan(chosen,'doubles','movement').skill.id).toBe('movement')
  expect(readMatchFocus(owner,today,'doubles')?.id).toBe('points')
 })
 it('skips stale, future, duplicate, unplayed and corrected match evidence',()=>{
  const first=review(card('one'),'net')
  const cards=[first,first,review(card('old',{match_date:'2026-11-26'}),'net'),review(card('tomorrow',{match_date:'2026-12-25'}),'net'),
   review(card('unplayed',{score:'W/O'}),'net'),{...review(card('edited'),'net'),score:'6-3 6-4'}]
  expect(matchDayPlan({...source,cards},'doubles').reason).toBe('From your latest review')
  expect(matchDayPlan({...source,cards:cards.slice(2)},'doubles').skill.id).toBe('return')
 })
 it('uses match patterns and complete drills while respecting the selected format',()=>{
  const cards=[card('one',{score:'6-4 2-6 3-6',outcome:'Lost'}),card('two',{score:'4-6 6-2 2-6',outcome:'Lost'})]
  const practices=countedPractices(owner,[{id:'id',drillTitle:'Serve Target Call',cardId:'serve-target-call',playerUserId:owner,focusId:'serve',focusTitle:'Serve',
   completedAt:'2026-12-20T10:00:00Z',elapsedSeconds:600,context:'singles',sharedWithCoach:false,rating:3,accessMode:'player_plus',workType:'court',feeling:'ready',
   note:'Build control · Serves on target: R1 7/10; R2 8/10; R3 6/10. Total 21/30.'}],new Date(today+'T14:00:00'))
  expect(matchDayPlan({...source,cards,practices},'doubles').skill.id).toBe('points')
  expect(matchDayPlan({...source,cards,practices},'singles').practice?.result.clean).toBe(21)
  expect(matchDayPlan({...source,practices},'doubles').practice).toBeUndefined()
 })
})
describe('Private day and format prompts',()=>{
 it('isolates accounts, days and formats and clears only the requested prompt',()=>{
  saveMatchFocus(owner,today,'doubles','serve')
  saveMatchFocus(owner,today,'singles','rally')
  expect(readMatchFocus('other',today,'singles')).toBeUndefined()
  expect(readMatchFocus(owner,'2026-12-25','singles')).toBeUndefined()
  saveMatchFocus(owner,today,'singles',null)
  expect(readMatchFocus(owner,today,'singles')).toBeUndefined()
  expect(readMatchFocus(owner,today,'doubles')?.id).toBe('serve')
  saveMatchFocus('other',today,'doubles','points')
  clearMonthlyGoal(owner)
  expect(readMatchFocus(owner,today,'doubles')).toBeUndefined()
  expect(readMatchFocus('other',today,'doubles')?.id).toBe('points')
 })
 it('bounds retention and only stores the day, format and skill',()=>{
  for(let day=10;day<=24;day++)saveMatchFocus(owner,'2026-12-'+day,'singles','net')
  expect(readMatchFocus(owner,'2026-12-10','singles')).toBeUndefined()
  const values=JSON.parse([...store.values()][0])
  expect(values).toHaveLength(14)
  expect(values[13]).toEqual({day:today,format:'singles',skill:'net'})
  expect(saveMatchFocus(owner,'2026-02-31','singles','net')).toBe(false)
 })
 it('remains usable if device storage is blocked',()=>{
  vi.stubGlobal('localStorage',{getItem:()=>{throw Error()}})
  expect(saveMatchFocus(owner,today,'doubles','net')).toBe(false)
  expect(matchDayPlan(source,'doubles','net').skill.id).toBe('net')
  expect(readMatchFocus(owner,today,'doubles')).toBeUndefined()
 })
})
