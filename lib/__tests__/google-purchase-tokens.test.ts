import {createHash,randomBytes} from 'node:crypto'
import {expect,it,vi} from 'vitest'
vi.mock('server-only',()=>({}))
import {encryptGooglePurchaseToken,decryptGooglePurchaseToken,type GoogleTokenIdentity} from '../google-purchase-tokens'
const token='synthetic-google-token-for-encryption',key=randomBytes(32)
const identity:GoogleTokenIdentity={ownerId:'11111111-1111-4111-8111-111111111111',accountId:'a'.repeat(64),productId:'com.tenaceiq.app.pro.monthly',targetId:null,profileId:null,environment:'Production',tokenHash:createHash('sha256').update(token).digest('hex')}
it('encrypts tokens with a fresh nonce and authenticates their complete purchase identity',()=>{
 const cipher=encryptGooglePurchaseToken(token,identity,key)
 expect(cipher).not.toContain(token);expect(encryptGooglePurchaseToken(token,identity,key)).not.toBe(cipher)
 expect(decryptGooglePurchaseToken(cipher,identity,key)).toBe(token)
 for(const patch of [{ownerId:'22222222-2222-4222-8222-222222222222'},{accountId:'b'.repeat(64)},{tokenHash:'c'.repeat(64)},{environment:'Test' as const},{productId:'com.tenaceiq.app.league.publish',targetId:'33333333-3333-4333-8333-333333333333',profileId:'d'.repeat(64)}])expect(()=>decryptGooglePurchaseToken(cipher,{...identity,...patch},key)).toThrow('google_token_unavailable')
 expect(()=>decryptGooglePurchaseToken(cipher,identity,randomBytes(32))).toThrow('google_token_unavailable')
 expect(()=>decryptGooglePurchaseToken(cipher.slice(0,-6)+'AAAAAA',identity,key)).toThrow('google_token_unavailable')
 expect(()=>encryptGooglePurchaseToken(token,{...identity,tokenHash:'d'.repeat(64)},key)).toThrow('google_token_unavailable')
})
