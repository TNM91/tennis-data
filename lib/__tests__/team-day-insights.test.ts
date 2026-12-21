import {expect,it} from 'vitest'
import {coverOptions,coverRecord,kickoff,recordInsights,readiness} from '../../mobile/src/team-day-insights'
import type {TeamResults} from '../team-results-contract'
import {recoveryPlan,recoveryHtml} from '../../mobile/src/lineup-recovery'
import type {MatchDay} from '../team-match-day'
const match={opponent:'Aces',date:'2026-12-17',time:'18:00',timeZone:'America/Chicago',facility:'Club'}
const members=[{id:'a',name:'Alex'},{id:'b',name:'Ben'},{id:'c',name:'Chris'}]
const results:TeamResults={canEdit:true,more:false,entries:[{fixtureId:'f',match,score:{revision:'r',won:1,lost:0,myCourt:1,courtScores:['6-3, 6-4'],courtPlayers:[[members[1],members[2]]]}}]}
it('prioritizes a winning pair and never suggests the same reserve on two courts',()=>{
 const courts=[{players:['out']},{players:['c','out2']}]
 const day:MatchDay={captain:true,draft:false,reserves:[members[1],members[0],members[2]],progress:[],
  requests:['out','out2'].map(player=>({player,stamp:player,offered:false,name:null,pending:false}))}
 const plan=recoveryPlan(day,courts,results)
 expect(plan.map(p=>p.pick?.id)).toEqual(['a','b'])
 expect(recoveryHtml(plan,['Singles 1','Doubles 1'],{c:'Chris',out:'<Pat>',out2:'Sam'})).toContain('1W 0L with Chris')
 expect(recoveryPlan({...day,captain:false},courts,results)).toEqual([])
 expect(recoveryPlan({...day,draft:true},courts,results)).toEqual([])
 expect(recoveryPlan(day,courts,results,'f')[0].pick?.id).toBe('b')
 day.requests[0].pending=true
 day.invitations=[{reserve:'b',player:'out',stamp:'x',mine:false,state:'waiting',name:'Ben'}]
 expect(recoveryPlan(day,courts,results).map(p=>p.pick?.id)).toEqual(['a'])
 day.progress=[{court:2,phase:'playing',stamp:'x',won:null,score:null}]
 expect(recoveryPlan(day,courts,results)).toEqual([])
})

it('uses the club clock, and avoids a countdown for unscheduled matches',()=>{
 expect(kickoff(match,Date.parse('2026-12-17T23:29:20Z'))).toBe('In 31m')
 expect(kickoff({...match,time:''})).toBe('Time to be confirmed')
})
it('only ranks available reserves, using previous pairings with the remaining player',()=>{
 const ranked=coverOptions(results,['c','out'],members.slice(0,2),['out'])
 expect(ranked.map(r=>r.id)).toEqual(['b','a'])
 expect(ranked[0].together).toBe(1)
 expect(coverOptions(results,['c','out'],members.slice(0,2),['c','out'])[0].together).toBe(0)
 expect(recordInsights(results,'b')).toContain('Chris · 1W · 0L')
 expect(recordInsights({...results,entries:[]},'b')).toBe('')
})
it('keeps court records specific to format and partner and skips defaults and the current fixture',()=>{
 const previous=results.entries[0]
 const history={...results,entries:[previous,...['3-6 4-6','W-DEFAULT','6-1 6-2'].map((score,i)=>({
  ...previous,fixtureId:String(i),score:{...previous.score!,courtScores:[score]}
 }))]}
 const [ben,alex]=coverOptions(history,['out','c'],members.slice(0,2),['out'],'2')
 expect(ben).toMatchObject({format:2,wins:1,together:2,pairWins:1})
 expect(coverRecord(ben,{c:'Chris & Co'},true)).toContain('With Chris &amp; Co · 1W 1L')
 expect(coverRecord(alex,{},true)).toBe('')
 expect(coverOptions(history,['out'],[members[1]],['out'])[0].format).toBe(0)
 expect(coverOptions(undefined,['out'],members,['out']).map(p=>p.id)).toEqual(['a','b','c'])
})
it('does not reveal team totals to players or count confirmations from another lineup',()=>{
 const lineup={version:'v',courts:[{players:['c'],format:'singles' as const}],names:{c:'Chris'}}
 const snap={match,lineup,revision:'r',arrivals:{own:null}}
 expect(readiness(snap)).toBe('')
 const text=readiness({...snap,arrivals:{own:null,team:[]}},{own:null,sharedLineup:{...lineup,version:'old'},lineupReplies:[]})
 expect(text).toContain('Lineup replies unavailable')
 expect(text).toContain('No check-in')
})
