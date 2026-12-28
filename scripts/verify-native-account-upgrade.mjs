// Run after building the native shell. Use the real platform adapters with
// synthetic sign-in, family answers, store transports and no network requests.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'
import {webkit,chromium} from 'playwright'
import {nativeMembershipAdapter} from '../mobile/scripts/native-membership-adapter.mjs'

const origin='http://127.0.0.1:4283'
const shell=await readFile('mobile/bundled/index.html','utf8')
const fixture=name=>({path:resolve('tests/fixtures/'+name+'.ts')})
function syntheticStore(android){
 const products=[{id:'com.tenaceiq.app.pro.monthly'}]
 const status=android?{googlePurchases:1,environment:'Test',ownerId:'11111111-1111-4111-8111-111111111111',
  accountId:'a'.repeat(64),active:false,otherAccess:false,manageRequired:false}
  :{applePurchases:1,environment:'Sandbox',webAccess:false,activeProductId:null}
 return `
  const calls=window.storeCalls=[]
  const account=${JSON.stringify({...status,products,ok:true,enabled:true,canPurchase:true})}
  if(account.googlePurchases&&window.pairedTestOwner)account.ownerId=window.pairedTestOwner
  export const Capacitor={getPlatform:()=>${JSON.stringify(android?'android':'ios')},isPluginAvailable:()=>true}
  export const CapacitorHttp={get:async()=>{calls.push('context');return {status:200,
   data:account}}}
  export const registerPlugin=()=>({
   addListener:async()=>({remove:async()=>{}}),
   environment:async()=>({environment:'Sandbox'}),
   pending:async()=>{calls.push('pending');return {transactions:[]}},
   restore:async()=>{calls.push('restore');return {transactions:[]}},
   manage:async()=>{calls.push('manage')},
   purchase:async()=>{calls.push('purchase');throw Error('Unexpected purchase')},
   products:async()=>{calls.push('products');return {products:[]}}
  })`
}
async function bundle(android){
 const result=await build({entryPoints:['tests/fixtures/mobile-navigation.ts'],bundle:true,platform:'browser',
  format:'esm',outfile:'fixture.js',write:false,jsx:'automatic',define:{TIQ_FIRST_PARTY_BUILD:'true'},
  loader:{'.module.css':'local-css'},alias:{'next/image':resolve('mobile/src/native-website-image.tsx'),
   'next/link':resolve('mobile/src/native-website-link.tsx')},
  plugins:[nativeMembershipAdapter(android),{name:'offline-upgrade',setup(b){
   b.onResolve({filter:/^@capacitor\/core$/},({importer})=>/(apple-purchases|google-play-purchases|google-play-fulfillment)\.ts$/.test(importer)?{path:'store',namespace:'fixture'}:undefined)
   b.onLoad({filter:/^store$/,namespace:'fixture'},()=>({contents:syntheticStore(android)}))
   b.onResolve({filter:/^@supabase\/supabase-js$/},()=>fixture('mobile-navigation-client'))
   b.onResolve({filter:/^@capacitor\/app$/},()=>fixture('mobile-navigation-app'))
   b.onResolve({filter:/^\.\/native-push$/},({importer})=>importer.endsWith('main.ts')?fixture('mobile-native-coach-alerts'):undefined)
   b.onResolve({filter:/\/lib\/native-auth-storage$/},({importer})=>/(team-score-drafts|player-chats-view)\.ts$/.test(importer)?fixture('mobile-native-draft-storage'):undefined)
  }}]})
 return ext=>result.outputFiles.find(file=>file.path.endsWith(ext)).text
}
export async function upgradePageLoader(android){
 const asset=await bundle(android)
 return async page=>{
  await page.route('**/*',route=>{
   const url=new URL(route.request().url())
   if(url.origin!==origin)return route.abort()
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:shell})
   if(url.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:asset('.js')})
   if(/^\/[\w-]+\.css$/.test(url.pathname))return route.fulfill({contentType:'text/css',
    ...(url.pathname==='/app.css'?{body:asset('.css')}:{path:'mobile/bundled'+url.pathname})})
   return route.abort()
  })
  return origin
 }
}
async function check(android){
 const load=await upgradePageLoader(android)
 const browser=await (android?chromium:webkit).launch()
 const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:360,height:790},serviceWorkers:'block'})
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 page.setDefaultTimeout(4800)
 const store=android?'google':'apple'
 try{
  await load(page)
  const age=async choice=>{
   await page.goto(origin+'/?age=unknown')
   await page.getByText('What’s your age range?').waitFor()
   await page.locator('.app-navigation').waitFor({state:'hidden'})
   if(!choice)return page.getByRole('button',{name:'Decide later'}).click()
   await page.getByLabel(choice,{exact:true}).check()
   await page.getByRole('button',{name:'Continue',exact:true}).click()
  }
  await age()
  await page.locator('[data-settings]').click()
  const button=action=>page.locator('[data-'+store+'-'+action+']')
  await button('restore').waitFor({state:'attached'})
  await button('restore').waitFor()
  assert.deepEqual(await page.evaluate(()=>window.storeCalls),['context'])
  assert.equal(await button('buy').count(),0)
  await button('restore').click()
  await page.waitForFunction(action=>window.storeCalls.includes(action),android?'pending':'restore')
  await button('manage').click()
  await page.waitForFunction(()=>window.storeCalls.includes('manage'))
  await page.locator('[data-delete]').waitFor()
  assert.equal(await page.locator('[data-account-link="support"]:visible').count()>0,true)
  assert.equal(await page.evaluate(()=>window.storeCalls.some(action=>['purchase','products'].includes(action))),false)
  await page.goto(origin+'/?age=offline')
  await page.getByRole('heading',{name:'Check your connection'}).waitFor()
  await page.locator('.app-navigation').waitFor({state:'hidden'})
  await page.locator('[data-settings]').waitFor()
  assert.equal(await page.evaluate(()=>window.familyFixture.coachReads),0)
  for(const [label,title] of [['13–17','Your practice'],['Under 13','Account help']]){
   await age(label)
   await page.getByRole('heading',{name:title,exact:true}).waitFor()
   await page.locator('.app-navigation').waitFor({state:'hidden'})
   await page.locator('[data-settings]').waitFor()
   assert.equal(await page.evaluate(()=>window.familyFixture.coachReads),0)
   await page.locator('[data-settings]').click()
   await button('manage').waitFor()
   assert.equal(await button('buy').count(),0)
   assert.deepEqual(await page.evaluate(()=>window.storeCalls),['context'])
  }
  await age('18 or older')
  await page.locator('.app-navigation').waitFor()
  await page.evaluate(()=>{window.familyFixture.band='teen';window.refreshNavigationSession()})
  await page.getByRole('heading',{name:'Your practice',exact:true}).waitFor()
  await page.locator('.app-navigation').waitFor({state:'hidden'})
  assert.deepEqual(errors,[])
  console.log(store+' passed deferred choice, management, age decisions and loss of access')
 }catch(error){
  console.error(store,errors,await page.evaluate(()=>window.storeCalls),(await page.locator('body').innerText()).slice(-650))
  throw error
 }finally{await browser.close()}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 for(const android of [true,false])await check(android)
}
