import { test,expect } from '@playwright/test'
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import {scopeNativeStyles} from '../../mobile/scripts/style-scope.mjs'

const origin='http://127.0.0.1:4259',prefix='/__google-events/'
let javascript='',stylesheet=''
test.beforeAll(async()=>{
  const result=await build({entryPoints:['tests/fixtures/mobile-google-event-workspaces.ts'],bundle:true,platform:'browser',format:'esm',outfile:'google-events.js',write:false,jsx:'automatic',loader:{'.module.css':'local-css'},alias:{'next/image':path.resolve('mobile/src/native-website-image.tsx'),'next/link':path.resolve('mobile/src/native-website-link.tsx')},define:{TIQ_FIRST_PARTY_BUILD:'true'},plugins:[{
    name:'synthetic-native-purchase-bridge',setup(builder){
      builder.onResolve({filter:/^@capacitor\/core$/},()=>({path:'capacitor',namespace:'fixture'}))
      builder.onResolve({filter:/native-auth-storage$/},()=>({path:'storage',namespace:'fixture'}))
      builder.onResolve({filter:/\/competition-publish$/},()=>({path:path.resolve('mobile/src/competition-publish-google.ts')}))
      builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='storage'?
        'export const getNativeAuthStorage=()=>window.googleEventFixture.proofStorage':
        `export class WebPlugin{};export const Capacitor={getPlatform:()=>"android",isNativePlatform:()=>true,isPluginAvailable:()=>true};export const CapacitorHttp={request:options=>window.googleEventFixture.send(options)};export const registerPlugin=()=>new Proxy({},{get:(_,key)=>(...args)=>window.googleEventFixture.store[key](...args)});`}))
    },
  }]})
  javascript=result.outputFiles.find(file=>file.path.endsWith('.js'))!.text
  const styles=await Promise.all(['mobile/src/style.css','mobile/generated/website-ui.css','mobile/src/website-parity.css','mobile/src/app-atmosphere.css','mobile/src/premium-surfaces.css','mobile/src/google-memberships.css'].map(file=>readFile(file,'utf8')))
  stylesheet=[scopeNativeStyles(styles[0]),styles[1],result.outputFiles.find(file=>file.path.endsWith('.css'))?.text??'',...styles.slice(2)].join('\n')
})
test.beforeEach(async({page})=>{
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin!==origin||!url.pathname.startsWith(prefix))return route.abort()
    if(url.pathname.endsWith('app.js'))return route.fulfill({contentType:'text/javascript',body:javascript})
    if(url.pathname.endsWith('style.css'))return route.fulfill({contentType:'text/css',body:stylesheet})
    return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="./style.css"><body><main><h1>Competition setup</h1><div id="checkout"></div></main><script type="module" src="./app.js"></script>'})
  })
})
type Fixture={snapshot:()=>{purchases:number;checks:number;planReads:number;opened:unknown;lock:unknown;secrets:number};changed:()=>void;setWorkspaceAvailable:(available:boolean)=>void;refund:()=>void;switchOwner:()=>void}
const snapshot=()=> (window as unknown as {googleEventFixture:Fixture}).googleEventFixture.snapshot()
for(const kind of ['league','tournament'])for(const environment of ['Test','Production'])test(kind+' '+environment+' opens the verified workspace and removes the action after refund',async({page},info)=>{
  await page.setViewportSize({width:kind==='league'?320:390,height:844})
  await page.goto(origin+prefix+'?kind='+kind+'&environment='+environment)
  const price=kind==='league'?'$25.00':'$5.00',testMode=environment==='Test',subject=kind==='league'?'league season':'tournament'
  const confirmed=testMode?'Purchase confirmed. This test event stays private.':'Purchase confirmed. Your event is ready.'
  const restored=testMode?'Purchase restored. This test event stays private.':'Purchase restored. Your event is ready.'
  await expect(page.getByRole('status')).not.toContainText('Purchase restored')
  await page.getByRole('button',{name:(testMode?'Test checkout':'Publish')+' · '+price,exact:true}).click()
  const open=page.getByRole('button',{name:'Open '+(testMode?'test ':'')+subject,exact:true})
  await expect(open).toBeVisible();await expect(open).toBeEnabled()
  await expect(page.getByRole('status')).toHaveText(confirmed)
  const before=(await page.evaluate(snapshot)).checks
  await page.evaluate(()=>{(window as unknown as {googleEventFixture:Fixture}).googleEventFixture.changed();window.dispatchEvent(new Event('online'));document.dispatchEvent(new Event('visibilitychange'))})
  await expect.poll(async()=>(await page.evaluate(snapshot)).checks).toBeGreaterThan(before)
  await expect(page.getByRole('status')).toHaveText(confirmed)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await open.click()
  await expect.poll(()=>page.evaluate(snapshot)).toMatchObject({purchases:1,opened:{privateTest:testMode},lock:{published:true,canStartAnother:true,privateTest:testMode},secrets:0})
  await page.getByRole('button',{name:'Restore purchase',exact:true}).click()
  await expect(open).toBeEnabled()
  await expect(page.getByRole('status')).toHaveText(restored)
  const restoredChecks=(await page.evaluate(snapshot)).checks
  await page.evaluate(()=>(window as unknown as {googleEventFixture:Fixture}).googleEventFixture.changed())
  await expect.poll(async()=>(await page.evaluate(snapshot)).checks).toBeGreaterThan(restoredChecks)
  await expect(page.getByRole('status')).toHaveText(restored)
  expect((await page.evaluate(snapshot)).purchases).toBe(1)
  await page.screenshot({path:info.outputPath('google-'+kind+'-'+environment+'.png'),fullPage:true})
  await page.evaluate(()=>(window as unknown as {googleEventFixture:Fixture}).googleEventFixture.setWorkspaceAvailable(false))
  await page.getByRole('button',{name:'Restore purchase',exact:true}).click()
  await expect(open).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveText((testMode?'Test purchase':'Purchase')+' verified. Restore purchase to finish opening your '+subject+'.')
  await expect(page.locator('[data-google-event-buy]')).toHaveCount(0)
  expect(await page.evaluate(snapshot)).toMatchObject({purchases:1,lock:{locked:true,published:false},secrets:0})
  await page.evaluate(()=>(window as unknown as {googleEventFixture:Fixture}).googleEventFixture.setWorkspaceAvailable(true))
  await page.getByRole('button',{name:'Restore purchase',exact:true}).click()
  await expect(open).toBeEnabled();await expect(page.getByRole('status')).toHaveText(restored)
  expect((await page.evaluate(snapshot)).purchases).toBe(1)
  await page.evaluate(()=> (window as unknown as {googleEventFixture:Fixture}).googleEventFixture.refund())
  await expect(open).toHaveCount(0)
  await expect(page.getByText(testMode?'Google Play refunded this test purchase.':'Google Play refunded this purchase. Your '+subject+' is no longer listed.',{exact:true})).toBeVisible()
})

test('a stale open button cannot carry a workspace into another signed-in account',async({page})=>{
  await page.goto(origin+prefix+'?kind=tournament')
  await page.getByRole('button',{name:'Test checkout · $5.00',exact:true}).click()
  const open=page.getByRole('button',{name:'Open test tournament',exact:true})
  await expect(open).toBeVisible()
  await page.evaluate(()=> (window as unknown as {googleEventFixture:Fixture}).googleEventFixture.switchOwner())
  await open.click()
  expect(await page.evaluate(snapshot)).toMatchObject({opened:null,purchases:1})
})

for(const kind of ['league','tournament'])for(const environment of ['Test','Production'])test('setup handoff: '+kind+' '+environment+' clears stale organizer shortcuts and labels',async({page},info)=>{
  const testMode=environment==='Test'
  await page.setViewportSize({width:testMode?320:390,height:844})
  await page.goto(origin+prefix+'?view=setup&kind='+kind+'&environment='+environment)
  if(kind==='tournament')await page.getByRole('button',{name:'Open tournament Winter Open',exact:true}).click()
  const panel=page.locator('dialog').first(),price=kind==='league'?'$25.00':'$5.00'
  await panel.getByRole('button',{name:(testMode?'Test checkout':'Publish')+' · '+price,exact:true}).click()
  const restore=panel.getByRole('button',{name:'Restore purchase',exact:true})
  const shortcut=panel.getByRole('button',{name:'Draw & courts',exact:true})
  const title=panel.locator(kind==='league'?'#league-draft-title':'[data-draft-subtitle]')
  const ready=kind==='league'?(testMode?'Test league ready':'League published'):(testMode?'Private test tournament':'Published tournament')
  await expect(title).toHaveText(ready)
  if(kind==='tournament')await expect(shortcut).toBeVisible()
  const oldShortcut=kind==='tournament'?await shortcut.elementHandle():null
  await page.evaluate(()=>(window as unknown as {googleEventFixture:Fixture}).googleEventFixture.setWorkspaceAvailable(false))
  await restore.click()
  await expect(title).toHaveText(kind==='league'?'League purchase':'Tournament purchase')
  if(kind==='league')await expect(panel.locator('[data-league-status]')).toHaveText('Purchase details')
  else{
    await expect(shortcut).toBeHidden()
    await oldShortcut!.evaluate(button=>(button as HTMLButtonElement).click())
    expect((await page.evaluate(snapshot)).planReads).toBe(0)
  }
  expect(await panel.evaluate(dialog=>dialog.scrollWidth<=dialog.clientWidth+1)).toBe(true)
  await title.scrollIntoViewIfNeeded()
  await page.screenshot({path:info.outputPath('setup-'+kind+'-'+environment+'-recovery.png'),fullPage:true})
  await page.evaluate(()=>(window as unknown as {googleEventFixture:Fixture}).googleEventFixture.setWorkspaceAvailable(true))
  await restore.click();await expect(title).toHaveText(ready)
  if(kind==='tournament'){
    await shortcut.click()
    await expect.poll(async()=>(await page.evaluate(snapshot)).planReads).toBe(1)
    await page.getByRole('button',{name:'Back to tournament',exact:true}).click()
  }
  await page.evaluate(()=>(window as unknown as {googleEventFixture:Fixture}).googleEventFixture.refund())
  await expect(title).toHaveText(kind==='league'?'League purchase':'Tournament purchase')
  if(kind==='tournament'){
    await expect(shortcut).toBeHidden()
    await oldShortcut!.evaluate(button=>(button as HTMLButtonElement).click())
    expect((await page.evaluate(snapshot)).planReads).toBe(1)
  }
  expect(await page.evaluate(snapshot)).toMatchObject({purchases:1,secrets:0})
})
