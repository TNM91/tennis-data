import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {local as loopbackOrigin} from './school-test-https'
import {checkSimulatorGateway,type Loopback} from './school-ios-https'
import {devices,webkit} from 'playwright'
import {expect} from 'vitest'
import * as family from '../../../app/api/mobile/family/route'

type Login={email:string;password:string}
const root='https://tennis.invalid'
const auth='https://family.invalid'
const types:Record<string,string>={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',
 jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml',woff2:'font/woff2'}

// Use the actual packaged web app. Change its network destinations in memory only.
// No native bridge, injected session, screen fixtures or remote requests.
type Approve=()=>Promise<()=>Promise<void>>
export async function checkFamilySignIn(send:typeof fetch,teen:Login,child:Login,approve:Approve){
 const project=process.env.TIQ_SCHOOL_IOS_SIM_DIR
 if(process.env.TIQ_SCHOOL_IOS_NATIVE==='1'&&!project)throw Error('Prepare the isolated simulator project before device testing')
 if(!project)return exercise('mobile/bundled/',send,teen,child,approve)
 if(!/^\.family-sim-[a-zA-Z0-9]{6}$/.test(project))throw Error('Expected the generated simulator folder name')
 const folder=join('mobile',project,'App','App','public')+'/'
 if(process.env.TIQ_SCHOOL_IOS_NATIVE==='1'){
  const {runSchoolSimulator}=await import('./school-ios-device')
  return runSchoolSimulator(folder,send,teen,child,approve)
 }
 await checkSimulatorGateway(send,call=>exercise(folder,send,teen,child,approve,call))
}
async function exercise(directory:string,send:typeof fetch,teen:Login,child:Login,approve:Approve,wire?:Loopback){
 const js=await readFile(directory+'app.js','utf8')
 const html=await readFile(directory+'index.html','utf8')
 if(!js.includes('data-apple-restore')||js.includes('data-google-restore')||!js.includes('Practice records hidden'))
  throw Error('Build the current full iOS app before testing')
 const project=html.match(/https:\/\/[a-z0-9]+\.supabase\.co/)?.[0]
 if(wire){
  if(project||!html.includes(loopbackOrigin)||!js.includes(loopbackOrigin+'/api/mobile/family')||!js.includes('sb_publishable_local'))
   throw Error('Expected isolated simulator assets')
 }else if(!project||!js.includes(project))throw Error('Expected one app sign-in origin')
 const local=(source:string)=>wire?source:source.replaceAll(project!,auth).replaceAll('https://www.tenaceiq.com',root)
 let connected=true,signIns=0,signOuts=0,offlineReads=0
 const unexpected:string[]=[]
 const browser=await webkit.launch()
 try{
  const context=await browser.newContext({...devices['iPhone 13'],serviceWorkers:'block'})
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),method=req.method()
   const headers=req.headers(),body=req.postData()??undefined
   const reply=async(response:Response)=>route.fulfill({status:response.status,contentType:'application/json',
    headers:{'access-control-allow-origin':root,'cache-control':'no-store'},body:await response.text()})
   if(wire&&url.origin===loopbackOrigin){
    if(!connected){if(url.pathname==='/api/mobile/family')offlineReads++;return route.abort()}
    const result=await wire(url.pathname+url.search,method,headers,body)
    if(result.ok&&method==='POST'&&url.searchParams.get('grant_type')==='password')signIns++
    if(result.ok&&method==='POST'&&url.pathname==='/auth/v1/logout')signOuts++
    return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:await result.text()})
   }
   if(!wire&&url.origin===auth&&['/auth/v1/token','/auth/v1/user','/auth/v1/logout'].includes(url.pathname)){
    if(method==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':root,
     'access-control-allow-methods':'POST,GET','access-control-allow-headers':headers['access-control-request-headers']??''}})
    if(!connected)return route.abort()
    const result=await send(url.href,{method,headers,body})
    if(result.ok&&url.searchParams.get('grant_type')==='password')signIns++
    if(result.ok&&url.pathname==='/auth/v1/logout')signOuts++
    return reply(result)
   }
   if(!wire&&url.href===root+'/api/mobile/family'&&(method==='GET'||method==='POST')){
    if(!connected){offlineReads++;return route.abort()}
    const handler=method==='GET'?family.GET:family.POST
    return reply(await handler(new Request(url,{method,headers,body})))
   }
   if(url.origin===root&&method==='GET'){
    if(url.pathname==='/')return route.fulfill({contentType:types.html,body:local(html)})
    if(url.pathname==='/app.js')return route.fulfill({contentType:types.js,body:local(js)})
    const type=types[url.pathname.split('.').pop()??'']
    if(type&&/^\/[a-z0-9_./-]+$/i.test(url.pathname)&&!url.pathname.includes('..'))
     return route.fulfill({contentType:type,path:directory+url.pathname.slice(1)})
   }
   unexpected.push(url.origin===root?'unexpected app request':'unexpected origin')
   return route.abort()
  })
  const page=await context.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror',()=>unexpected.push('unhandled app exception'))
  // Start observing before the first script runs on the offline restart. Keep
  // the flag through later reloads so a brief exposure cannot pass a final DOM check.
  const watchAccess=()=>page.addInitScript(()=>{
   const check=()=>{
    const forbidden='.app-navigation:not([hidden]),.family-link,[data-family],[data-school],[data-school-refresh]'
     +(sessionStorage.getItem('check-child')?', [data-progress], [data-private-links]':'')
    if(document.querySelector(forbidden))sessionStorage.setItem('unexpected-access','yes')
   }
   new MutationObserver(check).observe(document,{childList:true,attributes:true,subtree:true})
   check()
  })
  const show=async(selector:string)=>page.locator(selector).waitFor({state:'visible'})
  const tap=async(selector:string)=>page.locator(selector).tap()
  const login=async(profile:Login)=>{
   await tap('#welcome-signin')
   await page.locator('input[name=email]').fill(profile.email)
   await page.locator('input[name=password]').fill(profile.password)
   await tap('form button[type=submit]')
  }
  const restricted=async()=>{
   await show('[data-safety]')
   await show('[data-settings]')
   expect(await page.locator('.app-navigation:visible,[data-school]:visible,dialog.family-sheet[open]').count()).toBe(0)
  }
  const logout=async()=>{
   await tap('[data-logout]')
   await show('#welcome-signin')
   expect(await page.evaluate(()=>Object.keys(localStorage).some(key=>key.includes('auth-token')))).toBe(false)
  }
  await page.goto(root)
  await login(teen)
  await page.getByRole('heading',{name:'Solo drills'}).waitFor()
  await restricted()
  await tap('[data-family]')
  await tap('[data-approve]')
  await page.getByText('Waiting for guardian',{exact:true}).waitFor()
  expect(await page.locator('[data-school]').count()).toBe(0)
  const unlink=await approve()
  await tap('[data-refresh]')
  await tap('[data-school]')
  await show('[data-school-refresh]')
  console.info('iOS web bundle opened through the login form. Both approvals required for the dashboard.')
  await watchAccess()
  connected=false
  await page.reload()
  await show('[data-retry]')
  await restricted()
  expect(offlineReads).toBeGreaterThan(0)
  expect(await page.locator('[data-family]:visible').count()).toBe(0)
  await unlink()
  connected=true
  await tap('[data-retry]')
  await page.getByRole('heading',{name:'Solo drills'}).waitFor()
  await restricted()
  expect(await page.locator('[data-family]:visible').count()).toBe(0)
  expect(signIns).toBe(1)
  await logout()
  console.info('Offline reload withheld school access. Reconnecting after unlink restored only private drills.')
  await page.evaluate(()=>sessionStorage.setItem('check-child','yes'))
  await login(child)
  await page.getByRole('heading',{name:'Account help'}).waitFor()
  await restricted()
  expect(await page.locator('[data-family], [data-private-links], [data-progress]').count()).toBe(0)
  await page.reload()
  await page.getByRole('heading',{name:'Account help'}).waitFor()
  await restricted()
  await logout()
  await page.reload()
  await show('#welcome-signin')
  expect(await page.locator('.family-home,.app-navigation:visible').count()).toBe(0)
  expect(await page.evaluate(()=>[sessionStorage.getItem('check-child'),sessionStorage.getItem('unexpected-access')])).toEqual(['yes',null])
  expect([signIns,signOuts]).toEqual([2,2])
  expect(unexpected).toEqual([])
  if(wire)console.info('Generated simulator assets passed through the local HTTPS gateway using WebKit and a scoped Node TLS client.')
  console.info('Under-13 sign-in on the same profile retained safety and account options only. Logout survived reload.')
 }finally{await browser.close()}
}
