import {describe,expect,it} from 'vitest'
import {recapGames,shareableResult} from '../../mobile/src/match-recap'
import {runThrough} from '../../mobile/src/court-recap'
import type {ReviewCard} from '../../mobile/src/tiq-match-review'

function card(id:string,date:string,fields:Partial<ReviewCard>={}):ReviewCard{
 return {id,match_date:date,format:'doubles',score:'6-3 6-3',outcome:'Won',...fields}
}

describe('My Lab post-match recap',()=>{
 const current=card('now','2026-12-18')
 it('counts games from the player’s side and keeps match tiebreak points separate',()=>{
  const result={...current,outcome:'Lost' as const,score:'6-2 4-6 10-8'}
  expect(recapGames(result,[])).toEqual({games:8,total:18,percent:44,breaker:'8–10',previous:undefined})
  expect(shareableResult(result)?.score).toBe('2-6 6-4 8-10')
 })
 it('compares total games from distinct previous matches in the same format',()=>{
  const one=card('posted','2026-12-17',{calendar_match_id:'league-1'})
  const copy={...one,id:'private',score:'6-0 6-0'}
  const two=card('two','2026-12-14',{score:'6-0 6-0',outcome:'Lost'})
  const previous=[two,card('newer','2026-12-19'),card('same','2026-12-18'),one,copy,
   card('other','2026-12-16',{format:'singles'}),card('wo','2026-12-15',{score:'W/O'})]
  expect(recapGames(current,previous)?.previous).toEqual({count:2,percent:40})
  expect(recapGames(current,[one,copy])?.previous).toBeUndefined()
  expect(recapGames(current,[one,two,current])?.percent).toBe(67)
  expect(runThrough(current,[current,one,copy,card('third','2026-12-12')])).toBe(3)
 })
 it('limits the comparison to five entries and does not compare a linked score against itself',()=>{
  const prior=Array.from({length:7},(_,i)=>card('card'+i,'2026-12-'+(10+i)))
  prior[0].outcome='Lost'
  expect(recapGames(current,prior)?.previous).toEqual({count:5,percent:67})
  expect(recapGames({...current,calendar_match_id:'match'},[prior[1],{...prior[0],calendar_match_id:'match'}])?.previous).toBeUndefined()
 })
 it('only exports score, side, format and date including tiebreak notation',()=>{
  const privateRow={...current,opponent:'Private name',location:'Club',note:'Take time',score:'6–4, 7–6(5)'}
  expect(shareableResult(privateRow)).toEqual({outcome:'Won',match_date:'2026-12-18',format:'doubles',score:'6-4 7-6(5)'})
  expect(shareableResult({...privateRow,score:'3-6 4-6'})?.score).toBe('6-3 6-4')
 })
 it('does not draw conclusions or prepare graphics for unscored or incomplete results',()=>{
  for(const score of ['W/O','RET','4-2','6-2 6-3 private','6-1 3-6','6-6 6-2']){
   expect(recapGames({...current,score},[])).toBeUndefined()
   expect(shareableResult({...current,score})).toBeUndefined()
  }
 })
})
