import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import {webkit,_android,devices as profiles,type AndroidDevice,type Page} from 'playwright'
import {expect} from 'vitest'
import {cues,drillReplies,drillReports,medals} from '../../school-practice'
import type {Journey} from './guardian-device-journey'
import * as family from '../../../app/api/mobile/family/route'
import * as safety from '../../../app/api/admin/team-chat/schools/route'
import * as setup from '../../../app/api/admin/schools/route'

const familyBundle=`
 import {openFamily,readFamily} from './mobile/src/family-access'
 import {attachGuardianPhone} from './mobile/src/guardian-phone'
 import {loadWorkspaces,saveWorkspaces,workspaceState,watchWorkspaces} from './mobile/src/workspaces'
 import {switchHeader} from './mobile/src/workspace-menu'
 window.openAccount=async (id,token,_setup,alertScope)=>{
  const session={user:{id},access_token:token}
  const client={auth:{getSession:async()=>({data:{session}})}}
  const phones=new Set()
  attachGuardianPhone(client,async(owner,action,scope,choices)=>{
   if(window.localPhoneSettings)return window.localPhoneSettings(owner,action,scope,choices)
   if(owner!==id)throw Error()
   if(action==='enable')phones.add(scope)
   if(action==='disable')phones.delete(scope)
   return {scope,enabled:phones.has(scope)}
  })
  await loadWorkspaces(id,await readFamily(session))
  const brand=document.createElement('span')
  const brandHost=document.createElement('div')
  brandHost.append(brand)
  const render=()=>switchHeader(brand,id,()=>{})
  watchWorkspaces(render)
  render()
  window.hasFamilyAlert=()=>!!brandHost.querySelector('[data-family-alert]')
  window.mute=quiet=>{
   const {visible,prefs}=workspaceState(id)
   return saveWorkspaces(id,{...prefs,quiet:quiet?visible.map(s=>s.id):[]})
  }
  openFamily(client,id,()=>true,document.querySelector('button'),alertScope,undefined,undefined,!!alertScope)
 }
`
const adminBundle=`
 import {createRoot} from 'react-dom/client'
 import {SchoolSafety} from './app/admin/school-safety/SchoolSafety'
 import {SchoolSetup} from './app/admin/schools/SchoolSetup'
 window.openAccount=(_id,token,setup)=>createRoot(document.getElementById('review')).render(setup?<SchoolSetup token={token}/>:<SchoolSafety token={token}/>)
`
async function bundle(contents:string){
 const result=await build({
  bundle:true,write:false,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},
  plugins:[{name:'local-family-transport',setup(b){
   b.onResolve({filter:/^@capacitor\/core$/},args=>args.importer.endsWith('family-access.ts')?
    {path:'family',namespace:'local'}:undefined)
   b.onLoad({filter:/^family$/,namespace:'local'},()=>({contents:`
    const send=async({url,data,headers})=>{
     if(new URL(url).pathname!=='/api/mobile/family')throw Error('Unexpected mobile endpoint')
     if(window.offlineSchoolFamily)return window.offlineSchoolFamily(headers,data)
     const r=await fetch('/api/mobile/family',{method:data?'POST':'GET',headers,body:JSON.stringify(data)})
     return {status:r.status,data:await r.json()}
    }
    export const CapacitorHttp={get:send,post:send}`}))
  }}],
  outfile:'review.js',tsconfig:'tsconfig.json',stdin:{resolveDir:process.cwd(),loader:'tsx',contents},
 })
 return {js:result.outputFiles.find(f=>f.path.endsWith('.js'))!.text,css:result.outputFiles.find(f=>f.path.endsWith('.css'))?.text}
}
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const click=(page:Page,selector:string)=>page.locator(selector).click()
const visible=(page:Page,selector:string)=>page.locator(selector).waitFor({state:'visible'})
const protectedControls='.family-link,[data-school],[data-end],[data-approve],form,.school-board,[data-drill-card],.drill-event'
async function changeVisibility(page:Page,hidden:boolean){
 // WebKit has no Android task switcher. Simulate only the visibility event.
 await page.evaluate(hide=>{
  Object.defineProperty(document,'visibilityState',{configurable:true,value:hide?'hidden':'visible'})
  Object.defineProperty(document,'hidden',{configurable:true,value:hide})
  document.dispatchEvent(new Event('visibilitychange'))
 },hidden)
 if(hidden){
  const sheet=page.locator('dialog.family-sheet[open]')
  expect(await sheet.count()).toBe(1)
  expect(await sheet.locator(protectedControls).count()).toBe(0)
 }
}
type FamilyBridge=(headers:Record<string,string>,data?:object)=>Promise<unknown>
type TaskProbe={offlineSchoolFamily:FamilyBridge;resumeSchoolFamily:FamilyBridge;releaseRead:()=>void;states:string[]}
async function backgroundAthlete(page:Page,android:AndroidDevice|undefined,devices:AndroidDevice[],bridge:FamilyBridge){
 if(!android){
  await changeVisibility(page,true)
  return async()=>{await changeVisibility(page,false);return page}
 }
 // Playwright holds the WebView in the foreground while attached. Leave the
 // app running, buffer only the offline transport and observe real task events.
 await page.evaluate(selector=>{
  const probe=window as unknown as TaskProbe
  probe.states=[]
  document.addEventListener('visibilitychange',()=>{
   const sheet=document.querySelector('dialog.family-sheet[open]')
   probe.states.push(!sheet||sheet.querySelector(selector)?'unprotected':document.visibilityState)
  })
  const ready=new Promise<void>(resolve=>{probe.releaseRead=resolve})
  probe.offlineSchoolFamily=async(headers,data)=>{await ready;return probe.resumeSchoolFamily(headers,data)}
 },protectedControls)
 const serial=android.serial()
 await android.close()
 devices.splice(devices.indexOf(android),1)
 const connected=await _android.devices({omitDriverInstall:true})
 devices.push(...connected)
 const task=connected.find(d=>d.serial()===serial)
 if(!task)throw Error('Expected the same school test emulator')
 await task.shell('input keyevent KEYCODE_HOME')
 await expect.poll(async()=>(await task.shell('dumpsys window')).toString().match(/mCurrentFocus=.*$/m)?.[0],
  {timeout:10000}).toMatch(/launcher/i)
 return async()=>{
  const launch=await task.shell('am start -W --activity-single-top -n com.tenaceiq.schoolprobe/.TestView')
  expect(launch.toString()).toContain('Status: ok')
  const resumed=await (await task.webView({pkg:'com.tenaceiq.schoolprobe'},{timeout:10000})).page()
  expect(resumed.url()).toBe('https://tennis.invalid/')
  resumed.setDefaultTimeout(18000)
  await resumed.exposeFunction('resumeSchoolFamily',bridge)
  expect(await resumed.evaluate(()=>(window as unknown as TaskProbe).states)).toEqual(['hidden','visible'])
  await resumed.evaluate(()=>(window as unknown as TaskProbe).releaseRead())
  return resumed
 }
}
type TestPrompt='help'|'done'|'serve'
const confirmations={
 help:['Need help','coach and linked guardians'],
 done:['Completed','coach and linked guardians'],
 serve:['Choose Serve for your family?','You can vote once.'],
}
async function androidDialog(device:AndroidDevice,prompt:TestPrompt){
 const dump=await device.shell('uiautomator dump /data/local/tmp/tiq-test.xml')
 if(!dump.toString().includes('dumped to'))return undefined
 const tree=(await device.shell('cat /data/local/tmp/tiq-test.xml')).toString()
 if(!tree.includes('package="com.tenaceiq.schoolprobe"'))throw Error('Test shell is not active')
 const ok=tree.match(/<node [^>]*resource-id="android:id\/button1"[^>]*>/)?.[0]
 if(!ok)return null
 if(!confirmations[prompt].every(part=>tree.includes(part))||
    !ok.includes('package="com.tenaceiq.schoolprobe"')||!ok.includes('text="OK"'))throw Error('Unexpected test confirmation')
 const bounds=ok.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
 if(!bounds)throw Error('Confirmation button unavailable')
 const [left,top,right,bottom]=bounds.slice(1).map(Number)
 return {x:Math.floor((left+right)/2),y:Math.floor((top+bottom)/2)}
}
async function confirmTestChoice(teen:Page,android:AndroidDevice|undefined,prompt:TestPrompt){
 const selector=prompt==='serve'?'[data-vote=serve]':'[data-report='+prompt+']'
 if(!android)return click(teen,selector)
 // The WebView dialog event can precede the Android system sheet. Wait for
 // the verified native button, tap exactly once, then verify dismissal.
 const accept=teen.waitForEvent('dialog').then(async confirmation=>{
  expect(confirmation.type()).toBe('confirm')
  for(const part of confirmations[prompt])expect(confirmation.message()).toContain(part)
  for(let i=0;i<3;i++){
   const ok=await androidDialog(android,prompt)
   if(ok){await android.shell(`input tap ${ok.x} ${ok.y}`);return}
  }
  throw Error('No Android confirmation')
 })
 await Promise.all([accept,click(teen,selector)])
 for(let i=0;i<3;i++)if(await androidDialog(android,prompt)===null)return
 throw Error('Android confirmation did not close')
}
async function fits(page:Page){
 const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog,.family-home,.school-board')]
   .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth-el.clientWidth]))
 expect(overflow).toEqual([])
}

type Scenario={phone?:Journey;beforeReview?:()=>Promise<void>;accessToken?:(who:string)=>string;operator?:string;coach:string;guardian:string;athlete:string;primary:string;backup?:string;email:(member:string)=>string;startPractice:()=>Promise<void>}
export async function rehearseScreens({coach,guardian,athlete,primary,backup,email,startPractice,operator,accessToken,beforeReview,phone:journey}:Scenario){
 const lesson=!!operator
 const completed=process.env.TIQ_COACH_COMPLETED==='1'
 const report=completed?'done':'help'
 const expectedReply=completed?drillReplies.credit:lesson?'Let’s review this drill at your next lesson.':drillReplies.demo
 const task=completed?'Review check-in':'Demo requested'
 const capture=async(page:Page,selector:string,label:string)=>{
  await visible(page,selector)
  await fits(page)
  const base=process.env.FAMILY_CENTER_CAPTURE
  if(!base)return
  await page.locator(selector).first().evaluate(node=>node.closest('.family-panel,.fc-center,.family-brief,.family-directory')?.scrollIntoView({block:'start'}))
  await page.screenshot({scale:'css',path:base+'-'+(lesson?'lesson-':'team-')+label+'.png'})
 }
 const mobile=await bundle(familyBundle),admin=await bundle(adminBundle)
 const root='.next/mobile-first-party-preview/'
 const html=await readFile(root+'index.html','utf8')
 const sheets=Array.from(html.matchAll(/href="\.\/([a-z-]+\.css)"/g),m=>m[1])
 expect(sheets).toContain('premium-surfaces.css')
 const css=await Promise.all(sheets.map(name=>readFile(root+name,'utf8')))
 const failures:string[]=[]
 const serial=process.env.SCHOOLS_TEST_EMULATOR
 if(serial&&!/^emulator-\d+$/.test(serial))throw Error('Use a test emulator')
 const browser=await webkit.launch({headless:true})
 const devices:Awaited<ReturnType<typeof _android.devices>>=[]
 try{
  if(serial)devices.push(...await _android.devices({omitDriverInstall:true}))
  const android=devices.find(d=>d.serial()===serial)
  if(serial&&!android)throw Error('Expected the local Schools test emulator')
  const athleteBridge:FamilyBridge=async(headers,data)=>{
   if(new Headers(headers).get('authorization')!=='Bearer '+(accessToken?accessToken(athlete):athlete))throw Error('Wrong athlete session')
   const response=await (data?family.POST:family.GET)(new Request('https://tennis.invalid/api/mobile/family',{
    method:data?'POST':'GET',headers,body:JSON.stringify(data),
   }))
   return {status:response.status,data:await response.json()}
  }
  async function device(who:string,width:number,beforeFamilyRead?:()=>Promise<void>,alertScope=''){
   const token=accessToken?accessToken(who):who
   const phone=who===athlete&&android?await android.webView({pkg:'com.tenaceiq.schoolprobe'},{timeout:8000}):null
   const profile=process.env.SCHOOLS_IPHONE==='1'&&width<=390?
    profiles[width===320?'iPhone SE':width===375?'iPhone SE (3rd gen)':'iPhone 13']:undefined
   const page=phone?await phone.page():await browser.newPage({...(profile??{viewport:{width,height:844}}),timezoneId:'UTC',serviceWorkers:'block'})
   if(phone){
    expect(page.url()).toBe('https://tennis.invalid/')
    // Start each simulated family in the original offline WebView document.
    await page.reload({waitUntil:'domcontentloaded'})
   }
   page.setDefaultTimeout(phone?18000:12000)
   if(!phone&&!android&&who!==operator&&who!==primary&&who!==backup)await page.clock.install()
   // CDP accept alone can leave the Android system dialog over the app.
   if(phone)page.on('dialog',()=>{})
   else page.on('dialog',dialog=>dialog.accept())
   page.on('pageerror',err=>failures.push(err.message))
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url())
    if(url.origin!=='https://tennis.invalid')return route.abort()
    if(url.pathname==='/brand/tennis/honors-v2.webp'&&req.method()==='GET')
     return route.fulfill({contentType:'image/webp',path:'public/brand/tennis/honors-v2.webp'})
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><button>Family links</button><main id="review"></main></body></html>'})
    const api=url.pathname==='/api/mobile/family'?family:url.pathname==='/api/admin/team-chat/schools'?safety:
      url.pathname==='/api/admin/schools'?setup:null
    if(!api)return route.abort()
    const headers=req.headers()
    if(headers.authorization!=='Bearer '+token){failures.push('Wrong user');return route.abort()}
    const handler=req.method()==='POST'?api.POST:'GET' in api?api.GET:null
    if(!handler){failures.push('Unexpected method');return route.abort()}
    const response=await handler(new Request(req.url(),{
     method:req.method(),headers,body:req.postData()??undefined,
    }))
    if(api===family&&req.method()==='GET')await beforeFamilyRead?.()
    return route.fulfill({status:response.status,contentType:'application/json',body:await response.text()})
   })
   if(!phone){
    await page.goto('https://tennis.invalid/')
    if(profile){
     await page.evaluate(()=>document.addEventListener('touchstart',event=>{
      if(event.touches.length)document.documentElement.dataset.touch='on'
     },{once:true,passive:true}))
     await button(page,'Family links').tap()
     expect(await page.evaluate(()=>[innerWidth,document.documentElement.dataset.touch])).toEqual([width,'on'])
    }
   }
   else{
    // The emulator shell has no INTERNET permission. Forward only this
    // synthetic athlete's family requests directly to the same local route.
    expect(await page.locator('main#review').count()).toBe(1)
    await page.exposeFunction('offlineSchoolFamily',athleteBridge)
   }
   const isAdmin=who===primary||who===backup||who===operator
   for(const content of isAdmin?[admin.css!]:[...css,...(mobile.css?[mobile.css]:[])])await page.addStyleTag({content})
   await page.addScriptTag({content:isAdmin?admin.js:mobile.js})
   if(journey&&who===guardian)await page.exposeFunction('localPhoneSettings',journey.settings)
   await page.evaluate(({id,token,setup,alertScope})=>(window as unknown as {openAccount:(id:string,token:string,setup:boolean,scope:string)=>Promise<void>})
    .openAccount(id,token,setup,alertScope),{id:who,token,setup:who===operator,alertScope})
   return page
  }

  if(operator){
   const manager=await device(operator,1024)
   await button(manager,'Open school setup').click()
   // Start entering the ID as soon as the form is mounted, before the next paint.
   await manager.evaluate(()=>{
    const observer=new MutationObserver(()=>{
     const input=document.querySelector<HTMLInputElement>('input[name=school]')
     if(!input)return
     observer.disconnect()
     input.focus()
    })
    observer.observe(document.body,{childList:true,subtree:true})
   })
   await button(manager,'Set up supervised lessons').click()
   const instructor=manager.locator('input[name=school]')
   await instructor.waitFor()
   await manager.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>done())))
   expect(await instructor.evaluate(field=>document.activeElement===field),'Instructor ID retained focus').toBe(true)
   const values={school:'IC-TOPSPIN',label:'Topspin Tennis',email:email(coach),athlete:email(athlete),guardian:email(guardian),
    until:new Date(Date.now()+90*86400000).toISOString().slice(0,16)}
   for(const [key,value] of Object.entries(values))await manager.locator('input[name='+key+']').fill(value)
   await manager.locator('select[name=method]').selectOption('verifiedRecords')
   for(const key of ['ages','relationship','confirmed'])await manager.locator('input[name='+key+']').check()
   // Separate browser validation, lesson creation and catalog refresh failures.
   // Keep authorization, verification details and all field values out of logs.
   expect(await manager.locator('form :invalid').evaluateAll(fields=>fields.map(field=>field.getAttribute('name')))).toEqual([])
   const [created]=await Promise.all([
    manager.waitForResponse(res=>new URL(res.url()).pathname==='/api/admin/schools'),
    manager.locator('form button[type=submit]').click(),
   ])
   expect(created.status(),'Lesson setup response').toBe(200)
   await manager.getByText('Topspin Tennis',{exact:true}).or(manager.getByRole('alert')).first().waitFor()
   expect(await manager.getByRole('alert').allTextContents(),'Lesson catalog refresh').toEqual([])
   await manager.getByText('Topspin Tennis',{exact:true}).waitFor()
   await button(manager,'Manage coaches').click()
   await manager.getByText('Lessons · Topspin Tennis',{exact:true}).first().waitFor()
   expect(await button(manager,'Authorize coach').count()).toBe(0)
   await manager.close()
  }
  const staff=await device(coach,390)
  if(!lesson){
   await staff.locator('input[name=athlete]').fill(email(athlete))
   await staff.locator('input[name=guardian]').fill(email(guardian))
   await staff.locator('form input[type=checkbox]').check()
   await button(staff,'Request approvals').click()
   await staff.getByText('Waiting for athlete',{exact:true}).waitFor()
  }
  const parent=await device(guardian,375)
  await click(staff,'[data-dir-filter=pending]')
  await visible(staff,'.family-link[data-id]')
  expect(await staff.locator('[data-dir-open]').count()).toBe(0)
  await click(staff,'[data-dir-filter=linked]')
  expect(await staff.locator('.family-link[data-id]:visible').count()).toBe(0)
  await visible(parent,'[data-refresh]')
  expect(await parent.locator('[data-approve]').count()).toBe(0)
  let teen=await device(athlete,320)
  await capture(teen,'[data-approve]','athlete-review')
  await button(teen,'Approve guardian').click()
  await teen.getByText('Waiting for guardian',{exact:true}).waitFor()
  await capture(teen,'.family-steps','waiting')
  expect(await teen.locator('[data-school]').count()).toBe(0)
  await click(parent,'[data-refresh]')
  await capture(parent,'[data-approve]','guardian-review')
  expect(await parent.locator('[data-review-access]').count()).toBe(0)
  await button(parent,'Confirm guardianship').click()
  await capture(parent,'[data-review-access]','linked')
  await click(parent,'[data-review-access]')
  await visible(parent,'[data-page=access][aria-current=page]')
  await visible(parent,'[data-sharing]')
  expect(await parent.locator('[data-sharing]').innerText()).toBe('Allow practice records')
  await click(parent,'[data-links]')
  await visible(parent,'[data-school]')
  await click(parent,'[data-school]')
  await visible(parent,'.family-brief')
  expect(await parent.locator('[data-dir-query]').count()).toBe(0)
  await click(parent,'[data-brief-access]')
  await click(parent,'[data-sharing]')
  await button(parent,'Stop sharing practice records').waitFor()
  await capture(parent,'[data-center-safety]','safety')
  const accent=parent.locator('.ws-dock .tiq-feature-icon__badge').first()
  expect((await accent.boundingBox())?.width).toBeLessThanOrEqual(10)
  expect(await parent.locator('[data-team-permission]').count()).toBe(lesson?0:1)
  await click(staff,'[data-refresh]')
  await click(staff,'[data-dir-filter=linked]')
  await visible(staff,'[data-dir-open]')
  await staff.locator('[data-dir-query]').fill('no unrelated family should appear')
  expect(await staff.locator('[data-dir-open]:visible').count()).toBe(0)
  await staff.locator('[data-dir-query]').fill('')
  await capture(staff,'[data-dir-query]','directory')
  await click(staff,'[data-dir-open]')
  if(lesson){
   await visible(staff,'[data-school-refresh]')
   expect(await staff.locator('[data-page=updates],[data-page=season],[data-season]').count()).toBe(0)
  }else{
   await click(parent,'[data-team-permission]')
   await button(parent,'Stop athlete voting').waitFor()
   await click(staff,'[data-page=updates]')
   await staff.getByText('Ask the team',{exact:true}).click()
   await click(staff,'[data-question=focus]')
   await visible(staff,'[data-end-question]')
   await click(staff,'[data-page=schedule]')
  }
  await staff.getByText(lesson?'Schedule a lesson':'Add an event',{exact:true}).click()
  await staff.locator('input[name=topic][value=practice]').check()
  await staff.locator('input[name=starts]').fill(new Date(Date.now()+86400000).toISOString().slice(0,16))
  await button(staff,'Add to schedule').click()
  await visible(staff,'[data-practice]')
  await click(parent,'[data-page=schedule]')
  await capture(parent,'[data-brief-post]','dashboard')
  await click(parent,'[data-brief-post]')
  await visible(parent,'[data-post]:focus')
  if(!android){
   const hasNotice=()=>parent.evaluate(()=>(window as unknown as {hasFamilyAlert:()=>boolean}).hasFamilyAlert())
   expect(await hasNotice()).toBe(true)
   await click(parent,'[data-answer=going]')
   await visible(parent,'[data-answer=going][aria-pressed=true]')
   expect(await hasNotice()).toBe(false)
   await click(staff,'[data-withdraw]')
   await visible(staff,'[data-post].is-off')
   await click(parent,'[data-school-refresh]')
   await visible(parent,'[data-cancel-seen]')
   expect(await hasNotice()).toBe(true)
   await click(parent,'[data-brief-post]')
   await visible(parent,'[data-post].is-off:focus')
   await click(parent,'[data-cancel-seen]')
   await parent.getByText('Cancellation seen',{exact:true}).waitFor()
   expect(await hasNotice()).toBe(false)
   expect(await parent.locator('[data-cancel-seen],[data-answer]').count()).toBe(0)
   await staff.getByText(lesson?'Schedule a lesson':'Add an event',{exact:true}).click()
   await staff.locator('input[name=topic][value=practice]').check()
   await staff.locator('input[name=starts]').fill(new Date(Date.now()+172800000).toISOString().slice(0,16))
   await button(staff,'Add to schedule').click()
   await visible(staff,'[data-practice]')
  }
  await click(parent,'[data-page=access]')
  await visible(parent,'[data-center-safety]')
  await startPractice()
  await click(staff,'[data-school-refresh]')
  await click(staff,'.school-recent summary')
  await click(staff,'.school-recent [data-practice]')
  if(lesson){
   expect(await staff.locator('select[name=courts]').inputValue()).toBe('1')
   expect(await staff.locator('select[name=minutes]').inputValue()).toBe('60')
   await button(staff,'Save lesson plan').click()
   await staff.getByText('Lesson plan saved.',{exact:true}).waitFor()
  }
  await staff.locator('[name=attendance]').selectOption('present')
  await staff.locator('[name=drill]').selectOption('wall-rally-rhythm')
  await button(staff,'Save player update').click()
  await visible(staff,'[data-roll-status]')

  await click(teen,'[data-refresh]')
  await click(teen,'[data-school]')
  if(!lesson){
   await capture(teen,'[data-vote=serve]','vote')
   await confirmTestChoice(teen,android,'serve')
   await teen.getByText('Your family vote is in.',{exact:true}).waitFor()
  }
  await click(teen,'.school-recent summary')
  await click(teen,'.school-recent [data-practice]')
  await visible(teen,'[data-drill-card]')
  if(lesson)expect(await teen.locator('[data-drill-card]').innerText()).not.toMatch(/school coach/i)
  expect(await teen.locator('[data-report]').count()).toBe(0)
  await click(parent,'[data-center-safety]')
  await visible(parent,'[data-decision=on]')
  await capture(parent,'.guardian-week','approval')
  await click(parent,'[data-player-report] > summary')
  await visible(parent,'[data-player-report] dd:has-text("1/1")')
  expect(await parent.locator('[data-player-report]').innerText()).toContain('Wall Rally Rhythm')
  await capture(parent,'[data-player-report]','progress')
  await click(parent,'[data-player-report] > summary')
  expect(await parent.locator('.gw-stats dd').allTextContents()).toEqual(['1','0','0'])
  expect(await parent.locator('[data-review]').textContent()).toContain('Review · 1')
  await click(parent,'[data-family-notifications] > summary')
  await visible(parent,'[data-topic=approvals]')
  await click(parent,'[data-guardian-phone] > summary')
  const contrast=async(action:string)=>{
   const style=await parent.locator(`[data-phone-action=${action}]`).evaluate(button=>{
    const css=getComputedStyle(button)
    return [css.color,css.backgroundColor]
   })
   expect(style).toEqual(action==='enable'?['rgb(8, 28, 56)','rgb(185, 237, 83)']:['rgb(234, 244, 255)','rgb(16, 40, 74)'])
  }
  await contrast('enable')
  await button(parent,'Turn on phone alerts').click()
  await visible(parent,'[data-phone-state]:has-text("Alerts are on")')
  await contrast('disable')
  await parent.locator('[data-guardian-phone]').evaluate(el=>el.scrollIntoView({block:'center'}))
  await capture(parent,'[data-guardian-phone]','phone-alerts')
  if(journey){
   await visible(parent,'[data-phone-form]')
   await parent.locator('[data-phone-form] [name=quiet]').check()
   await button(parent,'Save phone settings').click()
   await visible(parent,'[data-guardian-phone] [role=status]:has-text("Phone settings saved")')
   await capture(parent,'[data-phone-form]','quiet-hours')
   await button(parent,'Send test alert').click()
   await visible(parent,'[data-guardian-phone] [role=status]:has-text("Test accepted")')
  }
  await click(parent,'[data-guardian-phone] > summary')
  await click(parent,'[data-guardian-phone] > summary')
  await button(parent,'Turn off phone alerts').click()
  await visible(parent,'[data-phone-state]:has-text("Alerts are off")')
  if(journey){
   await button(parent,'Turn on phone alerts').click()
   await visible(parent,'[data-phone-state]:has-text("Alerts are on")')
  }
  await click(parent,'[data-guardian-phone] > summary')
  expect(await parent.locator('[data-topic=attendance]').count()).toBe(0)
  await click(parent,'[data-family-notifications] > summary')
  await click(parent,'[data-history]')
  await click(parent,'[data-week-action=review]')
  await visible(parent,'[data-entry]:focus')
  expect(await parent.locator('[data-review]').getAttribute('aria-pressed')).toBe('true')
  await fits(parent)
  await click(parent,'[data-decision=on]')
  await visible(parent,'[data-confirmation]')
  await click(teen,'[data-school-refresh]')
  await visible(teen,'[data-report=help]')
  await fits(teen)
  const capturePath=process.env.SCHOOLS_TEST_CAPTURE
  const path=capturePath&&(lesson?capturePath+'.lesson.png':capturePath)
  if(android&&path)await android.screenshot({path})
  await confirmTestChoice(teen,android,report)
  await teen.getByText('Check-in shared.',{exact:true}).waitFor()
  await teen.locator('[data-drill-card]').getByText(drillReports[report],{exact:true}).waitFor()
  expect(await teen.locator('[data-report]').count()).toBe(0)
  await click(staff,'[data-links]')
  await click(staff,'[data-coach-report] > summary')
  const followUp=staff.locator('[data-follow-index]').filter({hasText:task})
  await followUp.waitFor()
  await capture(staff,'[data-coach-report]','follow-up')
  await followUp.click()
  await visible(staff,'[data-send-feedback]')
  await click(staff,'[data-school-refresh]')
  await click(staff,'[data-drill-queue]')
  await visible(staff,'[data-send-feedback]')
  const chooseReply=async()=>{
   if(completed)await staff.locator('[data-feedback]').selectOption('credit')
   else expect(await staff.locator('[data-feedback]').count()).toBe(0)
   expect(await staff.locator('[data-response-preview]').innerText()).toBe(expectedReply)
  }
  await chooseReply()
  await fits(staff)
  // A different device withdraws permission while the reply is already open.
  await click(parent,'[data-school-refresh]')
  await click(parent,'[data-history]')
  await click(parent,'[data-decision=off]')
  await parent.getByText('Check-in off.',{exact:true}).waitFor()
  await click(staff,'[data-send-feedback]')
  await staff.getByText(/The drill or its permissions changed/).waitFor()
  expect(await staff.locator('[data-drill-card]').count()).toBe(0)
  await click(staff,'[data-school-refresh]')
  await visible(staff,'[data-rep]')
  expect(await staff.locator('[data-send-feedback]').count()).toBe(0)
  await click(parent,'[data-decision=on]')
  await parent.getByText('Your approval is saved.',{exact:true}).waitFor()
  await click(staff,'[data-school-refresh]')
  await visible(staff,'[data-send-feedback]')
  await chooseReply()
  await click(staff,'[data-send-feedback]')
  await staff.getByText('Feedback shared.',{exact:true}).waitFor()
  expect(await staff.locator('[data-send-feedback]').count()).toBe(0)
  if(journey){
   const scope=await journey.tap()
   const opened=await device(guardian,375,undefined,scope)
   await visible(opened,'[data-family-notifications][open] [data-topic=feedback]')
   await capture(opened,'[data-family-notifications]','phone-open')
   await click(opened,'[data-topic=feedback]')
   await visible(opened,'[data-entry]:focus')
   await opened.getByText(expectedReply,{exact:true}).waitFor()
   await opened.close()
  }
  for(const page of [teen,parent]){
   await click(page,'[data-school-refresh]')
   if(page===parent)await click(page,'[data-history]')
   await page.getByText(expectedReply,{exact:true}).waitFor()
  }
  if(completed){
   // Recognize an existing assignment. Saving a cue and award must not
   // replace the drill or reopen an already answered check-in.
   await staff.locator('[name=cue]').selectOption('recover')
   await staff.locator('[name=medal]').selectOption('effort')
   await button(staff,'Save player update').click()
   await visible(staff,'[data-roll-status]')
   await staff.getByText(expectedReply,{exact:true}).waitFor()
   expect(await staff.locator('[data-send-feedback]').count()).toBe(0)
   for(const page of [teen,parent]){
    await click(page,'[data-school-refresh]')
    if(page===parent)await click(page,'[data-history]')
    await visible(page,page===teen?'.school-honor':'.guardian-medal')
    expect(await page.locator(page===teen?'.school-honor':'.guardian-medal').innerText()).toContain(medals.effort)
    const recap=page.locator(page===teen?'section:has([data-drill-card])':'[data-entry]')
    await recap.getByText(cues.recover).waitFor()
    const card=page.locator(page===teen?'[data-drill-card]':'[data-entry]')
    await card.getByText(expectedReply,{exact:true}).waitFor()
    await card.getByText(drillReports.done,{exact:true}).waitFor()
    expect(await page.locator('[data-report],[data-send-feedback]').count()).toBe(0)
    if(page===parent)await recap.evaluate(el=>el.scrollIntoView({block:'center'}))
    await capture(page,page===teen?'.school-honor':'.guardian-medal',page===teen?'athlete-award':'guardian-award')
   }
   console.info('Completed drill, coach reply, practice cue and award visible to the athlete and guardian.')
  }
  if(android&&path){
   await teen.getByText(expectedReply,{exact:true}).scrollIntoViewIfNeeded()
   await android.screenshot({path:path+'.feedback.png'})
   await parent.getByText(expectedReply,{exact:true}).scrollIntoViewIfNeeded()
   await parent.screenshot({path:path+'.guardian.png'})
  }
  await click(parent,'[data-links]')
  await click(parent,'[data-page=schedule]')
  await capture(parent,'[data-seen]','notice')
  await click(parent,'[data-brief-feedback]')
  await visible(parent,'[data-feedback-item] button:focus')
  const hasBadge=()=>parent.evaluate(()=>(window as unknown as {hasFamilyAlert:()=>boolean}).hasFamilyAlert())
  const mute=(value:boolean)=>parent.evaluate(v=>(window as unknown as {mute:(v:boolean)=>Promise<void>}).mute(v),value)
  expect(await hasBadge()).toBe(true)
  await mute(true)
  expect(await hasBadge()).toBe(false)
  await mute(false)
  expect(await hasBadge()).toBe(true)
  await click(parent,'[data-seen]')
  await parent.getByText('Feedback marked as read.',{exact:true}).waitFor()
  expect(await hasBadge()).toBe(false)
  expect(await parent.locator('[data-seen]').count()).toBe(0)
  await click(parent,'[data-guardian-hub]')
  await visible(parent,'[data-decision=off]')
  await capture(parent,'.guardian-week','week')
  expect(await parent.locator('[data-week-action=feedback]').textContent()).toContain('Wall Rally Rhythm')
  await click(parent,'[data-family-notifications] > summary')
  await visible(parent,'[data-topic=feedback]')
  expect(await parent.locator('[data-topic=approvals]').count()).toBe(0)
  await click(parent,'[data-topic=feedback]')
  await visible(parent,'[data-entry]:focus')
  expect(await parent.locator('[data-history]').getAttribute('aria-pressed')).toBe('true')
  // Check a continuous foreground session independently of the resume path.
  // Use the Android clock on the emulator and advance WebKit in the browser run.
  await staff.getByText(expectedReply,{exact:true}).waitFor()
  if(!android){
   // A slow, successful response arriving after the deadline cannot reopen records.
   let releaseRead!:()=>void
   const slow=new Promise<void>(done=>{releaseRead=done})
   await teen.route('**/api/mobile/family',async route=>{await slow;await route.fallback()},{times:1})
   const sent=teen.waitForRequest('**/api/mobile/family')
   await teen.clock.fastForward(30_000)
   await sent
   await teen.clock.fastForward(8_000)
   await teen.getByRole('heading',{name:'Practice records hidden'}).waitFor()
   const late=teen.waitForResponse('**/api/mobile/family')
   releaseRead()
   expect((await late).status()).toBe(200)
   await fits(teen)
   expect(await teen.locator('[data-drill-card]').count()).toBe(0)
   if(process.env.SCHOOLS_IPHONE==='1')await button(teen,'Check access').tap()
   else await button(teen,'Check access').click()
   await teen.getByText(expectedReply,{exact:true}).waitFor()
   await staff.locator('[name=attendance]').selectOption('away')
   const start=performance.now()
   const checking=staff.waitForResponse(r=>r.url().endsWith('/api/mobile/family'))
   await staff.clock.fastForward(30_000)
   const read=await checking
   expect(read.request().postDataJSON().intent).toBe('practice')
   expect(read.status()).toBe(200)
   console.info('Local one-athlete practice recheck, bytes and elapsed ms:',(await read.body()).length,Math.round(performance.now()-start))
   expect(await staff.locator('[name=attendance]').inputValue()).toBe('away')
  }
  await click(parent,'[data-decision=off]')
  await parent.getByText('Check-in off.',{exact:true}).waitFor()
  if(!android)await Promise.all([staff.clock.fastForward(30_000),teen.clock.fastForward(30_000)])
  const wait={timeout:android?42000:12000}
  await teen.getByText('All linked guardians must allow this check-in first.',{exact:true}).waitFor(wait)
  await staff.locator('[data-drill-card]').waitFor({...wait,state:'detached'})
  await visible(staff,'[data-rep]')
  for(const p of [staff,teen])expect(await p.getByText(expectedReply,{exact:true}).count()).toBe(0)
  console.info('Active coach and athlete screens removed feedback without a tap.')
  if(!android&&process.env.SCHOOLS_IPHONE==='1')console.info('WebKit touch profiles checked at 320, 375 and 390 CSS pixels.')
  await click(parent,'[data-decision=on]')
  await parent.getByText('Your approval is saved.',{exact:true}).waitFor()
  for(const p of [staff,teen]){
   await click(p,'[data-school-refresh]')
   await p.getByText(expectedReply,{exact:true}).waitFor()
  }
  const resumeAthlete=await backgroundAthlete(teen,android,devices,athleteBridge)
  await changeVisibility(staff,true)
  await click(parent,'[data-decision=off]')
  await parent.getByText('Check-in off.',{exact:true}).waitFor()
  // Privacy survives a connection failure before the coach can verify access.
  await staff.route('**/api/mobile/family',route=>route.abort(),{times:1})
  await changeVisibility(staff,false)
  await visible(staff,'[role=alert]')
  expect(await staff.locator('[data-rep],[data-drill-card],[data-send-feedback]').count()).toBe(0)
  expect(await staff.getByText(expectedReply,{exact:true}).count()).toBe(0)
  teen=await resumeAthlete()
  if(android)teen.on('pageerror',err=>failures.push(err.message))
  for(const page of [staff,teen]){
   if(page===staff){
    await click(staff,'[data-school-refresh]')
    await page.locator('[data-drill-card]').waitFor({state:'detached'})
    await visible(staff,'[data-rep]')
   }else await page.getByText('All linked guardians must allow this check-in first.',{exact:true}).waitFor()
   expect(await page.getByText(expectedReply,{exact:true}).count()).toBe(0)
  }

  if(completed&&!android){
   // Check-in permission and sharing the athlete's practice record are
   // independent. Check-in withdrawal should leave the award intact.
   await visible(teen,'.school-honor')
   await visible(parent,'.guardian-medal')
   const settings=await device(guardian,375)
   await click(settings,'[data-school]')
   await click(settings,'[data-brief-access]')
   await button(settings,'Stop sharing practice records').click()
   await button(settings,'Allow practice records').waitFor()
   await settings.close()
   await Promise.all([teen,staff,parent].map(p=>p.clock.fastForward(30_000)))
   await teen.getByRole('heading',{name:'Individual records are off'}).waitFor()
   await staff.getByRole('heading',{name:'No athletes on the roll yet'}).waitFor()
   await parent.locator('.guardian-medal').waitFor({state:'detached'})
   for(const page of [teen,staff,parent]){
    expect(await page.locator('[data-rep],[data-drill-card],.guardian-medal,[data-entry]').count()).toBe(0)
    const contents=await page.locator('dialog.family-sheet').innerText()
    for(const hidden of [medals.effort,cues.recover,expectedReply,'Attendance · Present'])expect(contents).not.toContain(hidden)
   }
   console.info('Stopping practice sharing removed the private award, cue and attendance on all three open screens.')
  }

  await parent.getByText('Report a safety concern',{exact:true}).click()
  await parent.locator('[data-concern] select').selectOption('conduct')
  await button(parent,'Send private report').click()
  await parent.getByText(/Report received by TenAceIQ/).waitFor()
  // A second guardian session has an old, successful response in transit.
  let hold=false,waiting=false,release!:()=>void
  const pending=new Promise<void>(resolve=>{release=resolve})
  const other=await device(guardian,390,async()=>{
   if(hold){hold=false;waiting=true;await pending}
  })
  await visible(other,'[data-end]')
  await changeVisibility(other,true)
  hold=true
  await changeVisibility(other,false)
  await expect.poll(()=>waiting,{timeout:10000}).toBe(true)
  await changeVisibility(other,true)
  await other.evaluate(()=>{
   const sheet=document.querySelector('dialog.family-sheet')!
   new MutationObserver(changes=>{
    for(const change of changes)for(const node of change.addedNodes){
     if(node instanceof Element&&(node.matches('.family-link')||node.querySelector('.family-link')))sheet.setAttribute('data-stale','true')
    }
   }).observe(sheet,{childList:true,subtree:true})
  })
  await click(parent,'[data-links]')
  await click(parent,'[data-links]')
  await button(parent,'Unlink accounts').click()
  await parent.getByText(/No family links yet/).waitFor()
  await journey?.revoked()
  await changeVisibility(other,false)
  release()
  await other.getByText(/No family links yet/).waitFor()
  expect(await other.locator('[data-stale],[data-end],[data-school]').count()).toBe(0)
  console.info('Guardian withdrawal, coach offline retry and delayed family response checked. Athlete used '+(android?'Android task switching':'WebKit visibility events')+'.')
  await click(teen,'[data-school-refresh]')
  await teen.getByText(lesson?'Check lesson access':'Check school access',{exact:true}).waitFor()
  expect(await teen.locator('[data-drill-card]').count()).toBe(0)
  await click(staff,'[data-school-refresh]')
  await staff.getByText(lesson?'Check lesson access':'No athletes on the roll yet',{exact:true}).waitFor()
  expect(await staff.locator('[data-rep]').count()).toBe(0)
  await beforeReview?.()
  const openReport=async(who:string)=>{
   const page=await device(who,390)
   await button(page,'Open safety dashboard').click()
   await button(page,'View email').waitFor()
   if(backup)await page.getByText('Open 24h+ · Second review due',{exact:true}).waitFor()
   return page
  }
  // Keep both primary screens open while the backup handles the escalation.
  const first=await openReport(primary)
  const second=backup?await openReport(primary):null
  const reviewer=backup?await openReport(backup):first
  expect(await reviewer.getByText(email(guardian),{exact:true}).count()).toBe(0)
  await button(reviewer,'View email').click()
  await reviewer.getByText(email(guardian),{exact:true}).waitFor()
  await button(reviewer,'Hide email').click()
  await reviewer.getByText(email(guardian),{exact:true}).waitFor({state:'detached'})
  await button(reviewer,'Mark reviewed').click()
  await reviewer.getByText(/No open reports/).waitFor()
  if(second){
   for(const [page,action] of [[first,'View email'],[second,'Mark reviewed']] as const){
    const response=page.waitForResponse(r=>r.url().endsWith('/api/admin/team-chat/schools')&&r.request().method()==='POST')
    await button(page,action).click()
    const denied=await response
    expect(denied.status()).toBe(409)
    expect(await denied.json()).toEqual({ok:false})
    await page.getByText(/This report is no longer available/).waitFor()
    expect(await page.locator('article[data-stage]').count()).toBe(0)
    expect(await page.getByText(email(guardian),{exact:true}).count()).toBe(0)
    await button(page,'Open safety dashboard').click()
    await page.getByText(/No open reports/).waitFor()
   }
   await button(first,'History').click()
   await first.getByRole('heading',{name:'Review history'}).waitFor()
   const entries=first.getByRole('listitem')
   for(const action of ['Contact opened','Review completed']){
    const entry=entries.filter({hasText:action})
    expect(await entry.count()).toBe(1)
    expect(await entry.innerText()).toContain('Another reviewer')
   }
   expect(await first.locator('ol').innerText()).not.toContain(email(guardian))
   console.info('Backup completed the review. Both stale actions were denied and history recorded one review.')
  }
  expect(failures).toEqual([])
 }finally{await Promise.all([browser.close(),...devices.map(device=>device.close())])}
}
