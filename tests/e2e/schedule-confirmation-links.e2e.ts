import {test,expect,type Page} from '@playwright/test'
import {build} from 'esbuild'
import path from 'node:path'
import {scheduleConfirmationHref} from '../../lib/schedule-confirmation-link'
import type {scheduleConfirmationFixture} from '../fixtures/schedule-confirmation-data'
const origin='http://127.0.0.1:4273',id='10000000-0000-4000-8000-000000000001'
const cases=[['practice',id],['league',id],['tournament','tiq-native-division-'+id+':r1-m1']] as const
type Fixture={scheduleFixture:{state:ReturnType<typeof scheduleConfirmationFixture>['state'];setOwner:(value:string|null)=>void}}
let webJs='',webCss=''
test.beforeAll(async()=>{
 const common={bundle:true,platform:'browser' as const,format:'esm' as const,write:false as const,jsx:'automatic' as const,loader:{'.module.css':'local-css' as const},define:{TIQ_FIRST_PARTY_BUILD:'true'},alias:{'next/image':path.resolve('mobile/src/native-website-image.tsx'),'next/link':path.resolve('mobile/src/native-website-link.tsx')}}
 const web=await build({...common,entryPoints:['tests/fixtures/schedule-confirmation-web.tsx'],outfile:'schedule-web.js',alias:{...common.alias,'next/link':path.resolve('tests/fixtures/schedule-browser-link.tsx'),'@/app/components/auth-provider':path.resolve('tests/fixtures/schedule-confirmation-auth.ts'),'@/lib/supabase':path.resolve('tests/fixtures/schedule-confirmation-auth.ts')}})
 webJs=web.outputFiles.find(f=>f.path.endsWith('.js'))!.text;webCss=web.outputFiles.find(f=>f.path.endsWith('.css'))!.text

})
test.beforeEach(async({page})=>{
 await page.setViewportSize({width:320,height:720})
 await page.route('**/*',route=>{
  const u=new URL(route.request().url());if(u.origin!==origin)return route.abort()
  if(u.pathname.endsWith('.js'))return route.fulfill({contentType:'text/javascript',body:webJs})
  if(u.pathname.endsWith('.css'))return route.fulfill({contentType:'text/css',body:webCss+'\nhtml{font-size:22px}body{margin:0;font-family:system-ui;background:#07182e;color:#f4f8fc}#app{padding:16px;min-width:0}*{box-sizing:border-box}'})
  return route.fulfill({contentType:'text/html',body:`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/web.css"></head><body data-screen="lab"><main id="app"></main><script type="module" src="/web.js"></script></body></html>`})
 })
})
const ack=(page:Page)=>page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
for(const [source,resource] of cases){
 test(`browser schedule updates: ${source} marks changed details without saving attendance`,async({page},info)=>{
  await page.goto(origin+scheduleConfirmationHref(source,resource))
  const details=ack(page).locator('.schedule-ack-details')
  await expect(details).toContainText('Northside Tennis Club');await expect(details.locator('.schedule-ack-updated')).toHaveCount(0)
  await page.evaluate(()=>{const state=(window as unknown as Fixture).scheduleFixture.state;state.time='19:30';state.revision='2'.repeat(32);Object.assign(state.snapshot,{facility:'Southside Tennis Club',court:'Court 7'})})
  await ack(page).getByRole('button',{name:'Refresh',exact:true}).click()
  await expect(details.locator('dt')).toHaveText(['When Updated','Where Updated','Court Updated'])
  await expect(details).toContainText('7:30 PM');await expect(details).toContainText('Southside Tennis Club');await expect(details).toContainText('Court 7')
  await expect(details).not.toContainText('Northside Tennis Club')
  expect(await page.evaluate(()=>(window as unknown as Fixture).scheduleFixture.state.writes)).toHaveLength(0)
  expect(await ack(page).evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true)
  await details.scrollIntoViewIfNeeded();await ack(page).screenshot({path:info.outputPath('browser-updated-'+source+'-320.png')})
  await ack(page).getByRole('button',{name:'Refresh',exact:true}).click()
  await expect(details.locator('.schedule-ack-updated')).toHaveCount(0)
  if(source!=='practice'){
   await page.evaluate(()=>{const state=(window as unknown as Fixture).scheduleFixture.state;state.snapshot.court='';state.revision='3'.repeat(32)})
   await ack(page).getByRole('button',{name:'Refresh',exact:true}).click()
   await expect(details.locator('dt')).toHaveText(['When','Where','Court Updated'])
   await expect(details).toContainText('Not assigned');await expect(ack(page).getByRole('button',{name:'Confirm these details',exact:true})).toHaveCount(0)
  }
 })
 test(`browser schedule link: ${source} opens its current details and waits for explicit confirmation`,async({page},info)=>{
  await page.goto(origin+scheduleConfirmationHref(source,resource))
  await expect(ack(page)).toContainText(source==='practice'?'Friday practice':'Baseline Aces vs Rally Crew')
  await expect(ack(page)).toHaveCSS('font-family',/system-ui/)
  expect(await page.evaluate(()=>(window as unknown as Fixture).scheduleFixture.state.writes)).toHaveLength(0)
  await ack(page).getByRole('button',{name:'Confirm these details'}).click();await expect(ack(page)).toContainText('Your confirmation is saved')
  expect(await page.evaluate(()=>(window as unknown as Fixture).scheduleFixture.state.writes)).toHaveLength(1)
  await ack(page).getByRole('button',{name:'Close details',exact:true}).click()
  const reopen=page.getByRole('button',{name:'Open schedule details',exact:true})
  await expect(reopen).toBeFocused();await reopen.click()
  await expect(ack(page)).toContainText('You have confirmed these schedule details.')
  expect(await page.evaluate(()=>(window as unknown as Fixture).scheduleFixture.state.writes)).toHaveLength(1)
  expect(await ack(page).evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
  if(source==='practice')await ack(page).screenshot({path:info.outputPath('browser-schedule-320.png')})
 })

}

for(const [source,resource,status,title] of [['practice',id,'cancelled','Practice cancelled'],['league',id,'completed','Match complete'],['tournament',cases[2][1],'cancelled','Match cancelled']] as const){
 test(`closed browser schedule: ${source} explains ${status} before the old time and venue`,async({page},info)=>{
  await page.goto(origin+scheduleConfirmationHref(source,resource))
  await expect(ack(page)).toContainText(source==='practice'?'Friday practice':'Baseline Aces vs Rally Crew')
  await page.evaluate(status=>{const state=(window as unknown as Fixture).scheduleFixture.state;state.snapshot.status=status;state.revision='2'.repeat(32)},status)
  await ack(page).getByRole('button',{name:'Refresh',exact:true}).click()
  const state=ack(page).locator('.schedule-ack-state')
  await expect(state).toContainText(title);await expect(state).toContainText('No schedule confirmation is needed.')
  expect(await ack(page).evaluate(element=>element.querySelector('.schedule-ack-state')!.compareDocumentPosition(element.querySelector('.schedule-ack-details')!)&Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy()
  await expect(ack(page).getByRole('button',{name:'Confirm these details',exact:true})).toHaveCount(0)
  await expect(ack(page).locator('[data-ack-followup]')).toHaveCount(0)
  expect(await page.evaluate(()=>(window as unknown as Fixture).scheduleFixture.state.writes)).toHaveLength(0)
  await ack(page).screenshot({path:info.outputPath('browser-closed-'+source+'-320.png')})
 })
}
test('browser schedule link: sign-in keeps the exact destination and account changes clear private details',async({page})=>{
 await page.goto(origin+scheduleConfirmationHref('practice',id)+'&signed-out=1')
 const signin=page.getByRole('link',{name:'Sign in',exact:true}),href=new URL((await signin.getAttribute('href'))!,origin)
 expect(href.searchParams.get('next')).toBe(scheduleConfirmationHref('practice',id));expect(href.searchParams.get('tiq_app')).toBe('ios')
 expect(await page.evaluate(()=>(window as unknown as Fixture).scheduleFixture.state.reads)).toBe(0)
 await page.evaluate(()=>(window as unknown as Fixture).scheduleFixture.setOwner('10000000-0000-4000-8000-000000000011'))
 await expect(ack(page)).toContainText('Friday practice')
 await page.evaluate(()=>(window as unknown as Fixture).scheduleFixture.setOwner('another-account'))
 await expect(ack(page)).toContainText('This schedule is not available to this account.');await expect(ack(page)).not.toContainText('Friday practice')
 await expect(ack(page).getByRole('button',{name:'Confirm these details'})).toHaveCount(0)
})
test('browser schedule link: a changed schedule needs another review and malformed links read nothing',async({page})=>{
 await page.goto(origin+scheduleConfirmationHref('league',id))
 await expect(ack(page)).toContainText('Court 3')
 await page.evaluate(()=>Object.assign((window as unknown as Fixture).scheduleFixture.state,{time:'19:30',revision:'2'.repeat(32)}))
 await ack(page).getByRole('button',{name:'Confirm these details'}).click();await expect(ack(page)).toContainText('The schedule changed.')
 await expect(ack(page)).toContainText('7:30 PM')
 expect(await page.evaluate(()=>(window as unknown as Fixture).scheduleFixture.state.writes)).toHaveLength(1)
 await ack(page).getByRole('button',{name:'Confirm these details'}).click();await expect(ack(page)).toContainText('Your confirmation is saved')
 await page.goto(origin+scheduleConfirmationHref('practice',id)+'&resource='+id)
 await expect(page.getByText('This link is incomplete or unavailable.',{exact:false})).toBeVisible();await expect(ack(page)).toHaveCount(0)
 expect(await page.evaluate(()=>(window as unknown as Fixture).scheduleFixture.state.reads)).toBe(0)
})
