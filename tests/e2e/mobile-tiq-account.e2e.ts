import {test as base,expect,type Page,type Locator} from '@playwright/test'
import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {tiqAccountServer,tiqAnswers,tiqPlayer,tiqStudent,type TiqFixtureRequest} from '../fixtures/tiq-account-server'
const origin='http://127.0.0.1:4285'
let javascript='',stylesheet='',shell=''
type Server=ReturnType<typeof tiqAccountServer>
const test=base.extend<{server:Server}>({server:async({},provide)=>{await provide(tiqAccountServer())}})
test.describe.configure({retries:0,timeout:45000})
test.beforeAll(async()=>{
  const bundle=await build({entryPoints:['tests/fixtures/mobile-navigation.ts'],bundle:true,platform:'browser',format:'esm',outfile:'fixture.js',write:false,
    jsx:'automatic',define:{TIQ_FIRST_PARTY_BUILD:'true'},loader:{'.module.css':'local-css'},
    alias:{'next/image':path.resolve('mobile/src/native-website-image.tsx'),'next/link':path.resolve('mobile/src/native-website-link.tsx')},
    plugins:[{name:'tiq-account-preview',setup(builder){
      builder.onResolve({filter:/^@capacitor\/app$/},()=>({path:path.resolve('tests/fixtures/mobile-navigation-app.ts')}))
      builder.onResolve({filter:/^@supabase\/supabase-js$/},()=>({path:path.resolve('tests/fixtures/mobile-navigation-client.ts')}))
    }}]})
  javascript=bundle.outputFiles.find(file=>file.path.endsWith('.js'))!.text
  stylesheet=(await Promise.all(['style.css','website-ui.css','app.css','website-parity.css','app-atmosphere.css','premium-surfaces.css'].map(file=>file==='app.css'?Promise.resolve(bundle.outputFiles.find(f=>f.path.endsWith('.css'))!.text):readFile('mobile/bundled/'+file,'utf8')))).join('\n')
  shell=await readFile('mobile/bundled/index.html','utf8')
})
async function install(page:Page,server:Server){
  await page.exposeFunction('tiqAccountServer',(request:TiqFixtureRequest)=>server.request(request))
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());if(url.origin!==origin)return route.abort()
    if(url.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:javascript})
    if(url.pathname.endsWith('.css'))return route.fulfill({contentType:'text/css',body:url.pathname==='/style.css'?stylesheet+(url.searchParams.has('large')?'\n:root{font-size:22px!important}.tiq-progress-controls select{letter-spacing:.12em!important}':''):''})
    if(url.pathname.startsWith('/brand/')||url.pathname==='/logo.png')return route.fulfill({contentType:'image/png',body:await readFile('mobile/bundled'+url.pathname)})
    return route.fulfill({contentType:'text/html',body:url.searchParams.has('large')?shell.replace('./style.css','./style.css?large=1'):shell})
  })
}
test.beforeEach(async({page,server})=>{await install(page,server)})
const card=(page:Page)=>page.getByRole('region',{name:'Your TiQ',exact:true})

for(const width of [320,390])test(`TiQ trend shows loaded progress and opens its exact comparison at ${width}px`,async({page,server},info)=>{
  await page.setViewportSize({width,height:844})
  const latest=server.add(tiqPlayer,{serve:3,return:3,rally:3,movement:3,net:3,points:3},'2026-11-19')
  const first=server.add(tiqPlayer,{serve:1,return:1,rally:1,movement:1,net:1,points:1},'2026-11-17')
  server.add(tiqPlayer,tiqAnswers,'2026-11-18')
  await open(page,width===320);const dialog=await history(page),trend=dialog.getByRole('region',{name:'TiQ progress',exact:true})
  await expect(trend).toBeVisible();await expect(trend.locator('[data-tiq-trend-latest]')).toHaveText('10 / 10')
  await expect(trend.locator('[data-tiq-trend-change]')).toHaveText('+6')
  await expect(trend.locator('circle')).toHaveCount(3)
  await expect(trend).toContainText('3 loaded self-assessments')
  await trend.getByRole('button',{name:'Compare first and latest',exact:true}).scrollIntoViewIfNeeded()
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  expect(await trend.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  await trend.evaluate(el=>el.scrollIntoView({block:'start'}))
  await dialog.screenshot({path:info.outputPath('tiq-progress-trend.png'),scale:'css'})
  const reads=server.reads
  await trend.getByRole('button',{name:'Compare first and latest',exact:true}).click()
  const comparison=dialog.locator('.tiq-progress-comparison')
  await expect(comparison).toHaveAttribute('open','')
  await expect(comparison.getByLabel('Earlier assessment',{exact:true})).toHaveValue(first.id)
  await expect(comparison.getByLabel('Later assessment',{exact:true})).toHaveValue(latest.id)
  expect(server.reads).toBe(reads);expect(server.shares).toHaveLength(0);expect(server.ordered(tiqPlayer)).toHaveLength(3)
})

test('TiQ trend extends with earlier loaded history without replacing the chosen comparison',async({page,server})=>{
  const saved=[]
  for(let day=1;day<=27;day++)saved.push(server.add(tiqPlayer,tiqAnswers,'2026-10-'+String(day).padStart(2,'0')))
  await open(page);const dialog=await history(page),trend=dialog.getByRole('region',{name:'TiQ progress',exact:true})
  await expect(trend.locator('circle')).toHaveCount(25)
  await expect(trend).toContainText('Load earlier assessments below to extend this view.')
  await trend.getByRole('button',{name:'Compare first and latest',exact:true}).click()
  await expect(dialog.getByLabel('Earlier assessment',{exact:true})).toHaveValue(saved[2].id)
  await dialog.getByRole('button',{name:'Load earlier assessments',exact:true}).click()
  await expect(trend.locator('circle')).toHaveCount(27)
  await expect(trend).not.toContainText('Load earlier assessments below')
  await expect(dialog.getByLabel('Earlier assessment',{exact:true})).toHaveValue(saved[2].id)
  await trend.getByRole('button',{name:'Compare first and latest',exact:true}).click()
  await expect(dialog.getByLabel('Earlier assessment',{exact:true})).toHaveValue(saved[0].id)
  expect(server.reads).toBe(3);expect(server.shares).toHaveLength(0)
})

test('TiQ trend clears during a failed refresh and ignores its disconnected shortcut',async({page,server})=>{
  server.add(tiqPlayer,tiqAnswers,'2026-11-17');server.add(tiqPlayer,{...tiqAnswers,serve:3},'2026-11-19')
  await open(page);const dialog=await history(page),trend=dialog.getByRole('region',{name:'TiQ progress',exact:true})
  const old=await trend.getByRole('button',{name:'Compare first and latest',exact:true}).elementHandle()
  server.holdRead=true
  await dialog.getByRole('button',{name:'Refresh history',exact:true}).click()
  await expect(trend).toHaveCount(0)
  await old!.evaluate(el=>(el as HTMLButtonElement).click())
  await expect(dialog.locator('.tiq-progress-comparison')).toHaveCount(0)
  server.releaseRead();await expect(trend).toBeVisible()
  expect(server.reads).toBe(3)
  server.failRead=true
  await dialog.getByRole('button',{name:'Refresh history',exact:true}).click()
  await expect(dialog.getByRole('status')).toContainText('couldn’t be confirmed')
  await expect(trend).toHaveCount(0)
  await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click())
  await expect(dialog).toHaveCount(0);await expect(page.locator('.tiq-progress-trend')).toHaveCount(0)
  expect(server.shares).toHaveLength(0)
})

test('TiQ trend includes only coach-shared assessments and clears after revocation',async({page,server})=>{
  const first=server.add(tiqStudent,{...tiqAnswers,serve:1},'2026-11-17')
  const latest=server.add(tiqStudent,tiqAnswers,'2026-11-18')
  server.add(tiqStudent,{serve:3,return:3,rally:3,movement:3,net:3,points:3},'2026-11-19')
  for(const selected of [first,latest])server.shares.push({assessment:selected.id,student:'student-one',name:'Coach Alex',operation:crypto.randomUUID(),shared:true,active:true})
  await open(page);await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="coach"]').click()
  await page.getByRole('button',{name:'For coaches',exact:true}).click();await page.locator('[data-app-destination="coach-workspace"]').click()
  const workspace=page.getByRole('dialog',{name:'Coach workspace',exact:true});await workspace.getByRole('button',{name:/Alex Rivera/}).click()
  await workspace.getByRole('button',{name:'Coach assessments',exact:true}).click()
  await page.getByRole('dialog',{name:'Coach assessments',exact:true}).getByRole('button',{name:'Player self-assessments'}).click()
  const dialog=page.getByRole('dialog',{name:'Shared player TiQ',exact:true}),trend=dialog.getByRole('region',{name:'TiQ progress',exact:true})
  await expect(trend.locator('circle')).toHaveCount(2);await expect(trend.locator('[data-tiq-trend-latest]')).toHaveText('7 / 10')
  await expect(trend).toContainText('Only assessments shared with you are included.')
  const reads=server.reads
  await trend.getByRole('button',{name:'Compare first and latest',exact:true}).click()
  await expect(dialog.getByLabel('Earlier assessment',{exact:true})).toHaveValue(first.id)
  await expect(dialog.getByLabel('Later assessment',{exact:true})).toHaveValue(latest.id)
  expect(server.reads).toBe(reads)
  server.shares.find(share=>share.assessment===first.id)!.shared=false
  await dialog.getByRole('button',{name:'Refresh history',exact:true}).click()
  await expect(dialog.locator('.tiq-account-entry')).toHaveCount(1);await expect(trend).toHaveCount(0)
  server.connected=false
  await dialog.getByRole('button',{name:'Refresh history',exact:true}).click()
  await expect(dialog.locator('.tiq-account-entry')).toHaveCount(0)
})

test('TiQ trend keeps same-day save order and omits ambiguous tied assessments',async({page,server})=>{
  const first=server.add(tiqPlayer,{...tiqAnswers,serve:1},'2026-11-19')
  const latest=server.add(tiqPlayer,tiqAnswers,'2026-11-19')
  first.createdAt='2026-11-20T12:00:00.000001Z';latest.createdAt='2026-11-20T12:00:00.000002Z'
  await open(page);const dialog=await history(page),trend=dialog.getByRole('region',{name:'TiQ progress',exact:true})
  await expect(trend.locator('circle')).toHaveCount(2)
  await trend.locator('summary').click()
  await expect(trend.locator('ol li').first()).toContainText('1 of 2')
  await trend.getByRole('button',{name:'Compare first and latest',exact:true}).click()
  await expect(dialog.getByLabel('Earlier assessment',{exact:true})).toHaveValue(first.id)
  latest.createdAt=first.createdAt
  await dialog.getByRole('button',{name:'Refresh history',exact:true}).click()
  await expect(trend).toHaveCount(0);await expect(dialog.locator('.tiq-account-entry')).toHaveCount(2)
})

test('assessment navigation keeps partial answers before leaving My Lab',async({page,server})=>{
  await page.setViewportSize({width:320,height:844});await open(page,true)
  const rating=card(page)
  await rating.getByRole('button',{name:'Find my level',exact:true}).click()
  const answer=rating.getByRole('combobox',{name:'How reliable is your serve?',exact:true})
  await answer.selectOption('1')
  await page.locator('.app-navigation [data-screen="explore"]').click()
  await expect(rating.getByRole('heading',{name:'Discard unsaved answers?',exact:true})).toBeFocused()
  await rating.getByRole('button',{name:'Keep answering',exact:true}).click()
  await expect(answer).toHaveValue('1');await expect(answer).toBeFocused()
  expect(server.ordered(tiqPlayer)).toHaveLength(0);expect(server.shares).toHaveLength(0)
})

for(const destination of ['lab','explore','teams','compete','more'])test('assessment navigation reviews changed answers before opening '+destination,async({page,server})=>{
  const original=server.add(tiqPlayer,tiqAnswers)
  await open(page);const rating=card(page)
  await rating.getByRole('button',{name:'Retake',exact:true}).click()
  await rating.getByRole('combobox',{name:'How reliable is your serve?',exact:true}).selectOption('3')
  const target=page.locator('.app-navigation [data-screen="'+destination+'"]')
  await target.click()
  await expect(rating.getByRole('heading',{name:'Discard unsaved answers?',exact:true})).toBeVisible()
  await expect(rating).toContainText('Leaving My Lab discards the answers you have not saved.')
  expect(server.ordered(tiqPlayer)).toEqual([original])
  await rating.getByRole('button',{name:'Discard answers',exact:true}).click()
  await expect(target).toHaveAttribute('aria-current','page')
  await expect(page.locator('.starter-tiq-form')).toHaveCount(0)
  expect(server.ordered(tiqPlayer)).toEqual([original]);expect(server.shares).toHaveLength(0)
})

for(const step of [2,3])test('assessment navigation restores step '+step+' and its current answer',async({page,server},info)=>{
  await page.setViewportSize({width:320,height:844});await open(page,true)
  const rating=card(page),form=rating.locator('.starter-tiq-form')
  await rating.getByRole('button',{name:'Find my level',exact:true}).click()
  for(const field of await form.locator('select').all())await field.selectOption('2')
  await form.getByRole('button',{name:'Continue',exact:true}).click()
  let label='How do you build a point when the score gets tight?'
  if(step===3){
    for(const field of await form.locator('select').all())await field.selectOption('2')
    await form.getByRole('button',{name:'Continue',exact:true}).click()
    label='How do you create an opening in singles?'
  }
  const answer=rating.getByRole('combobox',{name:label,exact:true});await answer.selectOption('1')
  await page.locator('#refresh').click()
  const warning=rating.getByRole('heading',{name:'Discard unsaved answers?',exact:true})
  await expect(warning).toBeFocused()
  await page.evaluate(()=>{window.dispatchEvent(new Event('online'));(window as unknown as {refreshNavigationSession:()=>void}).refreshNavigationSession()})
  await expect(warning).toBeVisible();expect(await rating.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  if(step===3&&info.project.name==='mobile-webkit')await rating.screenshot({path:info.outputPath('tiq-navigation-warning-320.png')})
  await rating.getByRole('button',{name:'Keep answering',exact:true}).click()
  await expect(form.getByRole('progressbar')).toHaveAttribute('value',String(step))
  await expect(answer).toHaveValue('1');await expect(answer).toBeFocused()
  if(step===3){
    await rating.getByRole('combobox',{name:'How do you handle being pulled wide in singles?',exact:true}).selectOption('1')
  }else{
    await rating.getByRole('combobox',{name:'How do you move between shots?',exact:true}).selectOption('2')
    await rating.getByRole('combobox',{name:'How comfortable are you finishing at net?',exact:true}).selectOption('2')
    await form.getByRole('button',{name:'Continue',exact:true}).click()
  }
  await form.getByRole('button',{name:'Save to my account',exact:true}).click()
  await expect(rating).toContainText('Saved to your account')
  const saved=server.ordered(tiqPlayer);expect(saved).toHaveLength(1);expect(server.shares).toHaveLength(0)
  expect(saved[0].answers).toEqual(step===2?{...tiqAnswers,points:1}:{...tiqAnswers,'singles-build':1,'singles-cover':1})
})

for(const mode of ['new','retake'])test('assessment navigation leaves unchanged '+mode+' answers without a warning',async({page,server})=>{
  const original=mode==='retake'?server.add(tiqPlayer,tiqAnswers):null
  await open(page);const rating=card(page)
  await rating.getByRole('button',{name:original?'Retake':'Find my level',exact:true}).click()
  if(original){const answer=rating.getByRole('combobox').first();await answer.selectOption('3');await answer.selectOption('2')}
  await page.locator('.app-navigation [data-screen="teams"]').click()
  await expect(page.locator('.app-navigation [data-screen="teams"]')).toHaveAttribute('aria-current','page')
  await expect(page.getByRole('heading',{name:'Discard unsaved answers?',exact:true})).toHaveCount(0)
  expect(server.ordered(tiqPlayer)).toEqual(original?[original]:[])
})

test('assessment navigation uses the latest selected tab and clears a kept departure',async({page,server})=>{
  await open(page);const rating=card(page)
  await rating.getByRole('button',{name:'Find my level',exact:true}).click()
  const answer=rating.getByRole('combobox').first();await answer.selectOption('1')
  await page.locator('.app-navigation [data-screen="explore"]').click()
  await expect(rating.getByRole('heading',{name:'Discard unsaved answers?',exact:true})).toBeVisible()
  await page.locator('.app-navigation [data-screen="teams"]').click()
  await rating.getByRole('button',{name:'Discard answers',exact:true}).click()
  await expect(page.locator('.app-navigation [data-screen="teams"]')).toHaveAttribute('aria-current','page')
  await page.locator('.app-navigation [data-screen="lab"]').click()
  await rating.getByRole('button',{name:'Find my level',exact:true}).click();await answer.selectOption('2')
  await page.locator('.app-navigation [data-screen="explore"]').click()
  await rating.getByRole('button',{name:'Keep answering',exact:true}).click()
  await rating.getByRole('button',{name:'Cancel',exact:true}).click()
  await rating.getByRole('button',{name:'Discard answers',exact:true}).click()
  await expect(page.locator('.app-navigation [data-screen="lab"]')).toHaveAttribute('aria-current','page')
  await expect(rating.getByRole('button',{name:'Find my level',exact:true})).toBeFocused()
  expect(server.ordered(tiqPlayer)).toHaveLength(0)
})

test('assessment navigation can keep answers after Cancel without a hidden departure',async({page})=>{
  await open(page);const rating=card(page)
  await rating.getByRole('button',{name:'Find my level',exact:true}).click()
  const answer=rating.getByRole('combobox').first();await answer.selectOption('1')
  await rating.getByRole('button',{name:'Cancel',exact:true}).click()
  await page.locator('.app-navigation [data-screen="more"]').click()
  await rating.getByRole('button',{name:'Keep answering',exact:true}).click()
  await expect(answer).toHaveValue('1');await expect(answer).toBeFocused()
  await rating.getByRole('button',{name:'Cancel',exact:true}).click()
  await rating.getByRole('button',{name:'Keep answering',exact:true}).click()
  await expect(rating.locator('#starter-tiq-step')).toBeFocused()
  await expect(page.locator('.app-navigation [data-screen="lab"]')).toHaveAttribute('aria-current','page')
})

test('assessment navigation ignores an old discard after the account changes',async({page,server})=>{
  const original=server.add(tiqPlayer,tiqAnswers)
  await open(page);const rating=card(page)
  await rating.getByRole('button',{name:'Retake',exact:true}).click();await rating.getByRole('combobox').first().selectOption('3')
  await page.locator('.app-navigation [data-screen="explore"]').click()
  await expect(rating.getByRole('heading',{name:'Discard unsaved answers?',exact:true})).toBeVisible()
  await page.evaluate(()=>{
    const stale=document.querySelector<HTMLButtonElement>('[data-starter-discard]')!
    ;(window as unknown as {oldAssessmentDiscard:()=>void}).oldAssessmentDiscard=()=>stale.click()
    ;(window as unknown as {switchNavigationOwner:()=>void}).switchNavigationOwner()
  })
  await expect(rating.getByRole('button',{name:'Find my level',exact:true})).toBeVisible()
  await page.evaluate(()=>(window as unknown as {oldAssessmentDiscard:()=>void}).oldAssessmentDiscard())
  await expect(page.locator('.app-navigation [data-screen="lab"]')).toHaveAttribute('aria-current','page')
  await expect(page.locator('.starter-tiq-form')).toHaveCount(0)
  expect(server.ordered(tiqPlayer)).toEqual([original]);expect(server.ordered(tiqStudent)).toHaveLength(0)
})

test('assessment navigation holds the view until the current save finishes',async({page,server})=>{
  const originalRequest=server.request;let release!:()=>void;const waiting=new Promise<void>(resolve=>{release=resolve})
  const saves:TiqFixtureRequest[]=[]
  server.request=async request=>{if(request.method==='POST'&&(request.write as {kind?:string})?.kind==='save'){saves.push(request);await waiting}return originalRequest(request)}
  await open(page);await assess(page);const rating=card(page)
  await rating.getByRole('button',{name:'Save to my account',exact:true}).click()
  await expect.poll(()=>saves.length).toBe(1)
  await page.locator('.app-navigation [data-screen="more"]').click()
  await expect(rating.getByText('Your assessment is still saving. Try leaving again when it finishes.',{exact:true})).toBeFocused()
  await expect(rating.getByRole('button',{name:'Save to my account',exact:true})).toBeDisabled()
  await expect(page.getByRole('heading',{name:'Discard unsaved answers?',exact:true})).toHaveCount(0)
  release();await expect(rating).toContainText('Saved to your account')
  await expect(page.locator('.app-navigation [data-screen="lab"]')).toHaveAttribute('aria-current','page')
  await page.locator('.app-navigation [data-screen="more"]').click()
  await expect(page.locator('.app-navigation [data-screen="more"]')).toHaveAttribute('aria-current','page')
  expect(saves).toHaveLength(1);expect(server.ordered(tiqPlayer)).toHaveLength(1);expect(server.shares).toHaveLength(0)
})

test('assessment navigation leaves durable unconfirmed answers available in Rating history',async({page,server})=>{
  await open(page);await assess(page);server.loseSaveReply=true;const rating=card(page)
  await rating.getByRole('button',{name:'Save to my account',exact:true}).click()
  await expect(rating).toContainText('An account save needs confirmation.')
  const saved=server.ordered(tiqPlayer)[0]
  await page.locator('.app-navigation [data-screen="explore"]').click()
  await expect(page.locator('.app-navigation [data-screen="explore"]')).toHaveAttribute('aria-current','page')
  await page.locator('.app-navigation [data-screen="lab"]').click()
  await expect(rating).toContainText('An account save needs confirmation.')
  const dialog=await history(page);await dialog.getByRole('button',{name:'Check saved assessment',exact:true}).click()
  await expect(dialog.getByRole('status')).toContainText('Assessment saved to your account.')
  expect(server.ordered(tiqPlayer)).toEqual([saved]);expect(server.shares).toHaveLength(0)
})

test('assessment navigation reviews both an assessment and a scorecard without losing kept edits',async({page,server})=>{
  const original=server.add(tiqPlayer,tiqAnswers);await open(page)
  await page.evaluate(()=>{
    const fixture=(window as unknown as typeof import('../fixtures/mobile-personal-matches')).personalMatchFixture
    fixture.rows.push({id:crypto.randomUUID(),revision:crypto.randomUUID(),owner_user_id:'11111111-1111-4111-8111-111111111111',created_at:'2026-11-01T12:00:00Z',match_date:'2026-11-01',calendar_match_id:null,format:'singles',outcome:'Won',score:'6-4 6-3',opponent:'Assessment practice partner'})
  })
  await page.locator('#refresh').click()
  await page.getByRole('button',{name:'Open scorecard for Assessment practice partner',exact:true}).click()
  await page.getByRole('article',{name:'Saved scorecard',exact:true}).getByRole('button',{name:'Edit scorecard',exact:true}).click()
  const score=page.locator('[data-match-editor]').getByLabel('Score',{exact:true});await score.fill('6-0 6-0')
  const rating=card(page);await rating.getByRole('button',{name:'Retake',exact:true}).click()
  const answer=rating.getByRole('combobox').first();await answer.selectOption('3')
  await page.locator('.app-navigation [data-screen="explore"]').click()
  await rating.getByRole('button',{name:'Keep answering',exact:true}).click()
  await expect(answer).toHaveValue('3');await expect(score).toHaveValue('6-0 6-0')
  await page.locator('.app-navigation [data-screen="explore"]').click()
  await rating.getByRole('button',{name:'Discard answers',exact:true}).click()
  const warning=page.getByRole('dialog',{name:'Leave unsaved changes?',exact:true});await expect(warning).toBeVisible()
  await warning.getByRole('button',{name:'Keep editing',exact:true}).click()
  await expect(score).toHaveValue('6-0 6-0');await expect(score).toBeFocused();await expect(rating.locator('.starter-tiq-form')).toHaveCount(0)
  expect(server.ordered(tiqPlayer)).toEqual([original])
  expect(await page.evaluate(()=>(window as unknown as typeof import('../fixtures/mobile-personal-matches')).personalMatchFixture.rows[0].score)).toBe('6-4 6-3')
})
async function open(page:Page,large=false){await page.goto(origin+'/?unlinked=1&tiq-account=1'+(large?'&large=1':''));await expect(card(page)).toHaveAttribute('data-tiq-account','ready')}
async function history(page:Page){await card(page).getByRole('button',{name:'Rating history & sharing'}).click();const dialog=page.getByRole('dialog',{name:'Your TiQ history',exact:true});await expect(dialog).toBeVisible();await expect(dialog.locator('[data-tiq-status]')).not.toContainText('Loading');return dialog}
async function assess(page:Page){
  await card(page).getByRole('button',{name:'Find my level',exact:true}).click()
  for(const label of ['How reliable is your serve?','What can you do against a match-speed serve?','How steady is your baseline rally?'])await card(page).getByRole('combobox',{name:label,exact:true}).selectOption('2')
  await card(page).getByRole('button',{name:'Continue',exact:true}).click()
  for(const label of ['How do you move between shots?','How comfortable are you finishing at net?','How do you build a point when the score gets tight?'])await card(page).getByRole('combobox',{name:label,exact:true}).selectOption('2')
  await card(page).getByRole('button',{name:'Continue',exact:true}).click()
}
test('history change recovery keeps a sharing update open until its receipt arrives',async({page,server})=>{
  server.add()
  const original=server.request,writes:TiqFixtureRequest[]=[]
  let release:()=>void=()=>{}
  const receipt=new Promise<void>(resolve=>{release=resolve})
  server.request=async request=>{
    const response=await original(request)
    if(request.method==='POST'){writes.push(structuredClone(request));await receipt}
    return response
  }
  await open(page);const dialog=await history(page)
  const entry=dialog.locator('.tiq-account-entry').first()
  await entry.getByLabel('Share with a coach').selectOption('coach-one')
  await entry.getByRole('button',{name:'Share assessment',exact:true}).click()
  await expect.poll(()=>writes.length).toBe(1)
  try{
    await dialog.getByRole('button',{name:'Close',exact:true}).click()
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('[data-tiq-status]')).toHaveText('Your rating change is still saving. Try closing again when it finishes.')
    await cancelHistory(page,dialog);await expect(dialog).toBeVisible()
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('tenaceiq:navigate',{detail:{href:'/coach'}})))
    await expect(dialog).toBeVisible()
  }finally{release()}
  await expect(dialog.locator('[data-tiq-status]')).toContainText('shared with the selected coach')
  await expect(page.locator('body')).toHaveAttribute('data-screen','lab')
  expect(writes).toHaveLength(1)
  await dialog.getByRole('button',{name:'Close',exact:true}).click()
  await expect(dialog).toHaveCount(0)
})

type HistoryChange='save'|'share'|'revoke'|'delete'
async function prepareHistoryChange(page:Page,server:Server,kind:HistoryChange,large=false){
  const row=server.add()
  if(kind==='save')await page.addInitScript(owner=>localStorage.setItem('starter-tiq:v2:'+owner,JSON.stringify({current:{date:'2026-11-17',answers:{serve:1,return:2,rally:2,movement:2,net:2,points:2}},previous:null})),tiqPlayer)
  if(kind==='revoke')server.shares.push({assessment:row.id,student:'coach-one',name:'Morgan Courts',operation:crypto.randomUUID(),shared:true,active:true})
  await open(page,large);const dialog=await history(page),entry=dialog.locator('.tiq-account-entry').first()
  if(kind==='save')await dialog.locator('.tiq-device-history>summary').click()
  if(kind==='share')await entry.getByLabel('Share with a coach').selectOption('coach-one')
  if(kind==='delete')await entry.getByRole('button',{name:'Delete assessment',exact:true}).click()
  const start=()=>kind==='save'?dialog.getByRole('button',{name:'Save device assessment to account',exact:true}).click()
    :entry.getByRole('button',{name:kind==='share'?'Share assessment':kind==='revoke'?'Stop sharing':'Delete from account',exact:true}).click()
  return {dialog,start}
}
const leaveHistory=(page:Page)=>page.getByRole('dialog',{name:'Leave an unconfirmed rating change?',exact:true})
async function cancelHistory(page:Page,dialog:Locator){
  await dialog.evaluate(element=>element.addEventListener('cancel',()=>element.setAttribute('data-test-cancelled','true'),{once:true}))
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveAttribute('data-test-cancelled','true')
}

for(const kind of ['save','revoke','delete'] as const)test('history change recovery holds '+kind+' until its receipt arrives',async({page,server})=>{
  const original=server.request,writes:TiqFixtureRequest[]=[]
  let release:()=>void=()=>{}
  const receipt=new Promise<void>(resolve=>{release=resolve})
  server.request=async request=>{const response=await original(request);if(request.method==='POST'){writes.push(structuredClone(request));await receipt}return response}
  const {dialog,start}=await prepareHistoryChange(page,server,kind)
  await start();await expect.poll(()=>writes.length).toBe(1)
  try{
    await dialog.getByRole('button',{name:'Close',exact:true}).click()
    await expect(dialog).toBeVisible();await expect(dialog.locator('[data-tiq-status]')).toBeFocused()
    await cancelHistory(page,dialog);await expect(dialog).toBeVisible()
  }finally{release()}
  await expect(dialog.locator('[data-tiq-status]')).toContainText(kind==='save'?'Assessment saved':kind==='revoke'?'Sharing stopped':'Assessment deleted')
  expect(writes).toHaveLength(1)
  await dialog.getByRole('button',{name:'Close',exact:true}).click();await expect(dialog).toHaveCount(0)
})

for(const kind of ['save','share','revoke','delete'] as const)test('history change recovery keeps and retries the same '+kind+' after a lost receipt',async({page,server},info)=>{
  const original=server.request,writes:TiqFixtureRequest[]=[]
  server.request=async request=>{
    const response=await original(request)
    if(request.method==='POST'){writes.push(structuredClone(request));if(writes.length===1)return {body:{ok:false},status:503}}
    return response
  }
  await page.setViewportSize({width:320,height:844})
  const {dialog,start}=await prepareHistoryChange(page,server,kind,true)
  await start();await expect(dialog.locator('[data-tiq-status]')).toContainText('change wasn’t confirmed')
  await dialog.getByRole('button',{name:'Close',exact:true}).click()
  const warning=leaveHistory(page);await expect(warning).toBeVisible();await expect(warning.getByRole('heading')).toBeFocused()
  await expect(warning).toContainText('may already be saved')
  expect(await warning.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  if(kind==='share'&&info.project.name==='mobile-webkit')await warning.screenshot({path:info.outputPath('tiq-history-unconfirmed-320.png')})
  await warning.getByRole('button',{name:'Keep reviewing',exact:true}).click()
  await expect(warning).not.toBeVisible();await expect(dialog.getByRole('button',{name:'Close',exact:true})).toBeFocused()
  const retry=dialog.getByRole('button',{name:'Retry same change',exact:true})
  await retry.focus();await page.keyboard.press('Escape');await expect(warning).toBeVisible()
  await page.keyboard.press('Escape');await expect(warning).not.toBeVisible();await expect(retry).toBeFocused()
  expect(writes).toHaveLength(1)
  await retry.click();await expect(dialog.locator('[data-tiq-status]')).toContainText(kind==='save'?'Assessment saved':kind==='share'?'shared with the selected coach':kind==='revoke'?'Sharing stopped':'Assessment deleted')
  expect(writes).toHaveLength(2);expect(writes[1]).toEqual(writes[0])
  expect(server.ordered(tiqPlayer)).toHaveLength(kind==='delete'?0:kind==='save'?2:1)
  expect(server.shares.filter(share=>share.shared)).toHaveLength(kind==='share'?1:0)
})

for(const kind of ['save','share','revoke','delete'] as const)test('history change recovery leaves unconfirmed '+kind+' without posting again',async({page,server})=>{
  const original=server.request,writes:TiqFixtureRequest[]=[]
  server.request=async request=>{const response=await original(request);if(request.method==='POST'){writes.push(structuredClone(request));if(writes.length===1)return {body:{ok:false},status:503}}return response}
  const {dialog,start}=await prepareHistoryChange(page,server,kind)
  await start();await expect(dialog.locator('[data-tiq-status]')).toContainText('change wasn’t confirmed')
  await dialog.getByRole('button',{name:'Close',exact:true}).click()
  await leaveHistory(page).getByRole('button',{name:'Leave history',exact:true}).click()
  await expect(dialog).toHaveCount(0)
  await expect(card(page).getByRole('button',{name:'Rating history & sharing',exact:true})).toBeFocused()
  const reopened=await history(page)
  await expect(reopened.locator('.tiq-account-entry')).toHaveCount(kind==='delete'?0:kind==='save'?2:1)
  if(kind==='save')await expect(reopened.getByRole('button',{name:'Check saved assessment',exact:true})).toBeVisible()
  if(kind==='share')await expect(reopened.locator('.tiq-account-entry').first()).toContainText('Shared with Morgan Courts')
  if(kind==='revoke')await expect(reopened.locator('.tiq-account-entry').first()).toContainText('Private')
  expect(writes).toHaveLength(1)
})

test('history change recovery clears a kept destination and follows a later explicit handoff',async({page,server})=>{
  const original=server.request;let posts=0
  server.request=async request=>{const response=await original(request);if(request.method==='POST'){posts++;return {body:{ok:false},status:503}}return response}
  let prepared=await prepareHistoryChange(page,server,'share')
  await prepared.start();await expect(prepared.dialog.locator('[data-tiq-status]')).toContainText('change wasn’t confirmed')
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('tenaceiq:navigate',{detail:{href:'/coach'}})))
  await leaveHistory(page).getByRole('button',{name:'Keep reviewing',exact:true}).click()
  await prepared.dialog.getByRole('button',{name:'Close',exact:true}).click()
  await leaveHistory(page).getByRole('button',{name:'Leave history',exact:true}).click()
  await expect(page.locator('body')).toHaveAttribute('data-screen','lab')
  prepared={dialog:await history(page),start:prepared.start}
  await expect(prepared.dialog.locator('.tiq-account-entry')).toContainText('Shared with Morgan Courts')
  await prepared.dialog.locator('.tiq-account-entry').getByRole('button',{name:'Stop sharing',exact:true}).click()
  await expect(prepared.dialog.locator('[data-tiq-status]')).toContainText('change wasn’t confirmed')
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('tenaceiq:navigate',{detail:{href:'/coach'}})))
  await expect(leaveHistory(page)).toBeVisible()
  await leaveHistory(page).getByRole('button',{name:'Leave history',exact:true}).click()
  await expect(page.locator('body')).toHaveAttribute('data-screen','coach')
  expect(posts).toBe(2)
})

for(const mode of ['failed refresh','moved focus'] as const)test('history change recovery preserves return focus through '+mode,async({page,server})=>{
  const original=server.request;let posts=0,holdNextRead=false,held=false,release:()=>void=()=>{}
  const refresh=new Promise<void>(resolve=>{release=resolve})
  server.request=async request=>{
    if(request.method==='GET'&&holdNextRead){holdNextRead=false;held=true;await refresh;if(mode==='failed refresh')return {body:{ok:false},status:503}}
    const response=await original(request)
    if(request.method==='POST'){posts++;return {body:{ok:false},status:503}}
    return response
  }
  const {dialog,start}=await prepareHistoryChange(page,server,'share')
  await start();await expect(dialog.locator('[data-tiq-status]')).toContainText('change wasn’t confirmed')
  await dialog.getByRole('button',{name:'Close',exact:true}).click();holdNextRead=true
  await leaveHistory(page).getByRole('button',{name:'Leave history',exact:true}).click()
  await expect.poll(()=>held).toBe(true)
  const historyButton=card(page).getByRole('button',{name:'Rating history & sharing',exact:true})
  const beforeRefresh=await historyButton.elementHandle()
  await expect(historyButton).toBeFocused()
  if(mode==='moved focus')await page.locator('#refresh').focus()
  release()
  await expect.poll(()=>beforeRefresh!.evaluate(element=>element.isConnected)).toBe(false)
  await expect(mode==='moved focus'?page.locator('#refresh'):historyButton).toBeFocused()
  if(mode==='failed refresh')await expect(card(page)).toContainText('Account sync is unavailable.')
  expect(posts).toBe(1)
})

test('history change recovery closes a read-only load without blocking or replaying it',async({page,server})=>{
  server.add();await open(page)
  server.holdRead=true
  await card(page).getByRole('button',{name:'Rating history & sharing',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Your TiQ history',exact:true})
  await expect(dialog.locator('[data-tiq-status]')).toHaveText('Loading rating history…')
  await dialog.getByRole('button',{name:'Close',exact:true}).click();await expect(dialog).toHaveCount(0)
  server.releaseRead()
  await expect(card(page)).toContainText('Saved to your account')
  await expect(leaveHistory(page)).toHaveCount(0)
})

for(const state of ['saving','unconfirmed'] as const)test('history change recovery clears '+state+' data and old actions when the account changes',async({page,server})=>{
  const original=server.request;let posts=0,release:()=>void=()=>{}
  const receipt=new Promise<void>(resolve=>{release=resolve})
  server.request=async request=>{const response=await original(request);if(request.method==='POST'){posts++;if(state==='saving')await receipt;else return {body:{ok:false},status:503}}return response}
  const {dialog,start}=await prepareHistoryChange(page,server,'share')
  await start();await expect.poll(()=>posts).toBe(1)
  if(state==='unconfirmed'){
    await expect(dialog.locator('[data-tiq-status]')).toContainText('change wasn’t confirmed')
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('tenaceiq:navigate',{detail:{href:'/coach'}})))
    await expect(leaveHistory(page)).toBeVisible()
    await leaveHistory(page).getByRole('button',{name:'Leave history',exact:true}).evaluate(button=>{(window as unknown as {oldHistoryLeave:HTMLElement}).oldHistoryLeave=button as HTMLElement})
  }
  await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click())
  release()
  await expect(card(page)).toHaveAttribute('data-tiq-account','ready')
  await expect(dialog).toHaveCount(0);await expect(leaveHistory(page)).toHaveCount(0)
  await page.evaluate(()=>(window as unknown as {oldHistoryLeave?:HTMLElement}).oldHistoryLeave?.click())
  await expect(page.locator('body')).toHaveAttribute('data-screen','lab')
  await expect(card(page).getByRole('button',{name:'Find my level',exact:true})).toBeVisible()
  expect(posts).toBe(1);expect(server.ordered(tiqStudent)).toHaveLength(0)
})

test('preserves device-only assessments until explicit import and restores the account rating on another device',async({page,browser,server})=>{
  const device=JSON.stringify({current:{date:'2026-11-17',answers:tiqAnswers},previous:{date:'2026-11-16',answers:{...tiqAnswers,serve:1}}})
  await page.addInitScript(({owner,device})=>localStorage.setItem('starter-tiq:v2:'+owner,device),{owner:tiqPlayer,device})
  await open(page);expect(server.ordered(tiqPlayer)).toHaveLength(0)
  await expect(card(page)).toContainText('Private on this device')
  let dialog=await history(page);await dialog.locator('.tiq-device-history>summary').click()
  await dialog.getByRole('button',{name:'Save device assessment to account',exact:true}).first().click()
  await expect(dialog.getByRole('status')).toContainText('Assessment saved to your account.')
  expect(server.ordered(tiqPlayer)).toHaveLength(1);expect(server.shares).toHaveLength(0)
  expect(await page.evaluate(owner=>localStorage.getItem('starter-tiq:v2:'+owner),tiqPlayer)).toBe(device)
  await dialog.getByRole('button',{name:'Close',exact:true}).click();await expect(card(page)).toContainText('Saved to your account')
  const context=await browser.newContext({viewport:{width:390,height:844}})
  try{
    const second=await context.newPage();await install(second,server);await open(second)
    await expect(card(second).locator('.starter-tiq-level')).toContainText('7 / 10')
    expect(await second.evaluate(owner=>localStorage.getItem('starter-tiq:v2:'+owner),tiqPlayer)).toBeNull()
    dialog=await history(page);await dialog.locator('.tiq-device-history>summary').click()
    await dialog.getByRole('button',{name:'Save device assessment to account',exact:true}).first().click()
    await expect(dialog.getByRole('status')).toContainText('Assessment saved');expect(server.ordered(tiqPlayer)).toHaveLength(1)
  }finally{await context.close()}
})
test('browses earlier ratings and all six skill changes without phone overflow',async({page,server},info)=>{
  await page.setViewportSize({width:320,height:720})
  for(let n=1;n<=27;n++)server.add(tiqPlayer,{...tiqAnswers,serve:n===27?3:1},'2026-10-'+String(n).padStart(2,'0'))
  await open(page,true);const dialog=await history(page)
  await expect(dialog.locator('.tiq-account-entry')).toHaveCount(25)
  await dialog.locator('.tiq-account-entry details>summary').first().click()
  await expect(dialog.locator('.tiq-account-entry').first()).toContainText('Previously Building')
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  await dialog.screenshot({path:info.outputPath('tiq-account-history.png')})
  await dialog.getByRole('button',{name:'Load earlier assessments'}).click();await expect(dialog.locator('.tiq-account-entry')).toHaveCount(27)
  expect(server.reads).toBe(3)
})
for(const width of [320,390]){
test(`assessment cancellation keeps partial answers across steps at ${width}px`,async({page,server},info)=>{
  await page.setViewportSize({width,height:844});await open(page,width===320)
  const rating=card(page),form=rating.locator('.starter-tiq-form')
  const start=rating.getByRole('button',{name:'Find my level',exact:true})
  const reads=server.reads
  await start.click();await rating.getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(start).toBeFocused()
  await start.click();await form.locator('select').nth(0).selectOption('1')
  await form.getByRole('button',{name:'Cancel',exact:true}).click()
  const confirm=rating.getByRole('heading',{name:'Discard unsaved answers?',exact:true})
  await expect(confirm).toBeFocused()
  await rating.getByRole('button',{name:'Keep answering',exact:true}).click()
  await expect(rating.locator('#starter-tiq-step')).toBeFocused()
  await expect(form.locator('select').nth(0)).toHaveValue('1')
  await expect(form.locator('select').nth(1)).toHaveValue('')
  await form.locator('select').nth(1).selectOption('2');await form.locator('select').nth(2).selectOption('3')
  await form.getByRole('button',{name:'Continue',exact:true}).click()
  await form.locator('select').nth(0).selectOption('1');await form.locator('select').nth(1).selectOption('0')
  await form.getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(confirm).toBeVisible()
  await page.evaluate(()=>window.dispatchEvent(new Event('online')))
  await expect(confirm).toBeVisible()
  expect(await rating.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  if(width===320&&info.project.name==='mobile-webkit')await rating.screenshot({path:info.outputPath('assessment-cancel-confirmation.png')})
  await rating.getByRole('button',{name:'Keep answering',exact:true}).click()
  await expect(form.getByRole('progressbar')).toHaveAttribute('value','2')
  await expect(form.locator('select').nth(0)).toHaveValue('1')
  await expect(form.locator('select').nth(1)).toHaveValue('0')
  await expect(form.locator('select').nth(2)).toHaveValue('')
  await form.getByRole('button',{name:'Back',exact:true}).click()
  await expect(form.locator('select').nth(0)).toHaveValue('1')
  await expect(form.locator('select').nth(2)).toHaveValue('3')
  await form.getByRole('button',{name:'Continue',exact:true}).click()
  await form.getByRole('button',{name:'Cancel',exact:true}).click()
  await rating.getByRole('button',{name:'Discard answers',exact:true}).click()
  await expect(start).toBeFocused()
  expect(server.ordered(tiqPlayer)).toHaveLength(0);expect(server.shares).toHaveLength(0);expect(server.reads).toBe(reads)
  expect(await page.evaluate(owner=>localStorage.getItem('starter-tiq:v2:'+owner),tiqPlayer)).toBeNull()
  await start.click();await expect(form.locator('select').nth(0)).toHaveValue('')
})

test(`assessment cancellation preserves the saved rating until explicit save at ${width}px`,async({page,server})=>{
  const original=server.add(tiqPlayer,tiqAnswers)
  await page.setViewportSize({width,height:844});await open(page,width===320)
  const rating=card(page),form=rating.locator('.starter-tiq-form'),retake=rating.getByRole('button',{name:'Retake',exact:true})
  await retake.click();await form.getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(retake).toBeFocused()
  await retake.click();await form.locator('select').nth(0).selectOption('3');await form.locator('select').nth(0).selectOption('2')
  await form.getByRole('button',{name:'Cancel',exact:true}).click();await expect(retake).toBeFocused()
  await retake.click();await form.locator('select').nth(0).selectOption('3')
  await form.getByRole('button',{name:'Continue',exact:true}).click();await form.locator('select').nth(0).selectOption('1')
  await form.getByRole('button',{name:'Cancel',exact:true}).click();await rating.getByRole('button',{name:'Discard answers',exact:true}).click()
  expect(server.ordered(tiqPlayer)).toEqual([original]);await expect(rating.locator('.starter-tiq-level')).toContainText('7 / 10')
  await retake.click();await expect(form.locator('select').nth(0)).toHaveValue('2')
  await form.locator('select').nth(0).selectOption('3');await form.getByRole('button',{name:'Continue',exact:true}).click()
  await form.locator('select').nth(0).selectOption('1');await form.getByRole('button',{name:'Cancel',exact:true}).click()
  await rating.getByRole('button',{name:'Keep answering',exact:true}).click()
  await expect(form.locator('select').nth(0)).toHaveValue('1')
  expect(server.ordered(tiqPlayer)).toEqual([original])
  await form.getByRole('button',{name:'Continue',exact:true}).click()
  await form.getByRole('button',{name:'Save to my account',exact:true}).click()
  await expect(rating).toContainText('Saved to your account')
  expect(server.ordered(tiqPlayer)).toHaveLength(2)
  expect(server.ordered(tiqPlayer)[0].answers).toEqual({...tiqAnswers,serve:3,movement:1})
  expect(server.ordered(tiqPlayer).find(row=>row.id===original.id)).toEqual(original)
  expect(server.shares).toHaveLength(0)
})
}

test('saves a new private account assessment and restores it after relaunch',async({page,server})=>{
  await open(page);await assess(page)
  await expect(card(page)).toContainText('Sharing with a coach is a separate choice.')
  await card(page).getByRole('button',{name:'Save to my account',exact:true}).click()
  await expect(card(page)).toContainText('Saved to your account');expect(server.ordered(tiqPlayer)).toHaveLength(1);expect(server.shares).toHaveLength(0)
  await page.reload();await expect(card(page).locator('.starter-tiq-level')).toContainText('7 / 10')
})
test('recovers a lost account save across relaunch without creating a second assessment',async({page,server})=>{
  await open(page);await assess(page);server.loseSaveReply=true
  await card(page).getByRole('button',{name:'Save to my account',exact:true}).click()
  await expect(card(page)).toContainText('An account save needs confirmation.')
  expect(server.ordered(tiqPlayer)).toHaveLength(1)
  await page.reload();await expect(card(page)).toContainText('An account save needs confirmation.')
  const dialog=await history(page);await dialog.getByRole('button',{name:'Check saved assessment',exact:true}).click()
  await expect(dialog.getByRole('status')).toContainText('Assessment saved to your account.')
  expect(server.ordered(tiqPlayer)).toHaveLength(1)
  expect(await page.evaluate(owner=>localStorage.getItem('tiq-account-pending:v1:'+owner),tiqPlayer)).toBeNull()
})
test('keeps answers after another device saves and requires reviewing the latest rating before resaving',async({page,server})=>{
  await open(page);await assess(page)
  server.add(tiqPlayer,{serve:3,return:3,rally:3,movement:3,net:3,points:3},new Date().toISOString().slice(0,10))
  await card(page).getByRole('button',{name:'Save to my account',exact:true}).click()
  await expect(card(page)).toContainText('An account save needs confirmation.')
  const dialog=await history(page);await dialog.getByRole('button',{name:'Check saved assessment',exact:true}).click()
  await expect(dialog.getByRole('button',{name:'Save kept assessment after review'})).toBeDisabled()
  expect(server.ordered(tiqPlayer)).toHaveLength(1)
  await dialog.getByRole('button',{name:'Refresh history'}).click()
  await expect(dialog.getByRole('button',{name:'Save kept assessment after review'})).toBeEnabled()
  await dialog.getByRole('button',{name:'Save kept assessment after review'}).click()
  await expect(dialog.getByRole('status')).toContainText('Assessment saved');expect(server.ordered(tiqPlayer)).toHaveLength(2)
})
test('shares only a chosen assessment, revokes it and confirms deletion separately',async({page,server},info)=>{
  server.add();server.add(tiqPlayer,{...tiqAnswers,serve:3})
  await open(page);const dialog=await history(page),entry=dialog.locator('.tiq-account-entry').first()
  expect(server.shares).toHaveLength(0)
  await entry.getByLabel('Share with a coach').selectOption('coach-one')
  await entry.getByRole('button',{name:'Share assessment',exact:true}).click()
  await expect(dialog.getByRole('status')).toContainText('shared with the selected coach')
  expect(server.shares.filter(s=>s.shared)).toHaveLength(1)
  await expect(entry.locator('h3')).toBeFocused()
  await expect(dialog.locator('[data-tiq-status]')).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
  await expect(dialog.locator('[data-tiq-status]')).toHaveCSS('border-left-width','0px')
  await dialog.screenshot({path:info.outputPath('tiq-coach-sharing.png')})
  await entry.getByRole('button',{name:'Stop sharing',exact:true}).click()
  await expect(dialog.getByRole('status')).toHaveText('Sharing stopped.');expect(server.shares.filter(s=>s.shared)).toHaveLength(0)
  await entry.getByRole('button',{name:'Delete assessment',exact:true}).click();expect(server.ordered(tiqPlayer)).toHaveLength(2)
  await entry.getByRole('button',{name:'Keep assessment',exact:true}).click();expect(server.ordered(tiqPlayer)).toHaveLength(2)
  await expect(entry.getByRole('button',{name:'Delete assessment',exact:true})).toBeFocused()
  await entry.getByRole('button',{name:'Delete assessment',exact:true}).click()
  await entry.getByRole('button',{name:'Delete from account',exact:true}).click()
  await expect(dialog.getByRole('status')).toHaveText('Assessment deleted from your account and coach sharing stopped.');expect(server.ordered(tiqPlayer)).toHaveLength(1)
})
test('shows coaches only shared player self-assessments and removes answers after access is revoked',async({page,server})=>{
  const selected=server.add(tiqStudent);server.add(tiqStudent,{...tiqAnswers,serve:3})
  server.shares.push({assessment:selected.id,student:'student-one',name:'Coach Alex',operation:crypto.randomUUID(),shared:true,active:true})
  await open(page);await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="coach"]').click()
  await page.getByRole('button',{name:'For coaches',exact:true}).click();await page.locator('[data-app-destination="coach-workspace"]').click()
  const workspace=page.getByRole('dialog',{name:'Coach workspace',exact:true});await workspace.getByRole('button',{name:/Alex Rivera/}).click()
  await workspace.getByRole('button',{name:'Coach assessments',exact:true}).click()
  await page.getByRole('dialog',{name:'Coach assessments',exact:true}).getByRole('button',{name:'Player self-assessments'}).click()
  const shared=page.getByRole('dialog',{name:'Shared player TiQ',exact:true})
  await expect(shared.locator('.tiq-account-entry')).toHaveCount(1);await expect(shared).toContainText('player’s own ratings')
  await expect(shared.getByRole('button',{name:'Delete assessment',exact:true})).toHaveCount(0)
  server.connected=false;await shared.getByRole('button',{name:'Refresh history'}).click()
  await expect(shared.getByRole('status')).toContainText('connection is no longer available');await expect(shared.locator('.tiq-account-entry')).toHaveCount(0)
})
test('ignores a late account history response after changing accounts',async({page,server})=>{
  server.add(tiqPlayer,{serve:3,return:3,rally:3,movement:3,net:3,points:3});server.holdRead=true
  await page.goto(origin+'/?unlinked=1&tiq-account=1')
  await expect.poll(()=>server.reads).toBe(1)
  await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click())
  await expect(card(page)).toHaveAttribute('data-tiq-account','ready');server.releaseRead()
  await expect(card(page).getByRole('button',{name:'Find my level',exact:true})).toBeVisible()
  await expect(card(page).locator('.starter-tiq-level')).toHaveCount(0)
})

for(const width of [320,390])test(`compares chosen self-assessments and six skill changes at ${width}px without extra reads`,async({page,server},info)=>{
  await page.setViewportSize({width,height:844})
  const before=server.add(tiqPlayer,{...tiqAnswers,serve:1,return:3,movement:0},'2026-11-17')
  const middle=server.add(tiqPlayer,tiqAnswers,'2026-11-18')
  const after=server.add(tiqPlayer,{...tiqAnswers,movement:1},'2026-11-19')
  await open(page,width===320);const dialog=await history(page)
  await dialog.locator('.tiq-progress-comparison>summary').click()
  const comparison=dialog.locator('.tiq-progress-comparison')
  await comparison.getByLabel('Earlier assessment',{exact:true}).selectOption(before.id)
  await expect(comparison.getByLabel('Later assessment',{exact:true})).toHaveValue(after.id)
  await expect(comparison.locator('[data-tiq-progress-summary]')).toHaveText('2 higher · 3 same · 1 lower self-rated skills.')
  await expect(comparison.locator('[data-tiq-progress-skills]>li')).toHaveCount(6)
  await expect(comparison.locator('[data-tiq-change=lower]')).toContainText('Return')
  await expect(comparison.locator('[data-tiq-progress-scores]')).toContainText('Earlier TiQ6 / 10')
  await expect(comparison.locator('[data-tiq-progress-scores]')).toContainText('Later TiQ7 / 10')
  await expect(comparison.locator('[data-tiq-progress-summary]')).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
  await expect(comparison).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
  const layout=await dialog.evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth,overflow:[...el.querySelectorAll<HTMLElement>('*')].filter(child=>child.getBoundingClientRect().right>el.getBoundingClientRect().right+1).map(child=>({tag:child.tagName,className:child.className,width:child.clientWidth,scrollWidth:child.scrollWidth})).slice(0,12)}))
  if(layout.scrollWidth>layout.width+1)await info.attach('comparison-overflow',{body:JSON.stringify(layout),contentType:'application/json'})
  expect(layout.scrollWidth<=layout.width+1,JSON.stringify(layout)).toBe(true)
  await comparison.getByLabel('Later assessment',{exact:true}).selectOption(middle.id)
  await expect(comparison.getByLabel('Earlier assessment',{exact:true})).toHaveValue(before.id)
  expect(server.reads).toBe(2);expect(server.ordered(tiqPlayer)).toHaveLength(3)
  await comparison.getByLabel('Later assessment',{exact:true}).focus()
  await expect(comparison.getByLabel('Later assessment',{exact:true})).toBeFocused()
  await dialog.screenshot({path:info.outputPath(`tiq-progress-${width}.png`)})
  await comparison.locator('[data-tiq-progress-skills]').evaluate(el=>el.scrollIntoView({block:'start'}))
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  await dialog.screenshot({path:info.outputPath(`tiq-progress-skills-${width}.png`)})
})

test('keeps same-day assessments distinct and retains a selected comparison while loading earlier history',async({page,server})=>{
  for(let n=1;n<=26;n++)server.add(tiqPlayer,tiqAnswers,'2026-10-'+String(n).padStart(2,'0'))
  const before=server.add(tiqPlayer,{...tiqAnswers,serve:1},'2026-11-19')
  const after=server.add(tiqPlayer,tiqAnswers,'2026-11-19')
  await open(page);const dialog=await history(page)
  await dialog.locator('.tiq-progress-comparison>summary').click()
  const comparison=dialog.locator('.tiq-progress-comparison')
  await expect(comparison.getByLabel('Later assessment',{exact:true})).toHaveValue(after.id)
  await expect(comparison.getByLabel('Earlier assessment',{exact:true})).toHaveValue(before.id)
  await expect(comparison.getByLabel('Later assessment',{exact:true}).locator('option:checked')).toContainText('· 2 of 2')
  await expect(comparison.getByLabel('Earlier assessment',{exact:true}).locator('option:checked')).toContainText('· 1 of 2')
  await dialog.getByRole('button',{name:'Load earlier assessments'}).click()
  await expect(dialog.locator('.tiq-account-entry')).toHaveCount(28)
  await expect(comparison).toHaveAttribute('open','')
  await expect(comparison.getByLabel('Earlier assessment',{exact:true})).toHaveValue(before.id)
  const oldest=server.ordered(tiqPlayer).at(-1)!
  await comparison.getByLabel('Earlier assessment',{exact:true}).selectOption(oldest.id)
  expect(server.reads).toBe(3)
})

test('closes a removed comparison and clears it during failed refreshes and account changes',async({page,server})=>{
  const oldest=server.add(tiqPlayer,tiqAnswers,'2026-11-17')
  server.add(tiqPlayer,tiqAnswers,'2026-11-18');server.add(tiqPlayer,tiqAnswers,'2026-11-19')
  await open(page);const dialog=await history(page)
  await dialog.locator('.tiq-progress-comparison>summary').click()
  await dialog.getByLabel('Earlier assessment',{exact:true}).selectOption(oldest.id)
  const entry=dialog.locator(`[data-tiq-entry="${oldest.id}"]`)
  await entry.getByRole('button',{name:'Delete assessment',exact:true}).click()
  await entry.getByRole('button',{name:'Delete from account',exact:true}).click()
  await expect(dialog.locator('[data-tiq-status]')).toContainText('Comparison closed because a selected assessment is no longer in the loaded history.')
  await expect(dialog.locator('.tiq-progress-comparison')).not.toHaveAttribute('open','')
  await dialog.locator('.tiq-progress-comparison>summary').click()
  server.failRead=true;await dialog.getByRole('button',{name:'Refresh history'}).click()
  await expect(dialog.locator('[data-tiq-status]')).toContainText('couldn’t be confirmed')
  await expect(dialog.locator('.tiq-progress-comparison')).toHaveCount(0)
  server.failRead=false;await dialog.getByRole('button',{name:'Refresh history'}).click()
  await expect(dialog.locator('.tiq-progress-comparison')).toBeVisible()
  await dialog.locator('.tiq-progress-comparison>summary').click()
  await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click())
  await expect(page.getByRole('dialog',{name:'Your TiQ history',exact:true})).toHaveCount(0)
  await expect(page.locator('[data-tiq-progress-skills]')).toHaveCount(0)
})

test('compares only shared self-assessments for a coach and clears the comparison after revocation',async({page,server})=>{
  const before=server.add(tiqStudent,{...tiqAnswers,serve:1},'2026-11-17')
  const after=server.add(tiqStudent,tiqAnswers,'2026-11-18')
  const privateEntry=server.add(tiqStudent,{serve:3,return:3,rally:3,movement:3,net:3,points:3},'2026-11-19')
  for(const selected of [before,after])server.shares.push({assessment:selected.id,student:'student-one',name:'Coach Alex',operation:crypto.randomUUID(),shared:true,active:true})
  await open(page);await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="coach"]').click()
  await page.getByRole('button',{name:'For coaches',exact:true}).click();await page.locator('[data-app-destination="coach-workspace"]').click()
  const workspace=page.getByRole('dialog',{name:'Coach workspace',exact:true});await workspace.getByRole('button',{name:/Alex Rivera/}).click()
  await workspace.getByRole('button',{name:'Coach assessments',exact:true}).click()
  await page.getByRole('dialog',{name:'Coach assessments',exact:true}).getByRole('button',{name:'Player self-assessments'}).click()
  const shared=page.getByRole('dialog',{name:'Shared player TiQ',exact:true})
  await shared.locator('.tiq-progress-comparison>summary').click()
  await expect(shared.getByLabel('Later assessment',{exact:true})).toHaveValue(after.id)
  await expect(shared.getByLabel('Earlier assessment',{exact:true})).toHaveValue(before.id)
  await expect(shared.locator(`[value="${privateEntry.id}"]`)).toHaveCount(0)
  await expect(shared.locator('[data-tiq-progress-summary]')).toContainText('1 higher · 5 same · 0 lower self-rated skills.')
  await expect(shared.getByRole('button',{name:'Delete assessment',exact:true})).toHaveCount(0)
  server.shares.find(share=>share.assessment===before.id)!.shared=false
  await shared.getByRole('button',{name:'Refresh history'}).click()
  await expect(shared.locator('.tiq-account-entry')).toHaveCount(1)
  await expect(shared.locator('.tiq-progress-comparison')).toHaveCount(0)
  await expect(shared.locator('[data-tiq-progress-skills]')).toHaveCount(0)
})
