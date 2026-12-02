import 'server-only'
import {createPrivateKey,createHash,sign} from 'node:crypto'
import {GOOGLE_PLAY_PACKAGE,GOOGLE_PLAY_PRODUCTS,googleBinding,googlePlayProduct,googlePurchaseToken} from './google-play-products'
import {GooglePurchaseVerificationError,verifiedGooglePurchase,type GooglePurchaseExpectation} from './google-play-verification'

const tokenUrl='https://oauth2.googleapis.com/token',scope='https://www.googleapis.com/auth/androidpublisher'
export function googlePlayConfiguration(env:Readonly<Record<string,string|undefined>>=process.env){
 if(env.GOOGLE_PLAY_ENABLED!=='true'||!['test','production'].includes(env.GOOGLE_PLAY_PURCHASE_MODE??''))return null
 const email=env.GOOGLE_PLAY_SERVICE_ACCOUNT_EMAIL?.trim(),key=env.GOOGLE_PLAY_PRIVATE_KEY?.replace(/\\n/g,'\n').trim()
 if(!email||!/^[a-z0-9][a-z0-9-]*@[a-z0-9][a-z0-9-]*\.iam\.gserviceaccount\.com$/.test(email)||!key)return null
 try{const parsed=createPrivateKey(key);if(parsed.asymmetricKeyType!=='rsa'||(parsed.asymmetricKeyDetails?.modulusLength??0)<2048)return null}catch{return null}
 return {email,key,mode:env.GOOGLE_PLAY_PURCHASE_MODE as 'test'|'production'}
}
export type GooglePlayConfiguration=NonNullable<ReturnType<typeof googlePlayConfiguration>>
async function boundedJson(response:Response,maximum=65536){
 if(response.status!==200||!response.body)throw Error('google_verification_unavailable')
 const reader=response.body.getReader(),decoder=new TextDecoder();let bytes=0,text=''
 try{for(;;){const next=await reader.read();if(next.done)break;bytes+=next.value.length;if(bytes>maximum){await reader.cancel();throw Error('google_verification_unavailable')}text+=decoder.decode(next.value,{stream:true})}text+=decoder.decode();const data=JSON.parse(text);if(!data||typeof data!=='object'||Array.isArray(data))throw Error();return data as Record<string,unknown>}catch{throw Error('google_verification_unavailable')}finally{reader.releaseLock()}
}
export async function googlePublisherAuthorization(config:GooglePlayConfiguration,send:typeof fetch=fetch,now=Date.now()){
  const seconds=Math.floor(now/1000),encoded=(value:object)=>Buffer.from(JSON.stringify(value)).toString('base64url')
  const unsigned=encoded({alg:'RS256',typ:'JWT'})+'.'+encoded({iss:config.email,scope,aud:tokenUrl,iat:seconds,exp:seconds+300})
  const assertion=unsigned+'.'+sign('RSA-SHA256',Buffer.from(unsigned),config.key).toString('base64url')
  const auth=await boundedJson(await send(tokenUrl,{method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})}),8192)
  if(auth.token_type!=='Bearer'||typeof auth.access_token!=='string'||!/^[-._~+\/=A-Za-z0-9]{16,4096}$/.test(auth.access_token)||typeof auth.expires_in!=='number'||auth.expires_in<=0||auth.expires_in>3600)throw Error('google_verification_unavailable')
  return 'Bearer '+auth.access_token
}
export async function googleVoidedPurchasePage(config:GooglePlayConfiguration,window:{start:number;end:number;pageToken:string|null},send:typeof fetch=fetch,now=Date.now()){
 if(!Number.isSafeInteger(window.start)||!Number.isSafeInteger(window.end)||window.pageToken===null&&window.start<now-2592000000||window.end>now||window.start>=window.end||window.pageToken!==null&&(typeof window.pageToken!=='string'||!window.pageToken||window.pageToken.length>8192))throw Error('google_verification_unavailable')
 const authorization=await googlePublisherAuthorization(config,send,now)
 const params=new URLSearchParams({maxResults:'100',type:'1',includeQuantityBasedPartialRefund:'false',...(window.pageToken?{token:window.pageToken}:{startTime:String(window.start),endTime:String(window.end)})})
 const url=`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${GOOGLE_PLAY_PACKAGE}/purchases/voidedpurchases?${params}`
 const data=await boundedJson(await send(url,{method:'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:authorization}}),262144)
 const rows=data.voidedPurchases??[]
 if(!Array.isArray(rows)||rows.length>100)throw Error('google_verification_unavailable')
 const hashes=new Set<string>()
 for(const item of rows){
  if(!item||typeof item!=='object'||!googlePurchaseToken(item.purchaseToken)||typeof item.orderId!=='string'||!/^GPA\.[0-9.-]{8,100}$/.test(item.orderId)||typeof item.voidedTimeMillis!=='string'||!/^\d{1,16}$/.test(item.voidedTimeMillis))throw Error('google_verification_unavailable')
  hashes.add(createHash('sha256').update(item.purchaseToken).digest('hex'))
 }
 if(data.tokenPagination!==undefined&&(!data.tokenPagination||typeof data.tokenPagination!=='object'||Array.isArray(data.tokenPagination)))throw Error('google_verification_unavailable')
 const next=(data.tokenPagination as Record<string,unknown>|undefined)?.nextPageToken??null
 if(next!==null&&(typeof next!=='string'||!next||next.length>8192||next===window.pageToken))throw Error('google_verification_unavailable')
 return {tokenHashes:[...hashes],nextPageToken:next as string|null}
}
// This reader cannot acknowledge, consume, refund, or grant access. Durable fulfillment must come first.
export function googlePurchaseReader(config:GooglePlayConfiguration,send:typeof fetch=fetch){
 return {async verify(expected:GooglePurchaseExpectation,now=Date.now()){
  try{
  const product=googlePlayProduct(expected.productId)
  if(!product||!googlePurchaseToken(expected.purchaseToken))throw Error('google_purchase_mismatch')
  const authorization=await googlePublisherAuthorization(config,send,now)
  const resource=product.type==='subs'?'subscriptionsv2':'productsv2',url=`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${GOOGLE_PLAY_PACKAGE}/purchases/${resource}/tokens/${encodeURIComponent(expected.purchaseToken)}`
  const data=await boundedJson(await send(url,{method:'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:authorization}}))
  const verified=verifiedGooglePurchase(data,expected,now)
  if(config.mode==='test'&&verified.environment!=='Test')throw Error('google_purchase_mismatch')
  return verified
  }catch(error){
   if(error instanceof GooglePurchaseVerificationError||error instanceof Error&&error.message==='google_purchase_mismatch')throw error
   throw Error('google_verification_unavailable')
  }
 }}
}

// For a first delivery while the app is closed, discover the binding only from
// Google's canonical resource. The caller must resolve an existing account and
// reverify under the purchase lease before saving access.
export async function googleProNotificationPurchase(config:GooglePlayConfiguration,token:string,send:typeof fetch=fetch,now=Date.now()){
 if(config.mode!=='test'||!googlePurchaseToken(token))throw Error('google_purchase_mismatch')
 const authorization=await googlePublisherAuthorization(config,send,now)
 const url=`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${GOOGLE_PLAY_PACKAGE}/purchases/subscriptionsv2/tokens/${encodeURIComponent(token)}`
 const data=await boundedJson(await send(url,{method:'GET',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:authorization}}))
 const identifiers=data.externalAccountIdentifiers as Record<string,unknown>|undefined
 const accountId=identifiers?.obfuscatedExternalAccountId
 if(!googleBinding(accountId))throw Error('google_purchase_mismatch')
 const verified=verifiedGooglePurchase(data,{productId:GOOGLE_PLAY_PRODUCTS[0].id,purchaseToken:token,accountId,profileId:null,allowTest:true},now)
 if(verified.environment!=='Test')throw Error('google_purchase_mismatch')
 return verified
}
