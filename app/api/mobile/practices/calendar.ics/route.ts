import {getSignedInPlayerApiAuth} from '@/lib/player-api-auth'
import {eligibleRecipients} from '@/lib/native-social-access'
import {getCaptainAvailabilityServiceClient} from '@/lib/captain-availability-request-server'
import {readAccountJson} from '@/lib/mobile-account-auth'
import {loadPlayerPractices} from '@/lib/native-player-practices'
import {practiceId,practiceStamp} from '@/lib/native-player-practice-contract'
import {buildPracticeIcs} from '@/lib/captain-practice-rsvp'
import {playerPracticeCalendarPath,playerPracticeCalendarPreview} from '@/lib/player-practice-calendar'
import {openPracticeCalendarTicket,sealPracticeCalendarTicket,validPracticeCalendarScope} from '@/lib/player-practice-calendar-ticket'

export const runtime='nodejs'
export const maxDuration=30
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
const json=(body:unknown,status:number)=>Response.json(body,{status,headers})
const unavailable=(status:number)=>new Response('Calendar invite unavailable. Return to TenAceIQ and review the current practice.',{status,headers})
const secret=()=>{const value=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();if(!value||value.length<32)throw Error('Calendar service unavailable.');return value}

export async function POST(request:Request){
 const auth=await getSignedInPlayerApiAuth(request);if(!auth.ok)return auth.response
 const query=new URL(request.url).searchParams
 const scope={teamName:query.get('team')||'',leagueName:query.get('league')||'',flight:query.get('flight')||''}
 if([...query.keys()].some(key=>!['team','league','flight'].includes(key)||query.getAll(key).length!==1)||!validPracticeCalendarScope(scope))return json({ok:false},400)
 const body=await readAccountJson(request,2048)
 if(!body||Object.keys(body).sort().join(',')!=='eventId,eventUpdatedAt'||!practiceId(body.eventId)||!practiceStamp(body.eventUpdatedAt))return json({ok:false},400)
 try{
  const signingSecret=secret(),result=await loadPlayerPractices(getCaptainAvailabilityServiceClient(),auth.userId,scope,body.eventId)
  if(!result.ok)return json({ok:false},result.status)
  const p=result.practices.find(p=>p.id===body.eventId)
  if(!p)return json({ok:false},404)
  if(p.updatedAt!==body.eventUpdatedAt||!['proposed','confirmed'].includes(p.status))return json({ok:false},409)
  if(!playerPracticeCalendarPreview(p,scope.teamName))return json({ok:false},422)
  const grant=sealPracticeCalendarTicket({owner:auth.userId,eventId:p.id,revision:p.updatedAt,scope},signingSecret)
  return json({ok:true,owner:auth.userId,eventId:p.id,eventUpdatedAt:p.updatedAt,expiresAt:grant.expiresAt,
   icsUrl:'https://www.tenaceiq.com'+playerPracticeCalendarPath+'?'+new URLSearchParams({ticket:grant.ticket})},200)
 }catch{return json({ok:false},503)}
}

export async function GET(request:Request){
 const query=new URL(request.url).searchParams
 if(query.size!==1||query.getAll('ticket').length!==1)return unavailable(404)
 try{
  const grant=openPracticeCalendarTicket(query.get('ticket')||'',secret());if(!grant)return unavailable(404)
  const service=getCaptainAvailabilityServiceClient()
  if(!(await eligibleRecipients(service,[grant.owner])).has(grant.owner))return unavailable(404)
  const result=await loadPlayerPractices(service,grant.owner,grant.scope,grant.eventId)
  if(!result.ok)return unavailable(result.status)
  const p=result.practices.find(p=>p.id===grant.eventId)
  if(!p)return unavailable(404)
  if(p.updatedAt!==grant.revision||!['proposed','confirmed'].includes(p.status))return unavailable(409)
  const preview=playerPracticeCalendarPreview(p,grant.scope.teamName)
  if(!preview)return unavailable(422)
  const ics=buildPracticeIcs({uid:'captain-practice-'+p.id,...preview.input})
  return new Response(ics,{headers:{...headers,'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':'attachment; filename="tenaceiq-practice.ics"'}})
 }catch{return unavailable(503)}
}
