import {expect,it} from 'vitest'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {readScorecardPractice} from '../level-up/scorecard-practice'
import {practiceCardForTarget,weekSwaps,type PlanDrill} from '../../mobile/src/weekly-drill-swap'
import {drillDoseSummaryHtml,drillSessionNote,newDrillPractice,drillTally} from '../../mobile/src/drill-playbook'
import {readDrillEvidence} from '../../mobile/src/drill-progress'
import {drillCourtGuideHtml} from '../../mobile/src/drill-court'
import {countedPractices} from '../../mobile/src/tiq-practice-progress'
import type {TrainingSession} from '../../mobile/src/level-up-data'

const pick=(id:string,pressure=false):PlanDrill=>({id,pressure,reason:'Private result',target:'Private cue',tip:'Private review'})
const serve=pick('serve-target-call')
const all=pick('other')
const movement=pick('split-step-rhythm',true)

it('ranks same-skill replacements first and filters out other plans, coach work and bookings',()=>{
 const full=weekSwaps(serve,[pick('return-depth-lane'),movement],new Set(),'any',false)
 expect(full[0]).toMatchObject({id:'serve-target-ladder',sameFocus:true})
 expect(full.find(s=>s.id===serve.id)).toBeUndefined()
 const reserved=new Set(['serve-target-ladder','volley-ready-split','wall-rally-rhythm'])
 const rest=weekSwaps(serve,[],reserved,'any',false)
 expect(rest.every(x=>!reserved.has(x.id)&&x.id!==serve.id)).toBe(true)
 expect(weekSwaps(serve,[],reserved,'wall',true)).toEqual([])
 expect(weekSwaps(serve,[],reserved,'any',true)[0]).toMatchObject({id:serve.id,short:true})
})

it('offers only realistic setups and falls back to control when pressure needs a partner',()=>{
 for(const length of [false,true]){
  const choices=weekSwaps(all,[movement],new Set(),'home',length)
  expect(choices).toHaveLength(1)
  expect(choices[0]).toMatchObject({id:movement.id,pressure:false})
  expect(choices[0].target).not.toContain('Add pressure')
  expect(weekSwaps(all,[],new Set(),'group',length).map(c=>c.id)).toEqual(['doubles-return-first-move'])
  const partners=weekSwaps(all,[],new Set(),'partner',length)
  expect(partners.length).toBeGreaterThan(1)
  for(const option of partners)expect(LEVEL_UP_CARDS.find(c=>c.id===option.id)?.playbook?.players).toBe(2)
  expect(partners.some(o=>o.id==='30-30-pressure-game')).toBe(!length)
 }
})

it('uses only valid private Calendar targets and carries the correct mode without previous notes',()=>{
 const pressure=[pick('serve-target-call',true)]
 const full=weekSwaps(all,pressure,new Set(),'any',false)
 expect(full).toHaveLength(9)
 expect(full[0].target).toMatch(/^Add pressure · /)
 const quick=weekSwaps(all,pressure,new Set(),'any',true)
 expect(quick).toHaveLength(8)
 for(const option of [...full,...quick]){
  const focus=readScorecardPractice({cardId:option.id,target:option.target})
  expect(focus.target).not.toMatch(/Private|review/)
  const original=LEVEL_UP_CARDS.find(c=>c.id===focus.cardId)!
  const card=practiceCardForTarget(original,focus.target)
  if(!option.short){expect(card).toBe(original);continue}
  expect(option.pressure).toBe(false)
  expect(weekSwaps(option,[],new Set(),'any',true).find(s=>s.id===option.id)).toBeUndefined()
  expect(card.durationMinutes).toBe(5)
  expect(original.durationMinutes).toBe(10)
  expect(card.playbook?.versions[0].rounds).toBe(1)
  expect(card.playbook?.versions[0].steps.join(' ')).not.toMatch(/three rounds|second round/i)
  expect(original.playbook!.versions[0].rounds).toBeGreaterThan(1)
  expect(practiceCardForTarget(original,focus.target+' changed')).toBe(original)
  expect(practiceCardForTarget(original,'5 min · One round. Custom cue')).toBe(original)
 }
})

it('records just one real round and never advances the player from a short practice',()=>{
 const choice=weekSwaps(all,[],new Set(),'wall',true)[0]
 const original=LEVEL_UP_CARDS.find(c=>c.id===choice.id)!
 const card=practiceCardForTarget(original,choice.target)
 const practice=newDrillPractice(card)!
 expect(drillDoseSummaryHtml(card,practice)).toContain('1 round · 10 reps')
 expect(drillCourtGuideHtml(card,practice,0)).toContain('1 round · 10 reps')
 expect(practice.results).toEqual([''])
 practice.results[0]='10'
 expect(drillTally(card,practice)).toContain('Round recorded · 10/10')
 const row:TrainingSession={id:'one',playerUserId:'player',cardId:card.id,focusId:card.id,
  focusTitle:card.title,drillTitle:card.title,rating:4,note:drillSessionNote(card,practice,'','Practice target: '+choice.target),
  elapsedSeconds:270,completedAt:new Date(2027,0,5,12).toISOString(),context:'alone',feeling:'ready',
  accessMode:'player_plus',sharedWithCoach:false,workType:'court'}
 expect(readDrillEvidence(original,row)).toMatchObject({clean:10,attempts:10,rounds:3,recorded:1})
 expect(countedPractices('player',[row],new Date(2027,0,6))).toEqual([])
})
