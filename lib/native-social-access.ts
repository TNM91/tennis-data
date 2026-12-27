import type {SupabaseClient} from '@supabase/supabase-js'

// Check the bearer-bound database identity on each protected request. Never
// infer age from a subscription, editable user metadata or a client header.
export async function socialAccess(client:SupabaseClient,adultOnly=false) {
  try {
    const result=await client.rpc(adultOnly?'native_adult_eligible':'native_social_eligible')
    return !result.error && result.data===true
  } catch { return false }
}

// The legacy social permission deliberately allows some unscreened accounts.
// Private coach invitations and delivery always require the stricter pair check.
export async function privateCoachingAllowed(service:SupabaseClient,coach:string,player:string){
 const {data,error}=await service.rpc('native_private_coaching_allowed',{p_coach:coach,p_player:player})
   .abortSignal(AbortSignal.timeout(4000)).retry(false)
 if(error||typeof data!=='boolean')throw Error('Coaching permission check unavailable')
 return data
}

export function requiresSocialAccess(request:Request) {
  const path=new URL(request.url).pathname.replace(/\/+$/,'')
  if(path.startsWith('/api/mobile/')){
    // Both device registration RPCs check native_player_chat_account on
    // enable. A signed-in member must always be able to revoke this device.
    if(/^\/api\/mobile\/first-party\/(android-alerts|hit-alerts)$/.test(path))return false
    return !/^\/api\/mobile\/(family|email|account|apple-purchases|google-purchases|google-events)$/.test(path)
  }
  return /^\/api\/(team-rooms|team-invites|coach|chats|captain|practices|hitting|find-a-fourth|player\/(coach-assignments|calendar-items))(\/|$)/.test(path)
}

// One bounded check for the entire batch, including devices registered before
// screening. Do not dispatch on errors or accept extra IDs in a response.
export async function eligibleRecipients(service:SupabaseClient,ids:string[]){
 const unique=[...new Set(ids)]
 if(!unique.length)return new Set<string>()
 const {data,error}=await service.rpc('native_eligible_recipients',{p_members:unique})
   .abortSignal(AbortSignal.timeout(4000)).retry(false)
 if(error||!Array.isArray(data)||data.some(id=>!unique.includes(id)))throw Error('Could not confirm communication settings')
 return new Set<string>(data)
}

export const restrictedSocialResponse=()=>Response.json(
  {ok:false,message:'Check your communication settings in TenAceIQ.'},
  {status:403,headers:{'Cache-Control':'private, no-store'}}
)
