import {expect,it} from 'vitest'
import {movePlayer,partnerOptions} from '../../mobile/src/lineup-moves'
import type {TeamLineupPlayer} from '../team-match-replies-contract'
import type {MatchLineupCourt} from '../team-match-lineup-contract'

const roster:TeamLineupPlayer[]=['a','b','c','d','e','f','g'].map((id,i)=>({id,name:id,choice:i===3?'out':i===4?'maybe':i===5?null:'in'}))
const original:MatchLineupCourt[]=[{format:'singles',players:['a']},{format:'doubles',players:['b','d']}]

it('swaps eligible players and benches unavailable players without mutating the published plan',()=>{
 expect(movePlayer(original,roster,'a','1:0')?.map(c=>c.players)).toEqual([['b'],['a','d']])
 expect(movePlayer(original,roster,'a','1:1')?.map(c=>c.players)).toEqual([[''],['b','a']])
 expect(movePlayer(original,roster,'c','1:1')?.map(c=>c.players)).toEqual([['a'],['b','c']])
 expect(movePlayer(original,roster,'d','bench')?.[1].players).toEqual(['b',''])
 expect(original.map(c=>c.players)).toEqual([['a'],['b','d']])
})
it('blocks invalid moves and out players',()=>{
 for(const id of ['d','missing',''])expect(movePlayer(original,roster,id,'0:0')).toBeUndefined()
 for(const slot of ['0:1','0:0','2:0','1:2','invalid'])expect(movePlayer(original,roster,'a',slot)).toBeUndefined()
 expect(movePlayer([...original,original[0]],roster,'a','1:1')).toBeUndefined()
})
it('keeps the available partner in place and excludes players on other courts, non-In replies and winless pairs',()=>{
 const pairs=['ab','bd','be','bf','gc','gb','bc'].map((ids,i)=>({ids:[...ids],played:8,wins:ids==='bc'?0:7-i}))
 expect(partnerOptions(original,1,roster,pairs)).toEqual([{ids:['b','g'],wins:2,played:8}])
 expect(partnerOptions(original,0,roster,pairs)).toEqual([])
 expect(partnerOptions(movePlayer(original,roster,'c','1:1')!,1,roster,pairs)).toEqual([])
})
