import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import type {CalendarOccurrence} from '../../mobile/src/calendar-data'
import {eventBrief} from '../../mobile/src/player-intelligence'
import {matchDayPlan} from '../../mobile/src/tiq-game-plan'
import {warmupPhase} from '../../mobile/src/match-warmup'
import {plays} from '../../mobile/src/match-tactics'
import {saveMatchFocus} from '../../mobile/src/tiq-match-focus'
import {reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {reviewKey} from '../../mobile/src/tiq-progress-keys'
import {weekReport} from '../../mobile/src/tiq-week-report'
import {weeklyCourtPlan} from '../../mobile/src/weekly-court-plan'

const owner='alex',today='2026-12-24',memory=new Map<string,string>()
beforeEach(()=>{
 memory.clear()
 vi.stubGlobal('localStorage',{getItem:(k:string)=>memory.get(k)??null,
  setItem:(k:string,v:string)=>memory.set(k,v)})
})
afterEach(()=>vi.unstubAllGlobals())
const event:CalendarOccurrence={
 key:'fixture',id:'cup',title:'Final',source:'competition',kind:'tournament',date:'2026-12-25',time:'14:30',
 location:'Court 1',detail:'',recurring:false,readiness:'Available',scorecardFormat:'singles',competitionMatch:{opponent:'Casey Lee'}
}
function meeting(id:string,date:string,changes:Partial<ReviewCard>={}){
 const card:ReviewCard={id,format:'singles',opponent:' Casey  LEE ',match_date:date,score:'6-4 6-1',outcome:'Won',...changes}
 memory.set(reviewKey(owner,id),JSON.stringify({match:reviewFingerprint(card),best:'serve',work:'return',detail:'return/work/late',note:'Private text'}))
 return card
}
const inputs=(cards:ReviewCard[])=>({owner,today,cards,competition:event,matchDate:event.date,takeaway:()=>null})

it('uses opponent-specific feedback across the same fixture and keeps the saved first point',()=>{
 const rows=[meeting('a','2026-12-10'),meeting('b','2026-12-14'),meeting('c','2026-12-23',{opponent:'Casey Lee Jr.'})]
 expect(saveMatchFocus(owner,event.date,'singles','movement')).toBe(true)
 const before=[...memory]
 const prep=eventBrief(owner,rows,today,event,'singles',[])!
 const game=matchDayPlan(inputs(rows),'singles')
 const weekly=weeklyCourtPlan(owner,rows,weekReport(owner,rows,today,'singles'),[],[event])!
 expect(prep.routine).toEqual(game.routine)
 expect(weekly.plan.routine).toEqual(game.routine)
 const {steps,first,opponent,reset}=game.routine
 expect(opponent).toBe('Casey Lee')
 expect(steps[1].cue).toContain('Shorten the backswing')
 expect(steps[1].label).toBe('From 2 match days')
 expect(steps[2].title).toContain('Movement')
 expect(first).toBe(plays.movement.singles)
 expect(reset).toBe(prep.reset)
 const preview=matchDayPlan(inputs(rows),'singles','net').routine
 expect(preview.first).toBe(plays.net.singles)
 expect(preview.steps[1]).toEqual(steps[1])
 expect([...memory]).toEqual(before)
 expect(JSON.stringify(game.routine)).not.toMatch(/Private text|Casey Lee Jr|return\/work|6-4/)
})
it('keeps ambiguous or edited scorecards out of the specific matchup cue',()=>{
 const card=meeting('one','2026-12-04')
 const routine=(cards:ReviewCard[])=>matchDayPlan(inputs(cards),'singles').routine
 expect(routine([card]).steps[1].label).toBe('From a matchup review')
 const sameDay=meeting('two',card.match_date)
 expect(routine([card,sameDay]).steps[1].cue).toBe(plays.return.warm)
 for(const item of [{...card,score:'6-4 7-5'},{...card,opponent:'Casey'},meeting('future','2026-12-26'),
  meeting('doubles',card.match_date,{format:'doubles'})]){
  expect(routine([item]).steps[1].label).toBe('Your match focus')
 }
 const other=matchDayPlan({...inputs([card]),owner:'other'},'singles')
 expect(other.routine.steps[1].cue).not.toContain('Shorten the backswing')
})
it('keeps an unconfirmed format or a draw placeholder out of the warm-up',()=>{
 const cards=[meeting('c','2026-12-05')]
 const unknown=eventBrief(owner,cards,today,{...event,scorecardFormat:undefined},'singles',[])!
 expect(unknown.routine.opponent).toBeUndefined()
 expect(unknown.record).toBeUndefined()
 const draw=eventBrief(owner,cards,today,{...event,competitionMatch:{opponent:'Winner of pool A'}},'singles',[])!
 expect(draw.routine.opponent).toBeUndefined()
 const first=matchDayPlan(inputs([]),'singles').routine
 expect(first.steps[1].cue).toBe(plays.return.warm)
 expect(first.steps[0].cue).not.toContain('partner')
 const team=matchDayPlan({...inputs(cards),competition:undefined},'doubles','serve').routine
 expect(team.steps[0].label).toContain('partner')
 expect(team.steps[2].cue).toContain('partner')
 expect(team.opponent).toBeUndefined()
})
it('handles exact boundaries, skips and a delayed tick on both clocks',()=>{
 for(const [length,boundaries] of [[2,[30,90,120]],[5,[60,180,300]]] as const){
  expect(warmupPhase(length,-1).remaining).toBe(boundaries[0])
  boundaries.forEach((end,index)=>{
   expect(warmupPhase(length,end-.01)).toEqual({index,remaining:1,end})
   expect(warmupPhase(length,end).index).toBe(index+1)
  })
  expect(warmupPhase(length,boundaries[1]+9).remaining).toBe(length*60-boundaries[1]-9)
  expect(warmupPhase(length,1000).remaining).toBe(0)
 }
})
