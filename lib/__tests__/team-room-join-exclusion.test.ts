import {beforeEach,afterEach,it,expect,vi} from 'vitest'
const {createClient,from,getUser,state}=vi.hoisted(()=>({createClient:vi.fn(),from:vi.fn(),getUser:vi.fn(),state:{removed:true,error:false,eligible:true}}))
vi.mock('@supabase/supabase-js',()=>({createClient}))
vi.mock('@/lib/supabase',()=>({supabaseUrl:'https://fixture.supabase.co',supabaseKey:'public'}))
import {GET,POST} from '../../app/api/team-rooms/join/route'
const token='44444444-4444-4444-8444-444444444444',room='33333333-3333-4333-8333-333333333333'
beforeEach(()=>{vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','fixture-only');getUser.mockReset().mockResolvedValue({data:{user:{id:'verified-owner'}},error:null});createClient.mockReset().mockImplementation((_url,key)=>key==='public'?{auth:{getUser},rpc:async(name:string)=>({data:name==='native_social_eligible'&&state.eligible,error:null})}:{from});from.mockReset().mockImplementation(table=>{const q={select:vi.fn(()=>q),eq:vi.fn(()=>q),is:vi.fn(()=>q),gt:vi.fn(()=>q),maybeSingle:async()=>table==='team_room_invites'?{data:{id:'invite',conversation_id:room,team_name:'Aces',league_name:'City',flight:'4.0'},error:null}:table==='team_room_member_removals'?{data:state.removed?{profile_id:'verified-owner'}:null,error:state.error?{message:'private'}:null}:Promise.reject(Error('Unexpected table before exclusion'))};return q});state.removed=true;state.error=false;state.eligible=true})
afterEach(()=>vi.unstubAllEnvs())
it('stops restricted members before looking up any invitation',async()=>{
 state.eligible=false
 const result=await GET(new Request('https://local?token='+token,{headers:{Authorization:'Bearer signed'}}))
 expect(result.status).toBe(403)
 expect(from).not.toHaveBeenCalled()
})
it.each(['GET','POST'])('blocks legacy %s before team membership or participant writes',async method=>{const r=method==='GET'?await GET(new Request('https://local?token='+token,{headers:{Authorization:'Bearer signed'}})):await POST(new Request('https://local',{method:'POST',headers:{Authorization:'Bearer signed'},body:JSON.stringify({token})}));expect(r.status).toBe(403);expect(r.headers.get('cache-control')).toBe('private, no-store');expect(from.mock.calls.map(c=>c[0])).toEqual(['team_room_invites','team_room_member_removals'])})
it('fails closed if exclusion lookup is unavailable',async()=>{state.error=true;const r=await POST(new Request('https://local',{method:'POST',headers:{Authorization:'Bearer signed'},body:JSON.stringify({token})}));expect(r.status).toBe(503);expect(await r.text()).not.toContain('private');expect(from.mock.calls.map(c=>c[0])).toEqual(['team_room_invites','team_room_member_removals'])})
it('rejects unsigned requests before reading any invite or exclusion',async()=>{expect((await POST(new Request('https://local',{method:'POST',body:JSON.stringify({token})}))).status).toBe(401);expect(from).not.toHaveBeenCalled()})
