import {expect,it} from 'vitest'
import {gamePlanHtml,matchGamePlan} from '../../mobile/src/match-game-plan'
import type {TeamResults,TeamResultEntry} from '../team-results-contract'
import type {MatchLineupCourt} from '../team-match-lineup-contract'
import type {TeamMatchReplies} from '../team-match-replies-contract'

const match={opponent:'Topspin Club',date:'2026-11-15',time:'17:30',timeZone:'America/Chicago',facility:'Private club'}
const roster=['Alex','Casey','Jo','Mel'].map((name,i)=>({name,id:'id-'+i,choice:'in' as const}))
const [a,b,c,d]=roster.map(p=>p.id)
const replies:TeamMatchReplies={own:null,lineupRoster:roster}
const doubles:MatchLineupCourt={format:'doubles',players:['','']}
const singles:MatchLineupCourt={format:'singles',players:['']}
function game(n:number,ids:string[],options:Partial<typeof match>={},score='6-1 6-4'):TeamResultEntry{
 const won=score.startsWith('6')||score==='W-DEFAULT'?1:0
 return {fixtureId:'fixture-'+n,match:{...match,date:'2026-11-0'+n,...options},
  score:{revision:'hidden-'+n,won,lost:1-won,courtScores:[score],
   courtPlayers:[ids.map(id=>({id,name:roster.find(p=>p.id===id)!.name}))]}}
}
function plan(entries:TeamResultEntry[],courts=[doubles],available=replies){
 return matchGamePlan('Aces',match,'current',courts,available,{entries,canEdit:true,more:false})
}

it('uses only earlier scores in this room and weights exact rematches without inflating records',()=>{
 const entries=[game(1,[a,b],{opponent:'Topspin Club II'}),game(2,[b,a],{opponent:'Elsewhere'}),
  game(3,[c,d],{opponent:'  topspin   club  '}),game(4,[a,b],{date:match.date,time:'19:00'}),
  game(5,[a,b],{date:match.date,time:''}),game(6,[b,a],{date:match.date,timeZone:'America/New_York',time:'09:00'}),
  {...game(7,[a,b]),fixtureId:'current'}]
 const result=plan(entries)
 expect(result.summary?.record).toBe('1W · 0L')
 expect(result.courts[0].players).toEqual([c,d])
 expect(result.rows[0].evidence).toBe('1W · 0L together · 1W · 0L vs this team')
 expect(plan([game(1,[a,b],{date:match.date,time:'17:29'})]).summary?.record).toBe('1W · 0L')
})

it('respects manual slots before open courts, distinct partners, and singles evidence',()=>{
 const courts=[doubles,{...doubles,players:['',a]},singles]
 const result=plan([game(1,[a,b]),game(2,[b,a]),game(3,[c]),game(4,[a,c]),game(5,[d])],courts)
 expect(result.courts.map(line=>line.players)).toEqual([['',''],[b,a],[c]])
 expect(courts[1].players).toEqual(['',a])
 expect(result.added).toBe(2)
 expect(result.message).toContain('Doubles 2 — Casey & Alex')
 expect(result.message).not.toMatch(/Private club|hidden-|id-|together|in singles|6-1/)
 expect(result.message.length).toBeLessThanOrEqual(2400)
})

it('leaves unproven combinations and unavailable players open and rejects duplicate manual picks',()=>{
 const history=[game(1,[a,b]),game(2,[c,d],{},'W-DEFAULT'),game(3,[c,d],{},'3-6 3-6')]
 for(const choice of [null,'maybe','out'] as const){
  const available={own:null,lineupRoster:roster.map(p=>p.id===a?{...p,choice}:p)}
  const result=plan(history,[doubles],available)
  expect(result.added).toBe(0)
  expect(result.message).toBe('')
  expect(plan(history,[{...doubles,players:[a,'']}],available).message).toBe('')
 }
 const duplicate=plan(history,[{...singles,players:[c]},{...doubles,players:[c,'']},doubles])
 expect(duplicate.issue).toContain('two courts')
 expect(duplicate.message).toBe('')
 expect(duplicate.added).toBe(0)
 expect(plan([game(1,[a,b]),game(2,[b,a],{},'2-6 3-6')]).added).toBe(0)
})

it('requires full captain history and never interprets placeholder labels or unlinked names as evidence',()=>{
 const history:TeamResults={entries:[game(1,[a,b],{opponent:'TBD'})],canEdit:true,more:false}
 for(const restricted of [{...history,more:true},{...history,canEdit:false}]){
  expect(()=>matchGamePlan('Team',match,'v',[doubles],replies,restricted)).toThrow()
 }
 expect(()=>matchGamePlan('Team',match,'v',[doubles],{own:null},history)).toThrow()
 const unknown=matchGamePlan('Team',{...match,opponent:'TBD'},'v',[doubles],replies,history)
 expect(unknown.summary).toBeUndefined()
 const entry=game(1,[a,b])
 entry.score!.courtPlayers=[[{name:'Alex'},{name:'Casey'}]]
 expect(plan([entry]).added).toBe(0)
 const empty=matchGamePlan('Team',{...match,opponent:'<Test>'},'v',[],replies,history)
 expect(gamePlanHtml(empty)).toContain('&lt;Test&gt;')
 expect(gamePlanHtml(empty)).not.toMatch(/<Test>|data-plan-apply|data-plan-share/)
})
