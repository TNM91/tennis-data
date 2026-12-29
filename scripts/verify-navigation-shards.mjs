// Offline check after Playwright upgrades or changes to navigation tests.
// Compare actual discovery, including hooks and tags, without starting a browser.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'

const require=createRequire(import.meta.url)
const {load}=require('js-yaml')
const job=load(readFileSync('.github/workflows/ci.yml','utf8')).jobs['native-mobile-browser']
const lanes=job.strategy.matrix.include.filter(row=>row.suite==='navigation'&&row.project==='mobile-webkit')
const step=job.steps.find(step=>step.if==="matrix.suite == 'navigation'")
const expression=step.env.PWTEST_SHARD_WEIGHTS
const match=expression.match(/^\$\{\{ matrix\.navigation_group == 'general' && '([1-9]\d*(?::[1-9]\d*)+)' \|\| '' \}\}$/)
assert(match,'Check how the workflow supplies weights to the general shards')
const weights=match[1].split(':').map(Number)
const total=weights.reduce((sum,w)=>sum+w,0)

function list(group='all',shard='1/1',workers=1) {
  const output=execFileSync(process.execPath,[
    require.resolve('@playwright/test/cli'),'test','--config=tests/playwright.native-navigation.config.ts',
    '--project=mobile-webkit','--list','--reporter=list','--workers='+workers,'--shard='+shard,
  ],{
    env:{...process.env,CI:'true',PLAYWRIGHT_BASE_URL:step.env.PLAYWRIGHT_BASE_URL,
      PLAYWRIGHT_NAVIGATION_GROUP:group,PWTEST_SHARD_WEIGHTS:group==='general'?match[1]:''},
    encoding:'utf8',maxBuffer:8*1024*1024,
  })
  const cases=output.split(/\r?\n/).filter(line=>line.includes('[mobile-webkit] › '))
  assert(cases.length>0 && cases.length===Number(output.match(/Total: (\d+) tests? in /)?.[1]),'Incomplete Playwright test list')
  return cases
}

const all=list()
const assigned=new Set()
const general=Array(weights.length).fill(0)
for(const lane of lanes) {
  const cases=list(lane.navigation_group,lane.shard,lane.workers)
  for(const title of cases) {
    assert(!assigned.has(title),'Duplicate assignment: '+title)
    assigned.add(title)
  }
  if(lane.navigation_group==='general') {
    const [index,size]=lane.shard.split('/').map(Number)
    assert.equal(size,weights.length)
    general[index-1]=cases.length
  }
  console.log(lane.name,cases.length)
}
for(const title of all)assert(assigned.has(title),'Missing assignment: '+title)
assert.equal(assigned.size,all.length)
const count=general.reduce((sum,n)=>sum+n,0)
for(const [i,weight] of weights.entries()) {
  assert(general[i]>0 && Math.abs(general[i]-count*weight/total)<1,'Unexpected shard size. Check Playwright weights and beforeAll/afterAll hooks.')
}
console.log('Verified all '+all.length+' WebKit navigation cases.')
