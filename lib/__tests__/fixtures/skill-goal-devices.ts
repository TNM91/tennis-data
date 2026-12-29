import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {devices,webkit,type Browser,type Page} from 'playwright'
import {expect} from 'vitest'
import {DEFAULT_ENTITLEMENTS} from '../../access-model-core'
import * as family from '../../../app/api/mobile/family/route'
import * as progress from '../../../app/api/mobile/first-party/tiq-progress/route'

type Login={email:string;password:string;id:string}
const root='https://tennis.invalid'
const auth='https://family.invalid'
const syncPath='/api/mobile/first-party/tiq-progress?collection=skill-goals'
const mime:Record<string,string>={css:'text/css',png:'image/png',jpeg:'image/jpeg',jpg:'image/jpeg',
 svg:'image/svg+xml',webp:'image/webp',woff2:'font/woff2'}
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const panel=(page:Page)=>page.getByRole('region',{name:'Monthly skill goal'})
const review=(page:Page)=>panel(page).locator('.skill-sync')
const submit=(page:Page)=>review(page).locator('button').filter({hasText:'Sync goals & medals'})
const visible=async(page:Page,text:string)=>panel(page).getByText(text,{exact:false}).first().waitFor()

async function install(browser:Browser,send:typeof fetch,path:string,js:string,html:string,width:number){
 const context=await browser.newContext({...devices['iPhone 13'],viewport:{height:844,width},serviceWorkers:'block'})
 const requests:string[]=[],errors:string[]=[]
 const practice=new Map<string,unknown[]>()
 let signedIn='',dropNextSave=false
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),method=req.method(),headers=req.headers(),body=req.postData()??undefined
  const reply=async(response:Response)=>route.fulfill({status:response.status,contentType:'application/json',
   headers:{'access-control-allow-origin':root,'cache-control':'no-store'},body:await response.text()})
  if(url.origin===auth&&['/auth/v1/token','/auth/v1/user','/auth/v1/logout'].includes(url.pathname)){
   if(method==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':root,
    'access-control-allow-methods':'POST,GET','access-control-allow-headers':headers['access-control-request-headers']??''}})
   const response=await send(url.href,{method,headers,body})
   if(response.ok&&url.pathname==='/auth/v1/token')signedIn=(await response.clone().json()).user.id
   if(response.ok&&url.pathname==='/auth/v1/logout')signedIn=''
   return reply(response)
  }
  if(url.origin!==root)return route.abort()
  if(url.pathname==='/api/mobile/family'||url.href===root+syncPath){
   const isGoal=url.pathname!=='/api/mobile/family'
   const handlers=isGoal?progress:family
   if(!['GET','POST'].includes(method))return route.abort()
   const result=await handlers[method==='GET'?'GET':'POST'](new Request(url,{method,headers,body}))
   if(isGoal){
    requests.push(method+' '+result.status)
    if(result.ok&&(await result.clone().json()).owner!==signedIn)errors.push('Wrong owner')
    if(!result.headers.get('cache-control')?.includes('no-store'))errors.push('Missing no-store')
    if(method==='POST'&&result.ok&&dropNextSave){dropNextSave=false;return route.abort()}
   }
   return reply(result)
  }
  // Session history is deliberately isolated on each phone. Only the goal
  // route can transfer a practice date between the two browsers.
  if(url.pathname==='/api/auth/access'&&signedIn){
   const entitlements={...DEFAULT_ENTITLEMENTS,playerPlusSubscriptionActive:true,playerPlusSubscriptionStatus:'active'}
   return reply(Response.json({ok:true,access:{role:'member',entitlements}}))
  }
  if(url.pathname==='/api/player/level-up-sessions'&&signedIn){
   const sessions=practice.get(signedIn)??[]
   if(method==='GET')return reply(Response.json({ok:true,sessions}))
   const saved=JSON.parse(body!).session
   const session={...saved,playerUserId:signedIn,sessionJson:{cardId:saved.cardId}}
   practice.set(signedIn,[...sessions,session])
   return reply(Response.json({ok:true,session}))
  }
  if(url.pathname==='/api/player/coach-assignments')return reply(Response.json({ok:true,coachLinks:[],assignments:[]}))
  if(url.pathname==='/api/mobile/coach/assessments')return reply(Response.json({ok:true,owner:signedIn,student:null,assessments:[]}))
  if(url.pathname.startsWith('/api/'))return reply(Response.json({ok:false},{status:503}))
  if(method==='GET'){
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html})
   if(url.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:js})
   const type=mime[url.pathname.split('.').pop()??'']
   if(type&&/^\/[a-z0-9_./-]+$/i.test(url.pathname)&&!url.pathname.includes('..'))
    return route.fulfill({contentType:type,path:join(path,url.pathname.slice(1))})
  }
  return route.abort()
 })
 const page=await context.newPage()
 page.setDefaultTimeout(12000)
 page.on('pageerror',()=>errors.push('Uncaught app error'))
 await page.goto(root)
 const login=async(player:Login)=>{
  await page.locator('#welcome-signin').tap()
  await page.locator('input[name=email]').fill(player.email)
  await page.locator('input[name=password]').fill(player.password)
  await page.locator('form button[type=submit]').tap()
  await button(page,'Your progress').waitFor()
  expect(signedIn).toBe(player.id)
 }
 return {page,login,requests,errors,loseReceipt:()=>{dropNextSave=true}}
}

async function open(page:Page){
 await button(page,'Your progress').tap()
 await panel(page).locator('.skill-sync').waitFor()
}
async function edit(page:Page,goalType:'initial'|'conflicting'='initial'){
 const goal=panel(page)
 await goal.locator('[data-month-edit]').tap()
 await goal.locator('[data-month-drill]').selectOption('serve')
 // On the last two days of the month a three-day goal is unavailable.
 // Choose a different drill then so we can still exercise conflicting edits.
 const conflicting=goalType==='conflicting'
 const threeDays=conflicting&&await goal.locator('[data-month-days] option[value="3"]').count()>0
 if(conflicting&&!threeDays)await goal.locator('[data-month-drill]').selectOption('rally')
 await goal.locator('[data-month-days]').selectOption(threeDays?'3':'1')
 await goal.locator('[data-month-save]').tap()
 await visible(page,'Goal saved on this device.')
}
async function compare(page:Page){
 const region=review(page)
 await region.locator('summary').tap()
 await region.getByRole('button',{name:'Review sync'}).tap()
 await region.locator('[data-sync-steps] button').first().waitFor()
 expect(await page.locator('.player-progress-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBe(true)
}
async function sync(page:Page){
 await submit(page).tap()
 await visible(page,'Goals and medals synced')
}
async function finish(page:Page){
 await panel(page).locator('[data-month-start]').tap()
 const training=page.getByRole('dialog',{name:'Level Up training'})
 await training.getByRole('heading',{name:'Serve Target Call',exact:true}).waitFor()
 await training.locator('[data-start]').tap()
 await training.locator('[data-court-toggle]').tap()
 await training.locator('[data-court-pane="rounds"]').tap()
 for(const [i,count] of ['7','8','6'].entries())await training.locator('[data-drill-result="'+i+'"]').fill(count)
 await training.locator('[data-court-finish]').tap()
 await training.getByRole('combobox',{name:'Self-rated proof (0–5)',exact:true}).selectOption('4')
 await button(page,'Save completed session').tap()
 await training.locator('.practice-win').waitFor()
 await button(page,'Close Level Up').tap()
 await panel(page).locator('.skill-sync').waitFor()
}
export async function checkGoalDevices(path:string,send:typeof fetch,first:Login,second:Login){
 const raw=await readFile(join(path,'app.js'),'utf8')
 const digest=process.env.TIQ_GOAL_BUNDLE_SHA256
 if(digest)expect(createHash('sha256').update(raw).digest('hex')).toBe(digest)
 const source=await readFile(join(path,'index.html'),'utf8')
 const project=source.match(/https:\/\/[a-z0-9]+\.supabase\.co/)?.[0]
 if(!project||!raw.includes(project)||!raw.includes('data-apple-restore'))throw Error('Expected a packaged iOS app')
 const local=(s:string)=>s.replaceAll(project,auth).replaceAll('https://www.tenaceiq.com',root)
 const browser=await webkit.launch()
 try{
  const a=await install(browser,send,path,local(raw),local(source),390)
  const b=await install(browser,send,path,local(raw),local(source),320)
  await a.login(first)
  await b.login(first)
  console.info('Two isolated WebKit profiles signed in to the same local account.')
  await open(a.page)
  await edit(a.page)
  expect(a.requests).toEqual([])
  await compare(a.page)
  await sync(a.page)
  await open(b.page)
  await visible(b.page,'Set a skill goal')
  expect(b.requests).toEqual([])
  await compare(b.page)
  await sync(b.page)
  expect(b.requests).toEqual(['GET 200','GET 200'])
  await visible(b.page,'0 / 1')
  console.info('Opt-in save restored the goal on a clean device.')
  await edit(b.page,'conflicting')
  await compare(b.page)
  expect(await submit(b.page).isDisabled()).toBe(true)
  await review(b.page).getByRole('radio',{name:/From this device/}).check()
  await finish(a.page)
  await visible(a.page,'Gold earned')
  await compare(a.page)
  await sync(a.page)
  await submit(b.page).tap()
  await visible(b.page,'Goals changed')
  expect(b.requests.at(-1)).toBe('POST 409')
  console.info('A stale save was rejected while the other device earned Gold.')
  await button(b.page,'Review sync').tap()
  await review(b.page).getByRole('radio',{name:/From your account/}).check()
  await sync(b.page)
  await visible(b.page,'Gold earned')
  await visible(b.page,'1 / 1')
  await button(b.page,'Close your progress').tap()
  const trophies=b.page.locator('.lab-trophy-case')
  await trophies.locator(':scope > summary').tap()
  await trophies.locator('[data-skill-medals]').getByText(/Gold/).first().waitFor()
  console.info('The restored medal appears in Trophy Case without any local sessions.')
  await button(b.page,'Account settings').tap()
  await b.page.getByRole('dialog',{name:'Account settings'}).getByRole('button',{name:'Log out',exact:true}).tap()
  await b.login(second)
  await open(b.page)
  await visible(b.page,'Set a skill goal')
  await compare(b.page)
  await visible(b.page,'No goals yet')
  expect(await panel(b.page).getByText(/Gold earned/).count()).toBe(0)
  console.info('The next player saw no previous goal or account medal.')
  await review(b.page).getByRole('button',{name:'Done',exact:true}).tap()
  await edit(b.page)
  await compare(b.page)
  b.loseReceipt()
  await submit(b.page).tap()
  await visible(b.page,'Couldn’t verify sync')
  expect(b.requests.at(-1)).toBe('POST 200')
  const attempts=b.requests.length
  await button(b.page,'Review sync').tap()
  await visible(b.page,'Your goals and medals match on both.')
  expect(b.requests.slice(attempts)).toEqual(['GET 200'])
  expect(await submit(b.page).count()).toBe(0)
  console.info('A dropped save response recovered by rechecking the account, without a duplicate save.')
  await review(b.page).getByRole('button',{name:'Remove account copy'}).tap()
  await review(b.page).getByRole('button',{name:'Confirm removal'}).tap()
  await visible(b.page,'Account copy removed.')
  await visible(b.page,'0 / 1')
  await compare(b.page)
  await visible(b.page,'From this device')
  expect(await review(b.page).getByRole('button',{name:'Remove account copy'}).count()).toBe(0)
  await compare(a.page)
  await visible(a.page,'Your goals and medals match on both.')
  await visible(a.page,'Gold earned')
  expect([...a.errors,...b.errors]).toEqual([])
  console.info('Removing the second account copy kept its local goal and the first player’s synced Gold.')
 }finally{await browser.close()}
}
