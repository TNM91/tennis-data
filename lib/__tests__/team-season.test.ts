import {expect,it} from 'vitest'
import {seasonPanel,seasonStats,weeklyRecap,lineupInsights} from '../../mobile/src/team-season'
import type {TeamResults} from '../team-results-contract'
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
