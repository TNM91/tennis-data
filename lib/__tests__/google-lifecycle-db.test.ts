import {createHash} from 'node:crypto'
import {afterEach,expect,it,vi} from 'vitest'
vi.mock('server-only',()=>({}))
import {googleLifecycleLedgerFixture} from './fixtures/google-lifecycle-ledger'
import {reconcileGooglePro} from '../google-pro-fulfillment'
import {verifiedGooglePurchase,type GooglePurchaseExpectation} from '../google-play-verification'
import {fulfillGoogleEvent} from '../google-event-fulfillment'
import {googleEventStore} from '../google-event-store'
import {runGooglePurchaseLifecycle} from '../google-purchase-lifecycle'
import {eventTarget as target} from './fixtures/google-event-ledger'
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',product='com.tenaceiq.app.pro.monthly'
const token='synthetic-production-google-pro-token',hash=createHash('sha256').update(token).digest('hex')
afterEach(()=>vi.unstubAllEnvs())
it('unblocks expired legacy license tests without weakening production renewal safeguards',async()=>{
 const f=await googleLifecycleLedgerFixture()
 try{
  const account=await f.rpc<{accountId:string}>('google_purchase_account',[owner]),now=Date.now()
  async function save(environment:'Test'|'Production',tokenHash:string){
   const operation=crypto.randomUUID(),claim=await f.rpc<{lease:string}>('google_purchase_claim',[owner,operation,'e'.repeat(64),tokenHash])
   expect(await f.rpc('google_purchase_save',[owner,operation,claim.lease,{productId:product,kind:'pro',subscriptionState:'SUBSCRIPTION_STATE_ACTIVE',tokenHash,accountId:account.accountId,profileId:null,environment,active:true,acknowledged:true,consumed:false,expiresAt:now+60000,purchasedAt:now-60000,linkedTokenHash:null}])).toMatchObject({ok:true})
   expect(await f.rpc('google_purchase_settle',[owner,operation,claim.lease,true])).toMatchObject({ok:true})
   await f.rpc('google_purchase_release',[owner,operation,claim.lease])
  }
  await save('Test','a'.repeat(64))
  expect(await f.rpc('google_purchase_access',[owner])).toMatchObject({purchaseBlocked:true})
  await f.db.exec("reset role;update tenaceiq_google.purchases set expires_at=now()-interval '1 second';set role service_role")
  expect(await f.rpc('google_purchase_access',[owner])).toMatchObject({proExpiresAt:null,purchaseBlocked:false})
  await f.db.exec('reset role');await f.db.query('update tenaceiq_google.accounts set test_enabled=false,production_enabled=true where owner_id=$1',[owner]);await f.db.exec('set role service_role')
  await save('Production','b'.repeat(64))
  await f.db.exec("reset role;update tenaceiq_google.purchases set expires_at=now()-interval '1 second';set role service_role")
  expect(await f.rpc('google_purchase_access',[owner])).toMatchObject({proExpiresAt:null,purchaseBlocked:true})
  expect(await f.rpc('account_erasure_catalog_ready')).toBe(true)
 }finally{await f.db.close()}
},30000)
it('keeps lifecycle tokens private, preserves all existing audits and cascades encrypted records on deletion',async()=>{
 const f=await googleLifecycleLedgerFixture()
 try{
  expect(await f.rpc('google_lifecycle_catalog_ready')).toBe(true)
  expect(await f.rpc('account_erasure_catalog_ready')).toBe(true)
  await f.db.exec('reset role;begin;alter table tenaceiq_google_lifecycle.tokens drop column cipher;set role service_role')
  expect(await f.rpc('google_lifecycle_catalog_ready')).toBe(false)
  await f.db.exec('reset role;rollback;set role service_role')
  await f.db.exec('reset role;set role authenticated')
  await expect(f.db.query('select * from tenaceiq_google_lifecycle.tokens')).rejects.toThrow()
  await expect(f.rpc('google_lifecycle_claim',[other,null])).rejects.toThrow()
  await f.db.exec('reset role;grant usage on schema tenaceiq_google_lifecycle to authenticated;set role service_role')
  expect(await f.rpc('google_lifecycle_catalog_ready')).toBe(false)
  expect(await f.rpc('account_erasure_catalog_ready')).toBe(false)
 }finally{await f.db.close()}
},30000)
it.each(['league','tournament'] as const)('publishes one production %s after durable settlement and withdraws a refunded event without duplicating it',async kind=>{
 vi.stubEnv('GOOGLE_PLAY_LIFECYCLE_ENABLED','true');vi.stubEnv('GOOGLE_PLAY_TOKEN_ENCRYPTION_KEY','1'.repeat(64))
 const f=await googleLifecycleLedgerFixture()
 try{
  await f.db.exec('reset role');await f.db.query('update tenaceiq_google.accounts set test_enabled=false where owner_id=$1',[owner]);await f.db.exec('set role service_role')
  const account=await f.rpc<{accountId:string}>('google_lifecycle_open',[owner]),prepared=await f.checkout(kind),productId=`com.tenaceiq.app.${kind}.publish`
  expect(prepared).toMatchObject({ok:true,environment:'Production',start:true})
  const profileId=prepared.profileId as string,purchasedAt=Date.now()-1000,eventToken='synthetic-production-event-'+kind
  let consumed=false,refunded=false
  const resource=()=>({regionCode:'US',obfuscatedExternalAccountId:account.accountId,obfuscatedExternalProfileId:profileId,acknowledgementState:consumed?'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED':'ACKNOWLEDGEMENT_STATE_PENDING',purchaseStateContext:{purchaseState:refunded?'CANCELLED':'PURCHASED'},purchaseCompletionTime:new Date(purchasedAt).toISOString(),productLineItem:[{productId,productOfferDetails:{purchaseOptionId:'standard',quantity:1,refundableQuantity:refunded?0:1,consumptionState:consumed?'CONSUMPTION_STATE_CONSUMED':'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}]})
  const verify=vi.fn(async(expected:GooglePurchaseExpectation)=>verifiedGooglePurchase(resource(),expected)),consume=vi.fn(async()=>{consumed=true})
  const context={ownerId:owner,accountId:account.accountId,service:f.service,config:{mode:'production' as const,email:'synthetic',key:'synthetic'}},store=googleEventStore(f.service)
  const run=async()=>{try{return await fulfillGoogleEvent(context,{targetId:target,productId,operationId:crypto.randomUUID(),purchaseToken:eventToken},store,{verify,consume})}catch(error){expect(f.failures).toEqual([]);throw error}}
  const result=await run();expect(f.failures).toEqual([]);expect(result).toMatchObject({active:true,settled:true,consumed:true,publicId:expect.stringMatching(kind==='league'?/^tiq-native-league-/:/^tiq-native-event-/)})
  expect((await run()).publicId).toBe(result.publicId);expect(consume).toHaveBeenCalledOnce()
  await f.db.exec('reset role');const table=kind==='league'?'tiq_leagues':'tiq_tournaments',before=(await f.db.query<{is_public:boolean}>('select * from public.'+table+' where created_by_user_id=$1',[owner])).rows
  expect(before).toHaveLength(kind==='league'?1:2);expect(before.every(row=>row.is_public===true)).toBe(true)
  await f.db.exec('set role service_role');refunded=true;expect(await run()).toMatchObject({active:false,settled:true,publicId:result.publicId})
  await f.db.exec('reset role');const after=(await f.db.query<{is_public:boolean}>('select * from public.'+table+' where created_by_user_id=$1',[owner])).rows;expect(after).toHaveLength(before.length);expect(after.every(row=>row.is_public===false)).toBe(true)
  await f.db.exec('set role service_role');refunded=false;await expect(run()).rejects.toThrow('google_event_unavailable')
  await f.db.exec('reset role');expect((await f.db.query<{is_public:boolean}>('select is_public from public.'+table+' where created_by_user_id=$1',[owner])).rows.every(row=>row.is_public===false)).toBe(true)
 }finally{await f.db.close()}
},30000)

it('persists refund pagination before advancing its watermark and backs off a failed page without losing it',async()=>{
 const f=await googleLifecycleLedgerFixture()
 try{
  const first=await f.rpc<{lease:string;start:number;end:number}>('google_lifecycle_feed_claim')
  expect(first.start).toBeLessThan(first.end);expect(await f.rpc('google_lifecycle_feed_claim')).toBeNull()
  expect(await f.rpc('google_lifecycle_feed_finish',[first.lease,'opaque-next-page',true])).toBe(true)
  const next=await f.rpc<{lease:string;pageToken:string;start:number;end:number}>('google_lifecycle_feed_claim')
  expect(next).toMatchObject({start:first.start,end:first.end,pageToken:'opaque-next-page'})
  expect(await f.rpc('google_lifecycle_feed_finish',[first.lease,null,true])).toBe(false)
  expect(await f.rpc('google_lifecycle_feed_finish',[next.lease,null,false])).toBe(true)
  expect(await f.rpc('google_lifecycle_feed_claim')).toBeNull()
  await f.db.exec('reset role');const row=(await f.db.query('select completed_until,page_token from tenaceiq_google_lifecycle.refund_feed')).rows[0];expect(row).toMatchObject({completed_until:0,page_token:'opaque-next-page'})
 }finally{await f.db.close()}
},30000)
it('verifies production renewals, preserves cancellation access until expiry, closes refunds and rejects foreign restores',async()=>{
 vi.stubEnv('GOOGLE_PLAY_LIFECYCLE_ENABLED','true');vi.stubEnv('GOOGLE_PLAY_TOKEN_ENCRYPTION_KEY','1'.repeat(64))
 const f=await googleLifecycleLedgerFixture()
 try{
  await f.db.exec('reset role');await f.db.query('update tenaceiq_google.accounts set test_enabled=false where owner_id=$1',[owner]);await f.db.exec('set role service_role')
  const account=await f.rpc<{accountId:string}>('google_lifecycle_open',[owner]),now=Date.now()
  let expiry=now+3600000,state='SUBSCRIPTION_STATE_ACTIVE',acknowledged=false
  const resource=()=>({regionCode:'US',startTime:new Date(now-1000).toISOString(),subscriptionState:state,acknowledgementState:acknowledged?'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED':'ACKNOWLEDGEMENT_STATE_PENDING',externalAccountIdentifiers:{obfuscatedExternalAccountId:account.accountId},lineItems:[{productId:product,expiryTime:new Date(expiry).toISOString(),offerDetails:{basePlanId:'monthly'},autoRenewingPlan:{autoRenewEnabled:state==='SUBSCRIPTION_STATE_ACTIVE'}}]})
  const verify=vi.fn(async(expected:GooglePurchaseExpectation)=>verifiedGooglePurchase(resource(),expected)),acknowledge=vi.fn(async()=>{acknowledged=true})
  const ctx={owner,accountId:account.accountId,service:f.service,config:{mode:'production' as const,email:'synthetic',key:'synthetic'},canPurchase:false,active:false,otherAccess:false,manageRequired:false}
  const run=()=>reconcileGooglePro(ctx,{productId:product,purchaseToken:token,operationId:crypto.randomUUID()},{verify,acknowledge})
  const missingStorage={rpc:(name:string,args:Record<string,unknown>)=>name==='google_lifecycle_remember'?Promise.resolve({data:false,error:null}):f.service.rpc(name,args)} as unknown as typeof f.service
  expect((await reconcileGooglePro({...ctx,service:missingStorage},{productId:product,purchaseToken:token,operationId:crypto.randomUUID()},{verify,acknowledge})).status).toBe(503)
  expect(acknowledge).not.toHaveBeenCalled();expect(await f.rpc('google_purchase_access',[owner])).toMatchObject({proExpiresAt:null})
  const first=await run();expect(f.failures).toEqual([]);expect(first.status).toBe(200);expect(acknowledge).toHaveBeenCalledOnce()
  await f.db.exec('reset role');const stored=(await f.db.query<{cipher:string}>('select cipher from tenaceiq_google_lifecycle.tokens where token_hash=$1',[hash])).rows[0];expect(stored.cipher).not.toContain(token);await f.db.exec('set role service_role')
  expect(Date.parse((await f.rpc<{proExpiresAt:string}>('google_purchase_access',[owner])).proExpiresAt)).toBe(expiry)
  expiry=now+86400000
  await f.db.exec('reset role');await f.db.query("update tenaceiq_google_lifecycle.tokens set next_check_at=now()-interval '1 second' where token_hash=$1",[hash]);await f.db.exec('set role service_role')
  const deps={service:f.service,play:ctx.config,key:Buffer.from('1'.repeat(64),'hex'),verify,acknowledge,voided:vi.fn(async()=>({tokenHashes:[] as string[],nextPageToken:null}))}
  expect(await runGooglePurchaseLifecycle(deps)).toMatchObject({enabled:true,checked:1,failed:0})
  expect(Date.parse((await f.rpc<{proExpiresAt:string}>('google_purchase_access',[owner])).proExpiresAt)).toBe(expiry)
  await f.db.exec('reset role');await f.db.exec("update tenaceiq_google_lifecycle.refund_feed set next_check_at=now()-interval '1 second'");await f.db.exec('set role service_role')
  deps.voided.mockResolvedValue({tokenHashes:[hash],nextPageToken:null})
  expect(await runGooglePurchaseLifecycle(deps)).toMatchObject({enabled:true,queued:1,checked:1,failed:0})
  expect(Date.parse((await f.rpc<{proExpiresAt:string}>('google_purchase_access',[owner])).proExpiresAt)).toBe(expiry)
  state='SUBSCRIPTION_STATE_CANCELED';expect((await run()).status).toBe(200);expect(Date.parse((await f.rpc<{proExpiresAt:string}>('google_purchase_access',[owner])).proExpiresAt)).toBe(expiry)
  await f.db.exec('reset role');await f.db.query("update tenaceiq_google.purchases set checked_at=now()-interval '8 hours' where token_hash=$1",[hash]);await f.db.query("update tenaceiq_google_lifecycle.tokens set checked_at=now()-interval '8 hours',next_check_at=now()-interval '1 second' where token_hash=$1",[hash]);await f.db.exec('set role service_role')
  expect(await f.rpc('google_purchase_access',[owner])).toMatchObject({proExpiresAt:null})
  verify.mockRejectedValueOnce(Error('synthetic provider outage'))
  expect(await runGooglePurchaseLifecycle(deps)).toMatchObject({enabled:true,checked:1,failed:1})
  expect(await f.rpc('google_lifecycle_claim',[owner,null])).toBeNull()
  expect(await f.rpc('google_purchase_access',[owner])).toMatchObject({proExpiresAt:null})
  await f.db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false)`)
  expect(await f.rpc('my_native_store_purchase_access')).toMatchObject({proExpiresAt:null,captainExpiresAt:null})
  await f.db.exec('reset role;set role service_role')
  state='SUBSCRIPTION_STATE_EXPIRED';expiry=now-1
  await f.db.exec('reset role');await f.db.exec("update tenaceiq_google_lifecycle.refund_feed set next_check_at=now()-interval '1 second'");await f.db.exec('set role service_role')
  deps.voided.mockResolvedValue({tokenHashes:[hash],nextPageToken:null})
  expect(await runGooglePurchaseLifecycle(deps)).toMatchObject({enabled:true,queued:1,checked:1,failed:0})
  expect(await f.rpc('google_purchase_access',[owner])).toMatchObject({proExpiresAt:null})
  const foreign=await reconcileGooglePro({...ctx,owner:other,accountId:'f'.repeat(64)},{productId:product,purchaseToken:token,operationId:crypto.randomUUID()},{verify,acknowledge});expect(foreign.status).not.toBe(200)
  await f.db.exec('reset role');await f.db.query('delete from auth.users where id=$1',[owner]);expect((await f.db.query('select * from tenaceiq_google_lifecycle.tokens')).rows).toHaveLength(0)
 }finally{await f.db.close()}
},30000)
