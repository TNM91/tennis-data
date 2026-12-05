import {test,expect,type Page} from '@playwright/test'
import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
const origin='http://127.0.0.1:4269'
let javascript='',css=''
test.beforeAll(async()=>{
 javascript=(await build({entryPoints:['tests/fixtures/competition-readiness.ts'],bundle:true,platform:'browser',format:'esm',outfile:'readiness.js',write:false,jsx:'automatic',loader:{'.module.css':'local-css'},alias:{'next/image':path.resolve('mobile/src/native-website-image.tsx'),'next/link':path.resolve('mobile/src/native-website-link.tsx')},define:{TIQ_FIRST_PARTY_BUILD:'true'}})).outputFiles.find(f=>f.path.endsWith('.js'))!.text
 css=(await Promise.all(['style.css','website-ui.css','app.css','website-parity.css','app-atmosphere.css','premium-surfaces.css'].map(f=>readFile('mobile/bundled/'+f,'utf8')))).join('\n')
})
test.beforeEach(async({page})=>{
 await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();if(u.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:javascript});if(u.pathname==='/style.css')return route.fulfill({contentType:'text/css',body:css+'\n:root{font-size:22px!important}'});return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body data-screen="lab"><main id="app"></main><script type="module" src="/app.js"></script></body></html>'})})
 await page.setViewportSize({width:320,height:720});await page.goto(origin)
})
const writes=(page:Page)=>page.evaluate(()=>(window as unknown as {readinessFixture:{state:{writes:number}}}).readinessFixture.state.writes)
test('competition operations: coordinator sees missing court and opens the exact match scheduler',async({page},info)=>{
 await page.getByRole('button',{name:'League',exact:true}).click()
 const league=page.getByRole('dialog',{name:'Competitions',exact:true})
 await league.getByRole('button',{name:/^Open league/}).click()
 await league.getByRole('button',{name:'Review round readiness'}).click()
 const ack=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await expect(ack).toContainText('Schedule details need attention')
 await ack.getByRole('button',{name:/^Review confirmations/}).click()
 await expect(ack).toContainText('Court assignment needed.')
 await expect(ack).toContainText('No linked app account — follow up separately')
 expect(await ack.getByRole('button',{name:'Confirm these details'}).count()).toBe(0)
 expect(await ack.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 await ack.screenshot({path:info.outputPath('round-missing-court-320.png')})
 await ack.getByRole('button',{name:'Review match schedule'}).click()
 const scheduler=page.getByRole('dialog',{name:'Reschedule match',exact:true})
 await expect(scheduler).toContainText('Baseline Aces')
 await expect(scheduler.getByLabel('Date',{exact:true})).toHaveValue('2099-12-12')
 expect(await writes(page)).toBe(0)
})
test('competition operations: private practice confirmation preserves unsaved RSVP note and never writes an RSVP',async({page},info)=>{
 await page.getByRole('button',{name:'Practice',exact:true}).click()
 const practice=page.getByRole('dialog',{name:'Team practices',exact:true})
 await practice.locator('.player-practice-note > summary').click()
 const note=practice.getByLabel(/Note/)
 await note.fill('I will bring the practice balls.')
 await practice.getByRole('button',{name:'Schedule confirmations'}).click()
 const ack=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await expect(ack.getByRole('button',{name:'Back to RSVP',exact:true})).toBeVisible()
 await expect(ack).not.toContainText('Entry confirmations')
 await ack.getByRole('button',{name:'Confirm these details'}).click()
 await expect(ack).toContainText('Your confirmation is saved')
 await ack.screenshot({path:info.outputPath('practice-confirmation-320.png')})
 await page.evaluate(()=>(window as unknown as {readinessFixture:{back:()=>void}}).readinessFixture.back())
 await expect(ack).toHaveCount(0);await expect(note).toHaveValue('I will bring the practice balls.')
 expect(await writes(page)).toBe(1)
 await practice.getByRole('button',{name:'Schedule confirmations'}).click()
 await expect(ack).toContainText('You have confirmed these schedule details.')
 await ack.getByRole('button',{name:'Back to RSVP',exact:true}).click()
 await expect(practice.getByRole('button',{name:'Schedule confirmations'})).toBeFocused()
 await expect(note).toHaveValue('I will bring the practice balls.')
 await page.evaluate(()=>(window as unknown as {readinessFixture:{state:{time:string}}}).readinessFixture.state.time='19:00')
 await practice.getByRole('button',{name:'Schedule confirmations'}).click()
 await expect(ack).toContainText('These details changed since your last confirmation.')
 expect(await ack.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
})

type FollowupFixture={readinessFixture:{state:Record<string,unknown>};followupDelivery:{copies:string[];shares:{text:string}[]}}
async function followupState(page:Page,values:Record<string,unknown>){await page.evaluate(values=>Object.assign((window as unknown as FollowupFixture).readinessFixture.state,values),values)}

test('competition return handoffs keep the round, league and original opener intact',async({page})=>{
 await page.getByRole('button',{name:'League',exact:true}).click()
 const league=page.getByRole('dialog',{name:'Competitions',exact:true})
 await league.getByRole('button',{name:/^Open league/}).click()
 const opener=league.getByRole('button',{name:'Review round readiness',exact:true})
 await opener.click()
 const sheet=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await expect(sheet.getByRole('button',{name:'Back to league',exact:true})).toBeVisible()
 await sheet.getByRole('button',{name:/^Review confirmations/}).click()
 await sheet.getByRole('button',{name:'Back to round',exact:true}).click()
 await expect(sheet.getByRole('heading',{name:'Upcoming round readiness',exact:true})).toBeVisible()
 await sheet.getByRole('button',{name:'Back to league',exact:true}).click()
 await expect(sheet).toHaveCount(0);await expect(league).toBeVisible();await expect(opener).toBeFocused()
 expect(await writes(page)).toBe(0)
})

test('closed practice returns to practice details without offering an RSVP or confirmation',async({page},info)=>{
 await followupState(page,{practiceStatus:'cancelled'})
 await page.getByRole('button',{name:'Practice',exact:true}).click()
 const practice=page.getByRole('dialog',{name:'Team practices',exact:true}),opener=practice.getByRole('button',{name:'Schedule confirmations',exact:true})
 await expect(practice.getByRole('button',{name:'In',exact:true})).toHaveCount(0)
 await opener.click()
 const sheet=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await expect(sheet.locator('.schedule-ack-state')).toContainText('Practice cancelled')
 await sheet.screenshot({path:info.outputPath('native-cancelled-practice-320.png')})
 await expect(sheet.getByRole('button',{name:'Confirm these details',exact:true})).toHaveCount(0)
 await expect(sheet.getByRole('button',{name:'Back to RSVP',exact:true})).toHaveCount(0)
 await sheet.getByRole('button',{name:'Back to practice',exact:true}).click()
 await expect(practice).toBeVisible();await expect(opener).toBeFocused();expect(await writes(page)).toBe(0)
})

async function openFollowup(page:Page){
 await followupState(page,{court:'Court 3',extraConfirmed:true})
 await page.evaluate(()=>{
  const delivered={copies:[] as string[],shares:[] as {text:string}[]};Object.assign(window,{followupDelivery:delivered})
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text:string)=>{delivered.copies.push(text)}}})
  Object.defineProperty(navigator,'share',{configurable:true,value:async(message:{text:string})=>{delivered.shares.push(message)}})
 })
 await page.getByRole('button',{name:'League',exact:true}).click()
 const league=page.getByRole('dialog',{name:'Competitions',exact:true})
 await league.getByRole('button',{name:/^Open league/}).click()
 await league.getByRole('button',{name:'Review round readiness'}).click()
 const ack=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await ack.getByRole('button',{name:/^Review confirmations/}).click()
 return ack
}
test('native confirmation filters keep whole words readable at enlarged phone text',async({page},info)=>{
 const ack=await openFollowup(page)
 for(const [width,size] of [[320,22],[390,16],[768,22]]){
  await page.setViewportSize({width,height:720})
  await page.addStyleTag({content:`:root{font-size:${size}px!important}`})
  expect(await page.evaluate(()=>getComputedStyle(document.documentElement).fontSize)).toBe(`${size}px`)
  for(const [label,word] of [['Needs confirmation (1)','confirmation'],['Unlinked (1)','Unlinked'],['Confirmed (1)','Confirmed']]){
   const intact=await ack.getByRole('button',{name:label,exact:true}).evaluate((button,word)=>{
    const text=button.firstChild!,start=text.textContent!.indexOf(word),range=document.createRange()
    range.setStart(text,start);range.setEnd(text,start+word.length)
    return range.getClientRects().length===1&&button.scrollWidth<=button.clientWidth
   },word)
   expect(intact,`Native filter word must stay intact at ${width}px: `+word).toBe(true)
  }
  expect(await ack.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true)
  if(size===16){
   const tops=await ack.locator('.schedule-ack-filters button').evaluateAll(buttons=>buttons.slice(0,2).map(button=>button.getBoundingClientRect().top))
   expect(Math.abs(tops[0]-tops[1]),'Normal phone text keeps a compact filter row').toBeLessThan(1)
  }
  await ack.locator('.schedule-ack-filters').scrollIntoViewIfNeeded()
  await ack.screenshot({path:info.outputPath(`native-confirmation-filters-${width}-${size}.png`)})
 }
})

test('competition follow-up: filters contacts, reviews one reminder and rechecks before copying',async({page},info)=>{
 const ack=await openFollowup(page),filters=ack.getByRole('group',{name:'Filter confirmations'})
 await expect(ack.locator('.schedule-ack-details')).toContainText('Court 3')
 await filters.getByRole('button',{name:'Needs confirmation (1)',exact:true}).click()
 await expect(ack.locator('.event-day-list')).toContainText('Baseline Aces');await expect(ack.locator('.event-day-list')).not.toContainText('Topspin Crew')
 await filters.getByRole('button',{name:'Confirmed (1)',exact:true}).click()
 await expect(ack.locator('.event-day-list')).toContainText('Topspin Crew');await expect(ack.locator('[data-ack-followup]')).toHaveCount(0)
 await filters.getByRole('button',{name:'Needs confirmation (1)',exact:true}).click()
 await ack.getByRole('button',{name:'Review reminder for Baseline Aces'}).click()
 await expect(ack.getByRole('heading',{name:'Review reminder',exact:true})).toBeVisible()
 await expect(ack.getByRole('button',{name:'Back',exact:true})).toBeInViewport()
 expect(await ack.evaluate(e=>e.scrollTop)).toBe(0)
 await expect(ack.locator('.schedule-followup-preview')).toContainText('America/Chicago')
 await expect(ack.locator('.schedule-followup-preview')).not.toContainText('Topspin Crew')
 expect(await ack.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 await ack.screenshot({path:info.outputPath('confirmation-reminder-320.png')})
 const reads=await page.evaluate(()=>(window as unknown as FollowupFixture).readinessFixture.state.ackReads)
 await ack.getByRole('button',{name:'Copy message',exact:true}).click();await expect(ack).toContainText('Message copied.')
 const result=await page.evaluate(()=>{const f=window as unknown as FollowupFixture;return {copies:f.followupDelivery.copies,reads:f.readinessFixture.state.ackReads}})
 expect(result.copies).toHaveLength(1);expect(result.copies[0]).toContain('Hi Baseline Aces');expect(result.copies[0]).not.toContain('Topspin Crew');expect(result.reads).toBe(Number(reads)+1);expect(await writes(page)).toBe(0)
 await ack.getByRole('button',{name:'Back',exact:true}).click();await expect(filters.getByRole('button',{name:'Needs confirmation (1)',exact:true})).toHaveAttribute('aria-pressed','true')
})
test('competition follow-up: schedule and account changes prevent stale exports',async({page})=>{
 const ack=await openFollowup(page)
 await ack.getByRole('button',{name:'Review reminder for Baseline Aces'}).click()
 await followupState(page,{time:'19:30'})
 await ack.getByRole('button',{name:'Copy message',exact:true}).click();await expect(ack).toContainText('The schedule or confirmation status changed.')
 await expect(ack.getByRole('button',{name:'Copy message',exact:true})).toHaveCount(0)
 expect(await page.evaluate(()=>(window as unknown as FollowupFixture).followupDelivery.copies)).toHaveLength(0)
 await ack.getByRole('button',{name:'Review reminder for Baseline Aces'}).click()
 await followupState(page,{owner:'another-account'})
 await ack.getByRole('button',{name:'Share message',exact:true}).click();await expect(ack).toContainText('current details could not be verified')
 expect(await page.evaluate(()=>(window as unknown as FollowupFixture).followupDelivery.shares)).toHaveLength(0)
})
test('competition follow-up: unlinked contacts get a reviewed share and incomplete schedules offer no reminder',async({page})=>{
 const ack=await openFollowup(page)
 await ack.getByRole('button',{name:'Unlinked (1)',exact:true}).click()
 await ack.getByRole('button',{name:'Review details to share for Rally Crew'}).click()
 await expect(ack.locator('.schedule-followup-preview')).toContainText('Please reply')
 await ack.getByRole('button',{name:'Share message',exact:true}).click();await expect(ack).toContainText('Share sheet closed.')
 expect(await page.evaluate(()=>(window as unknown as FollowupFixture).followupDelivery.shares)).toHaveLength(1)
 await ack.getByRole('button',{name:'Back',exact:true}).click()
 await followupState(page,{court:''})
 await ack.getByRole('button',{name:'Refresh',exact:true}).click();await expect(ack).toContainText('Court assignment needed.')
 await expect(ack.locator('[data-ack-followup]')).toHaveCount(0);expect(await writes(page)).toBe(0)
})
