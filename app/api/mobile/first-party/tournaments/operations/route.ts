import {accountClient,accountResponse,readAccountJson,verifiedAccount} from '@/lib/mobile-account-auth'
import {nativeTournamentPublicationId,tournamentDraftRevision} from '@/lib/native-tournament-draft-contract'
import {eventDayFromRaw,readEventDayWrite} from '@/lib/native-tournament-operations'
import {tournamentOverviewFromRaw} from '@/lib/native-tournament-overview'
import {tournamentEntryReadinessFromRaw} from '@/lib/native-tournament-entry-readiness'
import {loadTournamentEntryContacts} from '@/lib/native-tournament-entry-contacts'
import {loadTournamentConfirmations} from '@/lib/native-tournament-confirmations'

export const runtime='nodejs'
export const maxDuration=30
const response=(body:object,status=200)=>accountResponse({...body,scope:'first-party'},status,{'Referrer-Policy':'no-referrer'})
const failed=(code:string)=>response({ok:false,code},code==='missing'?404:code==='invalid'?400:['stale','closed','active','eligibility'].includes(code)?409:503)
async function handle(request:Request){
 try{
  const account=await verifiedAccount(request)
  if(!account)return response({ok:false},401)
  const params=new URL(request.url).searchParams,event=params.get('event'),selection=params.get('division'),receipt=params.get('request'),overview=params.get('overview')
  if(!tournamentDraftRevision(event)||[...params.keys()].some(key=>!['event','division','request','overview'].includes(key))||
   overview!==null&&(overview!=='1'||request.method!=='GET'||selection!==null||receipt!==null)||
   [...params.keys()].some(key=>params.getAll(key).length!==1)||selection!==null&&!nativeTournamentPublicationId(selection,'division')||
   receipt!==null&&!tournamentDraftRevision(receipt))return failed('invalid')
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if(!key)return failed('unavailable')
  const db=accountClient(key),scope={p_owner:account.user.id,p_event:event}
  let write
  if(request.method==='POST'){
   if(receipt)return failed('invalid')
   try{write=readEventDayWrite(await readAccountJson(request,4096))}catch{return failed('invalid')}
   if(selection&&selection!==write.division)return failed('invalid')
  }
  const loaded=await db.rpc('native_tournament_operations',{...scope,p_request:write?.request??receipt}).retry(false)
  if(loaded.error||!loaded.data)return failed('unavailable')
  if(loaded.data.code)return failed(loaded.data.code)
  if(overview==='1'){
   const summary=tournamentOverviewFromRaw(loaded.data,account.user.id,event)
   const entries=request.headers.get('X-TenAceIQ-Tournament-Entries')==='1',confirmations=request.headers.get('X-TenAceIQ-Tournament-Confirmations')==='1'
   if(entries||confirmations){
    const signal=AbortSignal.timeout(8000)
    const [contacts,checked]=await Promise.all([
     entries?loadTournamentEntryContacts(db,loaded.data,account.user.id,event,signal).catch(()=>undefined):undefined,
     confirmations?loadTournamentConfirmations(db,summary,signal).catch(()=>({available:false,matches:[]})):undefined,
    ])
    const fresh=await db.rpc('native_tournament_operations',{...scope,p_request:null}).abortSignal(AbortSignal.timeout(2000)).retry(false)
    if(fresh.error||!fresh.data||fresh.data.code)return failed('unavailable')
    if(fresh.data.revision!==loaded.data.revision)return failed('stale')
    if(entries)summary.entryReadiness=tournamentEntryReadinessFromRaw(loaded.data,account.user.id,event,contacts)
    if(checked)summary.confirmations=checked
   }
   return response({ok:true,overview:summary})
  }
  const day=eventDayFromRaw(loaded.data,account.user.id,event,write?.division??selection??undefined)
  if(!write)return response({ok:true,day})
  if(loaded.data.receipt===write.request){
   const checked=await db.rpc('native_tournament_operations',{...scope,p_action:write.action,p_expected:write.revision,p_request:write.request,p_data:{intent:write}}).retry(false)
   if(checked.error||!checked.data)return failed('unavailable')
   if(checked.data.code)return failed(checked.data.code)
   return response({ok:true,day:eventDayFromRaw(checked.data,account.user.id,event,write.division)})
  }
  if(write.revision!==day.revision)return failed('stale')
  const data:Record<string,unknown>={...write,intent:write}
  if(write.action==='court'){
   const match=day.plan.matches.find(match=>match.id===write.match)
   if(!match||match.winner||match.ready===false)return failed('closed')
   data.a=match.a;data.b=match.b;data.slot=[match.date,match.time,match.court].join('|')
   data.version=day.calls.find(call=>call.match===match.id)?.version??null
  }else if(write.action==='arrival'){
   if(!day.entrants.includes(write.name))return failed('invalid')
  }else{
   const entry=day.entries.find(row=>row.id===write.id)
   if(!entry)return failed('missing')
   if(write.state==='confirmed'&&!write.confirmed||entry.paired&&(!write.partner||entry.one.toLocaleLowerCase()===write.partner.toLocaleLowerCase())||!entry.paired&&(!!write.partner||write.partnerRating!==null))return failed('eligibility')
   if(entry.paired&&write.partner!==entry.two&&(!write.confirmed||write.partnerRating===null))return failed('eligibility')
   data.registrationId=entry.entryId===entry.id?null:entry.id
   data.entryId=entry.entryId
  }
  const saved=await db.rpc('native_tournament_operations',{...scope,p_action:write.action,p_expected:write.revision,p_request:write.request,p_data:data}).retry(false)
  if(saved.error||!saved.data)return failed('unavailable')
  if(saved.data.code)return failed(saved.data.code)
  return response({ok:true,day:eventDayFromRaw(saved.data,account.user.id,event,write.division)})
 }catch(error){console.error('Tournament operations unavailable',error instanceof Error?error.name:'UnknownError');return failed('unavailable')}
}
export const GET=handle
export const POST=handle
