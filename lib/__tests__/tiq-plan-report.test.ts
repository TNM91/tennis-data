import {afterEach,describe,expect,it,vi} from 'vitest'
import {fourWeekSchedule} from '../../mobile/src/tiq-agenda'
import {fourWeekBlock} from '../../mobile/src/tiq-four-week'
import {planReport} from '../../mobile/src/tiq-plan-report'
import {planReportHtml} from '../../mobile/src/tiq-plan-report-view'
import {planCoachDraft,planCoachHighlights} from '../../mobile/src/tiq-plan-coach'
import {reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {reviewKey} from '../../mobile/src/tiq-progress-keys'
import type {TrainingSession} from '../../mobile/src/level-up-data'
import type {TiqAssessment} from '../tiq-self-assessment'
import type {GrowthPlan} from '../tiq-growth'

const start='2026-12-28',now=new Date(2027,0,30,16)
const stamp=(date:string)=>new Date(date+'T12:00:00').toISOString()
const plan:GrowthPlan={...fourWeekBlock('serve',start),state:'reviewed',revision:'op',sourceAssignment:null,
 id:'1',createdAt:stamp(start),updatedAt:stamp('2027-01-27'),baseline:'a',assessment:'b',
 logs:[start,start,'2027-01-05','2027-01-12','2027-01-19','2027-01-25'].map((date,i)=>({date,id:String(i),note:'Private note'}))}
const first:TiqAssessment={id:'a',version:1,date:start,createdAt:stamp(start),answers:{serve:1,return:2,movement:2,net:1,points:2,rally:2}}
const last:TiqAssessment={...first,id:'b',date:'2027-01-25',createdAt:stamp('2027-01-25'),answers:{...first.answers,serve:3}}
const card=(date:string,extra:Partial<ReviewCard>={}):ReviewCard=>({match_date:date,id:date,format:'singles',score:'6-2 6-4',outcome:'Won',...extra})
const report=(p=plan,cards:ReviewCard[]=[])=>planReport(p,fourWeekSchedule(p),'me',first,last,cards,[],now)!
const saved=(cards:ReviewCard[],skills:string[])=>{
 const map=new Map(cards.map((row,i)=>[reviewKey('me',row.id),JSON.stringify({work:skills[i],match:reviewFingerprint(row)})]))
 vi.stubGlobal('localStorage',{getItem:(key:string)=>map.get(key)??null})
}
afterEach(()=>vi.unstubAllGlobals())

describe('private four-week progress report',()=>{
 it('keeps coach selections independent and excludes raw answers, notes, scores and identifiers',()=>{
  const result=report(plan,[card(start),card('2027-01-06',{format:'doubles'})])
  expect(planCoachDraft(result,[])).toBe('')
  expect(planCoachDraft(result,['raw','target','notes'])).toBe('')
  const items=planCoachHighlights(result)
  expect(items.map(i=>i.id)).toEqual(['skill','tiq','practice','singles','doubles','next'])
  for(const item of items){
   const draft=planCoachDraft(result,[item.id,item.id])
   expect(draft.split('\n')).toHaveLength(3)
   expect(draft).toContain(item.text)
   expect(draft).not.toMatch(/Private note|6-2|2026|2027|Record a full score/)
   for(const other of items)if(other!==item)expect(draft).not.toContain(other.text)
  }
  const missing=planReport(plan,fourWeekSchedule(plan),'me',null,last,[],null,now)!
  expect(planCoachHighlights(missing).map(row=>row.id)).toEqual(['practice','next'])
 })
 it('keeps other plans, including coach assignments, on their existing review path',()=>{
  expect(report({...plan,sourceAssignment:'coach'})).toBeUndefined()
  expect(report({...plan,state:'active',assessment:null})).toBeUndefined()
  expect(report({...plan,state:'archived'})).toBeUndefined()
  expect(report({...plan,sessions:3})).toBeUndefined()
 })
 it('uses equal local date ranges and separates formats, duplicate scorecards and incomplete play',()=>{
  const result=report(plan,[card('2026-11-29'),card('2026-11-30'),card('2026-12-27',{format:'doubles'}),
   card(start,{calendar_match_id:'team',outcome:'Lost',score:'3-6 4-6'}),card(start,{id:'copy',calendar_match_id:'team'}),
   card('2027-01-22',{score:'6-2'}),card('2027-01-24',{format:'doubles'}),card('2027-01-25')])
  expect(result).toMatchObject({from:'2026-11-30',start,end:'2027-01-24',early:false,total:5,met:1})
  expect(result.records).toEqual([
   {format:'singles',before:{wins:1,losses:0},during:{wins:0,losses:1}},
   {format:'doubles',before:{wins:1,losses:0},during:{wins:1,losses:0}}])
  expect(result.next.block).toMatchObject({skill:'net',sessions:4,reviewDate:'2027-02-27'})
 })
 it('shortens both periods for an early review, without counting missed future weeks',()=>{
  const result=report({...plan,updatedAt:stamp('2027-01-06')},[card('2026-12-17'),card('2026-12-18'),card('2027-01-06'),card('2027-01-07')])
  expect(result).toMatchObject({from:'2026-12-18',end:'2027-01-06',early:true,total:3,met:1})
  expect(result.records[0]).toMatchObject({before:{wins:1},during:{wins:1}})
  expect(result.rhythm.map(w=>w.status)).toEqual(['full','partial','future','future'])
  expect(result.next.block.sessions).toBe(8)
 })
 it('requires separate days and a unique leading focus on current, owner-linked reviews',()=>{
  const cards=[card(start),card(start,{id:'other'}),card('2027-01-05'),card('2027-01-09'),card('2027-01-14')]
  saved(cards,['rally','rally','rally','points','points'])
  expect(report(plan,cards.slice(0,2)).next.skill.id).toBe('net')
  expect(report(plan,cards.slice(0,3)).next.skill.id).toBe('rally')
  expect(report(plan,cards).next.skill.id).toBe('net')
  expect(report(plan,[cards[0],{...cards[2],score:'6-4 6-2'}]).next.skill.id).toBe('net')
  expect(planReport(plan,fourWeekSchedule(plan),'another',first,last,cards.slice(0,3),[],now)?.next.skill.id).toBe('net')
 })
 it('keeps unavailable ratings and training distinct from zero and excludes private notes',()=>{
  const result=planReport(plan,fourWeekSchedule(plan),'me',null,null,[],null,now)!
  expect(result.before).toBeNull()
  expect(result.after).toBeNull()
  expect(result.next.skill.id).toBe('serve')
  const markup=planReportHtml(result,false,false)
  expect(markup).toContain('Unavailable')
  expect(markup).toContain('Drill scores couldn’t load')
  expect(markup).not.toMatch(/data-report-plan|Private note|0W|NaN|undefined/)
 })
 it('suggests one extra rep only on a comparable gain and resets the date independently',()=>{
  const session=(i:number,n:number):TrainingSession=>({id:'level-up-'+i,cardId:'serve-target-call',focusId:'serve',
   focusTitle:'Serve',drillTitle:'Serve Target Call',completedAt:stamp(plan.logs[i].date),playerUserId:'me',
   rating:4,context:'alone',workType:'court',accessMode:'player_plus',sharedWithCoach:false,feeling:'ready',elapsedSeconds:540,
   note:`Build control · Serves on target: R1 ${n}/10; R2 ${n}/10; R3 ${n}/10. Total ${3*n}/30.`})
  const goal=(rows:TrainingSession[])=>planReport(plan,fourWeekSchedule(plan),'me',first,first,[],rows,now)!.next.block.target
  expect(goal([session(0,6),session(4,8)])).toContain('Aim for 25 of 30')
  expect(goal([session(0,7),session(4,6)])).toContain('Repeat 18 of 30')
  expect(goal([session(0,7),session(4,10)])).toContain('Repeat 30 of 30')
  for(const change of [{context:'partner' as const},{id:'unlinked'},{playerUserId:'other'},{note:'Private note'}]){
   expect(goal([session(0,6),{...session(4,8),...change}])).toBe(plan.target)
  }
 })
})
