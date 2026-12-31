import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {reviewFingerprint,type ReviewCard} from '../../mobile/src/tiq-match-review'
import {reviewKey,takeawayKey} from '../../mobile/src/tiq-progress-keys'
import {playerProfile,profileDraft,competitionWindow,eventBrief,pairStrategy} from '../../mobile/src/player-intelligence'
import type {CalendarOccurrence} from '../../mobile/src/calendar-data'
import {strengthChange,readStrength} from '../match-strengths'
import {tiqSkills} from '../tiq-assessment-skills'
import {readLineupRoster,readTeamMatchReplies} from '../team-match-replies-contract'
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
const event={date:'2026-12-25',time:'14:00',source:'competition',readiness:'Available',scorecardFormat:'doubles',
 competitionMatch:{opponent:'a  & B'},title:'Final'} as CalendarOccurrence
it('keeps a saved match pick separate from assessment and past results',()=>{
 const rows=[mark(card(21)),mark(card(22)),card(20)]
 const report=playerProfile(owner,rows,today,'doubles',[],'serve-target-call')
 expect(report.skill?.id).toBe('return')
 expect(report.next?.id).toBe('20')
 expect(report.week).toBe(3)
 expect(playerProfile('b',rows,today,'doubles',[]).skill).toBeUndefined()
 const singles=playerProfile(owner,rows,today,'singles',[],'serve-target-call')
 expect(singles.recent).toBe(0)
 expect(singles.source).toBe('Self-assessment')
 expect(profileDraft(report,true,[])).toBe('')
 expect(profileDraft(report,true,['focus','opponent','custom'])).toBe('My doubles update\nI’m working on my return.\nWhat should I try next?')
})
it('includes only the next seven days of current available competition matches',()=>{
 const last={...event,date:'2026-12-30'}
 expect(competitionWindow([last,event,{...event,date:'2026-12-23'},{...event,date:'2026-12-31'},
  {...event,source:'personal'},{...event,competitionMatch:undefined},{...event,matchNeedsReply:true},
  {...event,readiness:'Completed'}],today)).toEqual([event,last])
})
it('uses only exact opponent history in the selected format and lets saved focus win',()=>{
 const rows=[mark(card(21)),mark(card(22)),card(23,{opponent:'A & B2'})]
 const brief=eventBrief(owner,rows,today,event,'doubles',[])
 expect(brief?.record?.wins).toBe(2)
 expect(brief?.focus.id).toBe('serve')
 expect(brief?.reset).toContain('30–30')
 expect(brief?.partner).toBeTruthy()
 expect(eventBrief(owner,rows,today,event,'singles',[])).toBeUndefined()
 expect(eventBrief(owner,rows,today,{...event,competitionMatch:{opponent:'A'}},'doubles',[])?.record).toBeUndefined()
 for(const opponent of ['TBD','Winner of pool B','']){
  expect(eventBrief(owner,[...rows,card(20,{opponent})],today,{...event,competitionMatch:{opponent}},'doubles',[])?.record).toBeUndefined()
 }
 store.set('tiq:match-focus:v1:'+owner,JSON.stringify([{day:event.date,format:'doubles',skill:'net'}]))
 expect(eventBrief(owner,rows,today,event,'doubles',[])?.focus.id).toBe('net')
})
it('limits practice evidence to the confirmed match and respects rematches and a saved plan',()=>{
 const skill=tiqSkills.find(s=>s.id==='movement')!
 const cue={date:event.date,format:'doubles' as const,skill,trend:'up',summary:'Held up more often',
  before:'0 of 2',after:'2 of 2',metric:'held' as const}
 const brief=(game=event,rows:ReviewCard[]=[])=>eventBrief(owner,rows,today,game,'doubles',[],()=>cue)
 expect(brief()?.carry).toBe(cue)
 expect(brief()?.focus).toBe(skill)
 expect(brief({...event,scorecardFormat:undefined})?.carry).toBeUndefined()
 expect(brief({...event,date:'2026-12-26'})?.carry).toBeUndefined()
 expect(brief({...event,matchNeedsReply:true})).toBeUndefined()
 expect(brief({...event,readiness:'Schedule changed · Reply again'})).toBeUndefined()
 const rematch=brief(event,[mark(card(21)),mark(card(22))])
 expect(rematch?.focus.id).toBe('serve')
 expect(rematch?.carry).toBeUndefined()
 const latest=card(23,{opponent:'Practice partner'})
 store.set(takeawayKey(owner,latest.id),'crosscourt-consistency')
 const chosen=brief(event,[latest])
 expect(chosen?.focus.id).toBe('rally')
 expect(chosen?.drill.id).toBe('crosscourt-consistency')
 expect(chosen?.carry).toBeUndefined()
 expect(brief(event,[{...latest,format:'singles'}])?.carry).toBe(cue)
 store.set('tiq:match-focus:v1:'+owner,JSON.stringify([{day:event.date,format:'doubles',skill:'net'}]))
 expect(brief(event,[latest])?.focus.id).toBe('net')
 expect(brief()?.carry).toBeUndefined()
})
it('keeps a singles league opener and follow-up separate from doubles',()=>{
 const league={...event,kind:'league',scorecardFormat:'singles' as const}
 const rows=[mark(card(21)),mark(card(20,{format:'singles'}),'net','movement'),card(23,{format:'singles'})]
 const brief=eventBrief(owner,rows,today,league,'singles',[])
 expect(brief?.record?.wins).toBe(2)
 expect(brief?.partner).toBeUndefined()
 expect(brief?.focus.id).toBe('net')
 expect(playerProfile(owner,rows,today,'singles',[]).next?.id).toBe('23')
 expect(playerProfile(owner,rows,today,'doubles',[]).next).toBeUndefined()
})
it('keeps a delegated lineup editor and a player who is out free of shared skills',()=>{
 const id=crypto.randomUUID()
 const roster=[{id,name:'Lee',choice:'in' as const,strength:'net' as const}]
 expect(readLineupRoster(roster)).toEqual([{id,name:'Lee',choice:'in'}])
 const note={reply:id,version:crypto.randomUUID(),skill:'net'}
 expect(readTeamMatchReplies({own:{id,choice:'out'},strength:note})).toEqual({own:{id,choice:'out'}})
 expect(readTeamMatchReplies({own:{id,choice:'in'},strength:note}).strength).toEqual(note)
})
it('handles an unfamiliar player with no shared information',()=>{
 const rookie=playerProfile(owner,[],today,'doubles',[])
 expect(profileDraft(rookie,false,['focus','practice','style','form'])).toBe('')
 expect(eventBrief(owner,[],today,event,'doubles',[])?.warm).toBeTruthy()
 expect(pairStrategy('net','serve')).toContain('poach')
})
it('allows only a single current skill and rejects extra fields and mismatched receipts',()=>{
 const pick={id:crypto.randomUUID(),reply:crypto.randomUUID(),expected:null,skill:'serve'}
 expect(strengthChange(pick)).toEqual(pick)
 expect(strengthChange({...pick,notes:'private'})).toBeNull()
 expect(strengthChange({...pick,skill:'personal'})).toBeNull()
 expect(readStrength({...pick,version:pick.id},crypto.randomUUID())).toBeUndefined()
 expect(readStrength({...pick,version:null},pick.reply)).toBeUndefined()
})
