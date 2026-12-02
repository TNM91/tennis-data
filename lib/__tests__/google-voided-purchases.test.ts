import {createHash,generateKeyPairSync} from 'node:crypto'
import {expect,it,vi} from 'vitest'
vi.mock('server-only',()=>({}))
import {googleVoidedPurchasePage} from '../google-play-server'
const key=generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'}).toString()
const config={mode:'production' as const,email:'synthetic@tenaceiq-test.iam.gserviceaccount.com',key},now=Date.now(),token='synthetic-refunded-token'
const row={purchaseToken:token,orderId:'GPA.1234-5678-9012-34567..0',voidedTimeMillis:String(now-60000)}
it('reads bounded pinned refund pages, deduplicates renewal tokens and exposes only their hashes',async()=>{
 const send=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
  expect(init?.cache).toBe('no-store');expect(init?.redirect).toBe('error')
  return String(input).includes('oauth2')?Response.json({access_token:'synthetic-access-token-1234',token_type:'Bearer',expires_in:3600}):Response.json({voidedPurchases:[row,{...row,orderId:row.orderId.replace('..0','..1')}],tokenPagination:{nextPageToken:'opaque-page-2'}})
 })
 const page=await googleVoidedPurchasePage(config,{start:now-3600000,end:now-1000,pageToken:null},send,now)
 expect(page).toEqual({tokenHashes:[createHash('sha256').update(token).digest('hex')],nextPageToken:'opaque-page-2'})
 expect(JSON.stringify(page)).not.toContain(token)
 const url=new URL(String(send.mock.calls[1][0]));expect(url.origin).toBe('https://androidpublisher.googleapis.com');expect(url.pathname).toBe('/androidpublisher/v3/applications/com.tenaceiq.app/purchases/voidedpurchases')
 expect(url.searchParams.get('type')).toBe('1');expect(url.searchParams.get('maxResults')).toBe('100');expect(url.searchParams.get('includeQuantityBasedPartialRefund')).toBe('false')
})
it('resumes an opaque page without reapplying time filters and rejects malformed or looping pages',async()=>{
 let result:unknown={voidedPurchases:[]},last=''
 const send=vi.fn(async(input:RequestInfo|URL)=>{last=String(input);return last.includes('oauth2')?Response.json({access_token:'synthetic-access-token-1234',token_type:'Bearer',expires_in:3600}):Response.json(result)})
 await googleVoidedPurchasePage(config,{start:now-2592000000-60000,end:now-1000,pageToken:'opaque-page'},send,now)
 expect(new URL(last).searchParams.get('token')).toBe('opaque-page');expect(new URL(last).searchParams.has('startTime')).toBe(false)
 for(const value of [{voidedPurchases:[{...row,purchaseToken:'x'}]},{voidedPurchases:Array(101).fill(row)},{tokenPagination:{nextPageToken:'opaque-page'}},{tokenPagination:'wrong'}]){
  result=value;await expect(googleVoidedPurchasePage(config,{start:now-3600000,end:now-1000,pageToken:'opaque-page'},send,now)).rejects.toThrow('google_verification_unavailable')
 }
})
