import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {nativeTemplateSource} from './native-ui-templates.mjs'
import './build-website-ui.mjs'

test('offline screen templates are byte-identical, lazy and smaller than the expanded catalog',async()=>{
 const json=await readFile(new URL('../generated/website-ui.json',import.meta.url),'utf8')
 const original=JSON.parse(json)
 const source=nativeTemplateSource(original)
 const {default:ui}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
 assert.equal(typeof Object.getOwnPropertyDescriptor(ui.meetingSummary,0).get,'function')
 assert.equal(ui.meetingSummary[0],original.meetingSummary[0])
 assert.equal(Object.getOwnPropertyDescriptor(ui.meetingSummary,0).get,undefined)
 assert.equal(typeof Object.getOwnPropertyDescriptor(ui.meetingSummary,1).get,'function')
 assert.deepEqual(ui,original)
 assert.ok(Buffer.byteLength(source)<Buffer.byteLength(JSON.stringify(original))*.60)
})
