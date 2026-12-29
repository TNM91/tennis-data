vi.mock('../native-coach-activity-push',()=>({scheduleCoachActivityPush:vi.fn()}))
import {afterEach,beforeEach,describe,it,expect,vi} from 'vitest'
const st=vi.hoisted(()=>({auth:true,link:true,linkStatus:'active',revision:'2026-10-25T00:00:00.123456+00:00',status:'assigned',race:false,writes:[] as Record<string,unknown>[],filters:[] as [string,unknown][]}))
const row=()=>({id:'a',student_link_id:'link',title:'Return',focus:'Deep',due_date:null,status:st.status,assignment_json:{detail:'Coach cue',futureField:'retain'},updated_at:st.revision})
vi.mock('@/lib/player-api-auth',()=>({getSignedInPlayerApiAuth:async()=>st.auth?{ok:true,userId:'owner',supabase:{from:(table:string)=>{const q={select:()=>q,eq:(k:string,v:unknown)=>{st.filters.push([k,v]);return q},maybeSingle:async()=>({data:table==='coach_player_links'?st.link?{id:'link',status:st.linkStatus}:null:row(),error:null})};return q}}}:{ok:false,response:Response.json({}, {status:401})}}))
vi.mock('@/lib/supabase',()=>({supabaseUrl:'https://synthetic.invalid'}))
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({from:()=>{let payload:Record<string,unknown>={};const q={update:(v:Record<string,unknown>)=>{payload=v;st.writes.push(v);return q},eq:(k:string,v:unknown)=>{st.filters.push([k,v]);return q},select:()=>q,maybeSingle:async()=>({data:st.race?null:{...row(),...payload},error:null})};return q}})}))
import {scheduleCoachActivityPush} from '../native-coach-activity-push'
import {PATCH} from '../../app/api/player/coach-assignments/route'
const request=(body:unknown)=>new Request('https://synthetic.invalid/api/player/coach-assignments',{method:'PATCH',body:JSON.stringify(body)}),body=()=>({assignmentId:'a',recap:'Kept returns deep',evidence:'3 returns',expectedUpdatedAt:st.revision})
beforeEach(()=>{st.auth=true;st.link=true;st.linkStatus='active';vi.clearAllMocks();st.status='assigned';st.race=false;st.writes=[];st.filters=[];vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic-test-only')})
afterEach(()=>vi.unstubAllEnvs())
describe('native coach check-in route',()=>{
 it('rejects anonymous and malformed input before writes',async()=>{st.auth=false;expect((await PATCH(request(body()))).status).toBe(401);st.auth=true;for(const b of [null,[],4,{...body(),expectedUpdatedAt:'bad'},{...body(),recap:'x'.repeat(701)}])expect((await PATCH(request(b))).status).toBe(400);expect(st.writes).toEqual([])})
 it('rechecks a paused connection on send even after a successful preview',async()=>{
  st.linkStatus='paused'
  expect((await PATCH(request(body()))).status).toBe(409)
  expect(st.writes).toEqual([])
  expect(scheduleCoachActivityPush).not.toHaveBeenCalled()
 })
 it('only schedules a coach alert once a check-in has actually saved',async()=>{
  st.race=true
  expect((await PATCH(request(body()))).status).toBe(409)
  expect(scheduleCoachActivityPush).not.toHaveBeenCalled()
  st.race=false
  expect((await PATCH(request(body()))).status).toBe(200)
  expect(scheduleCoachActivityPush).toHaveBeenCalledExactlyOnceWith({actor:'owner',assignment:'a',kind:'checkin'})
 })
 it('checks player ownership, revision and assignment state',async()=>{st.link=false;expect((await PATCH(request(body()))).status).toBe(404);st.link=true;expect((await PATCH(request({...body(),expectedUpdatedAt:'2026-10-24T00:00:00Z'}))).status).toBe(409);st.status='completed';expect((await PATCH(request(body()))).status).toBe(409);expect(st.writes).toEqual([]);expect(st.filters).toContainEqual(['player_user_id','owner'])})
 it('conditionally completes only the owned unchanged assignment and preserves its fields',async()=>{expect((await PATCH(request(body()))).status).toBe(200);expect(st.filters).toContainEqual(['updated_at',st.revision]);expect(st.filters).toContainEqual(['status','assigned']);expect(st.filters).toContainEqual(['student_link_id','link']);expect(st.writes[0].assignment_json).toMatchObject({detail:'Coach cue',futureField:'retain',playerCheckIn:{recap:'Kept returns deep',evidence:'3 returns'}})})
 it('detects a read/write race and retains legacy callers without a required revision',async()=>{st.race=true;expect((await PATCH(request(body()))).status).toBe(409);st.race=false;st.filters=[];expect((await PATCH(request({assignmentId:'a',recap:'Legacy',evidence:''}))).status).toBe(200);expect(st.filters.some(([k])=>k==='updated_at')).toBe(false)})
})
