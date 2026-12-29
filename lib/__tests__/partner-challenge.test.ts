import {beforeEach,afterEach,expect,it,vi} from 'vitest'
import {GET,POST} from '../../app/api/mobile/first-party/partner-challenge/route'
import {readChallenge,readPartnerVote} from '../partner-challenge'
import {partnerProgressHtml,partnerMedalsHtml} from '../../mobile/src/partner-challenge'

const {auth,rpc,completion}=vi.hoisted(()=>({auth:vi.fn(),rpc:vi.fn(),completion:vi.fn()}))
vi.mock('@/lib/practice-completion',()=>({practiceCompletionView:completion}))
vi.mock('@/lib/mobile-account-auth',async original=>({...await original<typeof import('@/lib/mobile-account-auth')>(),
 verifiedAccount:auth,accountClient:()=>({rpc})}))
const owner='10000000-0000-4000-8000-000000000001'
const practice='10000000-0000-4000-8000-000000000002',event='player-calendar-'+practice
const count={practice,event,revision:practice,action:'count'}
const response={code:'ok',revision:owner,mine:true,partner:true,best:3,streak:3,thisWeek:true,status:'ready'}
const url='https://example.test/api/mobile/first-party/partner-challenge'
const write=(data:object)=>POST(new Request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}))
const reply=(data:object)=>rpc.mockReturnValueOnce({retry:async()=>({data,error:null})})
beforeEach(()=>{
 vi.resetAllMocks()
 vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','local-fixture')
 auth.mockResolvedValue({user:{id:owner},token:'test-session'})
})
afterEach(()=>{vi.unstubAllEnvs()})

it('does not accept supplied identity, evidence, guessed events or duplicate parameters',async()=>{
 auth.mockResolvedValueOnce(null)
 expect((await write(count)).status).toBe(401)
 for(const extra of [{owner},{session:'anything'},{practice:'abc'},{event:'team'},{revision:null},{action:'earn'},{best:6}]){
  expect((await write({...count,...extra})).status).toBe(400)
 }
 expect((await GET(new Request(url+'?medals=1&medals=1'))).status).toBe(400)
 expect((await GET(new Request(url+'?practice='+practice+'&owner='+owner))).status).toBe(400)
 expect(rpc).not.toHaveBeenCalled()
 expect(completion).not.toHaveBeenCalled()
})
it('checks the private receipt before the vote and returns only the allowed result',async()=>{
 for(const state of ['changed','unavailable',undefined]){
  completion.mockResolvedValueOnce({completion:{state},session:{id:'demo'}})
  expect((await write(count)).status).toBe(409)
 }
 expect(rpc).not.toHaveBeenCalled()
 const updatedAt='2026-12-22T10:00:00Z'
 completion.mockResolvedValueOnce({completion:{state:'completed'},item:{updatedAt},session:{id:'private-id',note:'Private',rating:5}})
 reply({...response,peer:'Someone',notes:'secret',rating:5})
 const result=await write(count)
 expect(rpc).toHaveBeenCalledWith('native_partner_challenge',{p_owner:owner,p_input:{...count,session:'private-id',updatedAt}})
 expect(await result.json()).toEqual({ok:true,owner,releaseScope:'first-party',practice,event,
  challenge:{revision:owner,mine:true,partner:true,best:3,streak:3,thisWeek:true,status:'ready'}})
 expect(result.headers.get('cache-control')).toContain('no-store')
})
it('limits medals to the best streak and does not require a personal log to withdraw',async()=>{
 reply({...response,partnerName:'private'})
 const result=await GET(new Request(url+'?medals=1'))
 expect(await result.json()).toEqual({ok:true,owner,releaseScope:'first-party',best:3})
 reply({code:'stale'})
 expect((await write({...count,action:'remove'})).status).toBe(409)
 reply({code:'forbidden'})
 expect((await GET(new Request(url+'?'+new URLSearchParams({practice,event})))).status).toBe(403)
 expect(completion).not.toHaveBeenCalled()
})
it('validates remote progress and distinguishes earned medals from the next goal',()=>{
 expect(()=>readPartnerVote({...count,extra:true})).toThrow()
 for(const bad of [{streak:4},{streak:0},{mine:'yes'},{status:'ok'},{best:3.1},{revision:null}]){
  expect(()=>readChallenge({...response,...bad})).toThrow()
 }
 expect(partnerProgressHtml(readChallenge(response))).toContain('Silver earned')
 expect(partnerMedalsHtml(6)).toContain('Gold · Earned')
 expect(partnerMedalsHtml(0)).not.toContain('Earned')
 const waiting=partnerProgressHtml(readChallenge({...response,mine:false,partner:true,streak:0,best:0,thisWeek:false}))
 expect(waiting).toContain('Your partner counted this')
 expect(waiting).toContain('Count this practice')
 const missed=partnerProgressHtml(readChallenge({...response,partner:false,streak:0,thisWeek:false,status:'closed'}))
 expect(missed).toContain('Start a new streak')
 expect(missed).not.toContain('Waiting for your partner')
 expect(missed).toContain('Remove my credit')
 for(const status of ['used','early','finish','closed']){
  expect(partnerProgressHtml(readChallenge({...response,mine:false,status}))).not.toContain('data-week-vote')
 }
})
