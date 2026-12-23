import {webkit} from '@playwright/test'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'

// The standard demo's live match is at home. Use a fictional bus roster only
// in this browser test so the real return workflow can run after the final.
const dir=resolve(import.meta.dirname,'schools')
const script=await build({stdin:{resolveDir:dir,contents:`
 import views from './varsity-demo.json'
 const team=views.coach
 const match=team.events.find(e=>e.kind==='Dual'&&e.started&&!e.pastDay)
 match.travel='School bus'
 match.travelReplies=team.roster.map((m,i)=>({id:'test-'+i,child:m.id,confirmed:1,total:1}))
 import('./varsity.js')
`},bundle:true,write:false,define:{TIQ_OFFLINE_SCHOOL:'true'}})
const browser=await webkit.launch()
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(5000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(url.origin!=='https://localhost')return r.abort()
  if(url.pathname==='/')return r.fulfill({path:resolve(dir,'varsity.html')})
  if(url.pathname==='/schools.js')return r.fulfill({body:script.outputFiles[0].text,contentType:'text/javascript'})
  if(url.pathname==='/schools.css')return r.fulfill({path:resolve(dir,'styles.css')})
  if(/^\/brand\/(web|icons|tennis)\/[\w.-]+\.(webp|png)$/.test(url.pathname))
   return r.fulfill({path:resolve(dir,'../../../public','.'+url.pathname)})
  return r.abort()
 })
 const el=s=>page.locator(s)
 await page.goto('https://localhost/#workspace')
 await el('[data-board=match]').click()
 await el('.dualDay').evaluate(day=>{
  for(let i=0;i<12;i++)day.querySelector('[data-dual="us0-2"]').click()
 })
 assert.match(await el('.recapTrip').innerText(),/8 to check/)
 await el('[data-dual=trip]').click()
 assert.equal(await el('.rollTabs [aria-pressed=true]').innerText(),'Return')
 await el('[data-return-group=unknown]').click()
 const player=el('.rollList .rollRow').filter({hasText:'Taylor West'})
 await player.locator('[data-trip-panel=departure]').click()
 await player.locator('[data-roll-action=bus]').click()
 await el('[data-return-group=bus]').click()
 await player.locator('[data-roll-action=bus]').click()
 await el('dialog[open] header button').last().click()
 await el('.recapTrip').filter({hasText:'7 to check'}).waitFor()
 assert.match(await el('.recapTrip').innerText(),/1 on bus/)
 assert.match(await el('.resultHero').innerText(),/0 \/ 3/)
 assert.deepEqual(errors,[])
 console.log('Live away match recap reflects return checks and keeps match arrivals separate.')
}finally{await browser.close()}
