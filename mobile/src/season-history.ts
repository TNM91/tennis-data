import {readTeamResults,teamResultOutcome,type TeamResultEntry,type TeamResults} from '../../lib/team-results-contract'
import {formWeight} from './tiq-decisions'
import type {LineupHistory} from './season-prep'

type Pair=LineupHistory['pairs'][number]
export type OpponentPairs=ReadonlyMap<string,Pair>
export const pairKey=(ids:string[])=>[...ids].sort().join('/')

// The head-to-head sample counts twice in ranking only. Actual W/L records
// stay unweighted. The same smoothing as Match Day protects small samples.
export function rankedPairs(pairs:Pair[],against?:OpponentPairs){
 return pairs.map(pair=>{
  const key=pairKey(pair.ids)
  const prior=against?.get(key)
  const score=formWeight(pair.wins+(prior?.wins??0),pair.played+(prior?.played??0))
  return {key,pair,score,priorWins:prior?.wins??0}
 }).sort((a,b)=>b.score-a.score||b.priorWins-a.priorWins||b.pair.played-a.pair.played||a.key.localeCompare(b.key))
  .map(item=>item.pair)
}

// Reconcile pages before presenting a full record. Never mix a revised score
// or duplicate page into the previous snapshot.
export async function completeSeason(recent:TeamResults,readPage:(after?:string)=>Promise<unknown>):Promise<TeamResults>{
 if(!recent.canEdit)throw Error('Captain access required')
 if(!recent.more)return recent
 const totals=recent.record
 if(!totals)throw Error('Missing season totals')
 const count=totals.wins+totals.losses+totals.ties
 const known=new Map(recent.entries.filter(e=>e.score).map(e=>[e.fixtureId,e.score!.revision]))
 if(known.size===count)return {...recent,more:false}
 const entries:TeamResultEntry[]=[]
 const remaining={...totals}
 let after:string|undefined
 for(;;){
  const page=readTeamResults(await readPage(after))
  if(!page.canEdit||page.more&&page.entries.length!==20)throw Error('Incomplete season page')
  for(const entry of page.entries){
   if(!entry.score||after&&entry.fixtureId<=after||entry.plannedLineup||
      known.has(entry.fixtureId)&&known.get(entry.fixtureId)!==entry.score.revision)
    throw Error('Season changed')
   if(--remaining[teamResultOutcome(entry.score)]<0)throw Error('Season totals changed')
   known.delete(entry.fixtureId)
   entries.push(entry)
   after=entry.fixtureId
  }
  if(!page.more)break
  if(entries.length>=count)throw Error('Season changed')
 }
 if(entries.length!==count||known.size)throw Error('Missing results')
 return {canEdit:true,more:false,entries,record:totals}
}
