import {accountClient} from '@/lib/mobile-account-auth'
import {hashCalendarFeedToken} from '@/lib/calendar-feed-tokens'
import {teamSeasonCalendar} from '@/lib/manual-season-feed'

export const runtime='nodejs'
export const dynamic='force-dynamic'

const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'}

export async function GET(request:Request){
 const params=new URL(request.url).searchParams
 const token=params.get('token')
 const missing=()=>new Response(null,{status:404,headers})
 const retry=()=>new Response(null,{status:503,headers})
 if(params.size!==1||!token||!/^[A-Za-z0-9_-]{43}$/.test(token))return missing()
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
 if(!key)return retry()
 try{
  const {data,error}=await accountClient(key).rpc('read_team_season_feed',{p_hash:hashCalendarFeedToken(token)}).retry(false)
  if(error)return retry()
  if(!data)return missing()
  if(typeof data.team!=='string'||!Array.isArray(data.fixtures))return retry()
  return new Response(teamSeasonCalendar(data.team,data.fixtures),{headers:{...headers,
   'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':'inline; filename="TenAceIQ-season.ics"'}})
 }catch{return retry()}
}
