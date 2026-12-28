import type {SupabaseClient} from '@supabase/supabase-js'
import {afterEach,expect,it,vi} from 'vitest'
import {familyChange,familyState} from '../family-contract'
import {eligibleRecipients,requiresSocialAccess,socialAccess} from '../native-social-access'
import {GET,POST} from '../../app/api/mobile/family/route'

const api=vi.hoisted(()=>({rpc:vi.fn(),actor:vi.fn()}))
vi.mock('../mobile-account-auth',async actual=>({...await actual<object>(),verifiedAccount:api.actor,accountClient:()=>({rpc:api.rpc})}))
const id='11111111-1111-4111-8111-111111111111'
const endpoint='https://www.tenaceiq.com/api/mobile/family'
const post=(body:unknown)=>POST(new Request(endpoint,{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}))
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks()})
it('requires verified ownership, refuses injected roles and never accepts guardian approval by email',async()=>{
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic-key')
 api.actor.mockResolvedValue(null)
 expect((await GET(new Request(endpoint))).status).toBe(401)
 api.actor.mockResolvedValue({user:{id}})
 for(const row of [{action:'declare',band:'18+'},{action:'declare',band:'adult',owner:id},{action:'approve',id,role:'guardian'},
    {action:'approve',guardian:'g@example.test'},{action:'request',office:id,athlete:'a@example.test',guardian:'g@example.test',checked:false}])
   expect((await post(row)).status).toBe(400)
 expect(api.rpc).not.toHaveBeenCalled()
 const response={code:'ok',band:'teen',links:[],offices:[]}
 api.rpc.mockReturnValue({retry:async()=>({data:response})})
 const result=await post({action:'declare',band:'teen'})
 expect(result.status).toBe(200)
 expect(result.headers.get('Cache-Control')).toContain('no-store')
 expect(api.rpc).toHaveBeenCalledWith('native_family_access',{p_owner:id,p_action:'declare',p_input:{band:'teen'}})
 expect(await result.json()).toEqual({ok:true,owner:id,band:'teen',links:[],offices:[]})
 api.rpc.mockReturnValue({retry:async()=>({data:{code:'unavailable'}})})
 expect((await post({action:'approve',id})).status).toBe(403)
 api.rpc.mockReturnValue({retry:async()=>({error:{message:'private service error'}})})
 expect((await GET(new Request(endpoint))).status).toBe(503)
})
it('keeps school communication structured, scoped to the signed-in user, and out of caches',async()=>{
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic-key')
 api.actor.mockResolvedValue({user:{id}})
 const base={action:'school',scope:id}
 for(const extra of [
  {intent:'overview',role:'staff'},{intent:'week',role:'staff'},{intent:'week',athlete:id},
  {intent:'season',athlete:id},{intent:'permission',enabled:'true'},{intent:'ack',post:id,athlete:id},
  {intent:'publish',request:id,topic:'weather',recipient:id},{intent:'publish',request:id,topic:'custom'},
  {intent:'sharing',enabled:1},{intent:'practice',post:id,handle:id},
  {intent:'drillConsent',post:id,revision:1,enabled:true,guardian:id},
  {intent:'guardianActivity',athlete:id},{intent:'guardianReport',topic:'other'},
  {intent:'guardianReport',topic:'conduct',message:'hello'},{intent:'guardianDecision',post:id,revision:1,enabled:1},
  {intent:'drillReport',post:id,revision:1,report:'done',handle:id},
  {intent:'drillReport',post:id,revision:1,report:'my phone number'},
  {intent:'drillReply',post:id,revision:1,response:'demo',handle:id,text:'hello'},
  {intent:'drillReply',post:id,revision:1,response:'constructor',handle:id},
  {intent:'drillReply',post:id,revision:0,response:'demo',handle:id},
  {intent:'plan',post:id,courts:11,minutes:90,honor:'none',revision:0,focus:'serve'},
  {intent:'record',post:id,handle:id,revision:0,attendance:'present',cue:'text',drill:'none',medal:'none'},
  {intent:'publish',request:id,topic:'practice',starts:'2028-01-01'},{intent:'publish',request:id,topic:'constructor'},
  {intent:'reply',post:id,answer:'going',revision:-1},{intent:'reply',post:id,answer:'out',revision:0,text:'private'},
 ])expect((await post({...base,...extra})).status).toBe(400)
 expect(api.rpc).not.toHaveBeenCalled()
 const response={code:'ok',scope:id,school:'North Ridge High',role:'guardian',expires:'2030-01-01T00:00:00Z',
  coaching:{enabled:true,shared:false,consent:false,recent:[],detail:null},
  matches:{enabled:false,shared:false,consent:false,code:null,recent:[],season:[],personal:null,detail:null},
  schedule:false,announce:false,athleteReplies:false,permission:false,students:null,guardians:null,posts:[]}
 const rpc=(data:unknown)=>api.rpc.mockReturnValue({retry:async()=>({data})})
 rpc({...response,emails:['private']})
 const action={...base,intent:'reply',post:id,answer:'going',revision:0}
 const result=await post(action)
 expect(api.rpc).toHaveBeenCalledWith('native_school_lineup',{p_owner:id,p_input:action})
 expect(result.headers.get('Cache-Control')).toContain('no-store')
 const data=await result.json()
 expect(data.board).toMatchObject({school:response.school,role:'guardian'})
 expect(data.board).not.toHaveProperty('emails')
 const drill={...base,post:id,revision:1}
 for(const input of [
  {...base,intent:'practice',post:id},
  {...drill,intent:'drillReport',report:'help'},{...drill,intent:'drillReply',handle:id,response:'demo'},
 ]){
  rpc({code:'unavailable'})
  expect((await post(input)).status).toBe(403)
  expect(api.rpc).toHaveBeenLastCalledWith('native_school_drills',{p_owner:id,p_input:input})
 }
 for(const input of [{...drill,intent:'drillConsent',enabled:true},{...drill,intent:'guardianDecision',enabled:false},
  {...base,intent:'guardianActivity'},{...base,intent:'guardianReport',topic:'conduct'}]){
  rpc({code:'unavailable'})
  expect((await post(input)).status).toBe(403)
  expect(api.rpc).toHaveBeenLastCalledWith('native_guardian_activity',{p_owner:id,p_input:input})
 }
 const read={...base,intent:'guardianActivity'}
 rpc({...response,guardianActivity:{items:[],pending:['link'],reporter:'not for the client'}})
 expect((await (await post(read)).json()).board.guardianActivity).toEqual({items:[],pending:['link']})
 for(const patch of [{items:[{}]},{pending:['link','link']},{pending:['private text']}]){
  rpc({...response,guardianActivity:{items:[],pending:[],...patch}})
  expect((await post(read)).status).toBe(503)
 }
 const share={...base,intent:'lineupConsent',post:id,revision:1,enabled:true}
 const matches={...response.matches,enabled:true,shared:true,consent:true,personal:{won:0,lost:0},code:'AB123456',
  detail:{post:id,starts:'2028-03-15T01:00:00Z',revision:0,editable:false,started:false,closed:false,members:[],lines:[],totals:[]}}
 const planning={kind:'family',revision:1,consent:true,ready:true}
 rpc({...response,matches,planning:{...planning,players:[id]}})
 const consent=await post(share)
 expect(api.rpc).toHaveBeenCalledWith('native_school_lineup',{p_owner:id,p_input:share})
 expect(consent.headers.get('Cache-Control')).toContain('no-store')
 expect((await consent.json()).board.planning).toEqual(planning)
 rpc({...response,matches,planning:{kind:'staff',players:[],pairs:[]}})
 expect((await post({...base,intent:'match',post:id})).status).toBe(503)
 const save={...base,intent:'saveLineup',post:id,revision:0,squad:'varsity',mode:'one',slots:[{court:1,player:id,partner:null}]}
 rpc({code:'conflict'})
 expect((await post(save)).status).toBe(409)
 expect(api.rpc).toHaveBeenCalledWith('native_school_lineup',{p_owner:id,p_input:save})
 const season={...base,intent:'season'}
 rpc({...response,report:{teams:[],players:[],contacts:[id]}})
 const report=await post(season)
 expect((await report.json()).board.report).toEqual({teams:[],players:[]})
 expect(api.rpc).toHaveBeenCalledWith('native_school_season',{p_owner:id,p_input:season})
 const weekly={...base,intent:'week'}
 expect((await post(weekly)).status).toBe(503)
 const week={asOf:'2028-03-15T01:00:00Z',finals:[],pending:[],form:[],pairs:[],sessions:[],missed:[]}
 rpc({...response,role:'staff',students:10,guardians:12,permission:null,
  coaching:{...response.coaching,consent:null},matches:{...response.matches,consent:null},
  report:{teams:[],players:[]},week:{...week,contacts:[id]}})
 const coach=await post(weekly)
 expect(api.rpc).toHaveBeenCalledWith('native_school_week',{p_owner:id,p_input:weekly})
 expect((await coach.json()).board.week).toEqual(week)
 expect(coach.headers.get('Cache-Control')).toContain('no-store')
 expect((await (await post(season)).json()).board.week).toBeNull()
 rpc({...response,report:{teams:[],players:[{handle:id}]}})
 expect((await post(season)).status).toBe(503)
 for(const bad of [{scope:'invalid'},{announce:true},{students:3},{role:'admin'}]){
  rpc({...response,...bad})
  expect((await post(action)).status).toBe(503)
 }
 rpc({code:'conflict'})
 expect((await post(action)).status).toBe(409)
 rpc({code:'unavailable'})
 expect((await post({...base,intent:'overview'})).status).toBe(403)
})
it('validates family response roles and supports exact verified addresses only',()=>{
 expect(familyChange({action:'request',office:id,athlete:'a@example.test',guardian:' A@example.test ',checked:true})).toBeNull()
 expect(familyChange({action:'request',office:id,athlete:'a@example.test',guardian:' G@example.test ',checked:true})).toMatchObject({guardian:'g@example.test'})
 expect(()=>familyState({band:'teen',links:[],offices:[{id,school:'North Ridge'}]})).toThrow()
 expect(()=>familyState({band:'unknown',offices:[],links:[{id,school:'North Ridge',role:'guardian',status:'guardian',athlete:'A',guardian:'G',expires:new Date().toISOString()}]})).toThrow()
})
it('uses separate checks for general communication and declared adult access',async()=>{
 const client={rpc:async(name:string)=>({data:name==='native_social_eligible'})} as unknown as SupabaseClient
 expect(await socialAccess(client)).toBe(true)
 expect(await socialAccess(client,true)).toBe(false)
})

it('requires social eligibility on coaching and communication routes but preserves account help',async()=>{
 const check=(path:string)=>requiresSocialAccess(new Request('https://www.tenaceiq.com/api/'+path))
 for(const path of ['connection','messages','invites','assessments','activity','alerts','tactics'])
  expect(check('mobile/coach/'+path)).toBe(true)
 for(const path of ['mobile/coach/messages','mobile/practices','mobile/first-party/calendar','mobile/first-party/team-rooms','mobile/first-party/player-chats?invite=x','mobile/first-party/player-chats/branding','mobile/first-party/team-invites','mobile/captain','team-rooms'])expect(check(path)).toBe(true)
 for(const path of ['mobile/account','mobile/email','mobile/family','mobile/apple-purchases'])expect(check(path)).toBe(false)
 for(const path of ['player/calendar-items','player/coach-assignments'])expect(check(path)).toBe(true)
 for(const value of [null,{},'true',false,true]){
  expect(await socialAccess({rpc:async()=>({data:value})} as unknown as SupabaseClient)).toBe(value===true)
 }
 expect(await socialAccess({rpc:async()=>{throw Error()}} as unknown as SupabaseClient)).toBe(false)
 const eligible=(data:string[])=>eligibleRecipients({rpc:()=>({abortSignal:()=>({retry:async()=>({data})})})} as unknown as SupabaseClient,[id,'restricted'])
 expect(await eligible([id])).toEqual(new Set([id]))
 await expect(eligible(['outsider'])).rejects.toThrow()
})
