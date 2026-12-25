import {describe,expect,it} from 'vitest'
import {evaluatePerformance,type CourtEvidence} from '../tiq-performance'
import {checkSkill,formWeight,placementAdvice,schoolDevelopment,seedAdvice} from '../../mobile/src/tiq-decisions'
import type {OfficeDetail} from '../native-league-office-contract'
import {readReview,reviewPattern,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {vi} from 'vitest'

const id=(n:number)=>'11111111-1111-4111-8111-'+String(n).padStart(12,'0')
const day='2026-12-24',owner=id(1)
const row=(n:number,change:Partial<CourtEvidence>={}):CourtEvidence=>({
 fixture:id(200+n),day:'2026-12-'+String(n).padStart(2,'0'),court:1,
 a:[owner],b:[id(n+1)],winner:'A',format:'singles',score:'6-3 6-4',...change,
})
const read=(...rows:CourtEvidence[])=>evaluatePerformance(rows,owner,day).report
describe('Context-specific decisions',()=>{
 it('only suggests a check on a skill observed by both people',()=>{
  expect(checkSkill({serve:3,return:2,net:3},{serve:1,return:3})?.id).toBe('serve')
  expect(checkSkill({serve:3,return:2},{serve:3})).toBeUndefined()
  expect(formWeight(5,6)).toBeGreaterThan(formWeight(1,1))
  expect(formWeight(2,2)).toBeGreaterThan(formWeight(3,8))
 })
 it('keeps repeated match notes private to a device account and ignores changed scorecards',()=>{
  const card={id:'m',match_date:day,score:'6-3 6-4',format:'singles',outcome:'Won'} as ReviewCard
  vi.stubGlobal('localStorage',{getItem:(k:string)=>k.includes(owner)?JSON.stringify({
   match:day+'|singles|Won|6-3 6-4',best:'net',work:'rally',pressure:'Composed'
  }):null})
  try{
   expect(readReview(owner,card)?.best?.id).toBe('net')
   expect(readReview(id(3),card)).toBeUndefined()
   expect(readReview(owner,{...card,score:'6-1 6-4'})).toBeUndefined()
   expect(reviewPattern(owner,[card,card])).toBeUndefined()
   expect(reviewPattern(owner,[card,{...card,id:'b'}])?.skill.id).toBe('rally')
  }finally{vi.unstubAllGlobals()}
 })
 it('suggests seeds only after two different opponents and ignores unfinished play',()=>{
  const matches=[['A','B'],['B','C'],['A','C']].map(([a,b],i)=>({
   id:id(i),label:'Round',round:i,a,b,winner:a,score:'6-3 6-2',date:day,time:'',court:''
  }))
  expect(seedAdvice(matches)).toContain('Seed 1 · A')
  expect(seedAdvice([...matches,matches[0]])).toBe('')
  expect(seedAdvice(matches.map((m,i)=>i===2?{...m,winner:''}:m))).toBe('')
  expect(seedAdvice(matches.map((m,i)=>i===2?{...m,outcome:'retirement' as const}:m))).toBe('')
 })
 it('restricts league placement to complete records and shows no student number',()=>{
  const d={league:{},playerStandings:[{name:'A',wins:4,losses:0}],results:['B','C','D','E'].map(b=>({a:'A',b}))} as OfficeDetail
  expect(placementAdvice(d)).toContain('Consider moving up')
  expect(placementAdvice({...d,moreResults:true})).toBe('')
  expect(placementAdvice({...d,results:d.results.slice(0,2)})).toBe('')
  expect(schoolDevelopment({sw:1,sl:0,dw:0,dl:2})).toBe('')
  expect(schoolDevelopment({sw:4,sl:0,dw:2,dl:2})).toContain('First volley')
 })
})
describe('TiQ 2.0',()=>{
 it('withholds results on invalid or conflicting courts',()=>{
  expect(read(row(1,{day:'2025-12-24'}),row(2,{winner:'B'}),row(3,{score:'W/O'}),row(4,{a:[id(5)]}),
   row(5,{day:'2026-12-25'}),row(6,{score:'4-2 RET'}),row(7),row(7,{b:[id(45)]}),row(8),row(8,{court:2})).overall).toBeNull()
  expect(read(row(1),row(1))).toEqual(read(row(1)))
  expect(()=>read(...Array(1002).fill(row(1)))).toThrow()
 })
 it('keeps doubles independent and never includes identity keys in the report',()=>{
  const match=row(2,{a:[id(2),id(3)],b:[id(4),owner],format:'doubles'})
  const result=read(match,row(1))
  expect(result.singles.value).toBeGreaterThan(5.5)
  expect(result.doubles.value).toBeLessThan(5.5)
  expect(result.doubles).toEqual(read(match).doubles)
  expect(result.doubles.partners).toBe(1)
  expect(JSON.stringify(result)).not.toContain('11111111-')
  expect(read(row(1),match)).toEqual(result)
 })
 it('accounts for opponents, repeat meetings, margins and recency',()=>{
  expect(read(row(22)).overall).toBeGreaterThan(read(row(22,{score:'7-6 7-6'})).overall!)
  expect(read(row(22)).overall).toBeGreaterThan(read(row(1)).overall!)
  const rivals=row(2,{a:[id(4)]})
  expect(read(rivals,row(3)).singles.history[0].opposition).toBe('stronger')
  expect(read(rivals,row(3)).overall).toBeGreaterThan(read(row(3)).overall!)
  const repeat=evaluatePerformance([row(1),row(2,{b:[id(2)]})],owner,day)
  expect(repeat.report.singles.history[0].repeat).toBe(true)
  expect(repeat.validation.forecasts).toBe(1)
  expect(repeat.validation.brier).toBeLessThan(.25)
 })
 it('limits confidence for partial samples, repeated opponents and a single doubles partner',()=>{
  const rows=Array.from({length:18},(_,i)=>row(i+1))
  expect(read(...rows).singles.confidence).toBe('High confidence')
  expect(evaluatePerformance(rows,owner,day,true).report.singles.confidence).toBe('Provisional')
  expect(read(...rows.map(r=>({...r,b:[id(2)]}))).singles.confidence).toBe('Provisional')
  expect(read(...rows.map(r=>({...r,format:'doubles' as const,a:[owner,id(30)],b:[...r.b,id(31)]}))).doubles.confidence).toBe('Developing')
 })
})
