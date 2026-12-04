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
 await expect(ack).not.toContainText('Entry confirmations')
 await ack.getByRole('button',{name:'Confirm these details'}).click()
 await expect(ack).toContainText('Your confirmation is saved')
 await ack.screenshot({path:info.outputPath('practice-confirmation-320.png')})
 await page.evaluate(()=>(window as unknown as {readinessFixture:{back:()=>void}}).readinessFixture.back())
 await expect(ack).toHaveCount(0);await expect(note).toHaveValue('I will bring the practice balls.')
 expect(await writes(page)).toBe(1)
 await practice.getByRole('button',{name:'Schedule confirmations'}).click()
 await expect(ack).toContainText('You have confirmed these schedule details.')
 await ack.getByRole('button',{name:'Back',exact:true}).click()
 await page.evaluate(()=>(window as unknown as {readinessFixture:{state:{time:string}}}).readinessFixture.state.time='19:00')
 await practice.getByRole('button',{name:'Schedule confirmations'}).click()
 await expect(ack).toContainText('These details changed since your last confirmation.')
 expect(await ack.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
})
