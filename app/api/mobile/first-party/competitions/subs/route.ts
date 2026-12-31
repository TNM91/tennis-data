import {createHash,randomBytes} from 'node:crypto'
import {accountClient,accountResponse,readAccountJson,verifiedAccount} from '@/lib/mobile-account-auth'
import {subAction} from '@/lib/league-sub-contract'

export const runtime='nodejs'
export const maxDuration=30
const reply=(body:object,status:number)=>accountResponse({...body,scope:'first-party'},status,{'Referrer-Policy':'no-referrer','Cache-Control':'private, no-store'})
const fail=(code:string,status:number)=>reply({ok:false,code},status)

export async function POST(request:Request){
  try{
    const account=await verifiedAccount(request)
    if(!account)return fail('unauthorized',401)
    const body=subAction(await readAccountJson(request,2048).catch(()=>null))
    if(!body||new URL(request.url).search)return fail('invalid',400)
    const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    if(!key)return fail('offline',503)
    const created=body.action==='ask'&&body.channel==='link'?randomBytes(32).toString('hex'):undefined
    const {token,...command}=body as typeof body&{token?:string}
    const secret=created||token
    const input=secret?{...command,digest:createHash('sha256').update(secret).digest('hex')}:command
    const {data,error}=await accountClient(key).rpc('native_league_subs',{p_actor:account.user.id,p_data:input}).retry(false)
    if(error||!data?.code)return fail('offline',503)
    if(data.code!=='ok')return fail(data.code,data.code==='missing'?404:data.code==='adult'?403:data.code==='rate_limited'?429:409)
    return reply({...data,ok:true,owner:account.user.id,...(created?{token:created}:{})},200)
  }catch{return fail('offline',503)}
}
