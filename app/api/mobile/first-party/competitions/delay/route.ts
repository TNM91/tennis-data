import {accountClient,accountResponse,readAccountJson} from '@/lib/mobile-account-auth'
import {getSignedInPlayerApiAuth,loadPlayerAccess} from '@/lib/player-api-auth'
import {reviewedSchedulingLeague} from '@/lib/native-competitions'
import {nativeLeaguePublicationId} from '@/lib/native-league-publication'
import {entryLeague} from '@/lib/native-league-entry-contract'
import {tournamentDraftRevision} from '@/lib/native-tournament-draft-contract'
import {leagueWeatherContext,tournamentWeatherContext,tournamentDelayChanges} from '@/lib/native-weather-delay-server'
import {readWeatherContext,readWeatherWrite,reviewedWeatherDelay} from '@/lib/native-weather-delay'

export const runtime='nodejs'
export const maxDuration=30
const response=(body:object,status=200)=>accountResponse({...body,scope:'first-party'},status,{'Referrer-Policy':'no-referrer'})
const fail=(code:string,message='The schedule changed. Refresh before continuing.')=>response({ok:false,code,message},code==='invalid'?400:code==='forbidden'?403:code==='missing'?404:code==='unavailable'?503:409)
async function handle(request:Request){
 try{
  const params=new URL(request.url).searchParams,source=params.get('source'),id=params.get('id'),receipt=params.get('request')
  if(!['league','tournament'].includes(source??'')||[...params.keys()].some(k=>!['source','id','request'].includes(k))||
   [...params.keys()].some(k=>params.getAll(k).length!==1)||receipt!==null&&!tournamentDraftRevision(receipt))return fail('invalid')
  try{if(source==='league')entryLeague(id);else if(!tournamentDraftRevision(id))throw Error()}catch{return fail('invalid')}
  const auth=await getSignedInPlayerApiAuth(request)
  if(!auth.ok)return response({ok:false},auth.response.status)
  if(auth.emailVerified!==true)return fail('forbidden')
  let write
  if(request.method==='POST'){
   if(receipt)return fail('invalid')
   try{write=readWeatherWrite(await readAccountJson(request,16384));if(write.id!==id||write.source!==source)throw Error()}catch{return fail('invalid')}
  }
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if(!key)return fail('unavailable')
  const db=accountClient(key)
  let league
  if(source==='league'){
   if(!nativeLeaguePublicationId(id)&&!(await loadPlayerAccess(auth.supabase,auth.userId)).canUseLeagueTools)return fail('forbidden')
   league=await reviewedSchedulingLeague(auth.supabase,auth.userId,id!)
   if(!league)return fail('forbidden')
  }
  const fn=source==='league'?'native_league_weather_delay':'native_tournament_operations'
  const scope=league?{p_actor:auth.userId,p_league:id,p_version:league.updatedAt}:{p_owner:auth.userId,p_event:id}
  const loaded=await db.rpc(fn,{...scope,p_request:write?.request??receipt}).retry(false)
  if(loaded.error||!loaded.data)return fail('unavailable')
  if(loaded.data.code)return fail(loaded.data.code)
  const context=(raw:typeof loaded.data)=>readWeatherContext(source==='league'?leagueWeatherContext(raw,auth.userId,id!):tournamentWeatherContext(raw,auth.userId,id!),auth.userId,source as 'league'|'tournament',id!)
  const current=context(loaded.data)
  if(!write)return response({ok:true,context:current})
  const data:Record<string,unknown>={intent:write}
  if(current.receipt!==write.request){
   try{
    const moved=reviewedWeatherDelay(current,write)
    if(source==='tournament'){
     const changes=tournamentDelayChanges(loaded.data,moved)
     data.changes=changes;data.division=changes[0].division
    }
   }catch(error){return fail('stale',error instanceof Error?error.message:'Review the current schedule.')}
  }
  const saved=await db.rpc(write.reason===undefined?fn:'native_schedule_delay_with_reason',write.reason===undefined?{...scope,p_action:'delay',p_expected:write.revision,p_request:write.request,p_data:data}:
   {p_actor:auth.userId,p_source:source,p_id:id,p_version:league?.updatedAt??null,p_expected:write.revision,p_request:write.request,p_data:data,p_reason:write.reason}).retry(false)
  if(saved.error||!saved.data)return fail('unavailable')
  if(saved.data.code)return fail(saved.data.code)
  return response({ok:true,context:context(saved.data)})
 }catch(error){console.error('Competition delay unavailable',error instanceof Error?error.name:'UnknownError');return fail('unavailable')}
}
export const GET=handle
export const POST=handle
