import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {GET as leagueGet,POST as leaguePost} from '../../app/api/mobile/first-party/leagues/publish/route'
import {GET as tournamentGet,POST as tournamentPost} from '../../app/api/mobile/first-party/tournaments/publish/route'
import {POST as addEntries} from '../../app/api/mobile/first-party/sandbox/entries/route'
import {appleCompetitionCheckout} from '../apple-competition-checkout'
import {APPLE_ENVIRONMENT_HEADER} from '../apple-purchase-contract'

const owner='10000000-0000-4000-8000-000000000001'
const event='10000000-0000-4000-8000-000000000002'
const token='10000000-0000-4000-8000-000000000003'
const mocks=vi.hoisted(()=>({auth:vi.fn(),rpc:vi.fn(),league:vi.fn(),tournament:vi.fn()}))
vi.mock('server-only',()=>({}))
vi.mock('../mobile-account-auth',async original=>({
  ...await original<typeof import('../mobile-account-auth')>(),verifiedAccount:mocks.auth,
  accountClient:()=>({rpc:(...args:unknown[])=>{
    const result=Promise.resolve(mocks.rpc(...args))
    return Object.assign(result,{retry:()=>result})
  }}),
}))
vi.mock('../apple-purchase-server',()=>({applePurchaseConfiguration:()=>({mode:'production',environment:'Production'})}))
vi.mock('../apple-league-publication',()=>({applyLeagueApplePurchase:mocks.league}))
vi.mock('../apple-tournament-publication',()=>({
  tournamentAppleConfiguration:()=>({mode:'production',environment:'Production'}),applyTournamentApplePurchase:mocks.tournament,
}))
beforeEach(()=>{
  vi.resetAllMocks()
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY','fixture-only')
  vi.stubEnv('APPLE_LEAGUE_SANDBOX_CHECKOUT_ENABLED','true')
  vi.stubEnv('APPLE_LEAGUE_PURCHASES_ENABLED','true')
  mocks.auth.mockResolvedValue({user:{id:owner}})
})
afterEach(()=>vi.unstubAllEnvs())

for(const kind of ['league','tournament'] as const){
  const publicId=(kind==='league'?'tiq-native-league-':'tiq-native-event-')+event
  const url='https://example.test/api/mobile/first-party/'+(kind==='league'?'leagues':'tournaments')+'/publish?'+
    (kind==='league'?'draft':'event')+'='+event
  const get=kind==='league'?leagueGet:tournamentGet,post=kind==='league'?leaguePost:tournamentPost
  const apply=kind==='league'?mocks.league:mocks.tournament
  const stored={state:'paid',token,publicId}
  const prepare=(data:unknown=stored)=>mocks.rpc.mockImplementation((name:string)=>({
    data:name==='apple_purchase_account'?{ownerId:owner,sandboxEnabled:false}:data,error:null,
  }))

  it(kind+': keeps the frozen client checkout shape while adding the owned private ID',async()=>{
    prepare()
    const response=await get(new Request(url,{headers:{[APPLE_ENVIRONMENT_HEADER]:'Sandbox'}}))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({owner,environment:'Sandbox',checkout:{state:'paid',token,publicId:null,privateId:publicId}})
    expect(stored.publicId).toBe(publicId)
  })
  it(kind+': leaves live purchase delivery unchanged',async()=>{
    prepare()
    const response=await get(new Request(url,{headers:{[APPLE_ENVIRONMENT_HEADER]:'Production'}}))
    const body=await response.json()
    expect(response.status).toBe(200)
    expect(body.checkout).toEqual(stored)
    expect(body.checkout.privateId).toBeUndefined()
  })
  it(kind+': accepts the additive checkout result returned directly by the migrated database',async()=>{
    const compatible={...stored,publicId:null,privateId:publicId}
    prepare(compatible)
    const response=await get(new Request(url,{headers:{[APPLE_ENVIRONMENT_HEADER]:'Sandbox'}}))
    expect(response.status).toBe(200)
    expect((await response.json()).checkout).toEqual(compatible)
  })
  it(kind+': applies the same private response shape after signed receipt reconciliation',async()=>{
    prepare()
    apply.mockResolvedValue({outcome:stored,transactionId:'1001'})
    const response=await post(new Request(url,{method:'POST',headers:{'Content-Type':'application/json',[APPLE_ENVIRONMENT_HEADER]:'Sandbox'},
      body:JSON.stringify({action:'reconcile',signedTransaction:'fixture.signed.receipt'})}))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({transactionId:'1001',checkout:{publicId:null,privateId:publicId}})
    expect(apply).toHaveBeenCalledExactlyOnceWith(expect.anything(),expect.objectContaining({environment:'Sandbox'}),
      'fixture.signed.receipt',owner,event)
  })
  it(kind+': remains compatible with an older server that recorded a paid test without a workspace',async()=>{
    prepare({...stored,publicId:null})
    const response=await get(new Request(url,{headers:{[APPLE_ENVIRONMENT_HEADER]:'Sandbox'}}))
    expect(await response.json()).toMatchObject({checkout:{state:'paid',publicId:null}})
    expect(appleCompetitionCheckout({...stored,publicId:null},'Sandbox')).toEqual({...stored,publicId:null})
  })
}

const entriesRequest=(body:object)=>new Request('https://example.test/api/mobile/first-party/sandbox/entries',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
})
it('authenticates and binds sample-entry creation to the server-verified account',async()=>{
  mocks.rpc.mockReturnValue({data:{seeded:true},error:null})
  const id='tiq-native-event-'+event
  const response=await addEntries(entriesRequest({kind:'tournament',id}))
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ok:true,scope:'first-party',owner,kind:'tournament',id,seeded:true})
  expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('native_sandbox_add_sample_entries',{p_actor:owner,p_kind:'tournament',p_id:id})
})
it('does not accept a client account identifier, invalid resource or unauthenticated seed',async()=>{
  for(const body of [{kind:'tournament',id:'tiq-native-event-'+event,owner:'other'},
    {kind:'tournament',id:'tiq-native-league-'+event},{kind:'league',id:'not-a-league'}]){
    expect((await addEntries(entriesRequest(body))).status).toBe(400)
  }
  mocks.auth.mockResolvedValue(null)
  expect((await addEntries(entriesRequest({kind:'league',id:'tiq-native-league-'+event}))).status).toBe(401)
  expect(mocks.rpc).not.toHaveBeenCalled()
})
it('keeps missing or nonempty private competitions closed instead of overwriting entries',async()=>{
  for(const [code,status] of [['missing',404],['not_empty',409]] as const){
    mocks.rpc.mockReturnValue({data:{code},error:null})
    expect((await addEntries(entriesRequest({kind:'league',id:'tiq-native-league-'+event}))).status).toBe(status)
  }
})
