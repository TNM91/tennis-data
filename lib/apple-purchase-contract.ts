import type {ProductEntitlementSnapshot} from './access-model-core'
import {appleMembershipProduct} from './apple-membership-products'

export type AppleEnvironment='Production'|'Sandbox'
export const APPLE_ENVIRONMENT_HEADER='X-TenAceIQ-Apple-Environment'
export const isAppleEnvironment=(value:unknown):value is AppleEnvironment=>value==='Production'||value==='Sandbox'
// This selects a verifier; it never establishes purchase ownership or grants access.
export function requestedAppleEnvironment(request:Pick<Request,'headers'>){
 const value=request.headers.get(APPLE_ENVIRONMENT_HEADER)
 return value===null?{valid:true as const,environment:null}:isAppleEnvironment(value)?{valid:true as const,environment:value}:{valid:false as const,environment:null}
}
export type AppleMembership={environment:AppleEnvironment;originalTransactionId:string;transactionId:string;appAccountToken:string;productId:string;expiresAt:number;signedAt:number;status:number;revoked:boolean;upgraded:boolean}
export const appleUuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)
export const appleTransactionId=(v:unknown):v is string=>typeof v==='string'&&/^[0-9]{1,32}$/.test(v)
export function appleMembership(value:Record<string,unknown>,environment:AppleEnvironment,token:string,status:number,now=Date.now()):AppleMembership {
 if(value.environment!==environment||value.bundleId!=='com.tenaceiq.app'||typeof value.appAccountToken!=='string'||value.appAccountToken.toLowerCase()!==token.toLowerCase()||!appleUuid(token)||!appleTransactionId(value.originalTransactionId)||!appleTransactionId(value.transactionId)||!appleMembershipProduct(value.productId)||value.type!=='Auto-Renewable Subscription'||value.inAppOwnershipType!=='PURCHASED'||value.storefront!=='USA'||![1,2,3,4,5].includes(status))throw Error('apple_transaction_mismatch')
 const expiresAt=value.expiresDate,signedAt=value.signedDate
 if(typeof expiresAt!=='number'||!Number.isSafeInteger(expiresAt)||expiresAt<=0||typeof signedAt!=='number'||!Number.isSafeInteger(signedAt)||signedAt<=0||signedAt>now+300000||value.revocationDate!==undefined&&(typeof value.revocationDate!=='number'||!Number.isSafeInteger(value.revocationDate)))throw Error('apple_transaction_mismatch')
 return {environment,originalTransactionId:value.originalTransactionId,transactionId:value.transactionId,appAccountToken:token,productId:value.productId as string,expiresAt,signedAt,status,revoked:value.revocationDate!==undefined,upgraded:value.isUpgraded===true}
}
export function mergeAppleAccess(web:ProductEntitlementSnapshot,apple:{playerExpiresAt:string|null;captainExpiresAt:string|null;proExpiresAt?:string|null},now=Date.now()):ProductEntitlementSnapshot {
 const result={...web}
 for(const [key,expiry]of [['playerPlus',apple.playerExpiresAt],['captain',apple.captainExpiresAt],['coach',apple.proExpiresAt]] as const){
  if(!expiry||!Number.isFinite(Date.parse(expiry))||Date.parse(expiry)<=now)continue
  const active=`${key}SubscriptionActive` as const,status=`${key}SubscriptionStatus` as const,until=`${key}AccessExpiresAt` as const
  const old=result[until]
  if(result[active]&&(!old||Number.isFinite(Date.parse(old))&&Date.parse(old)>=Date.parse(expiry)))continue
  result[active]=true;result[status]='active';result[until]=expiry
 }
 return result
}
