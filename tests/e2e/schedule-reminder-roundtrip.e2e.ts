import {test,expect,devices,type Browser,type BrowserContext,type Page,type Route as BrowserRoute} from '@playwright/test'
import {build} from 'esbuild'
import {createRequire} from 'node:module'
import path from 'node:path'
import {scheduleRoundtripDb,roundtripIds} from '../fixtures/schedule-roundtrip-db'
import type {RoundtripBackend} from '../fixtures/schedule-roundtrip-server-auth'
import {scheduleConfirmationHref} from '../../lib/schedule-confirmation-link'

const origin='http://127.0.0.1:4277',endpoint='/api/mobile/first-party/competitions/acknowledgement',loadRoute=createRequire(path.resolve('tests/e2e/schedule-reminder-roundtrip.e2e.ts'))
type Route={GET:(request:Request)=>Promise<Response>;POST:(request:Request)=>Promise<Response>}
type FixtureWindow={roundtripFixture:{copies:string[];setActor:(actor:string|null)=>void}}
let js='',css='',route:Route,fixture:Awaited<ReturnType<typeof scheduleRoundtripDb>>
const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY
let contexts:BrowserContext[]=[]
const originalNodeFetch=globalThis.fetch
let blockedNodeRequests:string[]=[]
const ack=(page:Page)=>page.getByRole('dialog',{name:'Schedule confirmations',exact:true})

test.beforeAll(async()=>{
 globalThis.fetch=async(input,init)=>{
  const href=typeof input==='string'?input:input instanceof URL?input.href:input.url
  if(href.startsWith('file:')||href.startsWith('data:'))return originalNodeFetch(input,init)
  blockedNodeRequests.push(new URL(href).origin);throw Error('External network is disabled for the isolated schedule test')
 }
 const ui=await build({bundle:true,platform:'browser',format:'esm',write:false,jsx:'automatic',entryPoints:['tests/fixtures/schedule-roundtrip-browser.tsx'],outfile:'roundtrip.js',loader:{'.module.css':'local-css'},alias:{'next/link':path.resolve('tests/fixtures/schedule-browser-link.tsx'),'@/app/components/auth-provider':path.resolve('tests/fixtures/schedule-roundtrip-browser-auth.ts'),'@/lib/supabase':path.resolve('tests/fixtures/schedule-roundtrip-browser-auth.ts')}})
 js=ui.outputFiles.find(file=>file.path.endsWith('.js'))!.text;css=ui.outputFiles.find(file=>file.path.endsWith('.css'))!.text
 const output=path.resolve('tmp/schedule-roundtrip-handler-'+process.pid+'.cjs')
 await build({bundle:true,platform:'node',format:'cjs',packages:'external',entryPoints:['app/api/mobile/first-party/competitions/acknowledgement/route.ts'],outfile:output,alias:{'@/lib/mobile-account-auth':path.resolve('tests/fixtures/schedule-roundtrip-server-auth.ts')}})
 route=loadRoute(output) as Route
 process.env.SUPABASE_SERVICE_ROLE_KEY='isolated-schedule-test-key'
})
test.beforeEach(async()=>{contexts=[];blockedNodeRequests=[];fixture=await scheduleRoundtripDb();globalThis.scheduleRoundtripBackend={db:fixture.db,calls:[]} satisfies RoundtripBackend})
test.afterEach(async()=>{await closeContexts(...contexts);globalThis.scheduleRoundtripBackend=undefined;await fixture?.close();expect(blockedNodeRequests).toEqual([])})
test.afterAll(()=>{globalThis.fetch=originalNodeFetch;if(serviceKey===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=serviceKey})

async function openActor(browser:Browser,actor:string|null,captain=false,href=scheduleConfirmationHref('practice',roundtripIds.practice)){
 const context=await browser.newContext({...devices[test.info().project.name==='mobile-webkit'?'iPhone 13':'Pixel 7'],viewport:{width:320,height:720}});contexts.push(context)
 await context.addInitScript(account=>{window.scheduleRoundtripAccount=account},{actor,captain,resource:roundtripIds.practice})
 const page=await context.newPage()
 await page.route('**/*',async intercepted=>{
  const request=intercepted.request(),url=new URL(request.url());if(url.origin!==origin)return intercepted.abort()
  if(url.pathname===endpoint){
   const input=new Request(request.url(),{method:request.method(),headers:request.headers(),...(request.method()==='POST'?{body:request.postData()}:{} )})
   const response=await route[request.method()==='POST'?'POST':'GET'](input)
   return intercepted.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()})
  }
  if(url.pathname==='/roundtrip.js')return intercepted.fulfill({contentType:'text/javascript',body:js})
  if(url.pathname==='/roundtrip.css')return intercepted.fulfill({contentType:'text/css',body:css+'\nhtml{font-size:22px}body{margin:0;background:#07182e;color:#f4f8fc;font-family:system-ui}#app{padding:16px}*{box-sizing:border-box}'})
  return intercepted.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/roundtrip.css"></head><body><main id="app"></main><script type="module" src="/roundtrip.js"></script></body></html>'})
 })
 await page.goto(origin+href)
 if(captain)await page.getByRole('button',{name:'Schedule confirmations',exact:true}).click()
 await expect(ack(page)).toContainText('Friday practice')
 return {context,page}
}
async function copiedLink(page:Page){
 await ack(page).getByRole('button',{name:'Unlinked (1)',exact:true}).click()
 await ack(page).getByRole('button',{name:'Review details to share for Guest',exact:true}).click()
 await expect(ack(page).locator('.schedule-followup-preview')).toContainText('Please reply')
 await expect(ack(page).locator('.schedule-followup-preview')).not.toContainText('/schedule/confirm')
 await ack(page).getByRole('button',{name:'Back to confirmations',exact:true}).click()
 await expect(ack(page).getByRole('button',{name:'Review details to share for Guest',exact:true})).toBeFocused()
 await ack(page).getByRole('button',{name:'Needs confirmation (1)',exact:true}).click()
 await ack(page).getByRole('button',{name:'Review reminder for Morgan Serve',exact:true}).click()
 await expect(ack(page).locator('.schedule-followup-preview')).not.toContainText('Guest')
 await ack(page).getByRole('button',{name:'Copy message',exact:true}).click()
 await expect(ack(page)).toContainText('Message copied.')
 const text=await page.evaluate(()=>(window as unknown as FixtureWindow).roundtripFixture.copies[0])
 const url=new URL(text.match(/https:\/\/www\.tenaceiq\.com\/schedule\/confirm\?\S+/)![0])
 expect([...url.searchParams.keys()]).toEqual(['source','resource']);expect(url.searchParams.get('resource')).toBe(roundtripIds.practice)
 await ack(page).getByRole('button',{name:'Back to confirmations',exact:true}).click()
 await expect(ack(page).getByRole('button',{name:'Review reminder for Morgan Serve',exact:true})).toBeFocused()
 return url.pathname+url.search
}
async function closeContexts(...contexts:BrowserContext[]){for(const context of contexts)await context.close()}
const scheduleRequests='**/api/mobile/first-party/competitions/acknowledgement?*'
const playerCalls=()=>globalThis.scheduleRoundtripBackend!.calls.filter(call=>call.actor===roundtripIds.player)

test('a practice closed during confirmation shows its current state without saving attendance',async({browser})=>{
 const player=await openActor(browser,roundtripIds.player)
 await fixture.db.query("update internal_schedule_events set status='cancelled',updated_at=clock_timestamp() where id=$1",[roundtripIds.practice])
 await ack(player.page).getByRole('button',{name:'Confirm these details',exact:true}).click()
 await expect(ack(player.page)).toContainText('The schedule changed. Review the latest details below.')
 await expect(ack(player.page).locator('.schedule-ack-state')).toContainText('Practice cancelled')
 await expect(ack(player.page).getByRole('button',{name:'Confirm these details',exact:true})).toHaveCount(0)
 expect(playerCalls().map(call=>call.action)).toEqual(['read','ack','read'])
 expect(await fixture.records()).toHaveLength(0);expect(await fixture.rsvp()).toEqual({response_status:'maybe',note:'Bring two cans'})
 const captain=await openActor(browser,roundtripIds.captain,true)
 await expect(ack(captain.page).locator('.schedule-ack-state')).toContainText('Practice cancelled')
 await expect(ack(captain.page).locator('[data-ack-followup]')).toHaveCount(0)
 await expect(ack(captain.page)).not.toContainText('Confirmation needed')
 await expect(ack(captain.page).getByRole('heading',{name:'Player confirmations',exact:true})).toHaveCount(0)
})

test('an unavailable conflict refresh clears old details and waits for an explicit read',async({browser})=>{
 const player=await openActor(browser,roundtripIds.player)
 await fixture.reschedule('19:30')
 let reads=0
 const unavailable=async(intercepted:BrowserRoute)=>{
  if(intercepted.request().method()!=='GET')return intercepted.fallback()
  reads++;return intercepted.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false,scope:'first-party',code:'unavailable'})})
 }
 await player.page.route(scheduleRequests,unavailable)
 await ack(player.page).getByRole('button',{name:'Confirm these details',exact:true}).click()
 await expect(ack(player.page).getByRole('button',{name:'Check saved confirmation',exact:true})).toBeEnabled()
 await expect(ack(player.page)).not.toContainText('Northside Tennis Club')
 await expect(ack(player.page).getByRole('button',{name:'Confirm these details',exact:true})).toHaveCount(0)
 expect(reads).toBe(1);expect(await fixture.records()).toHaveLength(0)
 await player.page.unroute(scheduleRequests,unavailable)
 await ack(player.page).getByRole('button',{name:'Check saved confirmation',exact:true}).click()
 await expect(ack(player.page)).toContainText('7:30 PM')
 expect(playerCalls().filter(call=>call.action==='ack')).toHaveLength(1);expect(await fixture.records()).toHaveLength(0)
})

test('a lost save reply is checked without repeating the confirmation or changing RSVP',async({browser})=>{
 const player=await openActor(browser,roundtripIds.player)
 const loseReply=async(intercepted:BrowserRoute)=>{
  const request=intercepted.request()
  if(request.method()!=='POST')return intercepted.fallback()
  const saved=await route.POST(new Request(request.url(),{method:'POST',headers:request.headers(),body:request.postData()}))
  expect(saved.status).toBe(200);await intercepted.abort()
 }
 await player.page.route(scheduleRequests,loseReply)
 await ack(player.page).getByRole('button',{name:'Confirm these details',exact:true}).click()
 await expect(ack(player.page).getByRole('button',{name:'Check saved confirmation',exact:true})).toBeEnabled()
 await expect(ack(player.page).getByRole('button',{name:'Confirm these details',exact:true})).toHaveCount(0)
 expect(playerCalls().map(call=>call.action)).toEqual(['read','ack']);expect(await fixture.records()).toHaveLength(1)
 await player.page.unroute(scheduleRequests,loseReply)
 await ack(player.page).getByRole('button',{name:'Check saved confirmation',exact:true}).click()
 await expect(ack(player.page)).toContainText('You have confirmed these schedule details.')
 expect(playerCalls().map(call=>call.action)).toEqual(['read','ack','read']);expect(await fixture.records()).toHaveLength(1)
 expect(await fixture.rsvp()).toEqual({response_status:'maybe',note:'Bring two cans'})
})

test('removed access during conflict recovery never restores the old private schedule',async({browser})=>{
 const player=await openActor(browser,roundtripIds.player)
 await fixture.reschedule('19:30')
 const revoke=async(intercepted:BrowserRoute)=>{
  if(intercepted.request().method()==='GET')await fixture.db.query('delete from internal_conversation_participants where conversation_id=$1 and profile_id=$2',[roundtripIds.room,roundtripIds.player])
  return intercepted.fallback()
 }
 await player.page.route(scheduleRequests,revoke)
 await ack(player.page).getByRole('button',{name:'Confirm these details',exact:true}).click()
 await expect(ack(player.page)).toContainText('This schedule is not available to this account.')
 await expect(ack(player.page)).not.toContainText('Friday practice')
 await expect(ack(player.page).getByRole('button',{name:'Confirm these details',exact:true})).toHaveCount(0)
 expect(playerCalls().map(call=>call.action)).toEqual(['read','ack','read']);expect(await fixture.records()).toHaveLength(0)
})

test('captain reminder → player → real API/SQL → captain coverage, including stale-schedule recovery',async({browser},info)=>{
 const captain=await openActor(browser,roundtripIds.captain,true),link=await copiedLink(captain.page)
 const player=await openActor(browser,roundtripIds.player,false,link)
 try{
  await expect(ack(player.page)).toContainText('6:30 PM');await expect(ack(player.page).locator('.event-day-list')).toHaveCount(0)
  expect(await fixture.records()).toHaveLength(0)
  await fixture.reschedule('19:30')
  await ack(player.page).getByRole('button',{name:'Confirm these details',exact:true}).click()
  await expect(ack(player.page)).toContainText('The schedule changed. Review the latest details below.');expect(await fixture.records()).toHaveLength(0)
  expect(globalThis.scheduleRoundtripBackend!.calls.filter(call=>call.action==='ack')).toHaveLength(1)
  await expect(ack(player.page)).toContainText('7:30 PM');await expect(ack(player.page)).toContainText('Southside Tennis Club')
  await expect(ack(player.page)).not.toContainText('6:30 PM')
  await expect(ack(player.page).locator('.schedule-ack-details dt')).toHaveText(['When Updated','Where Updated'])
  await ack(player.page).screenshot({path:info.outputPath('player-current-schedule-320.png')})
  await ack(player.page).getByRole('button',{name:'Confirm these details',exact:true}).click()
  await expect(ack(player.page)).toContainText('Your confirmation is saved for these details. Your RSVP is unchanged.')
  await expect(ack(player.page).locator('.schedule-ack-updated')).toHaveCount(0)
  expect(globalThis.scheduleRoundtripBackend!.calls.filter(call=>call.action==='ack')).toHaveLength(2)
  await ack(player.page).getByRole('button',{name:'Close details',exact:true}).click()
  const reopen=player.page.getByRole('button',{name:'Open schedule details',exact:true})
  await expect(reopen).toBeFocused();await reopen.click()
  await expect(ack(player.page)).toContainText('You have confirmed these schedule details.')
  expect(await fixture.records()).toMatchObject([{owner_id:roundtripIds.player,source:'practice',resource:roundtripIds.practice}])
  expect(await fixture.rsvp()).toEqual({response_status:'maybe',note:'Bring two cans'})
  await ack(captain.page).getByRole('button',{name:'Refresh',exact:true}).click()
  await expect(ack(captain.page)).toContainText('1 of 1 linked players confirmed')
  await ack(captain.page).getByRole('button',{name:'Confirmed (1)',exact:true}).click()
  await expect(ack(captain.page).locator('.event-day-list')).toContainText('Morgan Serve')
  await expect(ack(captain.page).locator('[data-ack-followup]')).toHaveCount(0)
  for(const [label,word] of [['Needs confirmation (0)','confirmation'],['Unlinked (1)','Unlinked'],['Confirmed (1)','Confirmed']]){
   const readable=await ack(captain.page).getByRole('button',{name:label,exact:true}).evaluate((element,word)=>{
    const text=element.firstChild!,start=text.textContent!.indexOf(word),range=document.createRange()
    range.setStart(text,start);range.setEnd(text,start+word.length)
    return range.getClientRects().length===1&&element.scrollWidth<=element.clientWidth
   },word)
   expect(readable,'Filter words must stay intact at enlarged text: '+label).toBe(true)
  }
  expect(await ack(player.page).evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true)
  await ack(captain.page).screenshot({path:info.outputPath('captain-confirmed-320.png')})
  await fixture.reschedule('20:00')
  await ack(player.page).getByRole('button',{name:'Refresh',exact:true}).click()
  await expect(ack(player.page)).toContainText('These details changed since your last confirmation.')
  await expect(ack(player.page).locator('.schedule-ack-details dt')).toHaveText(['When Updated','Where'])
  await ack(captain.page).getByRole('button',{name:'Refresh',exact:true}).click()
  await expect(ack(captain.page)).toContainText('0 of 1 linked players confirmed')
  expect(await fixture.rsvp()).toEqual({response_status:'maybe',note:'Bring two cans'})
  await ack(captain.page).getByRole('button',{name:'Back to practice',exact:true}).click()
  await expect(captain.page.getByRole('button',{name:'Schedule confirmations',exact:true})).toBeFocused()
 }finally{await closeContexts(player.context,captain.context)}
})

test('account changes and forged actors cannot expose or confirm another player’s schedule',async({browser})=>{
 const player=await openActor(browser,roundtripIds.player)
 try{
  const url=origin+endpoint+'?source=practice&resource='+roundtripIds.practice
  const before=globalThis.scheduleRoundtripBackend!.calls.length
  const forged=await route.POST(new Request(url,{method:'POST',headers:{Authorization:'Bearer roundtrip:'+roundtripIds.player,'Content-Type':'application/json'},body:JSON.stringify({revision:'1'.repeat(32),owner:roundtripIds.captain})}))
  expect(forged.status).toBe(400);expect(globalThis.scheduleRoundtripBackend!.calls).toHaveLength(before)
  const managed=await route.GET(new Request(url,{headers:{Authorization:'Bearer roundtrip:'+roundtripIds.captain}}))
  const managedDetails=await managed.json()
  const onBehalf=await route.POST(new Request(url,{method:'POST',headers:{Authorization:'Bearer roundtrip:'+roundtripIds.captain,'Content-Type':'application/json'},body:JSON.stringify({revision:managedDetails.confirmation.revision})}))
  expect(onBehalf.status).toBe(403);expect(await fixture.records()).toHaveLength(0)
  await player.page.evaluate(actor=>(window as unknown as FixtureWindow).roundtripFixture.setActor(actor),roundtripIds.outsider)
  await expect(ack(player.page)).toContainText('This schedule is not available to this account.')
  await expect(ack(player.page)).not.toContainText('Friday practice');await expect(ack(player.page).getByRole('button',{name:'Confirm these details'})).toHaveCount(0)
  const denied=await route.POST(new Request(url,{method:'POST',headers:{Authorization:'Bearer roundtrip:'+roundtripIds.outsider,'Content-Type':'application/json'},body:JSON.stringify({revision:'1'.repeat(32)})}))
  expect(denied.status).toBe(403);expect(await fixture.records()).toHaveLength(0)
  const anonymous=await route.GET(new Request(url));expect(anonymous.status).toBe(401)
  expect(anonymous.headers.get('Cache-Control')).toContain('no-store');expect(anonymous.headers.get('Referrer-Policy')).toBe('no-referrer')
 }finally{await player.context.close()}
})
