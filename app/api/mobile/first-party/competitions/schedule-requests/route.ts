import {accountClient,accountResponse,readAccountJson,verifiedAccount} from '@/lib/mobile-account-auth'
import {ackSelection} from '@/lib/native-schedule-acknowledgement'
import {nativeTournamentDraw} from '@/lib/native-tournament-draw'
import {requestCompetition,readScheduleRequestView,readScheduleRequestWrite,type ScheduleRequestSource} from '@/lib/native-schedule-requests'
import {tournamentDraftRevision} from '@/lib/native-tournament-draft-contract'

export const runtime='nodejs'
export const maxDuration=30
const response=(body:object,status=200)=>accountResponse({...body,scope:'first-party'},status,{'Referrer-Policy':'no-referrer'})
const fail=(code:string)=>response({ok:false,code},code==='invalid'?400:code==='missing'?404:code==='forbidden'?403:code==='rate_limited'?429:['closed','stale','pending','unchanged'].includes(code)?409:503)
async function handle(request:Request){
 try{
  const account=await verifiedAccount(request);if(!account)return response({ok:false},401)
  const params=new URL(request.url).searchParams,source=params.get('source'),resource=params.get('resource'),queue=params.get('queue')==='1',receipt=params.get('receipt'),after=params.get('after')
  if(params.size!==(queue?3:2)+(receipt?1:0)+(after?1:0)||[...params.keys()].some(k=>!['source','resource','queue','receipt','after'].includes(k)||params.getAll(k).length!==1)||params.has('queue')&&!queue||params.has('receipt')&&(!tournamentDraftRevision(receipt)||queue||request.method==='POST')||params.has('after')&&(!tournamentDraftRevision(after)||!queue||request.method==='POST')||source!=='league'&&source!=='tournament')return fail('invalid')
  try{if(queue)requestCompetition(source,resource);else{ackSelection(source,resource);if(resource?.startsWith('round:'))throw Error()}}catch{return fail('invalid')}
  let write
  if(request.method==='POST'){if(queue)return fail('invalid');try{write=readScheduleRequestWrite(await readAccountJson(request,4096))}catch{return fail('invalid')}}
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();if(!key)return fail('unavailable')
  const db=accountClient(key),scope:Record<string,unknown>={}
  if(source==='tournament'&&!queue){
   const [division,match]=resource!.split(':')
   const row=await db.from('tiq_tournaments').select('id,event_id,is_public,native_purchase_environment,created_by_user_id,status,format,entrants,results,schedule,updated_at,name').eq('id',division).maybeSingle().retry(false)
   if(row.error)return fail('unavailable')
   if(!row.data||!row.data.event_id||row.data.is_public!==true&&!(row.data.is_public===false&&row.data.native_purchase_environment==='Sandbox'&&row.data.created_by_user_id===account.user.id))return fail('missing')
   const resolved=nativeTournamentDraw(row.data).matches.find(m=>m.id===match);if(!resolved||resolved.ready===false)return fail('closed')
   scope.version=row.data.updated_at;scope.sides=[resolved.a,resolved.b]
  }
  const loaded=await db.rpc('native_schedule_requests',{p_actor:account.user.id,p_source:source,p_resource:resource,p_action:queue?'queue':write?.action??'read',p_scope:scope,p_data:write??(receipt?{request:receipt}:after?{after}:{})}).retry(false)
  if(loaded.error||!loaded.data)return fail('unavailable');if(loaded.data.code)return fail(loaded.data.code)
  // The service function returns only the caller's own request or its authorized organizer queue.
  const raw=loaded.data
  if(queue&&source==='tournament'){
   if(!raw._draws||typeof raw._draws!=='object'||!Array.isArray(raw.requests))return fail('unavailable')
   const matches=new Map<string,ReturnType<typeof nativeTournamentDraw>['matches']>()
   raw.requests=raw.requests.filter((row:Record<string,unknown>)=>{
    if(typeof row.resource!=='string'||!Array.isArray(row._sides)||row._sides.length!==2)throw Error('Invalid request binding')
    const [division,match]=row.resource.split(':');if(!matches.has(division))matches.set(division,nativeTournamentDraw(raw._draws[division]).matches)
    const current=matches.get(division)?.find(m=>m.id===match)
    return current&&!current.winner&&current.ready!==false&&current.a===row._sides[0]&&current.b===row._sides[1]
   })
  }
  const view=readScheduleRequestView(raw,account.user.id,source as ScheduleRequestSource,resource!,queue)
  return response({ok:true,view})
 }catch(error){console.error('Schedule request unavailable',error instanceof Error?error.name:'UnknownError');return fail('unavailable')}
}
export const GET=handle
export const POST=handle
