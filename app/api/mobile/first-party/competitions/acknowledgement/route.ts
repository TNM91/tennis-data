import {accountClient,accountResponse,readAccountJson,verifiedAccount} from '@/lib/mobile-account-auth'
import {ackSelection,readScheduleAcknowledgement} from '@/lib/native-schedule-acknowledgement'
import {nativeTournamentDraw} from '@/lib/native-tournament-draw'
import {projectScheduleChanges} from '@/lib/native-schedule-change-history'

export const runtime='nodejs'
export const maxDuration=30
const response=(body:object,status=200)=>accountResponse({...body,scope:'first-party'},status,{'Referrer-Policy':'no-referrer'})
const fail=(code:string)=>response({ok:false,code},code==='invalid'?400:code==='missing'?404:code==='forbidden'?403:['closed','stale'].includes(code)?409:503)
async function handle(request:Request){
 try{
  const account=await verifiedAccount(request)
  if(!account)return response({ok:false},401)
  const params=new URL(request.url).searchParams
  let selection
  try{if(params.size!==2||params.getAll('source').length!==1||params.getAll('resource').length!==1)throw Error();selection=ackSelection(params.get('source'),params.get('resource'))}catch{return fail('invalid')}
  let expected:string|undefined
  if(request.method==='POST'){
   const body=await readAccountJson(request,256)
   if(!body||Object.keys(body).length!==1||typeof body.revision!=='string'||!/^[a-f0-9]{32}$/.test(body.revision)||selection.resource.startsWith('round:'))return fail('invalid')
   expected=body.revision
  }
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if(!key)return fail('unavailable')
  const db=accountClient(key),scope:Record<string,unknown>={}
  if(selection.source==='tournament'){
   const [division,match]=selection.resource.split(':')
   const row=await db.from('tiq_tournaments').select('id,event_id,is_public,native_purchase_environment,created_by_user_id,status,format,entrants,results,schedule,updated_at,name').eq('id',division).maybeSingle().retry(false)
   if(row.error)return fail('unavailable')
   if(!row.data||!row.data.event_id||row.data.is_public!==true&&
    !(row.data.is_public===false&&row.data.native_purchase_environment==='Sandbox'&&row.data.created_by_user_id===account.user.id))return fail('missing')
   const resolved=nativeTournamentDraw(row.data).matches.find(item=>item.id===match)
   if(!resolved)return fail('missing')
   scope.version=row.data.updated_at;scope.sides=[resolved.a,resolved.b]
  }
  const changes=request.headers.get('X-TenAceIQ-Schedule-Changes')==='1'&&selection.source!=='practice'&&!selection.resource.startsWith('round:')
  const args={p_actor:account.user.id,p_source:selection.source,p_resource:selection.resource,p_action:expected?'ack':'read',p_expected:expected??null,p_scope:scope}
  let loaded=await db.rpc(changes?'native_schedule_acknowledgement_changes':'native_schedule_acknowledgement',args).retry(false)
  // Read-only fallback during rollout. Never replay an uncertain confirmation write.
  if(changes&&!expected&&loaded.error)loaded=await db.rpc('native_schedule_acknowledgement',args).retry(false)
  if(loaded.error||!loaded.data)return fail('unavailable')
  if(loaded.data.code)return fail(loaded.data.code)
  const confirmation=readScheduleAcknowledgement(loaded.data,account.user.id,selection.source,selection.resource)
  if(changes&&!('round' in confirmation))confirmation.changes=projectScheduleChanges(loaded.data._changes,confirmation)
  return response({ok:true,confirmation})
 }catch(error){console.error('Schedule acknowledgement unavailable',error instanceof Error?error.name:'UnknownError');return fail('unavailable')}
}
export const GET=handle
export const POST=handle
