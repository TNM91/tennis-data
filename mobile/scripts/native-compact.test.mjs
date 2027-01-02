import test from 'node:test'
import assert from 'node:assert/strict'
import {compactPalette,poolStrings} from './native-compact.mjs'

test('repeated tennis copy is shared without changing object keys, directives, imports or local names',async()=>{
  const source=[
    '"use strict";',
    'const ab="existing binding";',
    'const row={"Team practice": "Team practice", "Room status":"Team practice"};',
    'function next(x){switch(x){case"Team practice":return"Team practice";default:return ab}}',
    'export default [next("Team practice"), next(""), row["Team practice"], "Team practice"in row, "Coaching 🏆", "Coaching 🏆", "Coaching 🏆"];',
    'export const load=()=>import("./tennis-gifs.js");',
  ].join('\n')
  const packed=poolStrings(source)
  assert.ok(packed.length<source.length)
  assert.ok(packed.includes('import("./tennis-gifs.js")'))
  const read=async s=>(await import('data:text/javascript;base64,'+Buffer.from(s).toString('base64'))).default
  assert.deepEqual(await read(packed),await read(source))
  assert.equal(poolStrings(packed),packed)
})

test('share static templates while retaining tagged raw strings and substitutions',async()=>{
  const value='`<strong>Team\\nscore</strong>`'
  const source='const team="Aces";export default ['+value+','+value+','+value+',String.raw'+value+',`Team ${team}`]'
  const packed=poolStrings(source)
  assert.ok(packed.length<source.length)
  const read=async s=>(await import('data:text/javascript;base64,'+Buffer.from(s).toString('base64'))).default
  assert.deepEqual(await read(packed),await read(source))
})

test('palette keeps public properties and never shortcuts a scoped override or an occupied alias',()=>{
  const input=':root {--premium-line:red;--premium-ice:blue;--premium-lime:green;--q2:tan}.a{--premium-line:orange;border:var(--premium-line);color:var(--premium-ice);background:var(--premium-lime)}'
  const result=compactPalette(input)
  assert.ok(result.includes('--q1:var(--premium-ice);'))
  assert.ok(result.includes('--premium-ice:blue'))
  assert.ok(result.includes('border:var(--premium-line);color:var(--q1);background:var(--premium-lime)'))
})

test('short repeated screen labels keep their values and property keys',async()=>{
  const source='const state={"team":1};export default [state.team,"team","team","team","team","team","team"]'
  const packed=poolStrings(source)
  assert.ok(packed.length<source.length)
  assert.deepEqual((await import('data:text/javascript;base64,'+Buffer.from(packed).toString('base64'))).default,[1,...Array(6).fill('team')])
})
