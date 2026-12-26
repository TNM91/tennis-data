import {nativeWebsiteAdapters} from './native-website-adapters.mjs'
import {build} from 'esbuild'
import {chromium,webkit} from '@playwright/test'
import {existsSync,readFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const out=resolve(process.argv[2]||'output/season-center')
mkdirSync(out,{recursive:true})
const mobile=resolve(import.meta.dirname,'..')
const js=(await build({
 stdin:{resolveDir:mobile,contents:`
 import {mountSharedSeason,hubRequest} from './src/shared-season'
 import {lineupPreview} from './src/season-lineup'
 import {seasonStats} from './src/team-season'
 const dialog=document.querySelector('dialog')
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
 const owner=id(2),room={id:id(90),teamName:'Aces',leagueName:'City',flight:'4.0'}
 const client={auth:{getSession:async()=>({data:{session:{access_token:'test',user:{id:owner}}}})}}
 const captain=!location.search
 const members=['Avery Lee','Casey Rivera','Taylor Moore','Maya Liu','Kelly Fisher','Morgan Ray'].map((name,i)=>({id:id(i),name}))
 const contacts=['A. Lee','Casey Rivera','Jo Rivers','Kelly Fisher'].map((player,i)=>({id:id(20+i),player,memberId:i===1?id(1):null,hasEmail:true,invited:i===2}))
 const rows=['Valley Aces','Forest Hills','Westside'].map((opponent,i)=>({id:id(40+i),match:{date:'2099-09-0'+(i+1),time:'18:30',timeZone:'America/Chicago',opponent,facility:'Oak Park Tennis Center',side:i?'away':'home'},counts:captain?[3,1,0]:null,choice:i===1?'out':null}))
 const replies=rows.flatMap(r=>members.slice(0,4).map((m,i)=>({matchId:r.id,memberId:m.id,choice:i===3?'maybe':'in'})))
 let stamp=null
 window.calls=[]
 window.fetch=async(input,options)=>{
  const {action,change}=JSON.parse(options?.body??await input.clone().text())
  if(action!=='season_hub')throw Error('Unexpected call')
  window.calls.push(change)
  const body={ok:true,releaseScope:'first-party',owner,roomId:room.id}
  if(change.kind==='answers'){
   if(window.reject)return new Response('{}',{status:409,headers:{'Content-Type':'application/json'}})
   change.answers.forEach(a=>rows.find(r=>r.id===a.id).choice=a.choice)
   body.saved=change.answers.length
  }else if(['rotate','revoke','feed'].includes(change.kind)){
   if(change.kind==='rotate'){stamp=id(97);body.token='a'.repeat(43)}
   if(change.kind==='revoke')stamp=null
   body.stamp=stamp
  }else{
   const person=contacts.find(c=>c.id===change.contactId)
   if(person){
    if(change.kind==='invite-status')person.invited=change.invited
    else person.memberId=change.kind==='connect'?change.memberId:null
   }
   body.desk={members,contacts,replies,rows:rows.map(r=>({...r,counts:null}))}
  }
  return new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}})
 }
 dialog.showModal()
 const host=document.querySelector('[data-shared-season]')
 mountSharedSeason(host,captain,null,false,{count:4,fromLineup:false,save:()=>true},async()=>structuredClone(rows),()=>{},
   ()=>{},undefined,undefined,undefined,{
    request:c=>hubRequest(client,owner,()=>true,room,c),
    invites:{canInvite:true,invite:async()=>window.shared=true,lineupDetails:async()=>{
     const {desk}=await hubRequest(client,owner,()=>true,room,{kind:'desk'})
     const stats=seasonStats({canEdit:true,more:false,entries:[{
      fixtureId:id(60),match:{...rows[0].match,date:'2099-08-01'},
      score:{revision:id(61),won:1,lost:0,courtScores:['6-2 6-3'],courtPlayers:[members.slice(0,2)]}
     }]})
     return {desk,preview:lineupPreview(desk,new Map(),stats)}
    }}
   })
 host.querySelector('details').open=true
 `},outfile:'test.js',write:false,bundle:true,platform:'browser',jsx:'automatic',plugins:[nativeWebsiteAdapters()],
 define:{TIQ_FIRST_PARTY_BUILD:'true',TIQ_TOURNAMENT_PRACTICE:'true',TIQ_SCHOOLS_PILOT:'false',TIQ_SCHOOLS_BETA:'false',TIQ_SCHOOLS_DEMO:'false'},
})).outputFiles[0].text
const html=readFileSync(resolve(mobile,'bundled/index.html'),'utf8').split('<body')[0]+`<body>
 <dialog class="team-invite-dialog team-next-match-dialog team-match-planning-sheet">
 <div data-shared-season><details class="season-desk"><summary>Team season</summary><p aria-live="polite"></p><div data-season-list></div></details></div>
 </dialog><script src="./check.js"></script></body></html>`
for(const engine of [webkit,chromium]){
 const browser=await engine.launch(engine===chromium&&!existsSync(chromium.executablePath())?{channel:'msedge'}:{})
 const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Chicago'})
 page.setDefaultTimeout(5500)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const button=name=>page.locator('[data-hub="'+name+'"]')
 const click=name=>button(name).first().click()
 const check=async name=>{
  for(const width of [320,430,390]){
   await page.setViewportSize({width,height:844})
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
   assert.ok(await page.locator('dialog').evaluate(d=>d.getBoundingClientRect().width<=innerWidth+1),name+' dialog width '+width)
   const issues=await page.locator('dialog,.season-center,.season-center button').evaluateAll(nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+2||n.tagName==='BUTTON'&&n.getBoundingClientRect().height<43).map(n=>[n.className,n.scrollWidth,n.clientWidth,n.innerText.slice(0,25)]))
   assert.deepEqual(issues,[],name)
  }
  await page.locator('dialog').evaluate(d=>d.scrollTop=0)
  if(engine===chromium)await page.screenshot({caret:'initial',path:resolve(out,'hub-'+name+'.png')})
 }
 try{
  await page.route('**/*',route=>{
   const u=new URL(route.request().url())
   if(u.origin==='https://localhost'){
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:html})
    if(u.pathname==='/check.js')return route.fulfill({contentType:'application/javascript',body:js})
    if(/\.(css|webp|woff2|png)$/.test(u.pathname))return route.fulfill({path:resolve(mobile,'bundled',u.pathname.slice(1))})
    if(u.pathname==='/favicon.ico')return route.fulfill({status:204})
   }
   errors.push('Unexpected network request '+u.pathname)
   return route.abort()
  })
  await page.goto('https://localhost/')
  await click('dashboard')
  await button('roster').waitFor()
  await check('dashboard')
  await click('roster');await click('person')
  assert.equal(await page.locator('[data-member]').inputValue(),'00000000-0000-4000-8000-000000000000')
  await check('roster')
  await click('share')
  assert.ok(await page.evaluate(()=>window.shared&&window.calls.length===1))
  await click('invited');await click('person')
  await click('connect');await click('person')
  await click('disconnect')
  assert.equal(await page.evaluate(()=>window.calls.length),3)
  await click('disconnect');await click('back')
  await click('lineup');await page.waitForSelector('[data-size]')
  assert.match(await page.locator('.season-opponent').innerText(),/1W · 0L/)
  await page.selectOption('[data-singles]','2')
  assert.equal(await page.locator('.hub-court small').count(),3)
  await check('lineup')
  await click('match')
  await page.locator('[data-date-toggle][aria-expanded=true]').waitFor()
  await page.goto('https://localhost/?player')
  await click('answers')
  assert.equal(await button('dashboard').count(),0)
  await click('fill')
  await check('availability')
  await page.evaluate(()=>window.reject=true)
  await click('save')
  await page.getByText(/Couldn’t confirm your changes/).waitFor()
  await page.evaluate(()=>window.reject=false)
  await click('save')
  await page.getByText('2 replies saved.').waitFor()
  assert.equal(await page.evaluate(()=>window.calls[1].answers.length),2)
  await click('feed');await click('rotate')
  await page.waitForSelector('[data-url]')
  await check('subscription')
  await click('back');await click('feed')
  await button('revoke').waitFor()
  assert.equal(await page.locator('[data-url]').count(),0)
  await click('revoke');await click('revoke')
  await page.getByText('Link revoked.').waitFor()
  assert.deepEqual(errors,[])
  console.log(engine.name(),'captain and player flows passed')
 }catch(error){
  console.error(errors,await page.locator('body').innerText().catch(()=>''),error)
  throw error
 }finally{await browser.close()}
}
