import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fileURLToPath} from 'node:url'
import {nativeCompetitionPublishAdapter} from './native-competition-publish-adapter.mjs'

for(const android of [false,true])test(`${android?'Android':'iOS'} event publishing uses only its platform checkout`,async()=>{
 const result=await build({stdin:{contents:"import {mountCompetitionPublish} from './competition-publish';globalThis.eventCheckout=mountCompetitionPublish",resolveDir:fileURLToPath(new URL('../src',import.meta.url))},outfile:'event-checkout.js',write:false,bundle:true,platform:'browser',format:'esm',metafile:true,plugins:[nativeCompetitionPublishAdapter(android)]})
 const inputs=Object.keys(result.metafile.inputs),code=result.outputFiles[0].text
 assert.equal(inputs.some(name=>name.endsWith('/competition-publish-google.ts')),android)
 assert.equal(inputs.some(name=>name.endsWith('/competition-publish.ts')),!android)
 assert.equal(inputs.some(name=>name.endsWith('/google-event-checkout.ts')),android)
 assert.equal(code.includes('/api/mobile/google-events'),android)
 assert.equal(inputs.some(name=>name.endsWith('/apple-purchases.ts')),!android)
})
