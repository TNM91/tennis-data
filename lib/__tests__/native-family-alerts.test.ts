import type {SupabaseClient} from '@supabase/supabase-js'
import {afterEach,expect,it,vi} from 'vitest'
import {sendTeamRoomPush} from '../team-room-push-server'
import {POST} from '../../app/api/team-rooms/push/route'

const api=vi.hoisted(()=>({notify:vi.fn(),remove:vi.fn(),rpc:vi.fn()}))
vi.mock('server-only',()=>({}))
vi.mock('web-push',()=>({default:{setVapidDetails:vi.fn(),sendNotification:api.notify}}))
vi.mock('../supabase',()=>({supabaseKey:'test',supabaseUrl:'https://example.test'}))
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({
 auth:{getUser:async()=>({data:{user:{id:'restricted'}}})},rpc:api.rpc,
 from:()=>({delete:()=>({eq:(field:string,owner:string)=>({eq:(key:string,value:string)=>api.remove(field,owner,key,value)})})})
})}))
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks()})
it('protects notifications for existing browsers if a member is restricted or the check fails',async()=>{
 vi.stubEnv('NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY','test')
 vi.stubEnv('WEB_PUSH_VAPID_PRIVATE_KEY','test')
 const data=['adult','restricted'].map(profile_id=>({profile_id,endpoint:profile_id}))
 const service={from:()=>({select:()=>({in:async()=>({data})})}),rpc:api.rpc} as unknown as SupabaseClient
 api.rpc.mockReturnValueOnce({abortSignal:()=>({retry:async()=>({data:['adult']})})})
 const alert=()=>sendTeamRoomPush(service,['adult','restricted'],{title:'Test',body:'Practice',href:'/'})
 expect(await alert()).toMatchObject({sent:1})
 expect(api.notify.mock.calls[0][0].endpoint).toBe('adult')
 api.rpc.mockImplementationOnce(()=>{throw Error('offline')})
 expect(await alert()).toMatchObject({sent:0})
 expect(api.notify).toHaveBeenCalledTimes(1)
})
it('allows a restricted owner to unsubscribe a browser but blocks new subscriptions',async()=>{
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','test')
 api.remove.mockResolvedValue({error:null})
 const endpoint='https://example.test/test-device'
 const submit=(action:string)=>POST(new Request('https://example.test/api/team-rooms/push',{
  method:'POST',headers:{authorization:'Bearer test'},body:JSON.stringify({action,endpoint,keys:{p256dh:'x',auth:'y'}})
 }))
 expect((await submit('unsubscribe')).status).toBe(200)
 expect(api.remove).toHaveBeenCalledWith('profile_id','restricted','endpoint',endpoint)
 expect(api.rpc).not.toHaveBeenCalled()
 api.rpc.mockResolvedValue({data:false})
 expect((await submit('subscribe')).status).toBe(403)
})
