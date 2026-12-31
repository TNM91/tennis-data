import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {matchIQ,opponentReport,opponentLabel} from '../../mobile/src/match-iq'
import {eventBrief} from '../../mobile/src/player-intelligence'
import {reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {reviewKey} from '../../mobile/src/tiq-progress-keys'
import type {CalendarOccurrence} from '../../mobile/src/calendar-data'

const owner='player',today='2026-12-24'
const storage=new Map<string,string>()
beforeEach(()=>{
 storage.clear()
 vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null})
})
afterEach(()=>vi.unstubAllGlobals())
const match=(day:number,fields:Partial<ReviewCard>={}):ReviewCard=>({
 id:String(day),format:'singles',outcome:'Won',score:'6-4 6-3',match_date:'2026-12-'+day,opponent:'Alex Chen',...fields
})
function review(row:ReviewCard,best='serve',work='return',detail='return/work/late'){
 storage.set(reviewKey(owner,row.id),JSON.stringify({match:reviewFingerprint(row),best,work,detail,note:'Do not include this'}))
 return row
}
const model=(rows:ReviewCard[],user=owner)=>matchIQ(user,rows,'singles',today,[])
const scout=(rows:ReviewCard[])=>opponentReport(owner,model(rows),0)!
it('counts sets from the player perspective and keeps the correct source scorecard after filtering',()=>{
 const rows=[
  match(24,{opponent:'Alex Chen Jr.'}),
  match(23,{opponent:' alex   CHEN ',outcome:'Lost',score:'6-2 6-3'}),
  match(22,{opponent:'Winner of pool B'}),
  match(21,{score:'6-2 4-6 10-8'}),match(20,{score:'4-6 6-1 8-10',outcome:'Lost'}),
  match(19,{format:'doubles'}),match(18,{score:'w/o'}),match(25)
 ]
 const iq=model(rows)
 expect(iq.opponents).toHaveLength(2)
 const report=opponentReport(owner,iq,1)!
 expect(report).toMatchObject({count:3,record:{wins:1,losses:2},openerWins:1,deciders:2,deciderWins:1})
 expect(report.meetings.map(m=>m.score)).toEqual(['2–6 3–6','6–2 4–6 [10–8]','4–6 6–1 [8–10]'])
 expect(report.meetings.map(m=>iq.history[m.index].card.id)).toEqual(['23','21','20'])
 expect(report.keep).toBeUndefined()
 expect(report.drill).toBeUndefined()
 expect(opponentReport(owner,iq,9)).toBeUndefined()
})
it('does not match draw placeholders, partial names, or future scores',()=>{
 for(const name of ['',' ? ','To be confirmed','TBD','bye','Winner of R1','Loser of match 3','Unknown']){
  expect(opponentLabel(name)).toBe('')
 }
 const rows=[review(match(21)),match(25)]
 const event={date:'2026-12-25',source:'competition',readiness:'Available',scorecardFormat:'singles',
  competitionMatch:{opponent:'alex CHEN'}} as CalendarOccurrence
 const brief=eventBrief(owner,rows,today,event,'singles',[])
 expect(brief?.focus).toBe(scout(rows).focus)
 expect(brief?.record).toEqual({wins:1,losses:0})
 expect(eventBrief(owner,rows,today,{...event,competitionMatch:{opponent:'Alex'}},'singles',[])?.record).toBeUndefined()
})
it('uses only current private reviews and ties the drill to the selected detail',()=>{
 const first=review(match(21)),second=review(match(22))
 const report=scout([first,second])
 expect(report.keep).toMatchObject({days:2,value:{id:'serve'}})
 expect(report.adjust).toMatchObject({days:2,value:{id:'return'}})
 expect(report.change).toContain('Shorten the backswing')
 expect(report.detail?.target).toContain('shorter backswing')
 expect(report.drill?.id).toBe('return-depth-lane')
 expect(JSON.stringify(report)).not.toContain('Do not include this')
 expect(opponentReport('other',model([first,second],'other'),0)?.keep).toBeUndefined()
 const changed={...second,score:'7-5 6-2'}
 expect(scout([changed]).detail).toBeUndefined()
 expect(scout([changed,first]).keep?.days).toBe(1)
})
it('avoids opposite or ambiguous advice and counts a doubleheader as one day',()=>{
 const first=review(match(23)),second=review(match(23,{id:'later'}))
 const tie=scout([first,second])
 expect(tie.keep?.days).toBe(1)
 expect(tie.detail).toBeUndefined()
 const conflict=review(second,'return','serve')
 const mixed=scout([first,conflict])
 expect(mixed.keep).toBeUndefined()
 expect(mixed.adjust).toBeUndefined()
 const latest=scout([review(match(21)),review(match(22)),review(match(24),'return','serve','serve/work/toss')])
 expect(latest.keep?.value.id).toBe('return')
 expect(latest.adjust?.value.id).toBe('serve')
 expect(latest.change).toContain('toss drifts')
})
it('counts a captain scorecard and its copy only once and ignores discarded detail text',()=>{
 const original=review(match(21,{calendar_match_id:'linked'}),'rally','points','Private text')
 const duplicate=match(22,{id:'copy',calendar_match_id:'linked'})
 const report=scout([original,duplicate])
 expect(report.count).toBe(1)
 expect(report.detail).toBeUndefined()
 expect(report.change).not.toContain('Private text')
})
