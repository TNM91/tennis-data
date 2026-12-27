import {expect,it} from 'vitest'
import {seasonPanel,seasonStats,weeklyRecap,lineupInsights} from '../../mobile/src/team-season'
import type {TeamResults} from '../team-results-contract'
import type {TeamMatchReplies} from '../team-match-replies-contract'
import {maxTeamLineupCourts} from '../team-match-lineup-contract'
import {pairPreview,performancePanel,suggestPair,tryPair,unavailablePair} from '../../mobile/src/season-performance'
const duo=[{id:'a',name:'Ace'},{id:'b',name:'Lee'}]
const data:TeamResults={canEdit:true,more:false,entries:['2026-12-13','2026-12-15','2026-12-14'].map((date,i)=>({
 fixtureId:String(i),match:{date,opponent:'Club '+i,facility:'',time:'',timeZone:'America/Chicago'},
 score:{revision:'v',won:1,lost:0,courtScores:[i?'6-2, 6-3':'W-DEFAULT'],courtPlayers:[duo]},
}))}
it('keeps defaults out of pair stats and counts actual starts',()=>{
 const s=seasonStats(data)
 expect(s.streak).toBe(3)
 expect(s.pairs[0].wins).toBe(2)
 expect(s.starts.get('a')).toBe(2)
 expect(lineupInsights(data,duo.map(p=>({...p,choice:'in'})),[])).toContain('2W 0L')
 expect(lineupInsights(data,duo.map(p=>({...p,choice:'out'})),[])).not.toContain('2W 0L')
})
it('shares only the most recent Monday-based week and excludes player identities',()=>{
 const text=weeklyRecap(data,'Aces')
 expect(text).toContain('2 wins in 2 matches')
 expect(text).not.toContain('Club 0')
 expect(text).not.toContain('Lee')
})

it('compares two full sets of three starts and keeps individual rankings captain-only',()=>{
 const entries=Array.from({length:6},(_,i)=>({...data.entries[1],score:{...data.entries[1].score!,courtScores:[i<3?'6-1, 6-2':'1-6, 2-6']}}))
 expect(seasonStats(data).improved).toEqual([])
 expect(seasonPanel({...data,entries})).toContain('Ace · 0 of 3 → 3 of 3')
 expect(seasonPanel({...data,entries,canEdit:false})).not.toContain('Ace')
})

it('orders by match date, counts unlinked court scores and combines both partner orders',()=>{
 const entries=Array.from({length:6},(_,i)=>({
  ...data.entries[1],match:{...data.entries[1].match,date:'2026-12-1'+i},
  score:{...data.entries[1].score!,courtScores:[i>=2?'6-1, 6-2':'1-6, 2-6',i===5?'W-DEFAULT':'6-4 6-0'],
   courtPlayers:[i%2?[...duo].reverse():duo,[]]},
 }))
 const sample={...data,entries,more:true}
 const stats=seasonStats(sample)
 expect(stats.pairs).toEqual([{ids:['a','b'],wins:4,played:6}])
 expect(stats.pairForm.get('a/b')).toEqual([true,true,true,true,false,false])
 expect(stats.courtForm.get(2)).toEqual(Array(5).fill(true))
 const panel=seasonPanel(sample)
 expect(panel).toContain('Loaded results only')
 expect(panel).toContain('11 courts played')
 expect(panel).toContain('Won 3 of the last 3 · Previously 1 of 3')
 expect(panel).toContain('1 default excluded')
 expect(seasonPanel({...sample,canEdit:false})).not.toContain('Season performance')
 expect(seasonStats({...data,entries:[{...entries[0],score:{...entries[0].score,courtPlayers:[[duo[0],duo[0]],[]]}}]}).pairs).toEqual([])
})

const roster:TeamMatchReplies={own:null,lineupRoster:[...duo,{id:'c',name:'Kay'}].map(p=>({...p,choice:'in'}))}
const pairs=seasonStats(data).pairs
it('keeps recorded player form captain-only and excludes defaults and unconfirmed names',()=>{
 const sample={...data,entries:[...data.entries,{...data.entries[1],fixtureId:'extra',
  score:{revision:'v',won:1,lost:0,courtScores:['6-2 6-2'],courtPlayers:[[{name:'Ace'}]]}}]}
 const stats=seasonStats(sample)
 expect(stats.playerForm.get('a')).toEqual([true,true])
 const capture=performancePanel(sample,stats,'a')
 expect(capture).toContain('2 starts')
 expect(capture).toContain('Form comparison after 6 starts')
 expect(capture).toContain('With Lee')
 expect(capture).not.toContain('W-DEFAULT')
 expect(performancePanel({...sample,canEdit:false},stats,'a')).toBe('')
 expect(performancePanel(sample,stats,'unknown')).not.toContain('sp-player-card')
})
it('keeps same-name players distinct and escapes names and opponents',()=>{
 const entries=[{...data.entries[1],match:{...data.entries[1].match,opponent:'<Racquets>'},
  score:{revision:'v',won:0,lost:1,courtScores:['2-6 3-6'],courtPlayers:[[{id:'a',name:'<Lee>'},{id:'b',name:'<Lee>'}]]}}]
 const stats=seasonStats({...data,entries})
 const view=performancePanel({...data,entries},stats,'a')
 expect(view).toContain('&lt;Lee&gt; (A)')
 expect(view).toContain('With &lt;Lee&gt; (B)')
 expect(view).toContain('&lt;Racquets&gt;')
 expect(view).not.toMatch(/<Lee>|<Racquets>/)
 expect(view).toContain('0W · 1L')
 expect(view).not.toContain('data-check-pair')
})
it('focuses the suggestion and rechecks the same player without filling a different pair',()=>{
 const sample=[{ids:['b','c'],wins:8,played:8},...pairs]
 expect(suggestPair(sample,'r',roster)?.ids).toEqual(['b','c'])
 const pick=suggestPair(sample,'r',roster,undefined,'a')!
 expect(pick.ids).toEqual(['a','b'])
 expect(tryPair(pick,sample,'r',roster)?.[0].players).toEqual(['a','b'])
 expect(tryPair(pick,sample,'r',{own:null,lineupRoster:roster.lineupRoster!.slice(1)})).toBeUndefined()
 expect(tryPair(pick,[...sample,{ids:['a','c'],wins:7,played:7}],'r',roster)).toBeUndefined()
 const assigned={...roster,savedLineup:{version:'v',names:{a:'Ace'},courts:[{format:'singles' as const,players:['a']}]}}
 expect(suggestPair(sample,'r',assigned,undefined,'a')).toBeUndefined()
 expect(unavailablePair(assigned,'a')).toContain('already on Singles 1')
 expect(unavailablePair(assigned,'missing')).toContain('roster')
})

it('suggests only unassigned partners marked In with a winning record and room to play',()=>{
 expect(suggestPair(pairs,'r',{own:null})).toBeUndefined()
 for(const choice of [null,'out','maybe'] as const)
  expect(suggestPair(pairs,'r',{own:null,lineupRoster:[{...duo[0],choice},{...duo[1],choice:'in'}]})).toBeUndefined()
 expect(suggestPair([{...pairs[0],wins:1}],'r',roster)).toBeUndefined()
 const saved={version:'v',names:{},courts:[{format:'singles' as const,players:['a']}]}
 expect(suggestPair(pairs,'r',{...roster,savedLineup:saved})).toBeUndefined()
 expect(suggestPair(pairs,'r',{...roster,savedLineup:{...saved,courts:Array(maxTeamLineupCourts).fill({format:'singles',players:['']})}})).toBeUndefined()
 const pick=suggestPair([{ids:['b','c'],wins:1,played:1},...pairs],'r',roster)!
 expect(pick.ids).toEqual(['a','b'])
 expect(pairPreview(pick,roster,'<Club>','2026-11-15')).toContain('&lt;Club&gt;')
 expect(tryPair(pick,pairs,'r',roster)).toEqual([{format:'doubles',players:['a','b']}])
})

it('rechecks match, replies, results and co-captain version before filling an empty court',()=>{
 const saved={version:'v',names:{c:'Kay'},courts:[{format:'doubles' as const,players:['c','']},{format:'doubles' as const,players:['','']}]}
 const replies={...roster,savedLineup:saved}
 const pick=suggestPair(pairs,'r',replies)!
 expect(pick.court).toBe(1)
 expect(tryPair(pick,pairs,'other',replies)).toBeUndefined()
 expect(tryPair(pick,pairs,'r',{...replies,savedLineup:{...saved,version:'new'}})).toBeUndefined()
 expect(tryPair(pick,pairs,'r',{...replies,lineupRoster:[]})).toBeUndefined()
 expect(tryPair(pick,[],'r',replies)).toBeUndefined()
 expect(tryPair(pick,[{...pairs[0],played:3}],'r',replies)).toBeUndefined()
 const draft=tryPair(pick,pairs,'r',replies)!
 expect(draft[0]).toEqual(saved.courts[0])
 expect(draft[1].players).toEqual(['a','b'])
 expect(saved.courts[1].players).toEqual(['',''])
})
