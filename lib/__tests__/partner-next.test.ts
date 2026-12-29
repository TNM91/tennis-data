import {describe,expect,it} from 'vitest'
import type {PlayerCalendarItem} from '../player-calendar-items'
import type {PartnerSession} from '../partner-practice'
import type {PracticeSession} from '../practice-completion-contract'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {newDrillPractice,drillSessionNote} from '../../mobile/src/drill-playbook'
import {partnerNextDrill,partnerNextSeed,partnerNextHtml} from '../../mobile/src/partner-next'
import {partnerPractice,partnerMessage} from '../../mobile/src/weekly-practice-invite'

const now=new Date('2026-12-24T16:00:00Z')
const fixture=(cardId='crosscourt-consistency',results=['8','8','7'],mode:'control'|'pressure'='control')=>{
 const card=LEVEL_UP_CARDS.find(c=>c.id===cardId)!
 const practice=newDrillPractice(card,mode)!
 practice.results=results
 const saved:PracticeSession={id:'session',cardId,drillTitle:'Private title',rating:5,elapsedSeconds:600,completedAt:'2026-12-23T21:00:00Z',
  note:drillSessionNote(card,practice,'My private note','Practice target: Private goal')}
 const session:PartnerSession={id:'invite',myEvent:'mine',revision:'revision',date:'2026-12-23',time:'14:00',phase:'recap',cardId,
  shared:false,partnerShared:false,phone:true,muted:false,minutes:0}
 const item:PlayerCalendarItem={id:'mine',kind:'practice',date:session.date,time:session.time,title:'Sensitive title',location:'Private address · Court 9',
  availabilityStatus:'',recurrenceRule:'',createdAt:now.toISOString(),updatedAt:now.toISOString(),
  practiceFocus:{cardId:cardId as NonNullable<PlayerCalendarItem['practiceFocus']>['cardId'],target:'Private goal'},
  practiceCompletion:{state:'completed',sessionId:saved.id,completedAt:saved.completedAt}}
 return {saved,session,item}
}
describe('Next partner drill',()=>{
 it('uses the signed-in player’s full result and honors a personal retry even after a strong session',()=>{
  const {session,item,saved}=fixture()
  const pick=partnerNextDrill(session,item,saved)!
  expect(pick.focus.cardId).toBe(session.cardId)
  expect(pick.focus.target).toMatch(/^Add pressure · /)
  for(const goal of ['retry','close'] as const){
   const retry=partnerNextDrill(session,item,saved,goal)!
   expect(retry.mode).toBe('Revisit your goal')
   expect(retry.focus.target).not.toContain('Add pressure')
  }
  const other=fixture('crosscourt-consistency',['3','4','5'])
  expect(partnerNextDrill(session,item,other.saved)?.mode).toBe('Build control')
 })
 it('never uses a partial round, personal notes or a self-rating alone to increase difficulty',()=>{
  for(const results of [['10','',''],['9','9',''],['','','']]){
   const {session,item,saved}=fixture('return-depth-lane',results)
   expect(partnerNextDrill(session,item,saved,'met')?.mode).toBe('Build a baseline')
   expect(partnerNextDrill(session,item,{...saved,note:'Played well, 30/30. Private note'})?.mode).toBe('Build a baseline')
  }
 })
 it('carries a useful two-player exercise into the next week without leaking individual results',()=>{
  for(const [id,next] of [['return-depth-lane','30-30-pressure-game'],['crosscourt-consistency','30-30-pressure-game'],
   ['volley-ready-split','30-30-pressure-game'],['30-30-pressure-game','return-depth-lane'],['split-step-rhythm','volley-ready-split']]){
   const {session,item,saved}=fixture(id,id==='30-30-pressure-game'?['8','9']:['8','9','8'],'pressure')
   const pick=partnerNextDrill(session,item,saved)!
   expect(pick.focus.cardId).toBe(next)
   const seed=partnerNextSeed(session,now)
   expect(seed).toEqual({date:'2026-12-30',time:'14:00',location:''})
   const draft={...item,...seed,practiceCompletion:undefined,practiceFocus:pick.focus,title:pick.title}
   expect(partnerMessage(partnerPractice(draft,now)!,true)).not.toMatch(/Private|Sensitive|Court 9|\/10|\/30|Add pressure/)
   expect(partnerNextHtml(pick,undefined,false,true)).not.toMatch(/Private goal|private note|Private address|Sensitive/)
  }
 })
 it('ignores a stale or missing completion and never selects someone else’s exact-time practice',()=>{
  const {session,item,saved}=fixture()
  for(const change of [{myEvent:'other'},{time:''},{date:'2026-12-24'},{cardId:'return-depth-lane'}])
   expect(partnerNextDrill({...session,...change},item,saved)).toBeUndefined()
  expect(partnerNextDrill(session,item,{...saved,id:'other'})).toBeUndefined()
  expect(partnerNextDrill(session,{...item,practiceCompletion:{state:'unavailable'}},saved)).toBeUndefined()
  expect(partnerNextDrill(session,{...item,practiceCompletion:{state:'changed',sessionId:saved.id,completedAt:saved.completedAt}},saved)).toBeUndefined()
  expect(partnerNextDrill(session,{...item,practiceCompletion:undefined},saved)).toBeUndefined()
  expect(partnerNextSeed({...session,clubId:'vetta-west'},now).location).toContain('Vetta West')
 })
})
