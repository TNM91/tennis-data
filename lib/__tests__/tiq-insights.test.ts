import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {dailyFocus} from '../../mobile/src/daily-focus'
import {clearReview,matchInsights,reviewWindow,type ReviewCard} from '../../mobile/src/tiq-match-review'

const member='member'
const store=new Map<string,string>()
const card=(n:number,changes:Partial<ReviewCard>={}):ReviewCard=>({
 id:String(n),match_date:'2026-12-'+String(24-n).padStart(2,'0'),
 format:'singles',score:'6-4 6-3',outcome:'Won',...changes
})
function answer(m:ReviewCard,values:{best?:string;work?:string;pressure?:string}){
 store.set('tiq:match-check:v1:'+member+':'+m.id,JSON.stringify({
  match:[m.match_date,m.format,m.outcome,m.score].join('|'),...values
 }))
}
beforeEach(()=>{
 store.clear()
 vi.stubGlobal('localStorage',{getItem:(key:string)=>store.get(key)??null,removeItem:(key:string)=>store.delete(key)})
})
afterEach(()=>{vi.unstubAllGlobals()})

describe('Match insights',()=>{
 it('selects the latest five of each format and does not count a private copy twice',()=>{
  const first=card(0,{calendar_match_id:'match'}),copy=card(1,{calendar_match_id:'match'})
  const cards=[first,copy,first,...Array.from({length:12},(_,i)=>card(i+2,{format:i%2?'singles':'doubles'}))]
  expect(reviewWindow(cards).map(r=>r.id)).toEqual(['0','2','3','4','5'])
  expect(reviewWindow(cards,'singles').map(r=>r.id)).toEqual(['0','3','5','7','9'])
  expect(reviewWindow(cards,'doubles').map(r=>r.id)).toEqual(['2','4','6','8','10'])
 })
 it('uses only answered questions and resolves tied frequencies by the latest answer',()=>{
  const cards=[0,1,2,3,4].map(n=>card(n))
  answer(cards[0],{best:'serve',work:'net'})
  answer(cards[1],{best:'serve',work:'return',pressure:'Composed'})
  answer(cards[2],{work:'return'})
  answer(cards[3],{best:'rally',work:'net'})
  const data=matchInsights(member,cards)
  expect(data.reviewed).toBe(4)
  expect(data.best).toMatchObject({value:{id:'serve'},total:3,count:2})
  expect(data.mood).toMatchObject({value:'Composed',total:1,count:1})
  expect(data.pick?.skill.id).toBe('net')
  expect(matchInsights('other',cards).reviewed).toBe(0)
 })
 it('ignores deleted reviews, corrected results, invalid choices and corrupt storage',()=>{
  const cards=[0,1,2,3,4].map(n=>card(n))
  answer(cards[0],{work:'net'})
  clearReview(member,cards[0].id)
  answer(cards[1],{best:'return',work:'net'})
  cards[1].outcome='Lost'
  answer(cards[2],{best:'<bad>',pressure:'unknown'})
  store.set('tiq:match-check:v1:member:3','{')
  answer(cards[4],{})
  expect(matchInsights(member,cards)).toMatchObject({reviewed:0,pick:undefined})
 })
 it('falls back to first sets and deciders without treating retirements as played sets',()=>{
  const cards=[card(0,{outcome:'Lost',score:'6-3 4-6 9-11'}),card(1,{outcome:'Lost',score:'6-4 3-6 10-5'}),
   card(2,{score:'W/O'}),card(3,{score:'RET'}),card(4)]
  const data=matchInsights(member,cards)
  expect(data.form).toMatchObject({scored:3,starts:2,deciders:2,closed:0})
  expect(data.pick?.skill.drill.id).toBe('30-30-pressure-game')
  expect(matchInsights(member,cards,'doubles').pick).toBeUndefined()
 })
 it('recommends a practice after one review and gives explicit warm-ups priority over recurring pressure',()=>{
  const cards=[card(0),card(1)]
  answer(cards[0],{pressure:'Rushed',work:'movement'})
  expect(matchInsights(member,cards).pick?.skill.id).toBe('movement')
  answer(cards[1],{pressure:'Rushed'})
  expect(matchInsights(member,cards).pick?.skill.id).toBe('points')
  const today='2026-12-24'
  expect(dailyFocus(cards,today,false,null,member).cardId).toBe('30-30-pressure-game')
  expect(dailyFocus(cards,today,false,'return-depth-lane',member).cardId).toBe('return-depth-lane')
  expect(dailyFocus(cards,today,true,null,member).label).toBe('First four points')
  expect(dailyFocus(cards,'2027-02-01',false,null,member).label).toBe('Rally rhythm')
 })
 it('offers strength maintenance without inventing a weakness',()=>{
  const cards=[card(0),card(1)]
  for(const row of cards)answer(row,{best:'net',pressure:'Composed'})
  const data=matchInsights(member,cards)
  expect(data.work).toBeUndefined()
  expect(data.pick).toMatchObject({title:'Build on a strength',skill:{id:'net'}})
  expect(matchInsights(member,[]).count).toBe(0)
 })
})
