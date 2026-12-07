import { accountClient, accountResponse, readAccountJson, verifiedAccount } from '@/lib/mobile-account-auth'
import { nativeLeaguePublicationId } from '@/lib/native-league-publication'
import { nativeTournamentPublicationId } from '@/lib/native-tournament-draft-contract'

export const runtime = 'nodejs'
export const maxDuration = 30
const json = (body: object, status = 200) => accountResponse({ ...body, scope:'first-party' },status,{'Referrer-Policy':'no-referrer'})

export async function POST(request: Request) {
  try {
    const account = await verifiedAccount(request)
    if (!account) return json({ok:false},401)
    if (new URL(request.url).searchParams.size) return json({ok:false},400)
    const body = await readAccountJson(request,512)
    if (!body || Object.keys(body).length!==2 || !(body.kind==='league' && nativeLeaguePublicationId(body.id) ||
      body.kind==='tournament' && nativeTournamentPublicationId(body.id,'event'))) return json({ok:false},400)
    const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    if (!key) return json({ok:false},503)
    const owner=account.user.id
    const result=await accountClient(key).rpc('native_sandbox_add_sample_entries',{
      p_actor:owner,p_kind:body.kind,p_id:body.id,
    }).retry(false)
    if(result.error || !result.data)return json({ok:false},503)
    if(result.data.seeded!==true)return json({ok:false,code:result.data.code},
      result.data.code==='missing'?404:result.data.code==='not_empty'?409:400)
    return json({ok:true,owner,kind:body.kind,id:body.id,seeded:true})
  } catch { return json({ok:false},503) }
}
