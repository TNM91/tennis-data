import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {tiqSkills} from '../tiq-assessment-skills'
import {chemistry,matchIQ,recordFor,rematchPlan,savePartner} from '../../mobile/src/match-iq'
import {clearReview,reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {clearMonthlyGoal} from '../../mobile/src/monthly-goal'
import {reviewKey} from '../../mobile/src/tiq-progress-keys'
import type {CountedPractice} from '../../mobile/src/tiq-practice-progress'

const owner='a',today='2026-12-24',store=new Map<string,string>()
beforeEach(()=>{
 store.clear()
 vi.stubGlobal('localStorage',{
  getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k),
  key:(i:number)=>Array.from(store.keys())[i],get length(){return store.size}
 })
})
afterEach(()=>vi.unstubAllGlobals())
const card=(day:number,overrides:Partial<ReviewCard>={}):ReviewCard=>({
 id:String(day),format:'doubles',match_date:'2026-12-'+String(day).padStart(2,'0'),
 outcome:'Won',score:'6-3 6-4',opponent:'A & B',...overrides
})
function mark(row:ReviewCard,best='serve',work='return'){
 store.set(reviewKey(owner,row.id),JSON.stringify({match:reviewFingerprint(row),best,work}))
 return row
}
const read=(cards:ReviewCard[],practice:CountedPractice[]=[])=>matchIQ(owner,cards,'doubles',today,practice)
const session=(day:string,context='partner'):CountedPractice=>({
 sessionId:day+'-'+context,day,context,skill:tiqSkills.find(s=>s.id==='return')!,time:Date.parse(day+'T15:00:00Z'),
 result:{version:'control',label:'Build control',counts:[7,8,6],clean:21,attempts:30,recorded:3,rounds:3,percent:70}
})
it('counts completed results in one format, excludes the future and respects the first linked result',()=>{
 const latest=card(23,{calendar_match_id:'same',outcome:'Lost'})
 const rows=read([card(25),latest,card(21,{calendar_match_id:'same'}),card(22,{format:'singles'}),card(20,{score:'6-2'}),card(19),card(19)])
 expect(rows.recent.map(r=>r.card.id)).toEqual(['23','19'])
 expect(recordFor(rows.recent)).toEqual({wins:1,losses:1})
})
it('caps form at ten and excludes stale, mixed and skipped picks from both denominators',()=>{
 const rows=Array.from({length:12},(_,i)=>card(i+1))
 mark(rows[0]);mark(rows[2]);mark(rows[3]);mark(rows[4],'return','return')
 rows[5]={...mark(rows[5]),score:'6-1 6-0'}
 mark(rows[6],'','net')
 const report=read(rows)
 expect(report.history).toHaveLength(12)
 expect(report.recent).toHaveLength(10)
 expect(report.best.total).toBe(2)
 expect(report.best.pattern?.id).toBe('serve')
 expect(report.work.total).toBe(3)
 expect(report.work.pattern?.id).toBe('return')
})
it('does not choose winners from ties or claim a same-day pattern',()=>{
 const one=mark(card(23)),two=mark(card(23,{id:'other'}))
 expect(read([one,two]).best.pattern).toBeUndefined()
 const tied=read([one,mark(card(22),'rally','movement')])
 expect(tied.best.lead).toBeUndefined()
 expect(tied.work.lead).toBeUndefined()
})
it('counts seven calendar dates and uses only a later compatible practice to suggest match transfer',()=>{
 const review=mark(card(18)),old=mark(card(17),'movement','net')
 const rows=[session('2026-12-25'),session('2026-12-20','singles'),session('2026-12-17'),session('2026-12-18')]
 const before=read([review,old],rows)
 expect(before.coaching.week).toHaveLength(1)
 expect(before.coaching.practice).toHaveLength(1)
 expect(before.coaching.later).toBe(false)
 const after=read([old,review],[...rows,session(today)])
 expect(after.coaching.later).toBe(true)
 expect(after.coaching.focus?.id).toBe('return')
 expect(after.events.map(e=>e.day)).toEqual([today,'2026-12-18','2026-12-18','2026-12-17','2026-12-17'])
})
it('uses exact normalized labels and only evidence from that opponent for a rematch',()=>{
 const {opponents}=read([mark(card(23,{opponent:' A   & b ',score:'7-6 6-4'}),'movement'),
  mark(card(22),'movement'),mark(card(24,{opponent:'A & B2'}),'net'),card(21,{opponent:''})])
 expect(opponents).toHaveLength(2)
 expect(rematchPlan(opponents[1].entries)).toMatchObject({focus:{id:'movement'},tight:1})
 expect(rematchPlan(opponents[0].entries).focus.id).toBe('net')
})
it('groups partner notes by owner and match, including edits, correction and erasure',()=>{
 const rows=[mark(card(20)),mark(card(22)),card(23)]
 expect(savePartner(owner,rows[1],'Alex','net')).toBe(true)
 savePartner(owner,rows[0],' alex ')
 savePartner('b',rows[0],'Other')
 const group=read(rows).partners[0]
 expect(group.entries).toHaveLength(2)
 expect(chemistry(group.entries)).toMatchObject({mine:{id:'serve'},partner:{id:'net'},work:{id:'return'}})
 expect(read([{...rows[0],outcome:'Lost'}]).partners).toHaveLength(0)
 expect(savePartner(owner,rows[1],'Casey')).toBe(true)
 expect(read(rows).partners).toHaveLength(2)
 clearReview(owner,rows[1].id)
 expect(read(rows).partners).toHaveLength(1)
 clearMonthlyGoal(owner)
 expect(read(rows).partners).toHaveLength(0)
 expect(matchIQ('b',rows,'doubles',today,[]).partners[0].label).toBe('Other')
})
it('refuses invalid data and degrades safely without device storage',()=>{
 expect(savePartner(owner,card(23,{format:'singles'}),'Alex')).toBe(false)
 expect(savePartner(owner,card(23),'Alex','bogus')).toBe(false)
 expect(savePartner(owner,card(23),'x'.repeat(33))).toBe(false)
 vi.stubGlobal('localStorage',undefined)
 expect(savePartner(owner,card(23),'Alex')).toBe(false)
 expect(read([card(23)]).partners).toEqual([])
 expect(read([]).coaching.focus).toBeUndefined()
})
