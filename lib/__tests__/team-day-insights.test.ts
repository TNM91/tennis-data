import {expect,it} from 'vitest'
import {backupComparison,coverOptions,coverRecord,kickoff,recordInsights,readiness} from '../../mobile/src/team-day-insights'
import type {TeamResults} from '../team-results-contract'
import {recoveryPlan,recoveryHtml} from '../../mobile/src/lineup-recovery'
import type {MatchDay} from '../team-match-day'
import {boardOverview,courtActivity,courtTools,ticketScore} from '../../mobile/src/team-day-center'
const match={opponent:'Aces',date:'2026-12-17',time:'18:00',timeZone:'America/Chicago',facility:'Club'}
const members=[{id:'a',name:'Alex'},{id:'b',name:'Ben'},{id:'c',name:'Chris'}]

function scoreTicket(){
 const lineup={version:'v',courts:[{format:'doubles' as const,players:['a','b']}],names:{a:'Alex',b:'Ben'}}
 const snap={match:{...match,date:'2024-05-01'},revision:'r',lineup,arrivals:{own:null}}
 const board:NonNullable<MatchDay['board']>={locations:[],reports:[],games:[],decisions:[],notice:null}
 const day:MatchDay={captain:false,draft:false,reserves:[],requests:[],board,
  progress:[{court:1,stamp:'s',phase:'playing',won:null,score:null}]}
 return {snap,board,day}
}
it('puts the assigned score first without also offering a jump or a stale live score',()=>{
 const {day,board,snap}=scoreTicket()
 const overview=(id='a')=>boardOverview(day,snap,id,['Doubles 1'])
 const tools=()=>courtTools(day,1,'a',snap.lineup.names,true,false)
 board.games.push({court:1,score:'6-3, 5-4',stamp:'s'})
 expect(overview().lead).toBe(1)
 expect(overview().controls).not.toContain('jump/1')
 expect(tools()).toContain('Live · 6-3, 5-4')
 expect(overview('c').lead).toBeUndefined()
 board.notice={reason:'weather',paused:'weather',mine:false,stamp:'n'}
 expect(overview().lead).toBeUndefined()
 expect(overview().controls).toContain('jump/1')
 board.notice=null
 board.reports.push({player:'a',court:1,returned:false,won:true,stamp:'s',score:'6-3, 6-4'})
 expect(overview().lead).toBe(1)
 expect(tools()).toContain('Awaiting captain approval')
 expect(tools()).not.toContain('5-4')
 board.reports[0].returned=true
 expect(overview('b').lead).toBeUndefined()
 expect(tools()).toContain('Correct score')
 board.reports[0].returned=false
 day.captain=true
 expect(overview().lead).toBe(1)
 expect(overview().controls).not.toContain('jump/')
})
it('keeps the captain review on the ticket court and lets weather or coverage take precedence',()=>{
 const {day,board,snap}=scoreTicket()
 day.captain=true
 snap.lineup.courts.push({format:'doubles',players:['c','d']})
 const focus=()=>boardOverview(day,snap,'a',['Doubles 1','Doubles 2']).lead
 const pending={court:2,player:'c',stamp:'p',score:'6-3, 6-4',won:true,returned:false}
 board.reports.push(pending,{...pending,court:1,player:'b'})
 expect(focus()).toBe(2)
 expect(focus()).toBe(ticketScore(day,snap,'a')?.court)
 pending.returned=true
 expect(focus()).toBe(1)
 board.notice={reason:'weather',paused:'weather',mine:false,stamp:'n'}
 expect(focus()).toBeUndefined()
 board.notice=null
 day.requests.push({player:'c',pending:true,offered:false,name:null,stamp:'w'})
 expect(focus()).toBeUndefined()
})
it('counts a court only once when its reported score is pending or returned',()=>{
 const {day,board}=scoreTicket()
 expect(courtActivity(day,0)).toBe('1 in play')
 board.reports.push({player:'a',court:1,returned:false,won:true,stamp:'s',score:'6-3, 6-4'})
 expect(courtActivity(day,0)).toBe('1 in review')
 day.progress.push({...day.progress[0],court:2})
 expect(courtActivity(day,0)).toBe('1 in play · 1 in review')
 board.reports[0].returned=true
 expect(courtActivity(day,0)).toBe('1 in play · Correction requested')
 board.notice={reason:'weather',paused:'weather',mine:false,stamp:'n'}
 expect(courtActivity(day,0)).toBe('On hold')
 expect(courtActivity(day,1)).toBe('1 court needs cover')
})
it('limits a correction to the reporting player and points captains at pending scores only',()=>{
 const {snap,board,day}=scoreTicket()
 expect(ticketScore(day,snap,'a')).toEqual({court:1,label:'Report score',edit:true})
 expect(ticketScore(day,snap,'c')).toBeUndefined()
 board.reports.push({player:'b',court:1,returned:false,won:true,stamp:'s',score:'6-2, 6-2'})
 expect(ticketScore(day,snap,'a')?.edit).toBe(false)
 const captain={...day,captain:true}
 expect(ticketScore(captain,snap,'c')).toEqual({court:1,label:'Review score',edit:false})
 board.reports[0].returned=true
 expect(ticketScore(day,snap,'a')).toBeUndefined()
 expect(ticketScore(day,snap,'b')?.label).toBe('Correct score')
 expect(ticketScore(captain,snap,'c')).toBeUndefined()
})
it('does not direct a player to report a future, paused, withdrawn or finished court',()=>{
 const {snap,board,day}=scoreTicket()
 expect(ticketScore(day,{...snap,match:{...match,date:'2099-04-10'}},'a')).toBeUndefined()
 board.notice={reason:'weather',paused:'weather',mine:false,stamp:'n'}
 expect(ticketScore(day,snap,'a')).toBeUndefined()
 board.notice=null
 day.requests.push({player:'b',offered:false,pending:false,stamp:'m',name:null})
 expect(ticketScore(day,snap,'a')).toBeUndefined()
 day.progress[0].phase='finished'
 expect(ticketScore(day,snap,'a')).toEqual({court:1,label:'Your result',edit:false})
})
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

it('puts a winning partner first, then uses the listed position without treating a tie as a recommendation',()=>{
 const choices=members.slice(0,2)
 const positions=new Map([['a','doubles'],['b','singles']] as const)
 const compare=(history?:TeamResults,fixture?:string,out=['out'])=>
  backupComparison(history,['c','out'],choices,out,fixture,{c:'Chris'},positions).rows
 expect(compare(results)[0]).toMatchObject({id:'b',label:expect.stringContaining('Won together')})
 expect(compare(results,'f')[0]).toMatchObject({id:'a',record:'<small>Listed for doubles</small>'})
 expect(compare(undefined)[0].label).toContain('Suggested')
 expect(compare(results,undefined,['c','out']).every(p=>!p.partner&&!p.pairWins)).toBe(true)
 const singles=backupComparison(results,['out'],choices,['out'],undefined,{},positions)
 expect(singles.rows[0]).toMatchObject({id:'b',position:'singles',format:0})
 const tied=backupComparison(undefined,['out'],choices,['out'],undefined,{},new Map([['a','singles'],['b','singles']]))
 expect(tied.rows.every(p=>!p.label)).toBe(true)
 expect(backupComparison(undefined,['out'],choices,['out'],undefined,{}).rows.every(p=>!p.label)).toBe(true)
})
it('preserves a doubles specialist for the right court and skips active invitations',()=>{
 const courts=[{players:['out']},{players:['c','out2']}]
 const day:MatchDay={captain:true,draft:false,reserves:members,progress:[],
  requests:['out','out2'].map(player=>({player,stamp:player,offered:false,name:null,pending:false}))}
 const positions=new Map([['a','doubles'],['b','singles']] as const)
 expect(recoveryPlan(day,courts,undefined,undefined,positions).map(r=>r.pick?.id)).toEqual(['b','a'])
 day.invitations=[{player:'out',reserve:'a',stamp:'x',state:'available',name:'Alex',mine:false}]
 expect(recoveryPlan(day,courts,undefined,undefined,positions).map(r=>r.pick?.id)).toEqual(['b',undefined])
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
