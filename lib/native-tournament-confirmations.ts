import type {SupabaseClient} from '@supabase/supabase-js'
import type {TournamentOverview} from './native-tournament-overview'
import {lineupRecord} from './native-captain-lineup-contract'
import {isValidCalendarDate} from './calendar-date'

export const tournamentConfirmationStates={confirmed:'Confirmed',changed:'Needs reconfirmation',pending:'Not confirmed',unlinked:'No linked contact'}
export type TournamentConfirmationState=keyof typeof tournamentConfirmationStates
export type TournamentConfirmations={available:boolean;matches:{division:string;match:string;groups:{name:string;state:TournamentConfirmationState}[]}[]}

/** Only actionable schedules: resolved opponents, complete details, not already called/playing. */
export function tournamentConfirmationMatches(overview:{divisions:Pick<TournamentOverview['divisions'][number],'id'|'status'|'notice'|'matches'>[]}){
 return overview.divisions.flatMap(d=>d.status!=='scheduled'||d.notice?[]:d.matches.filter(m=>
  ['waiting','ready'].includes(m.phase)&&!m.winner&&m.ready!==false&&m.a!==m.b&&
  !m.missing.includes('Waiting for earlier results')&&isValidCalendarDate(m.date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(m.time)&&!!m.court.trim()
 ).map(match=>({division:d.id,match})))
}

/** Exact coverage and opponent binding prevent partial or stale counts from looking complete. */
export function readTournamentConfirmations(value:unknown,overview:TournamentOverview):TournamentConfirmations{
 const r=lineupRecord(value),expected=tournamentConfirmationMatches(overview)
 if(typeof r.available!=='boolean'||!Array.isArray(r.matches)||r.matches.length!==(r.available?expected.length:0))throw Error('Schedule confirmations unavailable.')
 const seen=new Set<string>(),byKey=new Map(expected.map(e=>[e.division+':'+e.match.id,e]))
 const matches=r.matches.map(value=>{
  const row=lineupRecord(value),key=row.division+':'+row.match,target=byKey.get(key)
  if(!target||seen.has(key)||!Array.isArray(row.groups)||row.groups.length!==2)throw Error('Schedule confirmations changed.')
  seen.add(key)
  const names=[target.match.a,target.match.b]
  const groups=row.groups.map((value,index)=>{
   const group=lineupRecord(value)
   if(group.name!==names[index]||!Object.hasOwn(tournamentConfirmationStates,String(group.state)))throw Error('Schedule contacts changed.')
   return {name:group.name as string,state:group.state as TournamentConfirmationState}
  })
  return {division:target.division,match:target.match.id,groups}
 })
 return {available:r.available,matches}
}

/** One bounded, service-only read. No per-match network calls, messages or receipt writes. */
export async function loadTournamentConfirmations(db:SupabaseClient,overview:TournamentOverview,signal:AbortSignal):Promise<TournamentConfirmations>{
 const selected=tournamentConfirmationMatches(overview)
 if(!selected.length)return {available:true,matches:[]}
 const result=await db.rpc('native_tournament_confirmations',{p_owner:overview.owner,p_event:overview.event,p_expected:overview.revision,
  p_matches:selected.map(({division,match:m})=>({division,match:m.id,sides:[m.a,m.b]})),
 }).abortSignal(signal).retry(false)
 if(result.error||!result.data||result.data.revision!==overview.revision)throw Error('Schedule confirmations unavailable.')
 return readTournamentConfirmations({available:true,matches:result.data.matches},overview)
}
