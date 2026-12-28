import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {_android,type Page} from 'playwright'
import {expect} from 'vitest'
import * as family from '../../../app/api/mobile/family/route'

import {serveLocalFamily,type Packet} from './school-test-https'
type Reply={status:number;text:string}
type Bridge={
 testTransport:(value:Packet)=>Promise<Reply>
 Capacitor:{isNativePlatform():boolean;isPluginAvailable:(name:string)=>boolean
   nativePromise:(plugin:string,action:string,options:Packet&{data?:object})=>Promise<unknown>}
}

// Never grant the APK network permission. Route only the test origins through Playwright.
// All storage, form submission, session restoration and navigation are handled by the app.
async function connect(page:Page,transport:Bridge['testTransport']){
 await page.exposeFunction('testTransport',transport)
 await page.evaluate(()=>{
  const w=window as unknown as Bridge
  const cap=w.Capacitor
  if(!cap.isNativePlatform()||!cap.isPluginAvailable('SecureStorage'))throw Error('Expected Android secure storage')
  const native=cap.nativePromise.bind(cap)
  cap.nativePromise=async(plugin,action,options)=>{
   if(plugin!=='CapacitorHttp')return native(plugin,action,options)
   const res=await w.testTransport({url:options.url,method:action.toUpperCase(),headers:options.headers,body:JSON.stringify(options.data)})
   return {status:res.status,data:JSON.parse(res.text),url:options.url,headers:{}}
  }
  window.fetch=async(input,init)=>{
   const req=new Request(input,init)
   const res=await w.testTransport({url:req.url,method:req.method,headers:Object.fromEntries(req.headers),body:req.body?await req.text():undefined})
   return new Response(res.text||null,{status:res.status,headers:{'Content-Type':'application/json'}})
  }
 })
}

export async function rehearseFamilyUpgrade(profile:{email:string;password:string},owner:string,send:typeof fetch){
 const tls=process.env.TIQ_ANDROID_TEST_TLS
 const network=!!process.env.TIQ_HTTPS_UPGRADE_DIR
 if(network&&(!tls||process.env.TIQ_OFFLINE_UPGRADE_DIR))throw Error('Choose a single test mode and supply the local test certificate')
 const pkg=network?'com.tenaceiq.familywire':'com.tenaceiq.familycheck'
 const dir=network?process.env.TIQ_HTTPS_UPGRADE_DIR!:process.env.TIQ_OFFLINE_UPGRADE_DIR!
 const serial=process.env.SCHOOLS_TEST_EMULATOR!
 if(!/^emulator-\d+$/.test(serial))throw Error('Use the temporary emulator')
 const adb=(...args:string[])=>execFileSync('adb.exe',['-s',serial,...args],{encoding:'utf8',windowsHide:true,timeout:35000})
 const inspect=(...args:string[])=>execFileSync(join(process.env.ANDROID_HOME!,'build-tools/36.0.0/aapt.exe'),args,
   {encoding:'utf8',windowsHide:true,timeout:15000})
 if(adb('emu','avd','name').split(/[\r\n]+/)[0]!=='TenAceIQ_Pixel6_API36')throw Error('Unexpected emulator')
 if(adb('shell','pm','list','packages',pkg).trim())throw Error('Start on a fresh disposable emulator')
 const counts={signIn:0,signOut:0}
 const bands:string[]=[]
 const transport=async(packet:Packet)=>{
  const u=new URL(packet.url)
  const headers=new Headers(packet.headers)
  let response:Response
  if(u.origin==='https://family.invalid'&&['/auth/v1/token','/auth/v1/user','/auth/v1/logout'].includes(u.pathname)){
   response=await send(packet.url,{headers,method:packet.method,body:packet.body})
   if(response.ok&&u.searchParams.get('grant_type')==='password')counts.signIn++
   if(response.ok&&u.pathname.endsWith('/logout'))counts.signOut++
  }else if(u.href==='https://tennis.invalid/api/mobile/family'&&['GET','POST'].includes(packet.method)){
   const route=packet.method==='POST'?family.POST:family.GET
   response=await route(new Request(u,{headers,method:packet.method,body:packet.body}))
   if(response.ok){
    const data=await response.clone().json()
    if(data.owner!==owner)throw Error('Wrong family account')
    bands.push(data.band)
   }
  }else throw Error('Unexpected offline transport request')
  return {text:await response.text(),status:response.status}
 }
 let versionLabel=''
 const launch=async(version?:478|480)=>{
  versionLabel=String(version??'cold start')
  if(version){
   const file=join(dir,'family-'+version+'.apk')
   const manifest=inspect('dump','badging',file)
   expect(manifest).toContain("package: name='"+pkg+"' versionCode='"+version+"'")
   expect(manifest.includes('android.permission.INTERNET')).toBe(network)
   if(network){
    const config=inspect('dump','xmltree',file,'AndroidManifest.xml')
    expect(config).toContain('android:networkSecurityConfig')
   }
   expect(adb('install','-r',file)).toContain('Success')
  }
  console.info(version?'Opening isolated Android test version '+version:'Checking signed-out cold start')
  expect(adb('shell','am','start','-W','-S','-n',pkg+'/.MainActivity')).toContain('Status: ok')
 }
 const open=async(fn:(page:Page)=>Promise<void>)=>{
  const devices=await _android.devices({omitDriverInstall:true})
  try{
   const device=devices.find(item=>item.serial()===serial)
   if(!device)throw Error('No temporary Android emulator')
   const view=await device.webView({pkg},{timeout:20000})
   const page=await view.page()
   page.setDefaultTimeout(17500)
   page.on('dialog',dialog=>dialog.dismiss())
   try{await fn(page)}catch(error){
    console.info('Android step failed',versionLabel,{...counts,familyResponses:bands.length})
    throw error
   }
   expect(await page.evaluate(()=>Object.keys(localStorage).some(key=>key.includes('auth-token')))).toBe(false)
  }finally{await Promise.all(devices.map(device=>device.close()))}
 }
 const privateOnly=async(page:Page)=>{
  await page.getByRole('heading',{name:'Solo drills'}).waitFor()
  expect(await page.locator('.app-navigation:visible').count()).toBe(0)
  await page.locator('button[data-safety]').waitFor()
  await page.locator('button[data-settings]').waitFor()
 }
 const run=async(disconnect:()=>void,reconnect:()=>void)=>{
  await launch(478)
  await open(async page=>{
   await page.locator('#welcome-signin').waitFor()
   if(!network)await connect(page,transport)
   await page.locator('#welcome-signin').click()
   await page.locator('input[name=email]').fill(profile.email)
   await page.locator('input[name=password]').fill(profile.password)
   await page.locator('form button[type=submit]').click()
   await page.locator('input[name=band][value=teen]').check()
   await page.locator('.family-home form button[type=submit]').click()
   await privateOnly(page)
   expect(bands).toContain('teen')
  })
  disconnect()
  await launch(480)
  await open(async page=>{
   // No transport is available on the first launch after the upgrade.
   await page.locator('[data-retry]').waitFor()
   await page.getByText('Check your connection',{exact:true}).waitFor()
   expect(await page.locator('.app-navigation:visible, [data-family]:visible, [data-school]:visible').count()).toBe(0)
   const prior=bands.length
   if(network)reconnect()
   else await connect(page,transport)
   await page.locator('[data-retry]').click()
   await privateOnly(page)
   expect(bands.slice(prior)).toContain('teen')
   expect(counts.signIn).toBe(1)
   await page.locator('[data-logout]').click()
   await page.locator('#welcome-signin').waitFor()
   expect(counts.signOut).toBe(1)
  })
  await launch()
  await open(async page=>{
   await page.locator('#welcome-signin').waitFor()
   expect(await page.locator('.family-home,.app-navigation:visible').count()).toBe(0)
  })
 }
 if(network)await serveLocalFamily(tls!,adb,transport,run)
 else await run(()=>{},()=>{})
}
