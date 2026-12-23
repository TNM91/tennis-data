import test from 'node:test'
import assert from 'node:assert/strict'
import {nativeBundleTarget} from './native-bundle-target.mjs'

test('Schools guest mode requires explicit opt-in and an external-capable full iOS export',()=>{
  const args=['--first-party-full']
  const env={TIQ_IOS_DISTRIBUTION:'app-store'}
  assert.equal(nativeBundleTarget(args,env).schoolsBeta,false)
  const pilot={...env,TIQ_SCHOOLS_BETA:'true'}
  assert.equal(nativeBundleTarget(args,pilot).schoolsBeta,true)
  assert.equal(nativeBundleTarget(args,pilot).tournamentPractice,false)
  for(const other of [[],['--first-party-preview'],[...args,'--android']]){
    assert.throws(()=>nativeBundleTarget(other,pilot),/External Schools/)
  }
  assert.throws(()=>nativeBundleTarget(args,{...pilot,TIQ_IOS_DISTRIBUTION:'internal'}),/External Schools/)
})
