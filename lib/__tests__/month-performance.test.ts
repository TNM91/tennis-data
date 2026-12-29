import {expect,it,vi} from 'vitest'
import {monthPerformance,monthPerformanceHtml} from '../../mobile/src/month-performance'
import {tiqPlayer,tiqAnswers,tiqAccountServer} from '../../tests/fixtures/tiq-account-server'
import type {TiqAssessment,TiqHistory} from '../tiq-self-assessment'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {drillSessionNote,newDrillPractice} from '../../mobile/src/drill-playbook'
import type {TrainingSession} from '../../mobile/src/level-up-data'

const now=new Date(2027,0,15,12)
const history=(...items:TiqAssessment[]):TiqHistory=>({
 owner:tiqPlayer,student:null,head:items[0]??null,items,next:null,coaches:[],moreCoaches:false,shares:[]
})
const report=(tiq:TiqHistory)=>monthPerformance(tiqPlayer,[],now,tiq)

function serve(day:number,count:number,settings:Partial<TrainingSession>={},version:'control'|'pressure'='control'):TrainingSession{
 const card=LEVEL_UP_CARDS.find(c=>c.id==='serve-target-call')!
 const drill=newDrillPractice(card,version)!
 drill.results.fill(String(count))
 return {id:'run-'+day+'-'+count,playerUserId:tiqPlayer,cardId:card.id,focusId:card.id,
  focusTitle:card.title,drillTitle:card.title,rating:4,note:drillSessionNote(card,drill,'Private practice note'),
  elapsedSeconds:420,completedAt:new Date(2027,0,day,10).toISOString(),context:'alone',feeling:'ready',
  accessMode:'player_plus',sharedWithCoach:false,workType:'court',...settings}
}

const coached=(...rows:TrainingSession[])=>monthPerformance(tiqPlayer,rows,now,null).results[0]

it('recommends pressure only after meeting the benchmark on separate, recent days with the same setup',()=>{
 const recent=serve(15,7)
 const earlier=serve(7,8)
 expect(coached(recent,earlier).coaching).toMatchObject({title:'Ready for pressure',version:'pressure'})
 for(const row of [serve(15,9),serve(6,6),serve(7,9,{context:'doubles'}),serve(9,8,{},'pressure'),
  serve(-13,9),serve(11,8,{playerUserId:'other'}),serve(11,8,{note:'No counts'})]){
  expect(coached(recent,row).coaching.version).toBe('control')
 }
})

it('uses three distinct practice days for a plateau and carries the round cue into a repeat',()=>{
 const rows=[serve(14,6),serve(11,6),serve(3,6)]
 const result=coached(...rows)
 expect(result.coaching).toMatchObject({plateau:true,version:'control'})
 expect(result.coaching.target).toContain('7/10 in round 1')
 expect(result.third?.day).toBe('2027-01-03')
 for(const third of [serve(11,6),serve(2,7),serve(9,6,{context:'partner'}),serve(5,6,{},'pressure'),serve(-17,6)]){
  expect(coached(rows[0],rows[1],third).coaching.plateau).toBe(false)
 }
 expect(coached(serve(15,7),serve(11,7),serve(3,7)).coaching.plateau).toBe(false)
})

it('recognizes gains, respects perfect scores and resets after two low pressure results',()=>{
 const rise=coached(serve(15,6),serve(14,5))
 expect(rise.coaching.title).toBe('Build on your gain')
 const pressure=(day:number,n:number)=>serve(day,n,{},'pressure')
 expect(coached(pressure(14,4),pressure(13,5)).coaching.version).toBe('pressure')
 expect(coached(pressure(14,4),pressure(13,4)).coaching).toMatchObject({version:'control',title:'Rebuild control'})
 const perfect=coached(pressure(12,10),pressure(11,10),pressure(10,10))
 expect(perfect.coaching).toMatchObject({title:'Hold your perfect score',version:'pressure',plateau:false})
 expect(perfect.coaching.target).not.toContain('31/30')
})

it('honors a private retry on the latest session and ignores an earlier one',()=>{
 const latest=serve(14,9),earlier=serve(13,8)
 const getItem=vi.fn((key:string)=>key==='tiq:practice-goals:'+tiqPlayer?JSON.stringify([[latest.id,'retry']]):null)
 vi.stubGlobal('localStorage',{getItem})
 try{
  expect(coached(latest,earlier).coaching).toMatchObject({version:'control',title:'Retry your target'})
  expect(coached(serve(15,9),latest,earlier).coaching.version).toBe('pressure')
 }finally{vi.unstubAllGlobals()}
})

it('shows setbacks in the most recent setup even when an earlier session improved',()=>{
 const {add}=tiqAccountServer()
 const data=history(add(tiqPlayer,{...tiqAnswers,serve:3},'2027-01-15'),add(tiqPlayer,tiqAnswers,'2027-01-14'),
  add(tiqPlayer,{...tiqAnswers,serve:1},'2027-01-12'))
 const rows=[serve(1,6),serve(12,8),serve(13,7,{context:'doubles'}),serve(13,6,{},'pressure'),
  serve(14,9,{completedAt:new Date(2027,0,14,9).toISOString()}),serve(14,5),serve(16,9)]
 const result=monthPerformance(tiqPlayer,rows,now,data)
 expect(result.results).toHaveLength(1)
 expect(result.results[0]).toMatchObject({version:'control',context:'alone',
  prior:{day:'2027-01-12',clean:24},latest:{day:'2027-01-14',clean:15},
  before:{date:'2027-01-12',level:'Building'},after:{date:'2027-01-15',level:'Under pressure'}})
 expect(result.trend).toEqual(report(data).trend)
 const markup=monthPerformanceHtml(result)
 expect(markup).toContain('−9 clean reps')
 expect(markup).not.toMatch(/Private practice note|Practice gain/)
})

it('requires counted rounds, excludes other players and never uses a same-day rating as a follow-up',()=>{
 const {add}=tiqAccountServer()
 const data=history(add(tiqPlayer,tiqAnswers,'2027-01-14'),add(tiqPlayer,tiqAnswers,'2027-01-02'))
 const partial=serve(12,7,{note:'Build control · Serves on target: R1 7/10. Total 7/10.'})
 const ignore=[partial,serve(13,9,{playerUserId:'other'}),serve(12,5,{note:'Practice only'}),serve(11,8,{completedAt:'invalid'})]
 expect(monthPerformance(tiqPlayer,ignore,now,data).results).toEqual([])
 const result=monthPerformance(tiqPlayer,[...ignore,serve(14,7)],now,data)
 expect(result.results[0].prior).toBeUndefined()
 expect(result.results[0].after).toBeUndefined()
 expect(monthPerformanceHtml(result)).toContain('Serve · 21/30')
})

it('uses a four-week comparison window across New Year and shows steady scores',()=>{
 const valid=monthPerformance(tiqPlayer,[serve(-18,7),serve(10,7)],now,null)
 expect(valid.results[0].prior?.day).toBe('2026-12-13')
 expect(monthPerformanceHtml(valid)).toContain('Same score')
 expect(monthPerformance(tiqPlayer,[serve(-19,7),serve(10,7)],now,null).results[0].prior).toBeUndefined()
 expect(monthPerformance(tiqPlayer,[serve(-1,8)],now,null).results).toEqual([])
})

it('never associates a personal result with a linked student or another account’s skill rating',()=>{
 const data=history(tiqAccountServer().add(tiqPlayer,tiqAnswers,'2027-01-07'))
 for(const tiq of [{...data,student:'someone'},{...data,owner:'other'},null]){
  const result=monthPerformance(tiqPlayer,[serve(13,5)],now,tiq)
  expect(result.results[0].current).toBeUndefined()
  expect(monthPerformanceHtml(result)).not.toContain('Self-rated Serve')
 }
})

it('uses the last rating before the month, ignores future scores and picks a specific skill',()=>{
 const {add}=tiqAccountServer()
 const result=report(history(
  add(tiqPlayer,tiqAnswers,'2027-01-16'),
  add(tiqPlayer,{...tiqAnswers,serve:3,return:1},'2027-01-15'),
  add(tiqPlayer,tiqAnswers,'2027-01-01'),
  add(tiqPlayer,tiqAnswers,'2026-12-31'),
  add(tiqPlayer,{...tiqAnswers,return:0},'2026-12-09')
 ))
 expect(result.trend.map(row=>row.day)).toEqual(['2026-12-31','2027-01-01','2027-01-15'])
 expect(result.improved).toMatchObject({id:'serve',delta:1})
 expect(result.focus).toMatchObject({id:'return',delta:-1})
 const markup=monthPerformanceHtml(result)
 expect(markup).toContain('since Dec 31')
 expect(markup).toContain('role="img"')
 expect(markup).toContain('data-card="'+result.focus!.drill.id+'"')
})

it('respects the first rating and compares subsequent ratings within a month',()=>{
 const {add}=tiqAccountServer()
 const first=add(tiqPlayer,tiqAnswers,'2027-01-03')
 const initial=report(history(first))
 expect(initial.trend).toHaveLength(1)
 expect(initial.improved).toBeUndefined()
 expect(monthPerformanceHtml(initial)).toContain('First rating')
 expect(monthPerformanceHtml(initial)).not.toContain('<svg')
 const latest=add(tiqPlayer,{...tiqAnswers,serve:3,return:3},'2027-01-14')
 const both=report(history(latest,first))
 expect(both.trend[1].score).toBeGreaterThan(both.trend[0].score)
 expect(monthPerformanceHtml(both)).toContain('since Jan 3')
})

it('does not present another player, student, or old assessment as this month’s progress',()=>{
 const {add}=tiqAccountServer()
 const mine=history(add(tiqPlayer,tiqAnswers,'2027-01-03'))
 for(const data of [{...mine,owner:'other'},{...mine,student:'student'},history(add(tiqPlayer,tiqAnswers,'2026-12-31')),history()]){
  expect(monthPerformanceHtml(report(data))).toBe('')
 }
})
