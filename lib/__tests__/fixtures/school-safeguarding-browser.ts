import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import {webkit,type Page} from 'playwright'
import {expect} from 'vitest'
import {drillReplies} from '../../school-practice'
import * as family from '../../../app/api/mobile/family/route'
import * as safety from '../../../app/api/admin/team-chat/schools/route'

const familyBundle=`
 import {openFamily,readFamily} from './mobile/src/family-access'
 import {loadWorkspaces} from './mobile/src/workspaces'
 window.openAccount=async id=>{
  const session={user:{id},access_token:id}
  const client={auth:{getSession:async()=>({data:{session}})}}
  await loadWorkspaces(id,await readFamily(session))
  openFamily(client,id,()=>true,document.querySelector('button'))
 }
`
const adminBundle=`
 import {createRoot} from 'react-dom/client'
 import {SchoolSafety} from './app/admin/school-safety/SchoolSafety'
 window.openAccount=id=>createRoot(document.getElementById('review')).render(<SchoolSafety token={id}/>)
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
async function fits(page:Page){
 const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog,.family-home,.school-board')]
   .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth-el.clientWidth]))
 expect(overflow).toEqual([])
}

type Scenario={coach:string;guardian:string;athlete:string;primary:string;email:(member:string)=>string;startPractice:()=>Promise<void>}
export async function rehearseScreens({coach,guardian,athlete,primary,email,startPractice}:Scenario){
 const mobile=await bundle(familyBundle),admin=await bundle(adminBundle)
 const root='.next/mobile-first-party-preview/'
 const html=await readFile(root+'index.html','utf8')
 const sheets=Array.from(html.matchAll(/href="\.\/([a-z-]+\.css)"/g),m=>m[1])
 expect(sheets).toContain('premium-surfaces.css')
 const css=await Promise.all(sheets.map(name=>readFile(root+name,'utf8')))
 const browser=await webkit.launch({headless:true})
 const failures:string[]=[]
 try{
  async function device(who:string,width:number){
   const page=await browser.newPage({viewport:{width,height:844},timezoneId:'UTC',serviceWorkers:'block'})
   page.setDefaultTimeout(12000)
   page.on('dialog',dialog=>dialog.accept())
   page.on('pageerror',err=>failures.push(err.message))
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url())
    if(url.origin!=='https://tennis.invalid')return route.abort()
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body><button>Family links</button><main id="review"></main></body></html>'})
    const api=url.pathname==='/api/mobile/family'?family:url.pathname==='/api/admin/team-chat/schools'?safety:null
    if(!api)return route.abort()
    const headers=req.headers()
    if(headers.authorization!=='Bearer '+who){failures.push('Wrong user');return route.abort()}
    const response=await (req.method()==='POST'?api.POST:api.GET)(new Request(req.url(),{
     method:req.method(),headers,body:req.postData()??undefined,
    }))
    return route.fulfill({status:response.status,contentType:'application/json',body:await response.text()})
   })
   await page.goto('https://tennis.invalid/')
   for(const content of who===primary?[admin.css!]:css)await page.addStyleTag({content})
   await page.addScriptTag({content:who===primary?admin.js:mobile.js})
   await page.evaluate(id=>(window as unknown as {openAccount:(id:string)=>Promise<void>}).openAccount(id),who)
   return page
  }

  const staff=await device(coach,390)
  await staff.locator('input[name=athlete]').fill(email(athlete))
  await staff.locator('input[name=guardian]').fill(email(guardian))
  await staff.locator('form input[type=checkbox]').check()
  await button(staff,'Request approvals').click()
  await staff.getByText('Waiting for athlete',{exact:true}).waitFor()
  const parent=await device(guardian,375)
  await visible(parent,'[data-refresh]')
  expect(await parent.locator('[data-approve]').count()).toBe(0)
  const teen=await device(athlete,320)
  await button(teen,'Approve guardian').click()
  await teen.getByText('Waiting for guardian',{exact:true}).waitFor()
  expect(await teen.locator('[data-school]').count()).toBe(0)
  await click(parent,'[data-refresh]')
  await button(parent,'Confirm guardianship').click()
  await click(parent,'[data-school]')
  await click(parent,'[data-page=access]')
  await click(parent,'[data-sharing]')
  await button(parent,'Stop sharing practice records').waitFor()
  await click(staff,'[data-school]')
  await staff.getByText('Add an event',{exact:true}).click()
  await staff.locator('input[name=topic][value=practice]').check()
  await staff.locator('input[name=starts]').fill(new Date(Date.now()+86400000).toISOString().slice(0,16))
  await button(staff,'Add to schedule').click()
  await visible(staff,'[data-practice]')
  await startPractice()
  await click(staff,'[data-school-refresh]')
  await click(staff,'.school-recent summary')
  await click(staff,'.school-recent [data-practice]')
  await staff.locator('[name=attendance]').selectOption('present')
  await staff.locator('[name=drill]').selectOption('wall-rally-rhythm')
  await button(staff,'Save player update').click()
  await visible(staff,'[data-roll-status]')

  await click(teen,'[data-refresh]')
  await click(teen,'[data-school]')
  await click(teen,'.school-recent summary')
  await click(teen,'.school-recent [data-practice]')
  await visible(teen,'[data-drill-card]')
  expect(await teen.locator('[data-report]').count()).toBe(0)
  await click(parent,'[data-guardian-hub]')
  await visible(parent,'[data-decision=on]')
  await fits(parent)
  await click(parent,'[data-decision=on]')
  await visible(parent,'[data-confirmation]')
  await click(teen,'[data-school-refresh]')
  await visible(teen,'[data-report=help]')
  await fits(teen)
  await click(teen,'[data-report=help]')
  await teen.getByText('Check-in shared.',{exact:true}).waitFor()
  await click(staff,'[data-school-refresh]')
  await click(staff,'[data-drill-queue]')
  await visible(staff,'[data-send-feedback]')
  expect(await staff.locator('[data-feedback]').count()).toBe(0)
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
  await click(staff,'[data-send-feedback]')
  await staff.getByText('Feedback shared.',{exact:true}).waitFor()
  for(const page of [teen,parent]){
   await click(page,'[data-school-refresh]')
   if(page===parent)await click(page,'[data-history]')
   await page.getByText(drillReplies.demo,{exact:true}).waitFor()
  }
  await click(parent,'[data-decision=off]')
  await parent.getByText('Check-in off.',{exact:true}).waitFor()
  for(const page of [staff,teen]){
   await click(page,'[data-school-refresh]')
   if(page===staff){
    await page.locator('[data-drill-card]').waitFor({state:'detached'})
    await visible(staff,'[data-rep]')
   }else await page.getByText('All linked guardians must allow this check-in first.',{exact:true}).waitFor()
   expect(await page.getByText(drillReplies.demo,{exact:true}).count()).toBe(0)
  }

  await parent.getByText('Report a safety concern',{exact:true}).click()
  await parent.locator('[data-concern] select').selectOption('conduct')
  await button(parent,'Send private report').click()
  await parent.getByText(/Report received by TenAceIQ/).waitFor()
  await click(parent,'[data-links]')
  await click(parent,'[data-links]')
  await button(parent,'Unlink accounts').click()
  await parent.getByText(/No family links yet/).waitFor()
  await click(teen,'[data-school-refresh]')
  await teen.getByText('Check school access',{exact:true}).waitFor()
  expect(await teen.locator('[data-drill-card]').count()).toBe(0)
  await click(staff,'[data-school-refresh]')
  await staff.getByText('No athletes on the roll yet',{exact:true}).waitFor()
  expect(await staff.locator('[data-rep]').count()).toBe(0)
  const reviewer=await device(primary,390)
  await button(reviewer,'Open safety dashboard').click()
  await button(reviewer,'View email').waitFor()
  expect(await reviewer.getByText(email(guardian),{exact:true}).count()).toBe(0)
  await button(reviewer,'View email').click()
  await reviewer.getByText(email(guardian),{exact:true}).waitFor()
  await button(reviewer,'Hide email').click()
  await reviewer.getByText(email(guardian),{exact:true}).waitFor({state:'detached'})
  await button(reviewer,'Mark reviewed').click()
  await reviewer.getByText(/No open reports/).waitFor()
  expect(failures).toEqual([])
 }finally{await browser.close()}
}
