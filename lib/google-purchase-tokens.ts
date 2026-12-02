import 'server-only'
import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto'
import type {SupabaseClient} from '@supabase/supabase-js'
import {appleUuid} from './apple-purchase-contract'
import {googleBinding,googlePlayProduct,googlePurchaseToken} from './google-play-products'

export type GoogleTokenIdentity={ownerId:string;accountId:string;productId:string;targetId:string|null;profileId:string|null;environment:'Test'|'Production';tokenHash:string}
export function googleLifecycleConfiguration(env:Readonly<Record<string,string|undefined>>=process.env){
 const key=env.GOOGLE_PLAY_TOKEN_ENCRYPTION_KEY
 return env.GOOGLE_PLAY_LIFECYCLE_ENABLED==='true'&&typeof key==='string'&&/^[0-9a-f]{64}$/.test(key)?{key:Buffer.from(key,'hex')}:null
}
export function googleTokenIdentity(value:unknown):value is GoogleTokenIdentity{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const r=value as GoogleTokenIdentity,p=googlePlayProduct(r.productId)
 return appleUuid(r.ownerId)&&googleBinding(r.accountId)&&googleBinding(r.tokenHash)&&!!p&&['Test','Production'].includes(r.environment)&&
  (p.kind==='pro'?r.targetId===null&&r.profileId===null:appleUuid(r.targetId)&&googleBinding(r.profileId))
}
function aad(identity:GoogleTokenIdentity){
 if(!googleTokenIdentity(identity))throw Error('google_token_unavailable')
 return Buffer.from(JSON.stringify(['tenaceiq:google:token:v1',identity.ownerId.toLowerCase(),identity.accountId,identity.productId,identity.targetId?.toLowerCase()??null,identity.profileId,identity.environment,identity.tokenHash]))
}
export function encryptGooglePurchaseToken(token:string,identity:GoogleTokenIdentity,key:Buffer){
 if(key.length!==32||!googlePurchaseToken(token)||createHash('sha256').update(token).digest('hex')!==identity.tokenHash)throw Error('google_token_unavailable')
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad(identity))
 const encrypted=Buffer.concat([cipher.update(token,'utf8'),cipher.final()])
 return ['v1',iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),encrypted.toString('base64url')].join('.')
}
export function decryptGooglePurchaseToken(value:string,identity:GoogleTokenIdentity,key:Buffer){
 try{
  if(key.length!==32||typeof value!=='string'||!/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{1,11000}$/.test(value))throw Error()
  const [,iv,tag,encrypted]=value.split('.'),decipher=createDecipheriv('aes-256-gcm',key,Buffer.from(iv,'base64url'))
  decipher.setAAD(aad(identity));decipher.setAuthTag(Buffer.from(tag,'base64url'))
  const token=Buffer.concat([decipher.update(Buffer.from(encrypted,'base64url')),decipher.final()]).toString('utf8')
  if(!googlePurchaseToken(token)||createHash('sha256').update(token).digest('hex')!==identity.tokenHash)throw Error()
  return token
 }catch{throw Error('google_token_unavailable')}
}
export async function rememberGooglePurchase(service:SupabaseClient,identity:GoogleTokenIdentity,token:string,operation:string,lease:string){
 const config=googleLifecycleConfiguration()
 if(!config){if(identity.environment==='Production')throw Error('google_token_unavailable');return}
 const encrypted=encryptGooglePurchaseToken(token,identity,config.key)
 const saved=await service.rpc('google_lifecycle_remember',{p_owner:identity.ownerId,p_product:identity.productId,p_target:identity.targetId,p_operation:operation,p_lease:lease,p_cipher:encrypted})
 if(saved.error||saved.data!==true)throw Error('google_token_unavailable')
}
