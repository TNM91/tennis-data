import {getCaptainApiAuth} from '@/lib/captain-api-auth'
import {getCaptainAvailabilityServiceClient} from '@/lib/captain-availability-request-server'
import {nativePracticeCreate} from '@/lib/native-practice-create'
export const runtime='nodejs'
export const maxDuration=30
const json=(value:unknown,status:number)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}})
const scope=(r:Request)=>{const p=new URL(r.url).searchParams;return {teamName:p.get('team')||'',leagueName:p.get('league')||'',flight:p.get('flight')||''}}
async function act(request:Request,body:Record<string,unknown>){const auth=await getCaptainApiAuth(request,scope(request));if(!auth.ok)return auth.response;try{const result=await nativePracticeCreate(getCaptainAvailabilityServiceClient(),auth.userId,scope(request),body);return json(result,result.status)}catch{return json({ok:false},503)}}
export async function GET(request:Request){return act(request,{action:'preview'})}
export async function POST(request:Request){const auth=await getCaptainApiAuth(request,scope(request));if(!auth.ok)return auth.response;let body:Record<string,unknown>;try{const value:unknown=await request.json();if(!value||typeof value!=='object'||Array.isArray(value))return json({ok:false},400);body=value as Record<string,unknown>}catch{return json({ok:false},400)}try{const result=await nativePracticeCreate(getCaptainAvailabilityServiceClient(),auth.userId,scope(request),body);return json(result,result.status)}catch{return json({ok:false},503)}}
