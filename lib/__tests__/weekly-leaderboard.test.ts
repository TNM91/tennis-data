import {expect,it,vi} from 'vitest'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {weeklyLeaderboard,weeklyLeaderboardHtml} from '../../mobile/src/weekly-leaderboard'
import {drillSessionNote,newDrillPractice} from '../../mobile/src/drill-playbook'
import type {TrainingSession} from '../../mobile/src/level-up-data'
import {weeklyHighlights} from '../../mobile/src/drill-progress'
import {weeklyMatchFollowups} from '../../mobile/src/weekly-match-followup'
import {rememberAdjustment} from '../../mobile/src/weekly-adjustment-review'
import {monthImpact,impactProof} from '../../mobile/src/month-impact'
import {planRhythm} from '../../mobile/src/development-plan'
import {reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {reviewKey} from '../../mobile/src/tiq-progress-keys'

const now=new Date(2026,11,24,16)
const owner='player'
const serve='serve-target-call',returns='return-depth-lane',wall='wall-rally-rhythm'
function score(day:number,total:number,cardId=serve,context='alone',version:'control'|'pressure'='control'):TrainingSession{
 const card=LEVEL_UP_CARDS.find(c=>c.id===cardId)!
 const practice=newDrillPractice(card,version)!
 practice.results=practice.results.map((_,i)=>String(Math.min(10,Math.max(0,total-i*10))))
 const note=drillSessionNote(card,practice,'Private coaching note')
 return {id:[day,total,cardId,version,context].join('-'),playerUserId:owner,cardId,focusId:cardId,focusTitle:card.title,
  drillTitle:card.title,rating:4,note,elapsedSeconds:500,completedAt:new Date(2026,11,day,12).toISOString(),
  context,feeling:'ready',accessMode:'player_plus',sharedWithCoach:false,workType:'court'}
}
it('ranks each setup once, gives ties the same rank, and retains a best even after a lower score',()=>{
 const history=[score(23,21),score(22,20,wall),score(20,18),score(21,12,wall),score(24,19),
  score(6,11,returns,'partner'),score(22,19,returns,'partner')]
 const {rows}=weeklyLeaderboard(owner,history,now)
 expect(rows.map(s=>s.rank)).toEqual([1,1,3])
 expect(rows[0].improvement).toBe(weeklyHighlights(owner,history,now).top?.gain)
 expect(rows[2]).toMatchObject({peak:{before:18,after:21},latest:{after:19},best:21,record:true})
 expect(rows[2].recent.map(r=>r.after)).toEqual([18,21,19])
 expect(weeklyLeaderboard(owner,history.slice().reverse(),now).rows).toEqual(rows)
 const html=weeklyLeaderboardHtml(owner,history,now)
 expect(html).toContain('Biggest gain · Dec 23')
 expect(html).toContain('Aim for 20/30.')
 expect(html).not.toContain('Private coaching note')
 expect(JSON.stringify(rows)).not.toContain('Private coaching note')
})
it('only compares matching versions and settings, and sends players back to that exact drill',()=>{
 const history=[score(20,9),score(23,28,serve,'doubles','pressure'),score(24,27,serve,'partner'),
  score(23,9),score(22,25,serve,'doubles','pressure')]
 const {rows}=weeklyLeaderboard(owner,history,now)
 expect(rows).toHaveLength(3)
 expect(rows[0]).toMatchObject({rank:1,peak:{before:25,after:28,context:'doubles',version:'pressure'}})
 expect(rows[1]).toMatchObject({rank:null,record:false,latest:{before:undefined}})
 expect(rows[2]).toMatchObject({rank:null,record:false,latest:{before:9}})
 expect(weeklyLeaderboardHtml(owner,history,now)).toMatch(/data-history-version="pressure"\s+data-repeat-setting="doubles"/)
})
it('rejects partial, invalid, future and foreign scores, excludes inactive setups and handles the Monday boundary',()=>{
 const session=score(22,23)
 const history=[{...session,note:'Build control · Serves on target: R1 7/10. Total 7/10.'},
  {...session,note:session.note.replace('Total 23','Total 28')},{...session,playerUserId:'other'},
  {...session,completedAt:'bad'},score(25,30),score(20,13,wall),score(19,11,wall)]
 expect(weeklyLeaderboard(owner,history,now).rows).toEqual([])
 expect(weeklyLeaderboardHtml(owner,history,now)).toContain('Try Wall Rally Rhythm')
 expect(weeklyLeaderboard(owner,[...history,score(21,12)],now).rows[0]).toMatchObject({rank:null,record:false})
 const nextMonday=new Date(2026,11,28,0,0,0)
 expect(weeklyLeaderboard(owner,[score(27,25)],nextMonday).rows).toHaveLength(0)
})
it('does not award progress between simultaneous saves or ask for an impossible result',()=>{
 const history=[score(23,0),score(23,30),score(23,18)]
 const {rows}=weeklyLeaderboard(owner,history,now)
 expect(rows[0]).toMatchObject({best:30,rank:null,record:false})
 expect(rows[0].recent).toHaveLength(1)
 const html=weeklyLeaderboardHtml(owner,history,now)
 expect(html).toContain('Repeat a perfect 30/30')
 expect(html).not.toMatch(/Personal best|31\/30|data-rank=/)
})
it('labels the history limit and separates a comeback from a record',()=>{
 const history=[score(24,21),score(22,17),score(20,28)]
 expect(weeklyLeaderboard(owner,history,now).rows[0]).toMatchObject({rank:1,best:28,record:false})
 const limited=Array.from({length:80},(_,i)=>score(24-i,i?15:20))
 const html=weeklyLeaderboardHtml(owner,limited,now)
 expect(html).toContain('latest 80 saved sessions')
 expect(html).toContain('Best in last 80 · 20/30')
 expect(html).not.toContain('Personal best')
})

const result=(day:number,format:ReviewCard['format']='singles',id=format+day):ReviewCard=>({
 id,match_date:new Date(2026,11,day,12).toISOString().slice(0,10),format,score:'4-6 6-4 7-10',outcome:'Lost'
})
const report=(matches:ReviewCard[],training=[score(14,17),score(20,23)],more=false)=>
 weeklyMatchFollowups(owner,training,{matches,more},now)

it('carries Sunday progress into Monday and compares only the nearest unambiguous results of each format',()=>{
 const {checks}=report([result(24),result(21),result(19),result(18),result(22,'doubles'),result(23,'doubles')])
 expect(checks).toHaveLength(2)
 expect(checks[0]).toMatchObject({from:17,to:23,before:undefined,after:{date:'2026-12-22',opener:'4–6',state:'To review'}})
 expect(checks[1]).toMatchObject({before:{date:'2026-12-19'},after:{date:'2026-12-21',outcome:'Lost'}})
 expect(report([result(21),result(21,'singles','another'),result(24)]).checks).toEqual([])
 expect(report([result(19),result(19,'singles','two'),result(21)]).checks[0].before).toBeUndefined()
 expect(report([result(21)],[score(16,17),score(21,23)]).checks).toEqual([])
 expect(report([result(24)],[score(-7,17),score(-5,23)]).checks).toEqual([])
 expect(report([result(24)],[score(-7,17),score(-4,23)]).checks).toHaveLength(1)
})
it('does not cherry-pick earlier gains, mix setups, cross accounts or treat incomplete scores as completed matches',()=>{
 const match=result(24)
 expect(report([match],[score(20,16),score(21,24),score(22,19)]).checks).toEqual([])
 expect(report([match],[score(20,16),score(22,19,serve,'partner')]).checks).toEqual([])
 expect(report([match],[score(20,16),score(22,19,serve,'alone','pressure')]).checks).toEqual([])
 expect(report([match],[score(20,16,serve,'doubles'),score(22,19,serve,'doubles')]).checks).toEqual([])
 expect(report([match],[{...score(20,16),playerUserId:'another'},score(21,24)]).checks).toEqual([])
 expect(report([{...match,score:'6-4'},result(25)]).checks).toEqual([])
 expect(report([match],[score(20,21),score(22,21)]).checks).toEqual([])
})
it('respects partial history and gives posted score corrections priority over the private copy',()=>{
 const recent=[score(21,17),score(22,23)]
 expect(report([result(24),result(23)],recent,true).checks).toEqual([])
 expect(report([result(24),result(20)],recent,true).checks[0].before).toBeUndefined()
 expect(weeklyMatchFollowups(owner,recent,null,now)).toMatchObject({missing:true,recent:true,checks:[]})
 const copy={...result(23),calendar_match_id:'linked',opponent:'Private opponent'}
 const posted={...copy,id:'posted',score:'6-2 6-4',outcome:'Won' as const}
 const follow=weeklyMatchFollowups(owner,recent,{matches:[copy],more:false},now,[posted])
 expect(follow.checks).toHaveLength(1)
 expect(follow.checks[0]).toMatchObject({match:{id:'posted'},after:{outcome:'Won',opener:'6–2'}})
 expect(JSON.stringify(follow)).not.toMatch(/Private opponent|Private coaching note/)
})

function withReviews(run:(rate:(card:ReviewCard,work:string,best?:string)=>void,storage:Map<string,string>)=>void){
 const storage=new Map<string,string>()
 vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value)})
 try{
  run((card,work,best)=>storage.set(reviewKey(owner,card.id),JSON.stringify({match:reviewFingerprint(card),work,best})),storage)
 }finally{vi.unstubAllGlobals()}
}
it('suggests a private adjustment only between two explicit reviews of the same skill and format',()=>withReviews(rate=>{
 const first={...result(18),score:'6-2 6-3',outcome:'Won' as const},last=result(24)
 const history=[score(19,15,returns,'partner'),score(23,23,returns,'partner')]
 const tip=(cards=[last,first])=>report(cards,history).checks[0]?.adjustment
 expect(tip()).toBeUndefined()
 rate(first,'return')
 expect(tip()).toBeUndefined()
 rate(last,'serve')
 expect(tip()).toBeUndefined()
 rate(last,'return','return')
 expect(tip()).toBeUndefined()
 rate(last,'return')
 expect(tip()).toMatchObject({version:'pressure',mode:'Add pressure',cardId:returns,context:'partner',
  key:'week-pick-rank-adjust-singles-2026-12-24-return',cue:expect.stringContaining('deep through the middle')})
 expect(JSON.stringify(tip())).not.toContain('Private coaching note')
 expect(tip([last,{...first,score:'6-3 6-3'}])).toBeUndefined()
 expect(tip([last,result(20),first])).toBeUndefined()
 expect(tip([last,result(18,'singles','same-day'),first])).toBeUndefined()
 expect(report([last,first],history,true).checks[0].adjustment).toBeUndefined()
 const doubles=result(24,'doubles')
 rate(doubles,'return')
 expect(tip([doubles,first])).toBeUndefined()
 const prior=result(19,'doubles')
 rate(prior,'return')
 expect(tip([doubles,prior])?.cue).toContain('crosscourt')
}))
it('retires stale tips after another match or a fresh session without losing the comparison',()=>withReviews(rate=>{
 const first=result(18),last=result(23)
 rate(first,'serve')
 rate(last,'serve')
 const cards=[last,first],history=[score(19,13),score(21,16)]
 const tip=(matches=cards,rows=history)=>report(matches,rows).checks.find(c=>c.match.id===last.id)!.adjustment
 expect(tip()).toMatchObject({version:'control',mode:'Build control'})
 expect(tip([result(24),...cards])).toBeUndefined()
 expect(tip([result(24,'doubles'),...cards])).toBeDefined()
 expect(tip(cards,[...history,score(24,19)])).toBeUndefined()
 expect(tip(cards,[...history,score(23,19)])).toBeUndefined()
 expect(tip(cards,[...history,{...score(24,19),playerUserId:'other'}])).toBeDefined()
 expect(tip(cards,[...history,score(24,19,wall)])).toBeDefined()
}))
it('honors retry goals, pressure resets, the wall threshold and solo movement limits',()=>withReviews((rate,storage)=>{
 const first=result(18),last=result(24)
 const tip=(skill:string,history:TrainingSession[])=>{
  for(const card of [first,last])rate(card,skill)
  return report([last,first],history).checks[0].adjustment
 }
 const control=[score(19,13),score(21,23)]
 storage.set('tiq:practice-goals:'+owner,JSON.stringify([[control[1].id,'retry']]))
 expect(tip('serve',control)?.version).toBe('control')
 expect(tip('serve',[score(19,8,serve,'alone','pressure'),score(20,12,serve,'alone','pressure')]))
  .toMatchObject({mode:'Reset to control',version:'control'})
 expect(tip('rally',[score(19,12,wall),score(21,17,wall)])).toMatchObject({version:'control',cue:expect.stringContaining('8/10')})
 expect(tip('rally',[score(19,12,wall),score(21,18,wall)])?.version).toBe('pressure')
 const move='split-step-rhythm'
 expect(tip('movement',[score(19,18,move),score(21,25,move)])).toMatchObject({version:'control',context:'alone'})
 expect(tip('return',[score(19,15,returns),score(21,23,returns)])).toBeUndefined()
}))
it('uses actual drill lengths and keeps the pressure cue specific to the skill',()=>withReviews(rate=>{
 const cards=[result(24),result(18)]
 for(const [skill,id,cue] of [
  ['serve',serve,'30–40'],['return',returns,'serve pace'],['rally',wall,'rebound'],
  ['movement','split-step-rhythm','direction cue'],['net','volley-ready-split','volley'],
  ['points','30-30-pressure-game','break point']
 ]){
  for(const card of cards)rate(card,skill)
  const sessions=[score(19,14,id,'partner'),score(22,19,id,'partner')]
  const check=report(cards,sessions).checks[0]
  expect(check.attempts).toBe(skill==='points'?20:30)
  expect(check.adjustment).toMatchObject({cardId:id,version:'pressure',cue:expect.stringContaining(cue)})
 }
}))
it('points to a repeatedly weak round on an existing pressure drill',()=>withReviews(rate=>{
 const cards=[result(24),result(18)]
 for(const card of cards)rate(card,'serve')
 const rows=[score(17,21,serve,'alone','pressure'),score(20,22,serve,'alone','pressure'),score(22,23,serve,'alone','pressure')]
 expect(report(cards,rows).checks[0].adjustment).toMatchObject({
  mode:'Hold under pressure',version:'pressure',cue:expect.stringContaining('7/10 in round 3')
 })
}))

function suggestedPractice(rate:(card:ReviewCard,work:string)=>void){
 const first=result(17),source=result(21),next=result(24)
 rate(first,'return')
 rate(source,'return')
 const history=[score(18,15,returns,'partner'),score(20,22,returns,'partner')]
 const suggestion=report([source,first],history).checks[0].adjustment!
 const setup={id:suggestion.cardId,version:suggestion.version,context:suggestion.context,adjustedFrom:suggestion.adjustedFrom}
 const row=score(22,19,returns,'partner','pressure')
 return {source,next,first,setup,row,history:[row,...history]}
}
it('waits for a full, confirmed session in the suggested version and setting',()=>withReviews((rate,storage)=>{
 const {source,first,setup,row,history}=suggestedPractice(rate)
 const pending=()=>report([source,first],history).pending
 expect(pending()).toEqual([])
 const card=LEVEL_UP_CARDS.find(c=>c.id===returns)!
 const partial=newDrillPractice(card,'pressure')!
 partial.results=['7','8','']
 for(const invalid of [{...row,playerUserId:'another'},{...row,context:'alone'},{...row,note:drillSessionNote(card,partial,'')},
  {...row,cardId:serve},{...row,note:score(22,19,returns,'partner').note}]){
  rememberAdjustment(owner,invalid,setup,now)
  expect(pending()).toEqual([])
 }
 rememberAdjustment(owner,row,setup,now)
 rememberAdjustment(owner,row,setup,now)
 expect(pending()).toEqual([{skill:'Return',day:'2026-12-22',format:'singles'}])
 const key='tiq:practice-adjustments:v1:'+owner
 expect(JSON.parse(storage.get(key)!)).toHaveLength(1)
 expect(storage.get(key)).not.toMatch(/Private coaching note|opponent|venue/)
 storage.set(key,'invalid')
 expect(pending()).toEqual([])
}))
it('uses the next explicit skill review even with no prior pressure score, without inferring from a loss',()=>withReviews(rate=>{
 const {source,first,setup,row,history,next}=suggestedPractice(rate)
 rememberAdjustment(owner,row,setup,now)
 const latest=()=>report([next,source,first],history).checks.find(c=>c.adjusted)!
 expect(latest()).toMatchObject({from:undefined,to:19,after:{state:'To review'},adjustment:undefined})
 rate(next,'net','serve')
 expect(latest().adjustment).toBeUndefined()
 rate(next,'return')
 expect(latest().adjustment).toMatchObject({version:'control',mode:'Simplify the drill',cue:expect.stringContaining('steady second serves')})
 rate(next,'return','return')
 expect(latest().adjustment).toMatchObject({version:'pressure',mode:'Repeat the setup'})
 rate(next,'serve','return')
 expect(latest()).toMatchObject({before:{state:'Needs work'},after:{outcome:'Lost',state:'Held up'},
  adjustment:{mode:'Keep the pattern',version:'pressure',cue:expect.stringContaining('19/30')}})
}))
it('does not transfer credit across formats, ambiguous dates, incomplete history, edits or intervening drills',()=>withReviews(rate=>{
 const {source,first,setup,row,history,next}=suggestedPractice(rate)
 rememberAdjustment(owner,row,setup,now)
 const outcomes=(cards:ReviewCard[],rows=history,more=false)=>report(cards,rows,more).checks.filter(c=>c.adjusted)
 expect(outcomes([result(23,'doubles'),source,first])).toEqual([])
 expect(outcomes([next,result(23,'doubles'),source,first])).toHaveLength(1)
 expect(outcomes([next,result(24,'singles','second'),source,first])).toEqual([])
 expect(outcomes([next,result(22),source,first])).toEqual([])
 expect(outcomes([next,source],history,true)).toEqual([])
 expect(outcomes([next,{...source,score:'3-6 3-6'},first])).toEqual([])
 expect(outcomes([next,source,first],[score(23,18,returns,'partner'),...history])).toEqual([])
 expect(outcomes([next,source,first],[...history,{...row,id:'tied'}])).toEqual([])
 const intervening=result(23)
 rate(intervening,'return')
 const [original]=outcomes([next,intervening,source,first])
 expect(original).toMatchObject({after:{date:'2026-12-23'},adjustment:undefined})
 rate(source,'serve')
 expect(outcomes([next,source,first])).toEqual([])
}))
it('carries the practice into the next week, including a decline, but stops at the 28-day window',()=>withReviews(rate=>{
 const {source,first,setup,row,history}=suggestedPractice(rate)
 rememberAdjustment(owner,row,setup,now)
 const later=(day:number)=>{
  const match=result(day)
  rate(match,'return')
  return weeklyMatchFollowups(owner,[...history,score(15,25,returns,'partner','pressure')],
   {matches:[match,source,first],more:false},new Date(2026,11,day,16)).checks
 }
 expect(later(28)[0]).toMatchObject({from:25,to:19,adjusted:true,adjustment:{version:'control'}})
 expect(later(50)[0].adjusted).toBe(true)
 expect(later(51)).toEqual([])
}))

it('pairs each drill with the first later scorecard per format, with one vote per match and private totals only',()=>withReviews(rate=>{
 const matches=[result(23),result(20),result(17),result(20,'doubles')]
 for(const m of matches)rate(m,m.format==='singles'?'return':'serve',m.format==='singles'?'serve':'return')
 const history=[score(16,18,returns),score(15,16,returns),score(19,23,returns),score(22,22,returns)]
 const report=monthImpact(owner,history,{matches,more:false},now)
 expect(report[0].skills[0]).toMatchObject({priority:true,held:0,work:3,total:3,format:'singles'})
 expect(report[1].skills[0]).toMatchObject({priority:false,held:1,total:1,format:'doubles'})
 expect(report[0].dna.current).toMatchObject({strength:'Serve',focus:'Return'})
 expect(impactProof(report,'return','singles')).toContain('0 held up, 3 needs work')
 expect(impactProof(report,'net','singles')).toBeUndefined()
 expect(impactProof(report,'return','singles')).not.toMatch(/Private|2026|7-10|player/)
 expect(monthImpact('other',history,{matches,more:false},now)).toEqual([])
 expect(monthImpact(owner,history,null,now)).toEqual([])
}))
it('compares distinct DNA periods, keeps incomplete history out of coach drafts and skips ambiguous dates',()=>withReviews(rate=>{
 const prior=[result(-10),result(-12),result(-15)],recent=[result(23),result(20),result(17)]
 prior.forEach(m=>rate(m,'return','serve'))
 recent.forEach(m=>rate(m,'net','return'))
 const history=[score(16,11,returns),score(19,14,returns),score(22,24,returns)]
 const report=monthImpact(owner,history,{matches:[...recent,...prior],more:false},now)
 expect(report[0].dna).toMatchObject({current:{strength:'Return',focus:'Net play'},previous:{strength:'Serve',focus:'Return'}})
 expect(report[0].skills[0]).toMatchObject({milestone:true,held:3})
 const partial=monthImpact(owner,history,{matches:recent,more:true},now)
 expect(partial[0].skills[0]).toMatchObject({limited:true,milestone:false})
 expect(impactProof(partial,'return','singles')).toBeUndefined()
 expect(monthImpact(owner,history,{matches:[...recent,result(23,'singles','two')],more:false},now)[0].skills[0].total).toBe(2)
}))
it('spreads suggested days across the plan, adjusts for saved practices and protects recovery',()=>{
 const weeks=planRhythm('2026-12-27',3)
 expect(weeks.map(w=>w.dates.length)).toEqual([3,3,3,3,1])
 const revision=planRhythm('2026-12-27',3,['2026-12-30','2026-12-30'],'2026-12-31')
 expect(revision[0].dates).toEqual(['2027-01-01'])
 expect(revision[1].dates[0]).toBe('2027-01-03')
 expect(planRhythm('2026-12-27',1,[],'2027-02-01').flatMap(w=>w.dates)).toEqual([])
})
