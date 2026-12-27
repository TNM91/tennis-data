import {expect,it} from 'vitest'
import {scorePadState} from '../../mobile/src/match-score-pad'
import {scorePairs,scoreText} from '../../mobile/src/team-score-sets'

it('keeps zeros, missing sides and partial sets in the same cells',()=>{
 for(const text of ['','0-','0-6, -4','-, 4-6','6-0, 6-7, 12-10']){
  const pairs=scorePairs(text)!
  expect(pairs).toHaveLength(3)
  expect(scoreText(pairs)).toBe(text)
  expect(pairs).toHaveLength(3)
 }
 expect(scorePairs('7-6(4), 6-3')).toBeNull()
 expect(scorePairs('L-DEFAULT')).toBeNull()
 expect(scorePadState('7-6(4), 6-3',false).valid).toBe(true)
})

it('distinguishes a live update from a finished court and selects the unfinished set',()=>{
 for(const text of ['0-0','6-3, 5-4','6-2, 4-6, 3-3']){
  expect(scorePadState(text,true).valid).toBe(true)
  expect(scorePadState(text,false).valid).toBe(false)
 }
 expect(scorePadState('6-3, 5-4',false)).toMatchObject({next:2,third:false})
 expect(scorePadState('6-3, 6-4',true).valid).toBe(false)
 expect(scorePadState('6-3, 6-4',false)).toMatchObject({valid:true,third:false})
 expect(scorePadState('3-6, 6-7',false).message).toMatch(/^Lost/)
 for(const text of ['7-2','6-4, 5-5, 6-2','6-1, 6-2, 4-6','W-DEFAULT']){
  expect(scorePadState(text,false).valid).toBe(false)
  expect(scorePadState(text,true).valid).toBe(false)
 }
})

it('opens the deciding set after a split and accepts extended match tiebreaks',()=>{
 expect(scorePadState('6-4, 6-7',false)).toMatchObject({third:true,next:4,valid:false})
 expect(scorePadState('6-4, 6-7, 10-',false)).toMatchObject({third:true,next:5,valid:false})
 for(const decider of ['6-3','10-8','12-10'])expect(scorePadState('6-4, 6-7, '+decider,false).message).toMatch(/^Won/)
 expect(scorePadState('6-4, 6-7, 10-9',false).valid).toBe(false)
})
