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
function review(c:ReviewCard,work:string,best?:string){
 const match=[c.match_date,c.format,c.outcome,c.score].join('|')
 store.set('tiq:match-check:v1:'+owner+':'+c.id,JSON.stringify({match,work,best}))
 return c
}
const source={owner,today,cards:[] as ReviewCard[],takeaway:()=>null}
it('keeps a last-match reminder scoped to the right format and avoids guessing between same-day results',()=>{
 const d=review(card('latest'),'net')
 const input={...source,cards:[d]}
 expect(matchDayPlan(input,'doubles').lastLook).toMatchObject({day:d.match_date,skill:'Net play',aim:'Needs work'})
 expect(matchDayPlan(input,'singles').lastLook).toBeUndefined()
 expect(matchDayPlan({...input,cards:[d,card('same-day')]},'doubles').lastLook).toBeUndefined()
 expect(matchDayPlan({...input,cards:[{...d,score:'6-0 6-0'}]},'doubles').lastLook).toBeUndefined()
})
beforeEach(()=>{
 store.clear()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)})
})
afterEach(()=>vi.unstubAllGlobals())

describe('Match Day coaching',()=>{
 it('requires a distinct strength on multiple days and uses the matching format and account',()=>{
  const first=review(card('first'),'return','serve')
  const second=review(card('second',{match_date:'2026-11-04'}),'net','serve')
  const third=review(card('third',{match_date:'2026-11-14'}),'net','return')
  const singles=review(card('single',{format:'singles'}),'rally','net')
  const old=review(card('old',{match_date:'2026-09-25'}),'movement','net')
  const input={...source,cards:[first,first,second,third,singles,old]}
  const plan=matchDayPlan(input,'doubles')
  expect(plan.advantage).toMatchObject({hits:2,total:3,skill:{id:'serve'}})
  expect(plan.advantage?.cue).toContain('partner')
  expect(plan.skill.id).toBe('return')
  expect(matchDayPlan(input,'doubles','serve')).toMatchObject({original:'return',drillTitle:'Serve Target Call'})
  expect(matchDayPlan(input,'singles').advantage).toBeUndefined()
  expect(matchDayPlan({...input,owner:'another'},'doubles').advantage).toBeUndefined()
  expect(matchDayPlan({...source,cards:[first,{...second,score:'6-0 6-0'},third]},'doubles').advantage).toBeUndefined()
  const sameDay=[first,review(card('a'),'net','serve'),review(card('b'),'movement','serve')]
  expect(matchDayPlan({...source,cards:sameDay},'doubles').advantage).toBeUndefined()
 })
 it('can use an established focus when the most recent scorecards have no suggestion',()=>{
  const cards=['01','02','03'].map(day=>review(card(day,{match_date:'2026-11-'+day}),'net','movement'))
  expect(matchDayPlan({...source,cards},'doubles')).toMatchObject({skill:{id:'net'},advantage:{skill:{id:'movement'}},reason:'Recurring focus in Tennis DNA'})
  const mixed=review(card('mixed'),'serve','serve')
  expect(matchDayPlan({...source,cards:[mixed]},'doubles')).toMatchObject({skill:{id:'return'},advantage:undefined})
  expect(matchDayPlan({...source,cards:[mixed,...cards]},'doubles').advantage?.total).toBe(3)
  const conflicting=[...cards,review(card('f1'),'movement','net'),review(card('f2',{match_date:'2026-12-21'}),'movement','net'),
   review(card('f3',{match_date:'2026-12-20'}),'movement','return'),review(card('f4',{match_date:'2026-12-19'}),'movement','rally')]
  expect(matchDayPlan({...source,cards:conflicting},'doubles').advantage).toBeUndefined()
 })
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
  const first=review(card('singles',{format:'singles'}),'return','serve')
  const input={...source,practices,cards:[first]}
  expect(matchDayPlan(input,'singles','serve').followUp).toEqual({day:first.match_date,answer:'Held up'})
  expect(matchDayPlan(input,'singles','movement').followUp).toBeUndefined()
  const ambiguous={...input,cards:[first,{...first,id:'same-day'}]}
  expect(matchDayPlan(ambiguous,'singles','serve').followUp).toBeUndefined()
  const custom=matchDayPlan({...input,takeaway:()=> 'serve-target-ladder'},'singles')
  expect(custom).toMatchObject({drillId:'serve-target-ladder',practice:undefined,followUp:undefined})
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
