import 'server-only'
import {accountClient,accountResponse,verifiedAccount} from './mobile-account-auth'
import {mergeAppleAccess} from './apple-purchase-contract'
import {DEFAULT_ENTITLEMENTS,buildProductAccessState} from './access-model-core'
import {normalizeUserRole} from './roles'
import {normalizeSubscriptionStatus} from './subscription-status'
import {GOOGLE_PLAY_PRODUCTS,googleBinding} from './google-play-products'
import {googlePlayConfiguration} from './google-play-server'
import {googleContextEnvironment,googleUnavailable,type GooglePurchaseContext} from './google-pro-fulfillment'
import {googleLifecycleConfiguration} from './google-purchase-tokens'
import {refreshGoogleOwner} from './google-purchase-lifecycle'
export {reconcileGooglePro} from './google-pro-fulfillment'
export type {GooglePurchaseContext} from './google-pro-fulfillment'

const pro=GOOGLE_PLAY_PRODUCTS[0]
export {googleUnavailable} from './google-pro-fulfillment'
export async function googlePurchaseContext(request:Request):Promise<{response:Response}|{owner:string;context:GooglePurchaseContext|null}>{
 const identity=await verifiedAccount(request)
 if(!identity)return {response:accountResponse({ok:false,code:'sign_in_required'},401)}
 const owner=identity.user.id,config=googlePlayConfiguration(),key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
 if(!config||config.mode==='production'&&!googleLifecycleConfiguration()||process.env.GOOGLE_PLAY_FULFILLMENT_ENABLED!=='true'||process.env.GOOGLE_PLAY_ENTITLEMENTS_ENABLED!=='true'||!key)return {owner,context:null}
 const service=accountClient(key),ready=await service.rpc('google_purchase_catalog_ready')
 if(ready.error||ready.data!==true)return {response:googleUnavailable()}
 const account=await service.rpc(config.mode==='production'?'google_lifecycle_open':'google_purchase_account',{p_owner:owner})
 if(account.error)return {response:googleUnavailable()}
 if(!account.data)return {owner,context:null}
 if(account.data.ownerId!==owner||!googleBinding(account.data.accountId)||typeof account.data.testEnabled!=='boolean')return {response:googleUnavailable()}
 if(config.mode==='test'?!account.data.testEnabled:account.data.productionEnabled!==true)return {owner,context:null}
 if(googleLifecycleConfiguration())await refreshGoogleOwner(owner)
 const [access,apple,profile]=await Promise.all([
  service.rpc('google_purchase_access',{p_owner:owner}),service.rpc('apple_purchase_access',{p_owner:owner}),
  service.from('profiles').select('role,stripe_subscription_id,player_plus_subscription_active,player_plus_subscription_status,player_plus_access_expires_at,coach_subscription_active,coach_subscription_status,coach_access_expires_at,captain_subscription_active,captain_subscription_status,captain_access_expires_at').eq('id',owner).maybeSingle(),
 ])
 if(access.error||apple.error||profile.error||!profile.data||access.data?.ownerId!==owner||typeof access.data.purchaseBlocked!=='boolean'||apple.data?.ownerId!==owner)return {response:googleUnavailable()}
 const row=profile.data,web={...DEFAULT_ENTITLEMENTS,
  playerPlusSubscriptionActive:row.player_plus_subscription_active===true,playerPlusSubscriptionStatus:normalizeSubscriptionStatus(row.player_plus_subscription_status),playerPlusAccessExpiresAt:row.player_plus_access_expires_at,
  coachSubscriptionActive:row.coach_subscription_active===true,coachSubscriptionStatus:normalizeSubscriptionStatus(row.coach_subscription_status),coachAccessExpiresAt:row.coach_access_expires_at,
  captainSubscriptionActive:row.captain_subscription_active===true,captainSubscriptionStatus:normalizeSubscriptionStatus(row.captain_subscription_status),captainAccessExpiresAt:row.captain_access_expires_at}
 for(const data of [apple.data,access.data])for(const name of data===access.data?['proExpiresAt']:['playerExpiresAt','captainExpiresAt','proExpiresAt'])if(data[name]!=null&&(typeof data[name]!=='string'||!Number.isFinite(Date.parse(data[name]))))return {response:googleUnavailable()}
 const existing=buildProductAccessState(normalizeUserRole(row.role),mergeAppleAccess(web,apple.data))
 const otherAccess=existing.canUseCaptainWorkflow||existing.canUseCoachWorkflow||!!row.stripe_subscription_id&&[row.coach_subscription_status,row.captain_subscription_status].some(status=>['active','trial','trialing','past_due'].includes(String(status)))
 const active=!!access.data.proExpiresAt&&Date.parse(access.data.proExpiresAt)>Date.now()
 return {owner,context:{owner,service,config,environment:account.data.testEnabled===true?'Test':'Production',accountId:account.data.accountId,canPurchase:!active&&!otherAccess&&!access.data.purchaseBlocked,otherAccess,active,manageRequired:access.data.purchaseBlocked&&!active}}
}
export function googlePublicContext(owner:string,ctx:GooglePurchaseContext|null){
 return ctx?{ok:true,googlePurchases:1,ownerId:owner,enabled:true,environment:googleContextEnvironment(ctx),accountId:ctx.accountId,canPurchase:ctx.canPurchase,otherAccess:ctx.otherAccess,active:ctx.active,manageRequired:ctx.manageRequired,products:[{id:pro.id,name:pro.name}]}:{ok:true,googlePurchases:1,ownerId:owner,enabled:false}
}
export async function prepareGooglePro(ctx:GooglePurchaseContext,productId:unknown,targetId:unknown){
 if(productId!==pro.id||targetId!==null)return accountResponse({ok:false,code:'google_products_unavailable'},400)
 if(!ctx.canPurchase)return accountResponse({ok:false,code:'google_existing_access'},409)
 const result=await ctx.service.rpc('google_purchase_prepare',{p_owner:ctx.owner}),r=result.data
 if(result.error)return googleUnavailable()
 if(r?.ok!==true)return accountResponse({ok:false,code:r?.status===409?'google_existing_access':'google_unavailable'},r?.status===409?409:503)
 if(r.productId!==pro.id||r.targetId!==null||r.profileId!==null||r.accountId!==ctx.accountId)return googleUnavailable()
 return accountResponse({ok:true,googlePurchases:1,ownerId:ctx.owner,productId:pro.id,targetId:null,accountId:ctx.accountId,profileId:null})
}
