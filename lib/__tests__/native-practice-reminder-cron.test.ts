import {afterEach,beforeEach,expect,it,vi} from 'vitest'

const jobs=vi.hoisted(()=>({
  teams:vi.fn(),hits:vi.fn(),practices:vi.fn(),partners:vi.fn(),configured:vi.fn(),
}))
vi.mock('../mobile-account-auth',()=>({
  accountClient:()=>({rpc:jobs.teams}),
  accountResponse:(body:unknown,status=200)=>Response.json(body,{status}),
}))
vi.mock('../native-hit-push',()=>({sendDueNativeHitPush:jobs.hits,sendDueGroupPracticePush:jobs.practices,sendDuePartnerPracticePush:jobs.partners}))
vi.mock('../native-activity-push-server',()=>({nativeActivityPushConfiguration:jobs.configured}))
import {GET} from '../../app/api/cron/native-hit-reminders/route'

const tick=(key='test')=>GET(new Request('https://local/api/cron/native-hit-reminders',{headers:{authorization:'Bearer '+key}}))
beforeEach(()=>{
  vi.stubEnv('CRON_SECRET','test')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','synthetic-service-key')
  jobs.teams.mockReturnValue({retry:async()=>({data:{shortages:0,teams:0},error:null})})
  jobs.configured.mockReturnValue({android:{},apple:null})
  jobs.hits.mockResolvedValue({attempted:2,failed:0})
  jobs.practices.mockResolvedValue({attempted:1,failed:0})
  jobs.partners.mockResolvedValue({attempted:0,failed:0})
})
afterEach(()=>{
  vi.resetAllMocks()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})
it('requires scheduler authorization before claiming any reminders',async()=>{
  expect((await tick('wrong')).status).toBe(401)
  expect(jobs.teams).not.toHaveBeenCalled()
  expect(jobs.partners).not.toHaveBeenCalled()
  expect(jobs.hits).not.toHaveBeenCalled()
  expect(jobs.practices).not.toHaveBeenCalled()
})
it('keeps team alerts running when neither phone provider is available',async()=>{
  jobs.configured.mockReturnValue(null)
  expect(await (await tick()).json()).toEqual({ok:true,state:'disabled'})
  expect(jobs.partners).not.toHaveBeenCalled()
  expect(jobs.teams).toHaveBeenCalledWith('deliver_team_alert_batch')
  expect(jobs.hits).not.toHaveBeenCalled()
  expect(jobs.practices).not.toHaveBeenCalled()
})
it('checks all reminder types once on the same tick with Android alone',async()=>{
  jobs.partners.mockResolvedValue({attempted:2,failed:0})
  expect(await (await tick()).json()).toEqual({ok:true,attempted:5,failed:0})
  expect(jobs.partners).toHaveBeenCalledTimes(1)
  expect(jobs.hits).toHaveBeenCalledTimes(1)
  expect(jobs.practices).toHaveBeenCalledTimes(1)
})
it('still delivers hitting reminders if the group practice queue is unavailable',async()=>{
  const log=vi.spyOn(console,'error').mockImplementation(()=>{})
  jobs.practices.mockRejectedValueOnce(new Error('private details'))
  const result=await tick()
  expect(result.status).toBe(503)
  expect(await result.json()).toEqual({ok:false,attempted:2,failed:0})
  expect(log.mock.calls).toEqual([['Practice reminder delivery unavailable']])
})
