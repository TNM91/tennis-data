import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {GET,POST} from '../../app/api/mobile/first-party/player-chats/route'
import {playerChatTransport} from '../player-chats-transport'
import {playerChatEndpoint} from '../player-chats-contract'

const {auth,rpc}=vi.hoisted(()=>({auth:vi.fn(),rpc:vi.fn()}))
vi.mock('@/lib/native-hit-push',()=>({nativeHitPushConfigured:()=>false,sendDueNativeHitPush:vi.fn()}))
vi.mock('@/lib/mobile-account-auth',async original=>({
  ...await original<typeof import('@/lib/mobile-account-auth')>(),
  verifiedAccount:auth,accountClient:()=>({rpc}),
}))
vi.mock('@/lib/team-branding-storage',()=>({loadTeamLogoUrls:async()=>new Map()}))

const owner='10000000-0000-4000-8000-000000000001'
const inviteId='10000000-0000-4000-8000-000000000002'
const expiresAt='2030-01-01T00:00:00Z'
const invite={action:'personal_invite' as const,token:'b'.repeat(64)}
const path='https://example.test'+playerChatEndpoint
const write=(data:object)=>POST(new Request(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}))
const respond=(data:object)=>rpc.mockReturnValueOnce({retry:async()=>({data,error:null})})
beforeEach(()=>{
 vi.resetAllMocks()
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','local-fixture')
 auth.mockResolvedValue({user:{id:owner}})
})
afterEach(()=>{vi.unstubAllEnvs()})

it('rejects signed-out creation and refuses to receive a recipient, a room or another account',async()=>{
 auth.mockResolvedValueOnce(null)
 expect((await write(invite)).status).toBe(401)
 for(const extra of [{phone:'5551234567'},{email:'player@example.test'},{name:'Sam'},{room:inviteId},{owner}]){
  expect((await write({...invite,...extra})).status).toBe(400)
 }
 expect((await write({action:'revoke_personal',id:inviteId,token:invite.token})).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
})

it('exposes only revocable references to the sender and reuses the signed-in player for revocation',async()=>{
 respond({code:'ok',inviteId,expiresAt})
 const created=await write(invite)
 expect(created.headers.get('cache-control')).toContain('no-store')
 expect(await created.json()).toEqual({ok:true,owner,releaseScope:'first-party',inviteId,expiresAt})
 expect(rpc).toHaveBeenCalledWith('native_player_chats_action',expect.objectContaining({p_action:'personal_invite',p_owner:owner,p_token:invite.token,p_room:null}))
 respond({code:'ok',rooms:[],contacts:[],personalInvites:[{id:inviteId,expiresAt,token:invite.token,phone:'5551234567'}]})
 const inbox=await GET(new Request(path))
 expect(await inbox.json()).toEqual({ok:true,owner,releaseScope:'first-party',rooms:[],contacts:[],personalInvites:[{id:inviteId,expiresAt}]})
 respond({code:'ok'})
 expect((await write({action:'revoke_personal',id:inviteId})).status).toBe(200)
 expect(rpc).toHaveBeenLastCalledWith('native_player_chats_action',expect.objectContaining({p_action:'revoke_personal',p_owner:owner,p_id:inviteId,p_token:null}))
})

it('does not prepare an invitation from an incomplete response or another session',async()=>{
 for (const data of [{owner,expiresAt},{owner,inviteId},{owner:inviteId,inviteId,expiresAt}]){
  const transport=playerChatTransport(owner,async()=>({status:200,data:{ok:true,releaseScope:'first-party',...data}}))
  await expect(transport.act(invite)).rejects.toThrow()
 }
})
