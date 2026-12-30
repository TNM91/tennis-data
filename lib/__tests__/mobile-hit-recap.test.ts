import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest'
import {hitBreakdown,hitComparison,hitPractice} from '../../mobile/src/hit-recap'
import {reviewKey,hitPlansKey} from '../../mobile/src/tiq-progress-keys'
import {answerHitPlan,forgetHitPlan,openingFeedback,rememberHitPlan,seenHitPlan} from '../../mobile/src/hit-plan-feedback'
import {clearMonthlyGoal} from '../../mobile/src/monthly-goal'
import {reviewFingerprint} from '../../mobile/src/tiq-match-review'
import {confirmedRematch,previousHitIds,recentHitIds,type PersonalMatch} from '../../mobile/src/personal-match-data'
import {drillGamePlan} from '../../mobile/src/tiq-game-plan'
import {tiqSkills} from '../tiq-assessment-skills'
import {scorecardFocusOptions} from '../level-up/scorecard-practice'
import type {CalendarChatHit} from '../chat-hit-contract'

const match:PersonalMatch={
  id:'saved',chat_hit_id:'hit-16',calendar_match_id:null,revision:'latest',created_at:'2026-11-16T23:00Z',
  match_date:'2026-11-16',opponent:'Jamie',score:'6-4 6-3',format:'singles',outcome:'Won',
  court_venue_key:'vetta-west',court_feedback:null,
}
function hit(day:number):CalendarChatHit{
  const date='2026-11-'+String(day).padStart(2,'0')
  return {date,id:'hit-'+day,time:'14:00',startsAt:date+'T20:00:00Z',clubId:'vetta-west',status:'accepted',
    proposedBy:'player',partner:'Jamie',room:'same-chat'}
}

describe('game plan follow-up',()=>{
  const store=new Map<string,string>()
  const owner='player',id='return-depth-lane'
  beforeEach(()=>{
    store.clear()
    vi.spyOn(Date,'now').mockReturnValue(Date.parse(hit(15).startsAt))
    vi.stubGlobal('localStorage',{
      getItem:(k:string)=>store.get(k)??null,
      setItem:(k:string,v:string)=>store.set(k,v),
      removeItem:(k:string)=>store.delete(k)
    })
  })
  afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks()})

  it('only offers the confirmed opening actually displayed on this account, date, hit and format',()=>{
    rememberHitPlan(owner,hit(15),'singles',id,false)
    rememberHitPlan(owner,{...hit(16),status:'proposed'},'singles',id,false)
    rememberHitPlan(owner,hit(16),'singles','doubles-return-first-move',false)
    expect(store.size).toBe(0)
    rememberHitPlan(owner,hit(16),'singles',id,false)
    expect(seenHitPlan(owner,match)?.drill).toBe(id)
    expect(seenHitPlan('other',match)).toBeUndefined()
    expect(seenHitPlan(owner,{...match,match_date:'2026-11-17'})).toBeUndefined()
    expect(seenHitPlan(owner,{...match,chat_hit_id:'another-hit'})).toBeUndefined()
    expect(seenHitPlan(owner,{...match,format:'doubles'})).toBeUndefined()
    expect(openingFeedback(owner,match)).toBeUndefined()
    expect(store.get(hitPlansKey(owner))).not.toMatch(/Jamie|vetta|6-4|same-chat|Return through/)
  })
  it('uses the answer rather than the result, preserves a successful variation and allows clearing',()=>{
    rememberHitPlan(owner,hit(16),'singles',id,true)
    const seen=seenHitPlan(owner,match)!
    const worked=answerHitPlan(owner,match,seen,'worked')!
    expect(openingFeedback(owner,{...match,outcome:'Lost'})).toMatchObject({id,alternate:true})
    expect(answerHitPlan(owner,match,seen,'adjust')).toBeUndefined()
    const adjust=answerHitPlan(owner,match,worked,'adjust')!
    expect(hitPractice(owner,[match],null)).toMatchObject({id,alternate:false,label:'New opening'})
    expect(openingFeedback(owner,{...match,id:'replacement'})).toBeUndefined()
    const skipped=answerHitPlan(owner,match,adjust,'skipped')!
    expect(openingFeedback(owner,match)).toBeUndefined()
    expect(answerHitPlan(owner,match,skipped,'skipped')?.answer).toBeUndefined()
    expect(seenHitPlan(owner,match)?.answer).toBeUndefined()
  })
  it('keeps an explicit post-match drill or skill ahead of an earlier tactic',()=>{
    rememberHitPlan(owner,hit(16),'singles',id,false)
    answerHitPlan(owner,match,seenHitPlan(owner,match)!,'adjust')
    expect(hitPractice(owner,[match],null)?.alternate).toBe(true)
    store.set(reviewKey(owner,match.id),JSON.stringify({match:reviewFingerprint(match),work:'serve'}))
    expect(hitPractice(owner,[match],null)).toMatchObject({id:'serve-target-call',alternate:false})
    expect(hitPractice(owner,[match],'crosscourt-consistency')).toMatchObject({id:'crosscourt-consistency',alternate:false})
    expect(hitPractice(owner,[match],id)).toMatchObject({id,alternate:true})
  })
  it('bounds storage, ignores invalid data and clears only the intended account or hit',()=>{
    store.set(hitPlansKey(owner),'unreadable')
    expect(seenHitPlan(owner,match)).toBeUndefined()
    store.delete(hitPlansKey(owner))
    for(let i=0;i<52;i++)rememberHitPlan(owner,{...hit(16),id:'key-'+i},'singles',id,false)
    expect(JSON.parse(store.get(hitPlansKey(owner))!)).toHaveLength(48)
    rememberHitPlan(owner,hit(16),'singles',id,false)
    rememberHitPlan(owner,hit(16),'doubles',id,true)
    rememberHitPlan('other',hit(16),'singles',id,false)
    forgetHitPlan(owner,match)
    expect(seenHitPlan(owner,match)).toBeUndefined()
    expect(seenHitPlan(owner,{...match,format:'doubles'})).toBeUndefined()
    clearMonthlyGoal(owner)
    expect(store.has(hitPlansKey(owner))).toBe(false)
    expect(seenHitPlan('other',match)?.drill).toBe(id)
  })
})

describe('personal hitting recap',()=>{
  it('checks the accepted slot and room again before showing a private plan',()=>{
    const source=hit(16),now=Date.parse(hit(15).startsAt)
    expect(confirmedRematch(source,[{...source,partner:'New name'}],now)?.partner).toBe('New name')
    for(const update of [{status:'cancelled' as const},{startsAt:hit(17).startsAt},{date:hit(17).date},
      {id:'other'},{room:'other'},{clubId:'vetta-concord'}]){
      expect(confirmedRematch(source,[{...source,...update}],now)).toBeUndefined()
    }
    expect(confirmedRematch({...source,status:'proposed'},[source],now)).toBeUndefined()
    expect(confirmedRematch(source,[source],Date.parse(source.startsAt))).toBeUndefined()
  })
  it('uses up to ten prior hits in this chat and skips future, cancelled and unrelated hits',()=>{
    const source=hit(20),now=Date.parse(hit(16).startsAt)
    const rows=[source,hit(19),hit(16),{...hit(15),room:'other'},{...hit(14),status:'cancelled' as const},
      ...Array.from({length:13},(_,i)=>hit(i+1))]
    expect(previousHitIds(source,rows,now)).toEqual(Array.from({length:10},(_,i)=>'hit-'+(13-i)))
  })
  it('has a tactical plan for every TiQ drill and eligible warm-up',()=>{
    for(const id of [...tiqSkills.map(s=>s.drill.id),...scorecardFocusOptions.map(c=>c.cardId)]){
      expect(drillGamePlan(id,'doubles')).toMatchObject({first:expect.any(String),warm:expect.any(String),reset:expect.any(String)})
      for(const mode of ['singles','doubles'] as const){
        const base=drillGamePlan(id,mode)
        if(base)expect(drillGamePlan(id,mode,true)?.first).not.toBe(base.first)
      }
      if(id==='doubles-return-first-move')expect(drillGamePlan(id,'singles')).toBeUndefined()
      else expect(drillGamePlan(id,'singles')?.first).not.toBe(drillGamePlan(id,'doubles')?.first)
    }
    expect(drillGamePlan('unknown','singles')).toBeUndefined()
  })
  it('orients games toward the owner and keeps the deciding tiebreak out of the count',()=>{
    expect(hitBreakdown(match)).toMatchObject({games:12,total:19})
    expect(hitBreakdown({score:'6-4 6-3',outcome:'Lost'})).toMatchObject({games:7,total:19})
    expect(hitBreakdown({score:'4-6 3-6',outcome:'Lost'})).toMatchObject({games:7,total:19})
    expect(hitBreakdown({score:'6-4, 3-6, 10-7',outcome:'Lost'})).toEqual({games:10,total:19,breaker:'7–10'})
    expect(hitBreakdown({score:'6-4, 3-6, 7-10',outcome:'Won'})).toEqual({games:10,total:19,breaker:'10–7'})
  })
  it('does not estimate games on incomplete scores or walkovers',()=>{
    for(const score of ['6-4 2-1 RET','walkover','W-DEFAULT','5-4'])expect(hitBreakdown({score,outcome:'Won'})).toBeUndefined()
  })
  it('uses the verified room even after a rename and stops at this hit',()=>{
    const hits=[hit(17),{...hit(14),room:'different-chat'},{...hit(16),id:'simultaneous'},hit(16),{...hit(13),partner:'Earlier name'},
      {...hit(15),status:'cancelled' as const},{...hit(16),id:'evening',startsAt:'2026-11-16T22:00:00Z'}]
    expect(recentHitIds(hits,match)).toEqual(['hit-16','hit-13'])
    expect(recentHitIds(hits,{...match,match_date:'2026-11-15'})).toEqual([])
    expect(recentHitIds(hits,{...match,chat_hit_id:null})).toEqual([])
    expect(recentHitIds(hits.filter(row=>row.id!=='hit-16'),match)).toEqual([])
  })
  it('limits the lookup to the ten most recent confirmed hits through this result',()=>{
    const hits=Array.from({length:20},(_,i)=>hit(i+1))
    expect(recentHitIds(hits,match)).toEqual(Array.from({length:10},(_,i)=>'hit-'+(16-i)))
  })
  it('compares scores from the player’s side without counting match tiebreak points',()=>{
    const loss={...match,score:'6-4, 3-6, 10-7',outcome:'Lost' as const}
    expect(hitComparison([match,loss])).toEqual({count:1,
      recent:{games:12,total:19,percent:63},previous:{games:10,total:19,percent:53}})
    expect(hitComparison([loss,match])?.recent.percent).toBe(53)
  })
  it('weights games equally, uses matching windows and stops at three scores per window',()=>{
    const shutout={...match,score:'6-0 6-0',outcome:'Lost' as const}
    const four=[match,shutout,match,match]
    expect(hitComparison([...four,shutout])).toEqual({count:2,
      recent:{games:12,total:31,percent:39},previous:{games:24,total:38,percent:63}})
    const six=[...four,shutout,shutout]
    expect(hitComparison(six)?.count).toBe(3)
    expect(hitComparison([...six,match,match])).toEqual(hitComparison(six))
  })
  it('never substitutes a different format or jumps over an incomplete score',()=>{
    const retired={...match,score:'6-4 1-0 RET'}
    expect(hitComparison([match])).toBeUndefined()
    expect(hitComparison([retired,match,match])).toBeUndefined()
    expect(hitComparison([match,retired,match])).toBeUndefined()
    expect(hitComparison([match,{...match,format:'doubles'}])).toBeUndefined()
    expect(hitPractice('player',[retired],null)).toBeUndefined()
  })
  it('uses the pair’s close finishes, then honors this player’s review and eligible warm-up',()=>{
    const lost={...match,outcome:'Lost' as const,score:'6-4 3-6 7-10'}
    const scores=[match,{...lost,id:'b',match_date:'2026-11-13'},{...lost,id:'c',match_date:'2026-11-09'}]
    const note=JSON.stringify({match:reviewFingerprint(match),work:'serve'})
    vi.stubGlobal('localStorage',{getItem:(key:string)=>key===reviewKey('player',match.id)?note:null})
    try{
      expect(hitPractice('other',scores,null)).toMatchObject({id:'30-30-pressure-game',cue:expect.stringContaining('2 deciders')})
      expect(hitPractice('player',scores,null)?.id).toBe('serve-target-call')
      expect(hitPractice('player',scores,'return-depth-lane')?.id).toBe('return-depth-lane')
      expect(hitPractice('player',scores,'doubles-return-first-move')?.id).toBe('serve-target-call')
      expect(hitPractice('player',[{...match,format:'doubles'}],'doubles-return-first-move')?.id).toBe('doubles-return-first-move')
      expect(hitPractice('player',[{...match,score:'6-2 6-2'}],null)?.id).toBe('wall-rally-rhythm')
    }finally{vi.unstubAllGlobals()}
  })
})
