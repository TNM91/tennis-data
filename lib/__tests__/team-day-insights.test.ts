import {expect,it} from 'vitest'
import {coverOptions,kickoff,recordInsights,readiness} from '../../mobile/src/team-day-insights'
import type {TeamResults} from '../team-results-contract'
const match={opponent:'Aces',date:'2026-12-17',time:'18:00',timeZone:'America/Chicago',facility:'Club'}
const members=[{id:'a',name:'Alex'},{id:'b',name:'Ben'},{id:'c',name:'Chris'}]
const results:TeamResults={canEdit:true,more:false,entries:[{fixtureId:'f',match,score:{revision:'r',won:1,lost:0,myCourt:1,courtScores:['6-3, 6-4'],courtPlayers:[[members[1],members[2]]]}}]}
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
it('does not reveal team totals to players or count confirmations from another lineup',()=>{
 const lineup={version:'v',courts:[{players:['c'],format:'singles' as const}],names:{c:'Chris'}}
 const snap={match,lineup,revision:'r',arrivals:{own:null}}
 expect(readiness(snap)).toBe('')
 const text=readiness({...snap,arrivals:{own:null,team:[]}},{own:null,sharedLineup:{...lineup,version:'old'},lineupReplies:[]})
 expect(text).toContain('Lineup replies unavailable')
 expect(text).toContain('No check-in')
})
