import 'server-only'
import {createHash} from 'node:crypto'
import type {SupabaseClient} from '@supabase/supabase-js'
import {accountResponse} from './mobile-account-auth'
import {appleUuid} from './apple-purchase-contract'
import {GOOGLE_PLAY_PRODUCTS,googlePurchaseToken} from './google-play-products'
import {googlePurchaseReader,type GooglePlayConfiguration} from './google-play-server'
import {googleProSettlement,type GoogleSavedProPermit} from './google-pro-settlement'
import type {GooglePurchaseExpectation,VerifiedGooglePurchase} from './google-play-verification'
import {rememberGooglePurchase} from './google-purchase-tokens'

const pro=GOOGLE_PLAY_PRODUCTS[0]
export type GooglePurchaseContext={owner:string;service:SupabaseClient;config:GooglePlayConfiguration;accountId:string;canPurchase:boolean;otherAccess:boolean;active:boolean;manageRequired:boolean;environment?:'Test'|'Production'}
export const googleUnavailable=()=>accountResponse({ok:false,code:'google_unavailable'},503)
export const googleContextEnvironment=(ctx:Pick<GooglePurchaseContext,'environment'|'config'>)=>ctx.environment??(ctx.config.mode==='test'?'Test':'Production')
type Delivery={verify:(expected:GooglePurchaseExpectation)=>Promise<VerifiedGooglePurchase>;acknowledge:(token:string,permit:GoogleSavedProPermit)=>Promise<void>}
export async function reconcileGooglePro(ctx:GooglePurchaseContext,body:Record<string,unknown>,delivery:Delivery={verify:googlePurchaseReader(ctx.config).verify,acknowledge:googleProSettlement(ctx.config).acknowledge}){
 const token=body.purchaseToken,operation=body.operationId
 if(body.productId!==pro.id||!googlePurchaseToken(token)||!appleUuid(operation))return accountResponse({ok:false,code:'invalid_request'},400)
 const digest=createHash('sha256').update(token).digest('hex'),fingerprint=createHash('sha256').update(pro.id+':'+digest).digest('hex')
 const claimed=await ctx.service.rpc('google_purchase_claim',{p_owner:ctx.owner,p_operation:operation,p_fingerprint:fingerprint,p_token_hash:digest})
 if(claimed.error)return googleUnavailable()
 if(claimed.data?.ok!==true){const status=[403,409,429].includes(claimed.data?.status)?claimed.data.status:503;return accountResponse({ok:false,code:status===429?'try_later':'google_purchase_sync_pending'},status,status===429?{'Retry-After':'900'}:{})}
 const lease=claimed.data.lease
 if(!appleUuid(lease)||claimed.data.tokenHash!==digest)return googleUnavailable()
 try{
  const canonical=await delivery.verify({productId:pro.id,purchaseToken:token,accountId:ctx.accountId,profileId:null,allowTest:googleContextEnvironment(ctx)==='Test'})
  if(canonical.environment!==googleContextEnvironment(ctx)||canonical.productId!==pro.id||canonical.tokenHash!==digest||canonical.accountId!==ctx.accountId||canonical.profileId!==null||canonical.kind!=='pro')throw Error('google_purchase_mismatch')
  const saved=await ctx.service.rpc('google_purchase_save',{p_owner:ctx.owner,p_operation:operation,p_lease:lease,p_evidence:canonical}),r=saved.data
  if(saved.error||r?.ok!==true||r.saved!==true||r.ownerId!==ctx.owner||r.lease!==lease||!receiptMatches(r.receipt,ctx,digest))throw Error('google_purchase_sync_pending')
  await rememberGooglePurchase(ctx.service,{ownerId:ctx.owner,accountId:ctx.accountId,productId:pro.id,targetId:null,profileId:null,environment:canonical.environment,tokenHash:digest},token,operation,lease)
  let acknowledged=canonical.acknowledged||r.receipt.acknowledged===true
  if(r.receipt.active&&!acknowledged){await delivery.acknowledge(token,{saved:true,active:true,environment:canonical.environment,productId:pro.id,tokenHash:digest,accountId:ctx.accountId,lease});acknowledged=true}
  const settled=await ctx.service.rpc('google_purchase_settle',{p_owner:ctx.owner,p_operation:operation,p_lease:lease,p_acknowledged:acknowledged})
  if(settled.error||settled.data?.ok!==true||!receiptMatches(settled.data.receipt,ctx,digest)||settled.data.receipt.settled!==true)throw Error('google_purchase_sync_pending')
  const result=settled.data.receipt
  return accountResponse({ok:true,googlePurchases:1,ownerId:ctx.owner,receipt:{productId:pro.id,tokenHash:digest,accountId:ctx.accountId,profileId:null,delivered:true,settled:true,active:result.active,acknowledged:result.acknowledged===true}})
 }catch(error){
  if(error instanceof Error&&['google_purchase_mismatch','google_test_purchase'].includes(error.message))return accountResponse({ok:false,code:'google_account_mismatch'},409)
  if(error instanceof Error&&error.message==='google_purchase_pending')return accountResponse({ok:false,code:'google_purchase_pending'},409)
  return googleUnavailable()
 }finally{await ctx.service.rpc('google_purchase_release',{p_owner:ctx.owner,p_operation:operation,p_lease:lease}).then(()=>{},()=>{})}
}
function receiptMatches(value:unknown,ctx:GooglePurchaseContext,digest:string):value is {settled:boolean;acknowledged?:boolean;active:boolean}{
 if(!value||typeof value!=='object')return false
 const r=value as Record<string,unknown>
 return r.delivered===true&&r.productId===pro.id&&r.tokenHash===digest&&r.accountId===ctx.accountId&&r.profileId===null&&typeof r.settled==='boolean'&&typeof r.active==='boolean'
}
