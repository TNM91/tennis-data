import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {GET} from '../../app/api/cron/school-safety/route'
import {schoolAlertsEnabled} from '../school-safety-alerts'

const db=vi.hoisted(()=>({rpc:vi.fn()}))
vi.mock('../mobile-account-auth',()=>({accountClient:()=>db}))
const send=vi.fn()
const get=(key='mock')=>GET(new Request('https://test.invalid/api/cron/school-safety',{headers:{authorization:'Bearer '+key}}))
const token='11111111-1111-4111-8111-111111111111'
const delivery='22222222-2222-4222-8222-222222222222'
const idle={code:'idle',uncovered:false},ok={code:'ok'}
const job={code:'send',recipient:'duty@example.test',delivery,token,uncovered:false,school:'Private school',report:'private details'}
const returns=(...rows:unknown[])=>{
 for(const data of rows)db.rpc.mockReturnValueOnce({abortSignal:async()=>({data})})
}
beforeEach(()=>{
 db.rpc.mockReset()
 send.mockReset()
 vi.stubEnv('SCHOOL_SAFETY_ALERTS_ENABLED','true')
 vi.stubEnv('CRON_SECRET','mock')
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','mock-service')
 vi.stubEnv('RESEND_API_KEY','mock-key')
 vi.stubEnv('TENACEIQ_EMAIL_FROM','noreply@example.test')
 vi.stubGlobal('fetch',send)
})
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs()})
it('requires the cron credential and explicit configuration, even for an empty run',async()=>{
 expect((await get('invalid')).status).toBe(401)
 vi.stubEnv('SCHOOL_SAFETY_ALERTS_ENABLED','false')
 expect(await (await get()).json()).toEqual({ok:true,enabled:false})
 vi.stubEnv('SCHOOL_SAFETY_ALERTS_ENABLED','true')
 vi.stubEnv('RESEND_API_KEY','')
 expect(schoolAlertsEnabled()).toBe(false)
 expect((await get()).status).toBe(503)
 expect(db.rpc).not.toHaveBeenCalled()
 expect(send).not.toHaveBeenCalled()
})
it('checks overdue reports first, suppresses private data and acknowledges only provider acceptance',async()=>{
 returns(job,ok,idle)
 send.mockResolvedValueOnce(Response.json({id:'accepted'}))
 const response=await get()
 expect(response.headers.get('cache-control')).toMatch(/no-store/)
 expect(await response.json()).toEqual({ok:true,accepted:1,failed:0,uncovered:false})
 expect(db.rpc.mock.calls.map(c=>c[1])).toEqual([
  {p_action:'escalation',p_token:null},{p_action:'accepted',p_token:token},{p_action:'initial',p_token:null},
 ])
 expect(send).toHaveBeenCalledTimes(1)
 const [url,init]=send.mock.calls[0]
 expect(url).toBe('https://api.resend.com/emails')
 expect(init.headers['Idempotency-Key']).toBe('school-safety-'+delivery)
 const mail=JSON.parse(init.body)
 expect(mail.to).toEqual([job.recipient])
 expect(mail.text).toContain('24 hours')
 expect(mail.text).toContain('https://www.tenaceiq.com/admin/school-safety')
 for(const sensitive of [job.school,job.report,token,delivery,'mock-key'])expect(init.body).not.toContain(sensitive)
})
it('reports missing coverage even if another notification succeeds',async()=>{
 returns({...idle,uncovered:true},job,ok)
 send.mockResolvedValueOnce(Response.json({id:'accepted'}))
 const response=await get()
 expect(response.status).toBe(503)
 expect(await response.json()).toEqual({ok:false,accepted:1,failed:0,uncovered:true})
 expect(JSON.parse(send.mock.calls[0][1].body).text).not.toContain('24 hours')
})
it('schedules retry for timeouts or an ambiguous provider response and never returns addresses',async()=>{
 returns(job,ok,job,ok)
 send.mockRejectedValueOnce(Error(job.recipient)).mockResolvedValueOnce(Response.json({}))
 const response=await get()
 expect(response.status).toBe(503)
 expect(await response.json()).toEqual({ok:false,accepted:0,failed:2,uncovered:false})
 expect(db.rpc.mock.calls.map(c=>c[1].p_action)).toEqual(['escalation','retry','initial','retry'])
})
it('does not email a second recipient or act on an invalid claim',async()=>{
 returns({...job,recipient:'foo@example.test,bar@example.test'},ok,{...job,token:'invalid'})
 expect((await get()).status).toBe(503)
 expect(send).not.toHaveBeenCalled()
})
it('skips sends for an idle queue',async()=>{
 returns(idle,idle)
 expect((await get()).status).toBe(200)
 expect(send).not.toHaveBeenCalled()
})
