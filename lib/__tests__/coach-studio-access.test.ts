import {beforeEach,expect,it,vi} from 'vitest'
import {getCoachApiAuth} from '../coach-api-auth'

const state=vi.hoisted(()=>({social:true,paid:false,profileError:false,slots:0,
  slot:null as null|Record<string,unknown>}))
vi.mock('../supabase',()=>({supabaseUrl:'https://local.test',supabaseKey:'fixture'}))
vi.mock('../apple-effective-access',()=>({withAppleAccess:async(_client:unknown,_owner:string,profile:object)=>profile}))
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({
  auth:{getUser:async()=>({data:{user:{id:'staff'}}})},
  from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({
    data:{coach_subscription_active:state.paid},error:state.profileError
  })})})}),
  rpc:(name:string)=>{
    if(name==='native_social_eligible')return {data:state.social}
    if(name!=='native_coach_slot')throw Error(name)
    state.slots++
    return {abortSignal:async()=>({data:state.slot})}
  }
})}))
const request=(current=true)=>new Request('https://local.test/api/mobile/coach',{
  headers:{Authorization:'Bearer member',...(current?{'X-TenAceIQ-Studio':'1'}:{})}
})
beforeEach(()=>{
 state.social=true;state.paid=false;state.profileError=false;state.slots=0
 state.slot={id:'player',paused:false,more:true}
})
it('allows the one student only for a compatible client on an opted-in endpoint',async()=>{
 expect(await getCoachApiAuth(request())).toMatchObject({ok:false})
 expect(await getCoachApiAuth(request(false),'student')).toMatchObject({ok:false})
 expect(state.slots).toBe(0)
 expect(await getCoachApiAuth(request(),'student')).toMatchObject({ok:true,userId:'staff',freeSlot:state.slot})
 expect(state.slots).toBe(1)
})
it('rejects unresolved age and never grants full access on malformed capacity',async()=>{
 state.slot=null
 expect(await getCoachApiAuth(request(),'student')).toMatchObject({ok:false,response:{status:403}})
 state.slot={id:null,paused:false,more:true}
 expect(await getCoachApiAuth(request(),'student')).toMatchObject({ok:false,response:{status:503}})
})
it('requires social access on paid accounts too and fails closed if the plan is unavailable',async()=>{
 state.paid=true
 state.social=false
 expect(await getCoachApiAuth(request(),'student')).toMatchObject({ok:false,response:{status:403}})
 state.social=true
 state.profileError=true
 expect(await getCoachApiAuth(request(),'student')).toMatchObject({ok:false,response:{status:503}})
 state.profileError=false
 const access=await getCoachApiAuth(request(),'student')
 expect(access.ok && !access.freeSlot).toBe(true)
 expect(state.slots).toBe(0)
})
