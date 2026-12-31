import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import type {CalendarOccurrence} from '../../mobile/src/calendar-data'
import {eventBrief} from '../../mobile/src/player-intelligence'
import {matchDayPlan} from '../../mobile/src/tiq-game-plan'
import {weeklyCourtPlan} from '../../mobile/src/weekly-court-plan'
import {weekReport} from '../../mobile/src/tiq-week-report'
import {reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {reviewKey} from '../../mobile/src/tiq-progress-keys'
import {matchPriorities} from '../../mobile/src/match-priorities'
import {saveMatchFocus} from '../../mobile/src/tiq-match-focus'
import {plays} from '../../mobile/src/match-tactics'

const owner='anne',today='2026-12-24',store=new Map<string,string>()
beforeEach(()=>{
 store.clear()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k)??null,
  setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)})
})
afterEach(()=>vi.unstubAllGlobals())
const event:CalendarOccurrence={
 id:'r1',key:'tournament:r1',kind:'tournament',title:'City Open',date:'2026-12-25',time:'16:30',
 scorecardFormat:'singles',readiness:'Available',source:'competition',location:'Court 1',detail:'',
 recurring:false,competitionMatch:{opponent:'Next player'}
}
function reviewed(id='a',date=today,best='serve'):ReviewCard{
 const card:ReviewCard={id,match_date:date,format:'singles',score:'6-2 6-4',outcome:'Won',opponent:'Private name'}
 store.set(reviewKey(owner,id),JSON.stringify({match:reviewFingerprint(card),best,pressure:'Rushed',work:'return',
  detail:'return/work/late',extra:'Private note'}))
 return card
}
function preview(rows:ReviewCard[],events:CalendarOccurrence[]=[event]){
 return weeklyCourtPlan(owner,rows,weekReport(owner,rows,today,'singles'),[],events)
}
it('keeps warm-up advice and three on-court priorities distinct and consistent',()=>{
 const cards=[reviewed(),reviewed('earlier','2026-12-21')]
 const weekly=preview(cards)!
 const match=matchDayPlan({owner,cards,today,competition:event,matchDate:event.date,takeaway:()=>null},'singles')
 expect(weekly.plan.warm).toContain('Shorten the backswing')
 expect(weekly.plan.warm).toBe(match.warm)
 expect(weekly.plan.priorities).toEqual(match.priorities)
 expect(weekly.plan.priorities).toEqual(eventBrief(owner,cards,today,event,'singles',[])?.priorities)
 const [first,weapon,reset]=weekly.plan.priorities
 expect(first.cue).toBe(plays.return.singles)
 expect(weapon.cue).toBe(plays.serve.singles)
 expect(reset.cue).toContain('exhale')
 expect(JSON.stringify(weekly.plan.priorities)).not.toMatch(/Private|Next player|6-2|return\/work/)
})
it('does not use old, changed, other-player or doubleheader feedback as the latest review',()=>{
 const card=reviewed()
 const plain=matchPriorities(owner,[],today,'singles','return')
 for(const rows of [[{...card,score:'6-2 6-3'}],[card,reviewed('b')],[reviewed('c','2026-12-17')]]){
  expect(matchPriorities(owner,rows,today,'singles','return')).toEqual(plain)
 }
 expect(matchPriorities('someone',[card],today,'singles','return')).toEqual(plain)
 expect(matchPriorities(owner,[card],today,'doubles','return').priorities[1].cue).toBe(plays.return.pair)
 expect(matchPriorities(owner,[reviewed('d',today,'return')],today,'singles','return').priorities[1].cue).toBe(plays.return.next)
})
it('keeps the follow-up play until a strength holds up on two distinct days',()=>{
 const last=reviewed(),a=reviewed('a1','2026-12-21'),b=reviewed('a2','2026-12-21')
 const second=(rows:ReviewCard[])=>matchPriorities(owner,rows,today,'singles','return').priorities[1]
 expect(second([last]).cue).toBe(plays.return.next)
 expect(second([last,a,b]).cue).toBe(plays.return.next)
 expect(second([last,a]).cue).toBe(plays.serve.singles)
 expect(second([last,{...a,score:'6-4 6-4'}]).cue).toBe(plays.return.next)
})
it('previews the first eligible match, avoiding ambiguous dates and respecting the player’s saved focus',()=>{
 const rows=[reviewed()]
 const later={...event,date:'2026-12-27',key:'later'}
 const pending={...event,key:'pending',matchNeedsReply:true}
 expect(preview(rows,[later,pending])?.date).toBe(later.date)
 expect(preview(rows,[later,event,pending])?.saveable).toBe(false)
 expect(preview(rows,[event,{...pending,scorecardFormat:undefined}])?.saveable).toBe(false)
 expect(preview(rows,[event,{...pending,scorecardFormat:'doubles'}])?.saveable).toBe(true)
 expect(preview(rows,[{...pending,date:today}])?.saveable).toBe(false)
 expect(preview(rows,[])?.date).toBe(today)
 expect(preview([],[])).toBeUndefined()
 expect(saveMatchFocus(owner,today,'singles','points')).toBe(true)
 expect(preview(rows)!.plan.skill.id).toBe('return')
 expect(saveMatchFocus(owner,event.date,'singles','movement')).toBe(true)
 expect(preview(rows)!.plan.skill.id).toBe('movement')
 expect(preview(rows)!.plan.warm).toBe(plays.movement.warm)
})
