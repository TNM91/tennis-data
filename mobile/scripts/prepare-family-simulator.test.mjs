import assert from 'node:assert/strict'
import test from 'node:test'
import {bundleId,destination,localApp,simulatorSettings} from './prepare-family-simulator.mjs'

const service='https://fixture.supabase.co'
const js=['data-apple-restore','Practice records hidden',service,'sb_publishable_fixture',
 'https://www.tenaceiq.com/api/mobile/family','https://tenaceiq.com'].join(' ')
const html="connect-src 'self' "+service+';'
const source='PRODUCT_BUNDLE_IDENTIFIER = com.tenaceiq.prototype;\nCODE_SIGN_ENTITLEMENTS = App/Push.entitlements;\n'.repeat(2)

test('isolates the login and app origins together in the test project',()=>{
 const {script,page}=localApp(js,html)
 assert.ok(script.includes(destination+'/api/mobile/family'))
 assert.ok(script.includes('sb_publishable_local'))
 assert.ok(!/tenaceiq\.com|supabase\.co|sb_publishable_fixture/.test(script))
 assert.equal(page,"connect-src 'self' "+destination+';')
})

test('rejects a second endpoint, a different platform, an unexpected key or changed policy',()=>{
 for(const extra of ['https://other.supabase.co','https://api.tenaceiq.com','data-google-restore','sb_publishable_surprise'])
  assert.throws(()=>localApp(js+' '+extra,html))
 assert.throws(()=>localApp(js,html.replace(';',' https://extra.invalid;')))
})

test('keeps both build configurations off physical devices and refuses a signing team',()=>{
 const result=simulatorSettings(source)
 assert.equal(result.split(bundleId).length,3)
 assert.equal(result.split('SUPPORTED_PLATFORMS = iphonesimulator;').length,3)
 assert.doesNotMatch(result,/CODE_SIGN_ENTITLEMENTS|prototype/)
 for(const extra of ['DEVELOPMENT_TEAM = existing;','PROVISIONING_PROFILE_SPECIFIER = existing;',source])
  assert.throws(()=>simulatorSettings(source+extra))
})
