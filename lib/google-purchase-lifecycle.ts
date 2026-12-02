import 'server-only'
import {accountClient} from './mobile-account-auth'
import {appleUuid} from './apple-purchase-contract'
import {googlePlayConfiguration,googlePurchaseReader,googleVoidedPurchasePage,type GooglePlayConfiguration} from './google-play-server'
import {googleProSettlement} from './google-pro-settlement'
import {googleEventSettlement} from './google-event-settlement'
import {googleEventStore} from './google-event-store'
import {fulfillGoogleEvent} from './google-event-fulfillment'
import {reconcileGooglePro} from './google-pro-fulfillment'
import {googleLifecycleConfiguration,googleTokenIdentity,decryptGooglePurchaseToken,type GoogleTokenIdentity} from './google-purchase-tokens'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {GooglePurchaseExpectation,VerifiedGooglePurchase} from './google-play-verification'

type Dependencies={service:SupabaseClient;play:GooglePlayConfiguration;key:Buffer;verify?:(expected:GooglePurchaseExpectation)=>Promise<VerifiedGooglePurchase>;acknowledge?:ReturnType<typeof googleProSettlement>['acknowledge'];consume?:ReturnType<typeof googleEventSettlement>['consume'];voided?:typeof googleVoidedPurchasePage}
function dependencies():Dependencies|null{
 const crypto=googleLifecycleConfiguration(),play=googlePlayConfiguration(),serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
 return crypto&&play&&serviceKey?{service:accountClient(serviceKey),play,key:crypto.key}:null
}
async function refresh(row:GoogleTokenIdentity&{cipher:string;lease:string},deps:Dependencies){
 let success=false
 try{
  if(!googleTokenIdentity(row)||!appleUuid(row.lease)||typeof row.cipher!=='string'||deps.play.mode==='test'&&row.environment!=='Test')throw Error('google_lifecycle_unavailable')
  const token=decryptGooglePurchaseToken(row.cipher,row,deps.key),operation=crypto.randomUUID(),verify=deps.verify??googlePurchaseReader(deps.play).verify
  if(row.productId==='com.tenaceiq.app.pro.monthly'){
   const response=await reconcileGooglePro({owner:row.ownerId,accountId:row.accountId,service:deps.service,config:deps.play,environment:row.environment,canPurchase:false,otherAccess:false,active:false,manageRequired:false},{productId:row.productId,purchaseToken:token,operationId:operation},{verify,acknowledge:deps.acknowledge??googleProSettlement(deps.play).acknowledge})
   success=response.status===200
  }else{
   const receipt=await fulfillGoogleEvent({ownerId:row.ownerId,accountId:row.accountId,config:deps.play,environment:row.environment,service:deps.service},{productId:row.productId,targetId:row.targetId!,purchaseToken:token,operationId:operation},googleEventStore(deps.service),{verify,consume:deps.consume??googleEventSettlement(deps.play).consume})
   success=receipt.settled===true
  }
 }catch{/* A failed provider read never extends a grant or exposes a receipt. */}
 finally{
  const finished=await deps.service.rpc('google_lifecycle_finish',{p_hash:row.tokenHash,p_lease:row.lease,p_success:success})
  if(finished.error||finished.data!==true)success=false
 }
 return success
}
export async function refreshGoogleOwner(owner:string,deps:Dependencies|null=dependencies()){
 if(!deps||!appleUuid(owner))return {checked:0,failed:0}
 let checked=0,failed=0
 for(let count=0;count<3;count++){
  const result=await deps.service.rpc('google_lifecycle_claim',{p_owner:owner,p_hash:null})
  if(result.error)throw Error('google_lifecycle_unavailable')
  if(!result.data)break
  checked++;if(!await refresh(result.data,deps))failed++
 }
 return {checked,failed}
}
// Bound each pass to two refund pages, 64 due purchases and 90 seconds.
// Failed canonical reads back off without extending access.
export async function runGooglePurchaseLifecycle(deps:Dependencies|null=dependencies()){
 if(!deps)return {enabled:false as const}
 const ready=await deps.service.rpc('google_lifecycle_catalog_ready')
 if(ready.error||ready.data!==true)throw Error('google_lifecycle_unavailable')
 const started=Date.now();let pages=0,queued=0,checked=0,failed=0
 for(let count=0;count<2;count++){
  const claimed=await deps.service.rpc('google_lifecycle_feed_claim'),window=claimed.data
  if(claimed.error)throw Error('google_lifecycle_unavailable')
  if(!window)break
  let succeeded=false,next:string|null=null
  try{
   if(!appleUuid(window.lease))throw Error('google_lifecycle_unavailable')
   const page=await (deps.voided??googleVoidedPurchasePage)(deps.play,{start:window.start,end:window.end,pageToken:window.pageToken})
   const queue=await deps.service.rpc('google_lifecycle_queue',{p_hashes:page.tokenHashes})
   if(queue.error||!Number.isInteger(queue.data)||queue.data<0||queue.data>100)throw Error('google_lifecycle_unavailable')
   queued+=queue.data;next=page.nextPageToken;succeeded=true;pages++
  }catch{failed++}
  const complete=await deps.service.rpc('google_lifecycle_feed_finish',{p_lease:window.lease,p_next:next,p_success:succeeded})
  if(complete.error||complete.data!==true)throw Error('google_lifecycle_unavailable')
  if(!succeeded||!next)break
 }
 for(let count=0;count<64&&Date.now()-started<90000;count++){
  const claimed=await deps.service.rpc('google_lifecycle_claim',{p_owner:null,p_hash:null})
  if(claimed.error)throw Error('google_lifecycle_unavailable')
  if(!claimed.data)break
  checked++;if(!await refresh(claimed.data,deps))failed++
 }
 return {enabled:true as const,pages,queued,checked,failed,durationMs:Date.now()-started}
}
