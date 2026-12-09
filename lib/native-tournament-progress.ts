import type {SupabaseClient} from '@supabase/supabase-js'
import type {TournamentDetail} from './native-tournaments-contract'
import {nativeTournamentPublicationId} from './native-tournament-draft-contract'

/** Called only after caller-JWT publication checks. Return current public match phases, never desk records. */
export async function loadTournamentProgress(db:SupabaseClient,detail:TournamentDetail):Promise<TournamentDetail>{
 const division=detail.active
 if(!division||!nativeTournamentPublicationId(division.id,'division')||!nativeTournamentPublicationId(division.parentId,'event')||division.parentId!==detail.root.id||!detail.root.isEvent||detail.drawNotice)return detail
 const {data,error}=await db.from('tiq_event_court_statuses').select('event_id,tournament_id,match_id,status,side_a,side_b,slot')
  .eq('event_id',division.parentId).eq('tournament_id',division.id).limit(501).abortSignal(AbortSignal.timeout(12000))
 if(error||!Array.isArray(data)||data.length>500||new Set(data.map(row=>row.match_id)).size!==data.length)throw Error('Court status unavailable')
 return {...detail,courtStatusAvailable:true,matches:detail.matches.map(match=>{
  const call=data.find(row=>row.match_id===match.id&&row.event_id===division.parentId&&row.tournament_id===division.id&&
   row.side_a===match.a&&row.side_b===match.b&&row.slot===[match.date,match.time,match.court].join('|'))
  const courtStatus=division.status==='scheduled'&&!match.winner&&match.ready!==false&&match.date&&match.time&&match.court&&
   (call?.status==='called'||call?.status==='on_court')?call.status:undefined
  return {...match,...(courtStatus?{courtStatus}:{})}
 })}
}
