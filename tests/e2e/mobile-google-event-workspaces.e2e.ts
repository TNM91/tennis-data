import { test,expect } from '@playwright/test'
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const origin='http://127.0.0.1:4259',prefix='/__google-events/'
let javascript='',stylesheet=''
test.beforeAll(async()=>{
  const result=await build({entryPoints:['tests/fixtures/mobile-google-event-workspaces.ts'],bundle:true,platform:'browser',format:'esm',outfile:'google-events.js',write:false,jsx:'automatic',loader:{'.module.css':'local-css'},alias:{'next/image':path.resolve('mobile/src/native-website-image.tsx'),'next/link':path.resolve('mobile/src/native-website-link.tsx')},define:{TIQ_FIRST_PARTY_BUILD:'true'},plugins:[{
    name:'synthetic-native-purchase-bridge',setup(builder){
      builder.onResolve({filter:/^@capacitor\/core$/},()=>({path:'capacitor',namespace:'fixture'}))
      builder.onResolve({filter:/native-auth-storage$/},()=>({path:'storage',namespace:'fixture'}))
      builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='storage'?
        'export const getNativeAuthStorage=()=>window.googleEventFixture.proofStorage':
        `export class WebPlugin{};export const Capacitor={getPlatform:()=>"android",isNativePlatform:()=>true,isPluginAvailable:()=>true};export const CapacitorHttp={};export const registerPlugin=()=>new Proxy({},{get:(_,key)=>(...args)=>window.googleEventFixture.store[key](...args)});`}))
    },
  }]})
  javascript=result.outputFiles.find(file=>file.path.endsWith('.js'))!.text;stylesheet=await readFile('mobile/src/style.css','utf8')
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
type Fixture={snapshot:()=>{purchases:number;checks:number;opened:unknown;lock:unknown;secrets:number};changed:()=>void;setWorkspaceAvailable:(available:boolean)=>void;refund:()=>void;switchOwner:()=>void}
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
