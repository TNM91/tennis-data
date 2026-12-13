import {test,expect,type Locator,type Page} from '@playwright/test'
import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import type {SavedTournamentDraft} from '../../lib/native-tournament-draft-contract'
import {tournamentOwner} from '../fixtures/native-tournaments'
import type {EventDay} from '../../lib/native-tournament-operations'
import {expectSchedulingFormFits} from '../fixtures/mobile-scheduling-layout'
test.describe.configure({retries:0,timeout:25000})
const origin='http://127.0.0.1:4266',prefix='/__tournaments/'
let javascript='',firstPartyJavascript='',practiceJavascript='',stylesheet=''

function multiStepJourney(page:Page){
 // Navigation, editing and confirmation journeys span many real interactions.
 // Bound each interaction while allowing the complete sequence on slower CI runners.
 test.setTimeout(45000)
 page.setDefaultTimeout(5000)
}

async function revealTournamentControl(control:Locator){
 // Scroll the dialog before the interaction, rather than asking WebKit to
 // settle an offscreen target while it is also capturing or clicking it.
 await control.evaluate(element=>element.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}))
 await expect(control).toBeInViewport()
}
test.beforeAll(async()=>{
 const bundle=async(firstParty:boolean, practice=false)=>(await build({
  entryPoints:['tests/fixtures/mobile-tournaments.ts'],bundle:true,platform:'browser',format:'esm',outfile:'tournaments.js',write:false,
  jsx:'automatic',loader:{'.module.css':'local-css'},
  alias:{'next/image':path.resolve('mobile/src/native-website-image.tsx'),'next/link':path.resolve('mobile/src/native-website-link.tsx')},
  define:{TIQ_FIRST_PARTY_BUILD:String(firstParty),TIQ_TOURNAMENT_PRACTICE:String(practice)},
 })).outputFiles.find(file=>file.path.endsWith('.js'))!.text
 ;[javascript,firstPartyJavascript,practiceJavascript]=await Promise.all([bundle(false),bundle(true),bundle(true,true)])
 stylesheet=(await Promise.all(['style.css','website-ui.css','app.css','website-parity.css','app-atmosphere.css','premium-surfaces.css'].map(file=>readFile((file==='premium-surfaces.css'?'mobile/src/':'mobile/bundled/')+file,'utf8')))).join('\n')
})
test.beforeEach(async ({page}) => {
 await page.route('**/*', async route => {
  const url = new URL(route.request().url())
  if (url.origin !== origin || !url.pathname.startsWith(prefix)) return route.abort()
  const scripts = { 'app.js': javascript, 'draft-app.js': firstPartyJavascript, 'practice-app.js': practiceJavascript }
  const filename = url.pathname.slice(prefix.length)
  if (filename && Object.hasOwn(scripts, filename)) {
   return route.fulfill({ contentType:'text/javascript', body: scripts[filename as keyof typeof scripts] })
  }
  if (filename === 'style.css') return route.fulfill({ contentType:'text/css', body:stylesheet+(url.searchParams.has('large')?'\n:root{font-size:22px!important}':'') })
  if (filename === 'brand/courts/tiq-native-night-session.png') return route.fulfill({ contentType:'image/png', body:await readFile('public/brand/courts/tiq-native-night-session.png') })
  if (filename) return route.fulfill({ status:404, body:'' })
  const mode = url.searchParams.get('view') ?? ''
  const firstParty = ['draft','settings','publish','plan','plan-results','plan-trophy','plan-operations','claim-trophy','event-pass-native'].includes(mode)
  const script = mode === 'practice' ? 'practice-app.js' : firstParty ? 'draft-app.js' : 'app.js'
  return route.fulfill({ contentType:'text/html', body:`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="./style.css${url.searchParams.has('large')?'?large=1':''}"></head><body data-screen="lab"><header class="app-header">TenAceIQ</header><main id="app"></main><script type="module" src="./${script}"></script></body></html>` })
 })
})
async function open(page:Page,mode='',large=false){await page.goto(origin+prefix+'?'+new URLSearchParams({view:mode,...(large?{large:'1'}:{})}));await page.getByRole('button',{name:'Your competitions',exact:true}).click();await page.getByRole('button',{name:'Browse tournaments →',exact:true}).click();const d=page.getByRole('dialog',{name:'Tournaments',exact:true});await expect(d.getByRole('heading',{name:'Tournaments',exact:true})).toBeVisible();return d}
async function change(page:Page,v:Record<string,unknown>){await page.evaluate(v=>Object.assign((window as unknown as {tournamentFixture:{state:Record<string,unknown>}}).tournamentFixture.state,v),v)}
async function division(page:Page,mode=''){const d=await open(page,mode);await d.getByRole('button',{name:/^Open tournament/}).click();await d.getByRole('button',{name:/^Open division/}).click();await expect(d.getByRole('button',{name:'Draw',exact:true})).toBeVisible();return d}
async function bounded(page:Page){expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(await page.getByRole('dialog',{name:'Tournaments',exact:true}).evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)}

async function operationsPlan(page:Page,entry=false){
 const directory=await open(page,'plan-operations'+(entry?'&entry=1':''),true)
 // open() encodes mode; select entry mode through fixture state instead of a second navigation.
 if(entry)await page.evaluate(()=>{const f=(window as unknown as {tournamentFixture:{operations:{day:{plan:{divisions:{status:string}[]}}}}}).tournamentFixture;f.operations.day.plan.divisions[0].status='open'})
 await directory.getByRole('button',{name:'Tournament Desk',exact:true}).click()
 await page.getByRole('button',{name:'Open tournament Winter Open',exact:true}).click()
 await page.getByRole('button',{name:'Draw & courts',exact:true}).click()
 const plan=page.getByRole('dialog',{name:'Draw & courts',exact:true})
 await expect(plan.getByRole('button',{name:'Event day & entries',exact:true})).toBeVisible()
 return plan
}
async function operationControl(page:Page,value:Record<string,unknown>){await page.evaluate(v=>Object.assign((window as unknown as {tournamentFixture:{operations:{control:Record<string,unknown>}}}).tournamentFixture.operations.control,v),value)}
async function operationWrites(page:Page){return page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{writes:unknown[]}}}}).tournamentFixture.operations.control.writes.length)}

async function openOrganizerTournamentQueue(page:Page,width=390){
 await page.setViewportSize({width,height:720});const plan=await operationsPlan(page)
 if(width===390)await page.addStyleTag({content:':root{font-size:16px!important}'})
 await page.evaluate(()=>{
  const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day
  const pairs=[['Morgan Serve','Casey Court'],['Riley Ace','Drew Return'],['Sam Volley','Taylor Net'],['Alex Rally','Devon Spin'],['Jamie Drop','Quinn Lob']]
  day.entrants=pairs.flat();day.arrivals=day.entrants.slice(0,8).map(name=>({name,checkedIn:true}));day.plan.divisions[0].entries=10
  day.plan.matches=pairs.map(([a,b],index)=>({id:`r1-m${index+1}`,label:'Round 1',round:1,a,b,winner:index===3?a:'',score:index===3?'6-4, 6-3':'',date:'2099-12-12',time:'10:00',court:`Court ${index+1}`}))
  day.calls=[{...day.plan.matches[1],match:day.plan.matches[1].id,status:'called',slot:'2099-12-12|10:00|Court 2',version:'v1'},{...day.plan.matches[2],match:day.plan.matches[2].id,status:'on_court',slot:'2099-12-12|10:00|Court 3',version:'v1'}]
 })
 await plan.getByRole('button',{name:'Event day & entries',exact:true}).click()
 const desk=page.getByRole('dialog',{name:'Tournament event day',exact:true}),filter=desk.getByLabel('Match status')
 await expect(filter).toBeVisible();return {plan,desk,filter,search:desk.getByLabel('Find an entry or court')}
}
const organizerTournamentQueueTraffic=(page:Page)=>page.evaluate(()=>{
 const fixture=(window as unknown as {tournamentFixture:{state:{calls:number};operations:{control:{writes:unknown[]}}}}).tournamentFixture
 return {reads:fixture.state.calls,writes:fixture.operations.control.writes.length}
})

const deskEntryIds={morgan:'10000000-0000-4000-8000-000000000008',casey:'10000000-0000-4000-8000-000000000012',riley:'10000000-0000-4000-8000-000000000014',sam:'10000000-0000-4000-8000-000000000016'}
for(const width of [320,390])test(`competition operations: all divisions opens the correct match at ${width}px`,async({page},info)=>{
 multiStepJourney(page)
 const {desk}=await openOrganizerTournamentQueue(page,width)
 const second='tiq-native-division-10000000-0000-4000-8000-000000000099'
 await page.evaluate(second=>{
  const fixture=(window as unknown as {tournamentFixture:{operations:{day:EventDay;extraDays:EventDay[]}}}).tournamentFixture.operations
  const extra=structuredClone(fixture.day),division={...extra.plan.divisions[0],id:second,name:'Mixed doubles'}
  fixture.day.plan.divisions.push(division);extra.plan.divisions=structuredClone(fixture.day.plan.divisions);extra.plan.division=second
  extra.entrants=['Avery Volley / Casey Lob','Jordan Serve / Riley Ace'];extra.arrivals=extra.entrants.map(name=>({name,checkedIn:true}));extra.entries=[]
  extra.plan.matches=[{...extra.plan.matches[0],a:extra.entrants[0],b:extra.entrants[1],date:'2099-12-12',time:'14:00',court:'Court 9'}]
  const m=extra.plan.matches[0];extra.calls=[{match:m.id,a:m.a,b:m.b,status:'on_court',slot:[m.date,m.time,m.court].join('|'),version:'v1'}]
  fixture.extraDays.push(extra)
 },second)
 await desk.getByRole('button',{name:'All divisions',exact:true}).click()
 const overview=page.getByRole('dialog',{name:'All divisions',exact:true})
 await expect(overview.locator('[data-overview-row]')).toHaveCount(6)
 await expect(overview.getByRole('group',{name:'Event totals',exact:true}).locator('strong')).toHaveText(['1','1','2','1'])
 await overview.getByText('Filter matches',{exact:true}).click();await overview.getByLabel('Match status').selectOption('on_court');await expect(overview.locator('[data-overview-row]')).toHaveCount(2)
 await overview.getByLabel('Find a player or court').fill('Avery');await expect(overview.locator('[data-overview-row]')).toHaveCount(1)
 await expect(overview.getByRole('group',{name:'Event totals',exact:true}).locator('strong')).toHaveText(['1','1','2','1'])
 await expect(overview.locator('[data-overview-active]')).toHaveText('2 active')
 await expect(overview.locator('[data-overview-row]')).toContainText('Mixed doubles');await expect(overview.locator('[data-overview-row]')).toContainText('Court 9')
 expect(await overview.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 await overview.getByText('Filter matches',{exact:true}).click();await overview.screenshot({path:info.outputPath(`all-divisions-${width}.png`)})
 await overview.getByRole('button',{name:/^Open match/}).click()
 await expect(desk.getByLabel('Division')).toHaveValue(second)
 await expect(desk.locator('[data-desk-match="r1-m1"]')).toContainText('Avery Volley / Casey Lob')
 await desk.getByRole('button',{name:'Return to queue',exact:true}).click()
 await expect(desk).toContainText('Mixed doubles');await expect(desk).toContainText('Court 9');await expect(desk).toContainText('2:00 PM')
 await desk.getByRole('button',{name:'Back',exact:true}).click()
 expect(await operationWrites(page)).toBe(0)
 expect(await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{overviewReads:number}}}}).tournamentFixture.operations.control.overviewReads)).toBe(1)
})
test('competition operations: overview searches beyond the first fifty matches without another read',async({page})=>{
 const {desk}=await openOrganizerTournamentQueue(page)
 await page.evaluate(()=>{
  const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day,base=day.plan.matches[0]
  day.plan.matches=Array.from({length:60},(_,index)=>({...base,id:'r1-m'+(index+1),a:'Player '+(index+1),b:'Opponent '+(index+1),court:'Court '+(index+1),winner:'',score:''}));day.calls=[]
 })
 await desk.getByRole('button',{name:'All divisions',exact:true}).click()
 const overview=page.getByRole('dialog',{name:'All divisions',exact:true})
 await expect(overview.locator('[data-overview-row]')).toHaveCount(50)
 await overview.getByRole('button',{name:'Show next 50 matches',exact:true}).click();await expect(overview.locator('[data-overview-row]')).toHaveCount(60);await expect(overview.locator('[data-overview-open]').nth(50)).toBeFocused()
 await overview.getByText('Filter matches',{exact:true}).click();await overview.getByLabel('Find a player or court').fill('Player 60')
 await expect(overview.locator('[data-overview-row]')).toHaveCount(1);await expect(overview.locator('[data-overview-row]')).toContainText('Court 60')
 expect(await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{overviewReads:number}}}}).tournamentFixture.operations.control.overviewReads)).toBe(1)
 expect(await operationWrites(page)).toBe(0)
})
test('competition operations: failed overview refresh clears stale matches',async({page})=>{
 const {desk}=await openOrganizerTournamentQueue(page)
 await desk.getByRole('button',{name:'All divisions',exact:true}).click()
 const overview=page.getByRole('dialog',{name:'All divisions',exact:true})
 await expect(overview.locator('[data-overview-row]')).toHaveCount(5)
 await operationControl(page,{overviewFail:true});await overview.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(overview).toContainText('Couldn’t check all divisions');await expect(overview.locator('[data-overview-row]')).toHaveCount(0)
 await overview.getByRole('button',{name:'Back to event day',exact:true}).click();await expect(desk.getByRole('button',{name:'All divisions',exact:true})).toBeFocused()
 expect(await operationWrites(page)).toBe(0)
})
async function openCourtView(page:Page,width=390,mixed=false){
 const setup=await openOrganizerTournamentQueue(page,width)
 if(mixed)await page.evaluate(()=>{
  const f=(window as unknown as {tournamentFixture:{operations:{day:EventDay;extraDays:EventDay[]}}}).tournamentFixture.operations,day=f.day
  const extra=structuredClone(day),id='tiq-native-division-10000000-0000-4000-8000-000000000098'
  const division={...day.plan.divisions[0],id,name:'Mixed doubles'};day.plan.divisions.push(division);extra.plan.divisions=structuredClone(day.plan.divisions);extra.plan.division=id
  extra.entrants=['Avery Volley / Casey Lob','Jordan Serve / Riley Ace'];extra.arrivals=extra.entrants.map(name=>({name,checkedIn:true}));extra.calls=[];extra.entries=[]
  extra.plan.matches=[{...day.plan.matches[0],a:extra.entrants[0],b:extra.entrants[1],court:'003',time:'10:30'}];f.extraDays.push(extra)
 })
 await setup.desk.getByRole('button',{name:'All divisions',exact:true}).click()
 const overview=page.getByRole('dialog',{name:'All divisions',exact:true});await overview.getByRole('button',{name:'Courts',exact:true}).click()
 const courts=overview.getByRole('region',{name:'Courts across all divisions'});await expect(courts.getByLabel('Play date')).toBeVisible()
 return {...setup,overview,courts}
}
for(const width of [320,390])test(`competition operations: needs attention court view groups divisions and recorded activity at ${width}px`,async({page},info)=>{
 multiStepJourney(page)
 const {overview,courts,desk}=await openCourtView(page,width,true),card=courts.locator('[data-court-key="3"]')
 await expect(courts.locator('.tournament-court-card')).toHaveCount(5);await expect(card).toContainText('Sam Volley');await expect(card).toContainText('Mixed doubles');await expect(card).toContainText('Scheduled slots overlap')
 if(width===390)expect(await courts.evaluate(e=>Math.abs(e.querySelector('[data-court-date]')!.getBoundingClientRect().bottom-e.querySelector('[data-court-filters]>summary')!.getBoundingClientRect().bottom))).toBeLessThanOrEqual(1)
 await overview.evaluate(e=>{e.scrollTop=0});await page.screenshot({path:info.outputPath(`court-overview-${width}.png`)})
 await expect(card).toContainText('Another match is called or on court');await expect(card.getByRole('button',{name:/^Review court call/})).toHaveCount(0)
 await courts.getByText('Filter courts',{exact:false}).click();await courts.getByLabel('Find a court').fill('Court 3');await expect(courts.locator('.tournament-court-card')).toHaveCount(1)
 expect(await overview.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 expect(await courts.locator('button').evaluateAll(elements=>elements.every(e=>e.getBoundingClientRect().height>=44))).toBe(true)
 await courts.getByText('Filter courts',{exact:false}).click();await card.evaluate(e=>e.scrollIntoView({block:'start'}));await page.screenshot({path:info.outputPath(`court-view-${width}.png`)})
 await card.getByRole('button',{name:/^Open match/}).click();await expect(desk.getByLabel('Division')).toHaveValue('tiq-native-division-10000000-0000-4000-8000-000000000098')
 await expect(desk.locator('[data-desk-match="r1-m1"]')).toContainText('Avery Volley / Casey Lob')
 await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(courts.locator('[data-court-key="3"] h3')).toBeFocused();await expect(courts.getByLabel('Find a court')).toHaveValue('Court 3');expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention court view reviews a start and restores the same court after saving',async({page})=>{
 multiStepJourney(page)
 const {courts,desk}=await openCourtView(page),card=courts.locator('[data-court-key="2"]')
 await revealTournamentControl(card.getByRole('button',{name:/^Review start/}))
 await card.getByRole('button',{name:/^Review start/}).click();await expect(desk.getByRole('heading',{name:'Review desk change',exact:true})).toBeVisible();expect(await operationWrites(page)).toBe(0)
 await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click();await expect(desk.getByRole('heading',{name:'Event day',exact:true})).toBeVisible()
 await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(courts.locator('[data-court-key="2"] h3')).toBeFocused();await expect(card).toContainText('On court')
 await expect(card.getByRole('button',{name:/^Record result/})).toBeVisible();expect(await operationWrites(page)).toBe(1)
 const traffic=await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{overviewReads:number;overviewContactReads:number}}}}).tournamentFixture.operations.control)
 expect(traffic.overviewReads).toBe(2);expect(traffic.overviewContactReads).toBe(1)
})
test('competition operations: needs attention court view rejects a changed shortcut before opening its old review',async({page})=>{
 const {courts,desk}=await openCourtView(page)
 await page.evaluate(()=>{const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day;day.revision='2'.repeat(32);day.plan.matches[1].time='16:00'})
 await courts.locator('[data-court-key="2"]').getByRole('button',{name:/^Review start/}).click()
 await expect(desk).toContainText('This match changed');await expect(desk.getByRole('button',{name:'Save reviewed change',exact:true})).toHaveCount(0);await expect(desk.locator('[data-desk-match="r1-m2"]')).toContainText('4:00 PM')
 await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(courts.locator('[data-court-key="2"] h3')).toBeFocused();expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention court view opens the exact result tool and returns without a write',async({page})=>{
 multiStepJourney(page)
 const {courts,desk}=await openCourtView(page),card=courts.locator('[data-court-key="3"]')
 await card.getByRole('button',{name:/^Record result/}).click();const editor=page.getByRole('dialog',{name:'Record result',exact:true});await expect(editor).toContainText('Sam Volley');await expect(editor).toContainText('Taylor Net')
 await editor.getByRole('button',{name:'Back to event day',exact:true}).click();await expect(desk.getByRole('button',{name:'Back to courts',exact:true})).toBeEnabled()
 await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(courts.locator('[data-court-key="3"] h3')).toBeFocused();expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention court view exposes missing check-in without selecting a player or saving',async({page})=>{
 multiStepJourney(page)
 const {courts,desk}=await openCourtView(page),card=courts.locator('[data-court-key="5"]')
 await card.getByRole('button',{name:/^Review check-in/}).click();const row=desk.locator('[data-desk-match="r1-m5"]')
 await expect(row.getByRole('button',{name:'Check in Jamie Drop',exact:true})).toBeFocused();await expect(row).toContainText('Quinn Lob');await expect(desk.getByRole('button',{name:'Save reviewed change',exact:true})).toHaveCount(0)
 await row.getByRole('button',{name:'Check in Jamie Drop',exact:true}).click();await expect(desk).toContainText('Check in: Jamie Drop');await desk.getByRole('button',{name:'Back',exact:true}).click()
 await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(courts.locator('[data-court-key="5"] h3')).toBeFocused();expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention court view filters complete court records and expands schedules locally',async({page})=>{
 multiStepJourney(page)
 const {overview,courts}=await openCourtView(page)
 await page.evaluate(()=>{const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day,base=day.plan.matches[0];day.calls=[];day.plan.matches=[...Array.from({length:60},(_,i)=>({...base,id:'r1-m'+(i+1),court:'Court '+(i+1)})),...Array.from({length:7},(_,i)=>({...base,id:'r2-m'+(i+1),court:'Court 1',time:String(i+11).padStart(2,'0')+':00'})),...['10:00','12:00'].map((time,i)=>({...base,id:'r3-m'+(i+1),court:'__proto__',time}))]})
 await overview.getByRole('button',{name:'Refresh',exact:true}).click();await expect(courts.locator('.tournament-court-card')).toHaveCount(12)
 const before=await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{overviewReads:number}}}}).tournamentFixture.operations.control.overviewReads)
 await courts.getByRole('button',{name:'Show next 12 courts',exact:true}).click();await expect(courts.locator('.tournament-court-card')).toHaveCount(24);await expect(courts.locator('.tournament-court-card h3').nth(12)).toBeFocused()
 const first=courts.locator('[data-court-key="1"]');await first.getByRole('button',{name:/^Show more on this court/}).click();await expect(first.locator('[data-court-match-key]')).toHaveCount(6)
 await courts.getByText('Filter courts',{exact:false}).click();await courts.getByLabel('Find a court').fill('Court 60');await expect(courts.locator('.tournament-court-card')).toHaveCount(1);await expect(courts).toContainText('Court 60')
 await courts.getByLabel('Find a court').fill('__proto__');const named=courts.locator('[data-court-key="__proto__"]');await expect(named.locator('[data-court-match-key]')).toHaveCount(1);await named.getByRole('button',{name:/^Show more on this court/}).click();await expect(named.locator('[data-court-match-key]')).toHaveCount(2)
 expect(await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{overviewReads:number}}}}).tournamentFixture.operations.control.overviewReads)).toBe(before);expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention court view clears failed and revoked data and ignores detached actions',async({page})=>{
 const {overview,courts}=await openCourtView(page)
 await page.evaluate(()=>Object.assign(window,{oldCourtAction:document.querySelector('[data-court-key="2"] [data-court-action]')}))
 await operationControl(page,{overviewFail:true});await overview.getByRole('button',{name:'Refresh',exact:true}).click();await expect(overview).toContainText('Couldn’t check all divisions');await expect(courts).toHaveCount(0)
 await page.evaluate(()=>(window as unknown as {oldCourtAction:HTMLButtonElement}).oldCourtAction.click());expect(await operationWrites(page)).toBe(0)
 await operationControl(page,{overviewFail:false});await change(page,{owner:'different-account'});await overview.getByRole('button',{name:'Refresh',exact:true}).click();await expect(courts).toHaveCount(0);await page.evaluate(()=>(window as unknown as {oldCourtAction:HTMLButtonElement}).oldCourtAction.click());expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention court view Back cancels a read-only handoff and ignores its late reply',async({page})=>{
 multiStepJourney(page)
 const {overview,courts,desk}=await openCourtView(page)
 await operationControl(page,{hold:true});await courts.locator('[data-court-key="2"]').getByRole('button',{name:/^Review start/}).click();await expect(desk.getByRole('button',{name:'Back to courts',exact:true})).toBeEnabled()
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{waiting:number}}}}).tournamentFixture.operations.control.waiting)).toBe(1)
 await operationControl(page,{hold:false});await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(courts.locator('[data-court-key="2"] h3')).toBeFocused()
 await overview.getByRole('button',{name:'Back to event day',exact:true}).click();await expect(desk.getByRole('heading',{name:'Event day',exact:true})).toBeVisible()
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{release:()=>void}}}}).tournamentFixture.operations.control.release())
 await expect(desk.getByRole('button',{name:'Refresh',exact:true})).toBeEnabled();await expect(desk.getByRole('heading',{name:'Review desk change',exact:true})).toHaveCount(0);expect(await operationWrites(page)).toBe(0)
})


for(const width of [320,390])test(`competition operations: needs attention court reschedule preserves the assignment and return at ${width}px`,async({page},info)=>{
 multiStepJourney(page)
 const {courts,desk}=await openCourtView(page,width),card=courts.locator('[data-court-key="1"]')
 await change(page,{losePlanReply:false})
 await courts.getByText('Filter courts',{exact:false}).click();await courts.getByLabel('Find a court').fill('Court 1');await courts.getByText('Filter courts',{exact:false}).click()
 await card.getByRole('button',{name:/^Change time & court/}).click()
 const editor=page.getByRole('dialog',{name:'Change time & court',exact:true})
 await expect(editor.getByLabel('Start time',{exact:true})).toHaveValue('10:00');await expect(editor.getByLabel('Court',{exact:true})).toHaveValue('Court 1')
 await expect(editor.locator('.tournament-slot-current')).toContainText('10:00 AM');await expect(editor).toContainText('Morgan Serve')
 await editor.getByLabel('Start time',{exact:true}).fill('15:00');await editor.getByLabel('Court',{exact:true}).fill('Court 1')
 expect(await editor.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 expect(await editor.locator('[data-plan-form]>.entry-fields').evaluate(e=>getComputedStyle(e).backgroundColor)).toBe('rgba(0, 0, 0, 0)')
 expect(await editor.locator('button,input').evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=44))).toBe(true)
 await editor.evaluate(e=>{e.scrollTop=0});await page.screenshot({path:info.outputPath('court-reschedule-'+width+'.png')})
 await editor.getByRole('button',{name:'Save time and court',exact:true}).click()
 await expect(editor).toHaveCount(0);await desk.getByRole('button',{name:'Back to courts',exact:true}).click()
 await expect(courts.locator('[data-court-key="1"] h3')).toBeFocused();await expect(card).toContainText('3:00 PM');await expect(courts.getByLabel('Find a court')).toHaveValue('Court 1')
 const writes=await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{planWrites:unknown[]}}}).tournamentFixture.state.planWrites);expect(writes).toHaveLength(1);expect(writes[0]).toMatchObject({action:'slot',match:'r1-m1',slot:{time:'15:00',court:'Court 1'}})
})
test('competition operations: needs attention court reschedule targets the exact division, retains conflict edits and confirms a lost reply',async({page})=>{
 multiStepJourney(page)
 const {courts,desk}=await openCourtView(page,390,true),card=courts.locator('[data-court-key="3"]')
 await card.getByRole('button',{name:/^Change time & court/}).click();const editor=page.getByRole('dialog',{name:'Change time & court',exact:true})
 await expect(editor).toContainText('Avery Volley / Casey Lob');await expect(editor.getByLabel('Court',{exact:true})).toHaveValue('003')
 await editor.getByLabel('Court',{exact:true}).fill('Court 9');await editor.getByRole('button',{name:'Save time and court',exact:true}).click();await expect(editor).toContainText('That court is already booked');await expect(editor.getByLabel('Court',{exact:true})).toHaveValue('Court 9');await expect(editor.locator('.tournament-slot-current')).toContainText('Court 003')
 await editor.getByLabel('Court',{exact:true}).fill('Court 8');await editor.getByLabel('Start time',{exact:true}).fill('15:00');await editor.getByRole('button',{name:'Save time and court',exact:true}).click()
 await expect(editor.getByRole('button',{name:'Retry save',exact:true})).toBeVisible();await editor.getByRole('button',{name:'Retry save',exact:true}).click();await expect(editor).toHaveCount(0)
 await expect(desk.getByLabel('Division')).toHaveValue('tiq-native-division-10000000-0000-4000-8000-000000000098');await expect(desk.locator('[data-desk-match="r1-m1"]')).toContainText('Court 8')
 await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(courts.locator('[data-court-key="3"] h3')).toBeFocused();await expect(courts.locator('[data-court-key="8"]')).toContainText('3:00 PM')
 const state=await page.evaluate(()=>{const f=(window as unknown as {tournamentFixture:{state:{planWrites:unknown[]};operations:{day:EventDay;extraDays:EventDay[]}}}).tournamentFixture;return {writes:f.state.planWrites,base:f.operations.day.plan.matches[0].court,extra:f.operations.extraDays[0].plan.matches[0].court}})
 expect(state.base).toBe('Court 1');expect(state.extra).toBe('Court 8');expect(state.writes).toHaveLength(2);expect(state.writes.every(w=>(w as {division:string}).division==='tiq-native-division-10000000-0000-4000-8000-000000000098')).toBe(true)
})
test('competition operations: needs attention court reschedule blocks called matches and a call racing the save',async({page})=>{
 multiStepJourney(page)
 const {courts,desk}=await openCourtView(page)
 for(const key of ['2','3','4'])await expect(courts.locator('[data-court-key="'+key+'"]').getByRole('button',{name:/^Change time & court/})).toHaveCount(0)
 await expect(courts.locator('[data-court-key="2"]')).toContainText('Return this match to the queue')
 await courts.locator('[data-court-key="1"]').getByRole('button',{name:/^Change time & court/}).click();const editor=page.getByRole('dialog',{name:'Change time & court',exact:true})
 await editor.getByLabel('Start time',{exact:true}).fill('15:00');await change(page,{planCallRace:true});await editor.getByRole('button',{name:'Save time and court',exact:true}).click();await expect(editor.getByRole('button',{name:'Retry save',exact:true})).toBeVisible()
 await editor.getByRole('button',{name:'Retry save',exact:true}).click();await expect(editor).toContainText('This match is called or on court');await expect(editor.getByRole('button',{name:'Save time and court',exact:true})).toBeDisabled()
 expect(await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day.plan.matches[0].time)).toBe('10:00')
 await editor.getByRole('button',{name:'Back to event day',exact:true}).click();const prompt=page.getByRole('dialog',{name:'Unsaved time and court',exact:true});await prompt.getByRole('button',{name:'Discard changes',exact:true}).click();await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(courts.locator('[data-court-key="1"]')).toContainText('Called')
})
test('competition operations: needs attention court reschedule keeps unsaved edits and blocks a changed draw before posting',async({page})=>{
 multiStepJourney(page)
 const {courts,desk}=await openCourtView(page)
 await courts.locator('[data-court-key="1"]').getByRole('button',{name:/^Change time & court/}).click();const editor=page.getByRole('dialog',{name:'Change time & court',exact:true})
 await editor.getByLabel('Court',{exact:true}).fill('Show court');await editor.getByRole('button',{name:'Back to event day',exact:true}).click();const prompt=page.getByRole('dialog',{name:'Unsaved time and court',exact:true})
 await prompt.getByRole('button',{name:'Keep editing',exact:true}).click();await expect(editor.getByLabel('Court',{exact:true})).toHaveValue('Show court');await expect(editor.getByLabel('Court',{exact:true})).toBeFocused()
 await page.evaluate(()=>{const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day;day.plan.revision='8'.repeat(32);day.plan.matches[0].b='New partner'})
 await editor.getByRole('button',{name:'Save time and court',exact:true}).click();await expect(editor).toContainText('The draw or schedule changed');expect(await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{planWrites:unknown[]}}}).tournamentFixture.state.planWrites.length)).toBe(0)
 await editor.getByRole('button',{name:'Back to event day',exact:true}).click();await prompt.getByRole('button',{name:'Discard changes',exact:true}).click();await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(courts.locator('[data-court-key="1"]')).toContainText('New partner')
})
test('competition operations: needs attention court reschedule rejects a stale shortcut before opening the editor',async({page})=>{
 const {courts,desk,overview}=await openCourtView(page)
 await page.evaluate(()=>{const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day;day.plan.divisions[0].status='completed'})
 await courts.locator('[data-court-key="1"]').getByRole('button',{name:/^Change time & court/}).click();await expect(desk).toContainText('This match changed');await expect(page.getByRole('dialog',{name:'Change time & court',exact:true})).toHaveCount(0)
 expect(await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{planWrites:unknown[]}}}).tournamentFixture.state.planWrites.length)).toBe(0)
 await page.evaluate(()=>{(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day.plan.matches=[]})
 await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(courts.getByLabel('Play date')).toBeDisabled();await expect(overview.getByRole('heading',{name:'All divisions',exact:true})).toBeFocused()
})


for(const [width,key,phase] of [[320,'2','Called'],[390,'3','On court']] as const)test(`competition operations: needs attention court queue reviews ${phase} before rescheduling at ${width}px`,async({page},info)=>{
 multiStepJourney(page)
 const {courts,desk}=await openCourtView(page,width),card=courts.locator('[data-court-key="'+key+'"]'),review=card.getByRole('button',{name:/^Review return to queue/})
 await change(page,{losePlanReply:false});await expect(card).toContainText(phase)
 await expect(card.getByRole('button',{name:/^Change time & court/})).toHaveCount(0)
 expect(await review.evaluate(e=>e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
 expect(await card.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 await review.scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('court-queue-'+width+'.png')});await review.click()
 await expect(desk.getByRole('heading',{name:'Review desk change',exact:true})).toBeVisible();await expect(desk).toContainText('Return to queue:')
 const context=desk.getByRole('group',{name:'Match being reviewed'});await expect(context).toContainText('Court '+key);await expect(desk).toContainText('Its scheduled time and court stay unchanged.')
 expect(await operationWrites(page)).toBe(0);await desk.evaluate(e=>{e.scrollTop=0});await page.screenshot({path:info.outputPath('court-queue-review-'+width+'.png')})
 await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click();await expect(desk.getByRole('heading',{name:'Event day',exact:true})).toBeVisible()
 await expect(desk.locator('[data-desk-match="r1-m'+key+'"]')).toContainText('10:00 AM');expect(await operationWrites(page)).toBe(1)
 await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(card.locator('h3')).toBeFocused();await expect(card).toContainText('Ready to call');await expect(card.getByRole('button',{name:/^Review return to queue/})).toHaveCount(0)
 await card.getByRole('button',{name:/^Change time & court/}).click();const editor=page.getByRole('dialog',{name:'Change time & court',exact:true});await expect(editor.getByLabel('Start time',{exact:true})).toHaveValue('10:00')
 await editor.getByLabel('Start time',{exact:true}).fill('15:00');await editor.getByRole('button',{name:'Save time and court',exact:true}).click();await expect(editor).toHaveCount(0)
 await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(card.locator('h3')).toBeFocused();await expect(card).toContainText('3:00 PM')
 const writes=await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{writes:unknown[]}};state:{planWrites:unknown[]}}}).tournamentFixture)
 expect(writes.operations.control.writes).toHaveLength(1);expect(writes.operations.control.writes[0]).toMatchObject({action:'court',match:'r1-m'+key,status:'queued'});expect(writes.state.planWrites).toHaveLength(1);expect(writes.state.planWrites[0]).toMatchObject({action:'slot',match:'r1-m'+key,slot:{court:'Court '+key,time:'15:00'}})
})
test('competition operations: needs attention court queue binds a cross-division review, cancels safely and ignores detached controls',async({page})=>{
 multiStepJourney(page)
 const {courts,desk,overview}=await openCourtView(page,390,true),division='tiq-native-division-10000000-0000-4000-8000-000000000098'
 await page.evaluate(()=>{const day=(window as unknown as {tournamentFixture:{operations:{extraDays:EventDay[]}}}).tournamentFixture.operations.extraDays[0],m=day.plan.matches[0];day.calls=[{match:m.id,status:'called',a:m.a,b:m.b,slot:[m.date,m.time,m.court].join('|'),version:'1'}]})
 await overview.getByRole('button',{name:'Refresh',exact:true}).click()
 const row=courts.locator('[data-court-match-key="'+division+'|r1-m1"]'),button=row.getByRole('button',{name:/^Review return to queue/}),old=await button.elementHandle()
 await button.click();await expect(desk.getByRole('heading',{name:'Review desk change',exact:true})).toBeVisible();await expect(desk.getByRole('group',{name:'Match being reviewed'})).toContainText('Avery Volley / Casey Lob');await expect(desk.getByRole('group',{name:'Match being reviewed'})).toContainText('Mixed doubles');await expect(desk.getByRole('group',{name:'Match being reviewed'})).not.toContainText('Sam Volley')
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back());await expect(desk.getByLabel('Division')).toHaveValue(division);await expect(desk.locator('[data-desk-match="r1-m1"] [data-desk-call][data-state="queued"]')).toBeFocused()
 await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(courts.locator('[data-court-key="3"] h3')).toBeFocused();await expect(button).toBeVisible();await old!.evaluate(e=>(e as HTMLButtonElement).click());await expect(overview).toBeVisible();await expect(desk.getByRole('heading',{name:'Review desk change',exact:true})).toHaveCount(0);expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention court queue rejects an old call after a status change',async({page})=>{
 const {courts,desk}=await openCourtView(page)
 await expect(courts.locator('[data-court-key="1"]').getByRole('button',{name:/^Review return to queue/})).toHaveCount(0);await expect(courts.locator('[data-court-key="4"]').getByRole('button',{name:/^Review return to queue/})).toHaveCount(0)
 await page.evaluate(()=>{const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day;day.calls.find(c=>c.match==='r1-m2')!.status='queued'})
 await courts.locator('[data-court-key="2"]').getByRole('button',{name:/^Review return to queue/}).click();await expect(desk).toContainText('This match changed');await expect(desk.getByRole('button',{name:'Save reviewed change',exact:true})).toHaveCount(0);expect(await operationWrites(page)).toBe(0)
})
for(const lost of ['before','after'] as const)test(`competition operations: needs attention court queue recovers a lost ${lost}-commit reply with the same reviewed change`,async({page})=>{
 multiStepJourney(page)
 const {courts,desk}=await openCourtView(page),card=courts.locator('[data-court-key="2"]')
 await card.getByRole('button',{name:/^Review return to queue/}).click();await operationControl(page,lost==='before'?{loseBeforeCommit:true}:{loseReply:true});await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click()
 await expect(desk.getByRole('button',{name:'Retry same change',exact:true})).toBeDisabled();expect(await operationWrites(page)).toBe(1)
 await desk.getByRole('button',{name:'Check saved change',exact:true}).click()
 if(lost==='before'){await expect(desk.getByRole('button',{name:'Retry same change',exact:true})).toBeEnabled();await desk.getByRole('button',{name:'Retry same change',exact:true}).click()}
 await expect(desk.getByRole('heading',{name:'Event day',exact:true})).toBeVisible();await desk.getByRole('button',{name:'Back to courts',exact:true}).click();await expect(card.locator('h3')).toBeFocused();await expect(card).toContainText('Ready to call');await expect(card).toContainText('10:00 AM')
 const writes=await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{writes:{request:string;action:string;status:string;match:string}[]}};state:{planWrites:unknown[]}}}).tournamentFixture)
 expect(writes.operations.control.writes).toHaveLength(lost==='before'?2:1);expect(new Set(writes.operations.control.writes.map(w=>w.request)).size).toBe(1);expect(writes.operations.control.writes.every(w=>w.action==='court'&&w.status==='queued'&&w.match==='r1-m2')).toBe(true);expect(writes.state.planWrites).toHaveLength(0)
})

async function openTournamentConfirmations(page:Page,width=390){
 const setup=await openOrganizerTournamentQueue(page,width)
 await page.evaluate(()=>{
  const f=(window as unknown as {tournamentFixture:{operations:{day:EventDay;extraDays:EventDay[];control:Record<string,unknown>}}}).tournamentFixture.operations,day=f.day
  day.plan.divisions[0].name='Adult singles';day.plan.divisions[0].pending=0;day.calls=[];day.plan.matches=[day.plan.matches[0]]
  const extra=structuredClone(day),id='tiq-native-division-10000000-0000-4000-8000-000000000099'
  extra.plan.division=id;extra.plan.divisions=[{...day.plan.divisions[0],id,name:'Mixed doubles'}]
  extra.plan.matches=[{...day.plan.matches[0],a:'Riley Ace / Sam Volley',b:'Drew Return / Taylor Net',court:'Court 6'}]
  extra.entrants=extra.plan.matches.flatMap(m=>[m.a,m.b]);extra.arrivals=extra.entrants.map(name=>({name,checkedIn:true}));extra.entries=[]
  const divisions=[day.plan.divisions[0],extra.plan.divisions[0]];day.plan.divisions=divisions;extra.plan.divisions=divisions;f.extraDays.push(extra)
  Object.assign(f.control,{confirmationOverview:true,confirmationStates:{[day.plan.division+':r1-m1']:['changed','unlinked'],[id+':r1-m1']:['confirmed','pending']}})
 })
 await setup.desk.getByRole('button',{name:'All divisions',exact:true}).click()
 const overview=page.getByRole('dialog',{name:'All divisions',exact:true}),attention=overview.getByRole('region',{name:'Tournament needs attention'})
 await expect(attention).toContainText('2 items')
 return {...setup,overview,attention,summary:overview.getByRole('group',{name:'Schedule confirmation summary',exact:true})}
}

for(const width of [320,390])test(`tournament confirmations: current counts, reviewed reminders and return focus at ${width}px`,async({page},info)=>{
 multiStepJourney(page)
 const {overview,attention,summary}=await openTournamentConfirmations(page,width)
 for(const label of ['Confirmed','Not confirmed','Needs reconfirmation','No linked contact'])await expect(summary.locator('dl>div').filter({has:page.getByText(label,{exact:true})}).locator('dd')).toHaveText('1')
 expect(await summary.evaluate(e=>({background:getComputedStyle(e).backgroundColor,border:getComputedStyle(e).borderRadius}))).toEqual({background:'rgba(0, 0, 0, 0)',border:'0px'})
 await overview.evaluate(e=>{e.scrollTop=0});await info.attach('confirmation-overview-top-'+width,{body:await page.screenshot({fullPage:true}),contentType:'image/png'})
 await overview.getByText('Filter matches',{exact:true}).click();await overview.getByLabel('Find a player or court').fill('Court 6')
 const shortcut=attention.getByRole('button',{name:/Review schedule reconfirmation/});await shortcut.click()
 const detail=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await expect(detail).toContainText('Morgan Serve vs Casey Court');await expect(detail).toContainText('Northside Tennis · Court 1')
 await detail.getByRole('button',{name:/Review reminder for Morgan Serve/}).click()
 await expect(detail.locator('pre')).toContainText('Court: Court 1');await expect(detail.locator('pre')).toContainText('Open and confirm in TenAceIQ')
 await detail.getByRole('button',{name:'Back to confirmations',exact:true}).click()
 await detail.getByRole('button',{name:'Back to all divisions',exact:true}).click()
 await expect(overview.getByLabel('Find a player or court')).toHaveValue('Court 6');await expect(shortcut).toBeFocused()
 await expect(overview).toHaveJSProperty('scrollWidth',await overview.evaluate(e=>e.clientWidth))
 await info.attach('confirmation-overview-'+width,{body:await page.screenshot({fullPage:true}),contentType:'image/png'})
 expect(await operationWrites(page)).toBe(0);expect(await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{ackWrites:number}}}}).tournamentFixture.operations.control.ackWrites)).toBe(0)
})

test('tournament confirmations: unknown lookup and revoked overview clear counts and detached actions',async({page})=>{
 const {overview,attention,summary}=await openTournamentConfirmations(page)
 await attention.getByRole('button',{name:/Review schedule reconfirmation/}).evaluate(button=>Object.assign(window,{oldConfirmationShortcut:button}))
 await operationControl(page,{confirmationAvailable:false});await overview.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(summary).toContainText('Confirmations unavailable');await expect(summary.locator('dd')).toHaveCount(0)
 await expect(attention.getByRole('button',{name:/Review schedule (?:reconfirmation|confirmations)/})).toHaveCount(0)
 await expect(attention.getByRole('button',{name:'Review schedule change requests',exact:true})).toBeVisible()
 await page.evaluate(()=>(window as unknown as {oldConfirmationShortcut:HTMLButtonElement}).oldConfirmationShortcut.click())
 await expect(page.getByRole('dialog',{name:'Schedule confirmations',exact:true})).toHaveCount(0)
 await operationControl(page,{overviewFail:true});await overview.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(attention).toHaveCount(0);await expect(overview).toContainText('Couldn’t check all divisions');expect(await operationWrites(page)).toBe(0)
})

test('tournament confirmations: exact cross-division match opens without writing or confirming',async({page})=>{
 const {desk,attention}=await openTournamentConfirmations(page)
 await attention.getByRole('button',{name:/Review schedule confirmations \(1\).*Mixed doubles/}).click()
 const detail=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await expect(detail).toContainText('Riley Ace / Sam Volley vs Drew Return / Taylor Net');await expect(detail).toContainText('Court 6')
 await detail.getByRole('button',{name:'Open match',exact:true}).click()
 await expect(detail).toHaveCount(0);await expect(desk.locator('[data-desk-match="r1-m1"]')).toContainText('Riley Ace / Sam Volley')
 await expect(desk.locator('[data-desk-match="r1-m1"] [data-desk-match-arrival],[data-desk-match="r1-m1"] [data-desk-result],[data-desk-match="r1-m1"] [data-desk-call],[data-desk-match="r1-m1"] [data-desk-schedule]').first()).toBeFocused()
 expect(await operationWrites(page)).toBe(0)
})

test('tournament confirmations: reminders recheck a reschedule before copying and refresh on return',async({page})=>{
 const {overview,attention}=await openTournamentConfirmations(page)
 await page.evaluate(()=>{Object.assign(window,{confirmationCopies:[] as string[]});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text:string)=>(window as unknown as {confirmationCopies:string[]}).confirmationCopies.push(text)}})})
 await attention.getByRole('button',{name:/Review schedule reconfirmation/}).click()
 const detail=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await detail.getByRole('button',{name:/Review reminder for Morgan Serve/}).click()
 await page.evaluate(()=>{const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day;day.plan.matches[0].time='14:30';day.plan.matches[0].court='Court 8';day.plan.revision='2'.repeat(32);day.revision=day.plan.revision})
 await detail.getByRole('button',{name:'Copy message',exact:true}).click()
 expect(await page.evaluate(()=>(window as unknown as {confirmationCopies:string[]}).confirmationCopies)).toEqual([])
 await expect(detail).toContainText('Court 8');await expect(detail.locator('pre')).toHaveCount(0)
 await detail.getByRole('button',{name:'Back to all divisions',exact:true}).click()
 await expect(overview).toContainText('Needs reconfirmation');expect(await operationWrites(page)).toBe(0)
})

test('tournament confirmations: Back ignores a late confirmation read without losing the overview',async({page})=>{
 const {overview,attention}=await openTournamentConfirmations(page)
 await operationControl(page,{hold:true});await attention.getByRole('button',{name:/Review schedule reconfirmation/}).click()
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{waiting:number}}}}).tournamentFixture.operations.control.waiting)).toBe(1)
 await operationControl(page,{hold:false})
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back())
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{release:()=>void}}}}).tournamentFixture.operations.control.release())
 await expect(page.getByRole('dialog',{name:'Schedule confirmations',exact:true})).toHaveCount(0)
 await expect(overview).toBeVisible();await expect(attention.getByRole('button',{name:/Review schedule reconfirmation/})).toBeFocused()
 expect(await operationWrites(page)).toBe(0)
})

async function openTournamentAttention(page:Page,width=390){
 const setup=await openOrganizerTournamentQueue(page,width)
 await page.evaluate(()=>{
  const f=(window as unknown as {tournamentFixture:{operations:{day:EventDay;extraDays:EventDay[]}}}).tournamentFixture.operations,day=f.day
  const second='tiq-native-division-10000000-0000-4000-8000-000000000099',base=day.plan.matches[0]
  day.plan.divisions[0].name='Adult singles';day.plan.divisions[0].pending=0;day.calls=[];day.arrivals=[]
  day.plan.matches=[{...base,date:'',time:'',court:''},{...base,id:'r1-m2',a:'Riley Ace',b:'Drew Return',court:'Court 2'}]
  day.entrants=['Morgan Serve','Casey Court','Riley Ace','Drew Return']
  const extra=structuredClone(day);extra.plan.division=second;extra.plan.divisions=[{...day.plan.divisions[0],id:second,name:'Mixed doubles',status:'open',pending:1}];extra.plan.matches=[]
  extra.entries=[{...day.entries[0],division:second,status:'pending',note:'Private entry note'}]
  const divisions=[day.plan.divisions[0],extra.plan.divisions[0]];day.plan.divisions=divisions;extra.plan.divisions=divisions;f.extraDays.push(extra)
 })
 await setup.desk.getByRole('button',{name:'All divisions',exact:true}).click()
 const overview=page.getByRole('dialog',{name:'All divisions',exact:true}),attention=overview.getByRole('region',{name:'Tournament needs attention'})
 await expect(attention).toContainText('4 items')
 return {...setup,overview,attention}
}
for(const width of [320,390])test(`competition operations: needs attention opens pending entries and the current unpublished division at ${width}px`,async({page},info)=>{
 multiStepJourney(page)
 const {desk,plan,overview,attention}=await openTournamentAttention(page,width)
 const second='tiq-native-division-10000000-0000-4000-8000-000000000099'
 await expect(attention).toContainText('Mixed doubles');await expect(attention).not.toContainText('Private entry note')
 await revealTournamentControl(attention.getByRole('button',{name:/Review 1 pending entry/}))
 await page.screenshot({path:info.outputPath(`tournament-needs-attention-${width}.png`)})
 expect(await attention.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 expect(await attention.evaluate(e=>getComputedStyle(e).backgroundColor)).toBe('rgba(0, 0, 0, 0)')
 await attention.getByRole('button',{name:/Review 1 pending entry/}).click()
 await expect(desk.getByLabel('Division')).toHaveValue(second);await expect(desk.getByLabel('Entry status')).toHaveValue('pending');await expect(desk.getByLabel('Entry status')).toBeFocused()
 await expect(desk.locator('[data-desk-entry-row]')).toHaveCount(1);await expect(desk.getByRole('heading',{name:'Manage entry'})).toHaveCount(0)
 await desk.getByRole('button',{name:'All divisions',exact:true}).click();await overview.getByRole('button',{name:/Review unpublished draw/}).click()
 await expect(desk).toHaveCount(0);await expect(plan.getByLabel('Choose division')).toHaveValue(second);await expect(plan.getByRole('heading',{name:'Draw & courts'})).toBeFocused()
 expect(await operationWrites(page)).toBe(0)
 expect(await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{planWrites:unknown[]}}}).tournamentFixture.state.planWrites)).toEqual([])
})
for(const width of [320,390])test(`competition operations: needs attention focuses current schedule and check-in controls at ${width}px`,async({page})=>{
 multiStepJourney(page)
 const {desk,attention}=await openTournamentAttention(page,width)
 await attention.getByRole('button',{name:/Set time & court/}).click()
 await expect(desk.locator('[data-desk-match="r1-m1"] [data-desk-schedule]')).toBeFocused()
 await expect(desk.getByRole('heading',{name:'Review desk change'})).toHaveCount(0)
 await desk.getByRole('button',{name:'All divisions',exact:true}).click();await page.getByRole('dialog',{name:'All divisions',exact:true}).getByRole('button',{name:/Review missing check-in/}).click()
 await expect(desk.locator('[data-desk-match="r1-m2"] [data-desk-match-arrival]').first()).toBeFocused()
 await expect(desk.locator('[data-desk-match="r1-m2"]')).toContainText('Riley Ace')
 expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention refresh removes stale actions and ignores detached shortcuts',async({page})=>{
 const {overview,attention}=await openTournamentAttention(page)
 await attention.getByRole('button',{name:/Review 1 pending entry/}).evaluate(button=>Object.assign(window,{oldAttentionButton:button}))
 await operationControl(page,{overviewFail:true});await overview.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(overview).toContainText('Couldn’t check all divisions');await expect(attention).toHaveCount(0)
 await page.evaluate(()=>(window as unknown as {oldAttentionButton:HTMLButtonElement}).oldAttentionButton.click())
 await expect(overview).toBeVisible();expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention reloads a changed pending queue without reopening a resolved entry',async({page})=>{
 const {desk,attention}=await openTournamentAttention(page)
 await page.evaluate(()=>{const day=(window as unknown as {tournamentFixture:{operations:{extraDays:EventDay[]}}}).tournamentFixture.operations.extraDays[0];day.revision='2'.repeat(32);day.plan.divisions[1].pending=0;day.entries[0].status='confirmed'})
 await attention.getByRole('button',{name:/Review 1 pending entry/}).click()
 await expect(desk).toContainText('The event changed. Current division details are shown.')
 await expect(desk.getByLabel('Entry status')).toHaveValue('pending');await expect(desk.locator('[data-desk-entry-row]:visible')).toHaveCount(0);await expect(desk).toContainText('No entries match these filters.')
 expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention distinguishes missing entry counts from zero pending registrations',async({page})=>{
 const {overview,attention}=await openTournamentAttention(page)
 await operationControl(page,{legacyOverview:true});await overview.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(attention).toContainText('Entry review counts unavailable.');await expect(attention).toContainText('3 items')
 await expect(attention.getByRole('button',{name:/pending entry/})).toHaveCount(0)
 await expect(attention.getByRole('button',{name:/Review unpublished draw/})).toHaveCount(1)
 expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention expands all divisions locally and restores focus to the next priority',async({page})=>{
 const {desk}=await openOrganizerTournamentQueue(page)
 await page.evaluate(()=>{
  const f=(window as unknown as {tournamentFixture:{operations:{day:EventDay;extraDays:EventDay[]}}}).tournamentFixture.operations,day=f.day
  day.plan.divisions[0].status='open';day.plan.divisions[0].pending=1
  const divisions=[day.plan.divisions[0],...Array.from({length:6},(_,i)=>({...day.plan.divisions[0],id:'tiq-native-division-10000000-0000-4000-8000-'+String(i+90).padStart(12,'0'),name:'Division '+(i+2)}))];day.plan.divisions=divisions
  for(const division of divisions.slice(1)){const extra=structuredClone(day);extra.plan.division=division.id;f.extraDays.push(extra)}
 })
 await desk.getByRole('button',{name:'All divisions',exact:true}).click()
 const attention=page.getByRole('region',{name:'Tournament needs attention'})
 await expect(attention).toContainText('14 items');await expect(attention.locator('[data-tournament-attention-open]')).toHaveCount(6)
 await attention.getByRole('button',{name:'Show more priorities'}).click();await expect(attention.locator('[data-tournament-attention-open]')).toHaveCount(14);await expect(attention.locator('[data-tournament-attention-open]').nth(6)).toBeFocused()
 expect(await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{overviewReads:number}}}}).tournamentFixture.operations.control.overviewReads)).toBe(1);expect(await operationWrites(page)).toBe(0)
})
async function openEntryReadiness(page:Page,width=390){
 const setup=await openOrganizerTournamentQueue(page,width)
 await page.evaluate(()=>{
  const f=(window as unknown as {tournamentFixture:{operations:{day:EventDay;extraDays:EventDay[];control:{entryReadiness:boolean;contacts:Record<string,boolean>}}}}).tournamentFixture.operations,day=f.day
  day.plan.divisions[0].status='open';day.entrants=['Casey Court','Drew Return'];day.arrivals=[];day.calls=[];f.control.entryReadiness=true
  const second='tiq-native-division-10000000-0000-4000-8000-000000000099',extra=structuredClone(day)
  extra.plan.division=second;extra.entries=[{...day.entries[0],id:'10000000-0000-4000-8000-000000000021',division:second,one:'Alex',two:'Sam',name:'Alex / Sam',paired:true,status:'waitlisted',version:'v2',note:'Private eligibility note'}]
  extra.entrants=['Alex / Sam','Other pair']
  const divisions=[day.plan.divisions[0],{...day.plan.divisions[0],id:second,name:'Mixed doubles',status:'open' as const}]
  day.plan.divisions=divisions;extra.plan.divisions=divisions;f.extraDays.push(extra);f.control.contacts[day.entries[0].id]=true
 })
 await setup.desk.getByRole('button',{name:'All divisions',exact:true}).click()
 const overview=page.getByRole('dialog',{name:'All divisions',exact:true})
 await overview.getByRole('button',{name:'Entry readiness',exact:true}).click()
 const readiness=page.getByRole('dialog',{name:'Tournament entry readiness',exact:true})
 await expect(readiness.getByRole('heading',{name:'Entry readiness',exact:true})).toBeVisible()
 return {...setup,overview,readiness}
}
for(const width of [320,390])test(`competition operations: needs attention entry readiness opens exact waitlist and placement entries at ${width}px`,async({page},info)=>{
 multiStepJourney(page)
 const {readiness,desk}=await openEntryReadiness(page,width)
 await expect(readiness).toContainText('2 checked across all divisions');await expect(readiness).not.toContainText('Private eligibility note')
 expect(await readiness.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 await revealTournamentControl(readiness.getByText('Filter entries',{exact:false}))
 await page.screenshot({path:info.outputPath(`entry-readiness-${width}.png`)})
 await readiness.getByText('Filter entries',{exact:false}).click();await readiness.getByLabel('Entry follow-up').selectOption('waitlist')
 await expect(readiness.locator('[data-entry-ready-row]')).toHaveCount(1)
 await expect(readiness).toContainText('Mixed doubles')
 await readiness.getByRole('button',{name:'Review waitlist entry',exact:true}).click()
 await expect(readiness).toHaveCount(0);await expect(desk.getByRole('heading',{name:'Manage entry',exact:true})).toBeVisible()
 await expect(desk).toContainText('Alex / Sam');await expect(desk.getByLabel('Entry status')).toHaveValue('waitlisted')
 await expect(desk.getByRole('button',{name:'Review entry change'})).toBeVisible();expect(await operationWrites(page)).toBe(0)
 await desk.getByRole('button',{name:'Back',exact:true}).click()
 await desk.getByRole('button',{name:'All divisions',exact:true}).click()
 await page.getByRole('dialog',{name:'All divisions',exact:true}).getByRole('button',{name:'Entry readiness',exact:true}).click()
 await revealTournamentControl(readiness.getByText('Filter entries',{exact:false}))
 await readiness.getByText('Filter entries',{exact:false}).click();await readiness.getByLabel('Division',{exact:true}).selectOption('tiq-native-division-10000000-0000-4000-8000-000000000002')
 await readiness.getByRole('button',{name:'Review draw placement',exact:true}).click()
 await expect(desk.getByRole('heading',{name:'Manage entry',exact:true})).toBeVisible();await expect(desk).toContainText('Morgan Serve')
 expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention entry readiness reviews and shares partner follow-up without claiming a connection',async({page})=>{
 multiStepJourney(page)
 const {readiness,overview}=await openEntryReadiness(page)
 await page.evaluate(()=>{
  const state={copies:[] as string[],shares:[] as string[]};Object.assign(window,{entryContactDelivery:state})
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text:string)=>{state.copies.push(text)}}})
  Object.defineProperty(navigator,'share',{configurable:true,value:async(value:{text:string})=>{state.shares.push(value.text)}})
 })
 await readiness.getByRole('button',{name:'Review player & partner contacts',exact:true}).click()
 await expect(readiness).toContainText('A named partner is not a separate app connection')
 await readiness.getByRole('button',{name:'Copy contact request',exact:true}).click();await expect(readiness).toContainText('No account connection has changed')
 await readiness.getByRole('button',{name:'Share contact request',exact:true}).click();await expect(readiness).toContainText('Share sheet closed')
 const delivery=await page.evaluate(()=>(window as unknown as {entryContactDelivery:{copies:string[];shares:string[]}}).entryContactDelivery)
 expect(delivery.copies).toHaveLength(1);expect(delivery.shares).toHaveLength(1);expect(delivery.copies[0]).toContain('Mixed doubles');expect(delivery.copies[0]).toContain('Alex / Sam');expect(delivery.copies[0]).toContain('No reachable entry account is recorded')
 await revealTournamentControl(readiness.getByRole('button',{name:'Back to entry readiness',exact:true}))
 await readiness.getByRole('button',{name:'Back to entry readiness',exact:true}).click();await expect(readiness.getByRole('button',{name:'Review player & partner contacts',exact:true})).toBeFocused()
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back())
 await expect(readiness).toHaveCount(0);await expect(overview.getByRole('heading',{name:'All divisions',exact:true})).toBeVisible();expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention entry readiness withholds actions after a changed entry, lost access or detached control',async({page})=>{
 const {readiness}=await openEntryReadiness(page)
 await page.evaluate(()=>{const f=(window as unknown as {tournamentFixture:{operations:{extraDays:EventDay[]}}}).tournamentFixture;f.operations.extraDays[0].entries[0].version='changed'})
 await readiness.getByRole('button',{name:'Review player & partner contacts',exact:true}).click()
 await expect(readiness).toContainText('entry or event changed');await expect(readiness.getByRole('button',{name:'Copy contact request',exact:true})).toHaveCount(0)
 await readiness.getByRole('button',{name:'Review player & partner contacts',exact:true}).click();await expect(readiness.getByRole('button',{name:'Copy contact request',exact:true})).toBeVisible()
 await page.evaluate(()=>{Object.assign(window,{staleEntryContact:document.querySelector('[data-entry-ready-copy]')});(window as unknown as {tournamentFixture:{state:{owner:string}}}).tournamentFixture.state.owner='different-account'})
 await readiness.getByRole('button',{name:'Refresh entries',exact:true}).click();await expect(readiness).toContainText('could not be checked')
 await expect(readiness.locator('[data-entry-ready-row]')).toHaveCount(0)
 await page.evaluate(()=>(window as unknown as {staleEntryContact:HTMLButtonElement}).staleEntryContact.click())
 await expect(readiness.getByRole('button',{name:'Copy contact request',exact:true})).toHaveCount(0);expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention entry readiness respects a published field and keeps unknown contacts actionable',async({page})=>{
 const {readiness,desk}=await openEntryReadiness(page)
 await operationControl(page,{contactsAvailable:false})
 await readiness.getByRole('button',{name:'Refresh entries',exact:true}).click();await expect(readiness).toContainText('Unknown contacts are not counted as connected')
 await expect(readiness).toContainText('App contact not checked')
 await page.evaluate(()=>{const f=(window as unknown as {tournamentFixture:{operations:{day:EventDay;extraDays:EventDay[]}}}).tournamentFixture.operations;f.day.plan.divisions[1].status='scheduled';f.extraDays[0].plan.divisions[1].status='scheduled'})
 await readiness.getByRole('button',{name:'Refresh entries',exact:true}).click()
 await readiness.getByRole('button',{name:'Review waitlist entry',exact:true}).click()
 await expect(desk).toContainText('published field is locked');await expect(desk.getByRole('heading',{name:'Manage entry',exact:true})).toHaveCount(0)
 expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention entry readiness expands and filters the full entry set locally',async({page})=>{
 const {readiness}=await openEntryReadiness(page)
 await page.evaluate(()=>{
  const f=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations,base=f.day.entries[0]
  f.day.entries=Array.from({length:40},(_,i)=>({...base,id:'20000000-0000-4000-8000-'+String(i).padStart(12,'0'),name:'Player '+i,one:'Player '+i,status:'waitlisted'}))
 })
 await readiness.getByRole('button',{name:'Refresh entries',exact:true}).click();await expect(readiness.locator('[data-entry-ready-row]')).toHaveCount(25)
 await readiness.getByRole('button',{name:'Show next 25 entries',exact:true}).click();await expect(readiness.locator('[data-entry-ready-row]')).toHaveCount(41);await expect(readiness.locator('[data-entry-ready-row]').nth(25)).toBeFocused()
 await readiness.getByText('Filter entries',{exact:false}).click();await readiness.getByLabel('Division',{exact:true}).selectOption('tiq-native-division-10000000-0000-4000-8000-000000000099')
 await expect(readiness.locator('[data-entry-ready-row]')).toHaveCount(1);await expect(readiness).toContainText('Alex / Sam');expect(await operationWrites(page)).toBe(0)
})
test('competition operations: needs attention entry readiness shortcut retains its exact division and issue',async({page})=>{
 const {readiness,overview}=await openEntryReadiness(page)
 await readiness.getByRole('button',{name:'Back to all divisions',exact:true}).click()
 const attention=overview.getByRole('region',{name:'Tournament needs attention'})
 await expect(attention.getByRole('button',{name:/Review waitlist \(1\)/})).toBeVisible()
 await attention.getByRole('button',{name:/Review waitlist \(1\)/}).click()
 await expect(readiness.getByLabel('Division',{exact:true})).toHaveValue('tiq-native-division-10000000-0000-4000-8000-000000000099')
 await expect(readiness.getByLabel('Entry follow-up',{exact:true})).toHaveValue('waitlist')
 await expect(readiness.locator('[data-entry-ready-row]')).toHaveCount(1);await expect(readiness).toContainText('Alex / Sam')
 expect(await operationWrites(page)).toBe(0)
})
async function openEntryDesk(page:Page,width=390){
 await page.setViewportSize({width,height:720});const plan=await operationsPlan(page)
 if(width===390)await page.addStyleTag({content:':root{font-size:16px!important}'})
 await page.evaluate(ids=>{
  const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day,base=day.entries[0]
  day.plan.divisions[0].status='open';day.plan.divisions[0].entries=4
  day.entries=[{...base,id:ids.morgan},{...base,id:ids.casey,entryId:null,one:'Casey Court',name:'Casey Court',status:'pending'},{...base,id:ids.riley,entryId:null,one:'Riley Ace',two:'Drew Return',name:'Riley Ace / Drew Return',paired:true,status:'waitlisted'},{...base,id:ids.sam,entryId:null,one:'Sam Volley',name:'Sam Volley',status:'withdrawn'}]
 },deskEntryIds)
 await plan.getByRole('button',{name:'Event day & entries',exact:true}).click()
 const desk=page.getByRole('dialog',{name:'Tournament event day',exact:true});await desk.getByRole('button',{name:'Entries',exact:true}).click()
 return {plan,desk,filter:desk.getByRole('combobox',{name:'Entry status',exact:true}),search:desk.getByLabel('Find an entry or court'),rows:desk.locator('[data-desk-entry-row]:visible')}
}

for(const width of [320,390])test(`competition operations: entry desk status counts and search fit at ${width}px`,async({page},info)=>{
 const {desk,filter,search,rows}=await openEntryDesk(page,width),before=await organizerTournamentQueueTraffic(page)
 await expect(filter.getByRole('option')).toHaveText(['All entries (4)','Pending (1)','Confirmed (1)','Waitlisted (1)','Withdrawn (1)'])
 for(const state of ['pending','confirmed','waitlisted','withdrawn']){await filter.selectOption(state);await expect(rows).toHaveCount(1)}
 await filter.selectOption('waitlisted');await search.fill('  DREW   Return  ');await expect(rows).toHaveCount(1);await expect(rows).toContainText('Riley Ace / Drew Return')
 await filter.selectOption('pending');await expect(rows).toHaveCount(0);await expect(desk.locator('[data-desk-empty]')).toHaveText('No entries match these filters.');await expect(desk.locator('[data-desk-filter-summary]')).toHaveText('Showing 0 of 4 entries.')
 await desk.getByRole('button',{name:'Clear filters',exact:true}).click();await expect(filter).toBeFocused();await expect(search).toBeEmpty();await expect(rows).toHaveCount(4)
 expect(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);expect(await filter.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
 await desk.screenshot({path:info.outputPath(`tournament-entry-desk-${width}.png`)});expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
})

test('competition operations: entry decision is explicit and reviewed details fit a narrow phone',async({page},info)=>{
 test.setTimeout(45000)
 const {desk}=await openEntryDesk(page,320),note='Place requested <entry> & eligibility checked.',manage=desk.getByRole('button',{name:'Manage entry Casey Court',exact:true})
 await manage.click()
 const state=desk.getByRole('combobox',{name:'Entry status',exact:true}),review=desk.getByRole('button',{name:'Review entry change',exact:true})
 await expect(state).toHaveValue('');await expect(state.getByRole('option',{name:'Choose an entry decision',exact:true})).toHaveJSProperty('disabled',true)
 await desk.getByLabel('Note to player').fill(note);await desk.getByRole('checkbox').check();const before=await organizerTournamentQueueTraffic(page)
 await review.click();await expect(state).toBeFocused();expect(await state.evaluate(el=>(el as HTMLSelectElement).validity.valueMissing)).toBe(true);await expect(desk.getByRole('button',{name:'Save reviewed change',exact:true})).toHaveCount(0)
 await desk.locator('form').dispatchEvent('submit');await expect(desk.getByRole('alert')).toHaveText('Choose an entry decision.');await expect(state).toHaveValue('');await expect(desk.getByLabel('Note to player')).toHaveValue(note);expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
 await state.selectOption('waitlisted');await desk.getByRole('checkbox').uncheck();await review.click()
 await expect(desk.getByRole('heading',{name:'Review desk change',exact:true})).toBeInViewport({ratio:1});await expect(desk.getByRole('button',{name:'Back',exact:true})).toBeInViewport({ratio:1})
 await expect(desk.locator('.training-note')).toHaveText('Casey Court');await expect(desk.getByText('Pending → Waitlisted',{exact:false})).toBeVisible();await expect(desk.getByText(note,{exact:false})).toBeVisible();await expect(desk.locator('entry')).toHaveCount(0)
 await expect(desk).not.toContainText('available court');await expect(desk).not.toContainText('For doubles');await expect(desk).toContainText('Fees and payments stay unchanged.');expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
 const save=desk.getByRole('button',{name:'Save reviewed change',exact:true});expect(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);expect(await save.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);await desk.screenshot({path:info.outputPath('tournament-entry-decision-320.png')})
 await desk.getByRole('button',{name:'Back',exact:true}).click();await expect(state).toHaveValue('waitlisted');await expect(desk.getByLabel('Note to player')).toHaveValue(note);await expect(desk.getByRole('checkbox')).not.toBeChecked()
 await state.selectOption('confirmed');await review.click();await expect(desk.getByRole('alert')).toContainText('Confirm partner permission');expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
 await desk.getByRole('checkbox').check();await review.click();await expect(desk.getByText('Pending → Confirmed',{exact:false})).toBeVisible();await save.click();await expect(manage).toBeFocused()
 const writes=await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{writes:unknown[]}}}}).tournamentFixture.operations.control.writes)
 expect(writes).toMatchObject([{action:'registration',id:deskEntryIds.casey,state:'confirmed',note,confirmed:true}]);expect(writes).toHaveLength(1);await expect(desk.locator(`[data-desk-entry-row="${deskEntryIds.casey}"] > span`)).toHaveText('Confirmed')
})

test('competition operations: entry desk cancels to the same registration and keeps reviewed drafts until discard',async({page})=>{
 test.setTimeout(45000)
 const {desk,filter,search}=await openEntryDesk(page),manage=desk.getByRole('button',{name:'Manage entry Casey Court',exact:true})
 await filter.selectOption('pending');await search.fill('Casey');const before=await organizerTournamentQueueTraffic(page)
 await manage.click();await expect(desk.getByRole('combobox',{name:'Entry status',exact:true})).toHaveValue('');await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back());await expect(manage).toBeFocused();expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
 await manage.click();await desk.getByRole('combobox',{name:'Entry status',exact:true}).selectOption('confirmed');await desk.getByLabel('Note to player').fill('Eligibility checked for this division.');await desk.getByRole('checkbox').check();await desk.getByRole('button',{name:'Review entry change',exact:true}).click()
 await desk.getByRole('button',{name:'Back',exact:true}).click();await expect(desk.getByLabel('Note to player')).toHaveValue('Eligibility checked for this division.');await expect(desk.getByRole('checkbox')).toBeChecked()
 await desk.getByRole('button',{name:'Back',exact:true}).click();await expect(desk.getByRole('heading',{name:'Leave this change?',exact:true})).toBeVisible();await desk.getByRole('button',{name:'Keep change',exact:true}).click();await expect(desk.getByLabel('Note to player')).toHaveValue('Eligibility checked for this division.')
 await desk.getByRole('button',{name:'Back',exact:true}).click();await desk.getByRole('button',{name:'Discard and refresh desk',exact:true}).click();await expect(manage).toBeFocused();await expect(filter).toHaveValue('pending');await expect(search).toHaveValue('Casey');expect(await operationWrites(page)).toBe(0)
})

test('competition operations: entry desk applies promotion and partner changes by ID through reordered registrations',async({page})=>{
 test.setTimeout(45000)
 const {desk,filter,search}=await openEntryDesk(page);await filter.selectOption('waitlisted');await search.fill('Riley')
 await desk.getByRole('button',{name:'Manage entry Riley Ace / Drew Return',exact:true}).click();await desk.getByRole('combobox',{name:'Entry status',exact:true}).selectOption('confirmed');await desk.getByLabel('Note to player').fill('A place is available and eligibility is checked.');await desk.getByRole('checkbox').check();await desk.getByRole('button',{name:'Review entry change',exact:true}).click()
 await expect(desk.getByText('Waitlisted → Confirmed',{exact:false})).toBeVisible();await expect(desk).not.toContainText('available court');await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day.entries.reverse());await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click()
 await expect(filter).toBeFocused();await expect(filter).toHaveValue('waitlisted');await expect(search).toHaveValue('Riley');await expect(desk.locator('[data-desk-entry-row]:visible')).toHaveCount(0);await expect(filter.getByRole('option',{name:'Confirmed (2)',exact:true})).toHaveCount(1)
 await desk.getByRole('button',{name:'Clear filters',exact:true}).click();await search.fill('Drew');await desk.getByRole('button',{name:'Manage entry Riley Ace / Drew Return',exact:true}).click();await desk.getByLabel('Current partner').fill('Casey Court');await desk.getByLabel('Note to player').fill('Partner update requested and permitted.')
 await desk.getByRole('button',{name:'Review entry change',exact:true}).click();await expect(desk.getByRole('alert')).toContainText('Confirm partner permission');expect(await operationWrites(page)).toBe(1)
 await desk.getByLabel('Partner level (if changed)').selectOption('4.5');await desk.getByRole('checkbox').check();await desk.getByRole('button',{name:'Review entry change',exact:true}).click();await expect(desk.locator('.training-note')).toHaveText('Riley Ace / Casey Court');await expect(desk.getByText('Drew Return → Casey Court',{exact:false})).toBeVisible();await expect(desk).toContainText('4.5 · Organizer provided');await expect(desk).not.toContainText('available court');await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click()
 await expect(filter).toBeFocused();await expect(search).toHaveValue('Drew');await expect(desk.locator('[data-desk-entry-row]:visible')).toHaveCount(0)
 await desk.getByRole('button',{name:'Clear filters',exact:true}).click();await expect(desk.locator(`[data-desk-entry-row="${deskEntryIds.riley}"]`)).toContainText('Riley Ace / Casey Court');await expect(desk.locator(`[data-desk-entry-row="${deskEntryIds.casey}"] > span`)).toHaveText('Pending')
 const writes=await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{writes:unknown[]}}}}).tournamentFixture.operations.control.writes)
 expect(writes).toMatchObject([{action:'registration',id:deskEntryIds.riley,state:'confirmed',partner:'Drew Return',partnerRating:null},{action:'registration',id:deskEntryIds.riley,state:'confirmed',partner:'Casey Court',partnerRating:4.5,confirmed:true}])
})

test('competition operations: entry desk recovers a lost withdrawal receipt without writing twice',async({page})=>{
 test.setTimeout(45000)
 const {desk,filter,search}=await openEntryDesk(page);await filter.selectOption('pending');await search.fill('Casey');await desk.getByRole('button',{name:'Manage entry Casey Court',exact:true}).click();await desk.getByRole('combobox',{name:'Entry status',exact:true}).selectOption('withdrawn');await desk.getByLabel('Note to player').fill('Withdrawal requested by the player.');await desk.getByRole('button',{name:'Review entry change',exact:true}).click();await operationControl(page,{loseReply:true});await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click()
 await expect(desk.getByRole('alert')).toContainText('Lost response');await expect(desk.getByText('Pending → Withdrawn',{exact:false})).toBeVisible();await expect(desk).toContainText('This change may already be saved.');await expect(desk).not.toContainText('Nothing is saved until');await expect(desk).not.toContainText('available court');expect(await operationWrites(page)).toBe(1);await expect(desk.getByRole('button',{name:'Retry same change',exact:true})).toBeDisabled()
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day.owner='different-account');await desk.getByRole('button',{name:'Check saved change',exact:true}).click();await expect(desk.getByRole('alert')).toContainText('account changed');await expect(desk.locator('[data-desk-entry-row]')).toHaveCount(0)
 await page.evaluate(owner=>(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day.owner=owner,tournamentOwner);await desk.getByRole('button',{name:'Check saved change',exact:true}).click();await expect(filter).toBeFocused();await expect(filter).toHaveValue('pending');await expect(search).toHaveValue('Casey');await expect(filter.getByRole('option',{name:'Withdrawn (2)',exact:true})).toHaveCount(1);expect(await operationWrites(page)).toBe(1)
})

test('competition operations: entry desk ignores obsolete controls and returns to the current locked registration',async({page})=>{
 test.setTimeout(45000)
 const {plan,desk,filter,search}=await openEntryDesk(page),manage=desk.getByRole('button',{name:'Manage entry Casey Court',exact:true}),hidden=await manage.elementHandle();await filter.selectOption('confirmed');const before=await organizerTournamentQueueTraffic(page)
 await hidden!.evaluate(el=>(el as HTMLButtonElement).click());await expect(desk.getByRole('heading',{name:'Manage entry',exact:true})).toHaveCount(0);expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
 await filter.selectOption('pending');await search.fill('Casey');const old=await filter.elementHandle();await manage.click();await old!.evaluate(el=>{(el as HTMLSelectElement).value='withdrawn';el.dispatchEvent(new Event('change',{bubbles:true}))});await desk.getByRole('button',{name:'Back',exact:true}).click();await expect(filter).toHaveValue('pending')
 await desk.getByRole('button',{name:'Check-in',exact:true}).click();await desk.getByRole('button',{name:'Entries',exact:true}).click();await expect(filter).toHaveValue('pending')
 await desk.getByRole('button',{name:'Back to draw',exact:true}).click();await plan.getByRole('button',{name:'Event day & entries',exact:true}).click();await desk.getByRole('button',{name:'Entries',exact:true}).click();await expect(filter).toHaveValue('all');await filter.selectOption('pending')
 await operationControl(page,{hold:true});await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(filter).toBeDisabled();await filter.evaluate(el=>{(el as HTMLSelectElement).value='withdrawn';el.dispatchEvent(new Event('change',{bubbles:true}))});await page.evaluate(()=>{const c=(window as unknown as {tournamentFixture:{operations:{control:{hold:boolean;release:()=>void}}}}).tournamentFixture.operations.control;c.hold=false;c.release()});await expect(filter).toBeEnabled();await expect(filter).toHaveValue('pending')
 const stale=await manage.elementHandle();await manage.click();await desk.getByLabel('Note to player').fill('Unfinished organizer note.');await desk.getByRole('button',{name:'Back',exact:true}).click();await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day.plan.divisions[0].status='scheduled');await desk.getByRole('button',{name:'Discard and refresh desk',exact:true}).click()
 const row=desk.locator(`[data-desk-entry-row="${deskEntryIds.casey}"]`);await expect(row).toBeFocused();await expect(row).toContainText('The published field is locked.');await expect(desk.locator('[data-desk-entry]')).toHaveCount(0);await stale!.evaluate(el=>(el as HTMLButtonElement).click());await expect(desk.getByRole('heading',{name:'Manage entry',exact:true})).toHaveCount(0)
 await operationControl(page,{hold:true});await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(filter).toBeDisabled();await page.evaluate(()=>{const f=(window as unknown as {tournamentFixture:{state:{active:boolean};dispose:()=>void;operations:{control:{hold:boolean;release:()=>void}}}}).tournamentFixture;f.state.active=false;f.dispose();f.operations.control.hold=false;f.operations.control.release()});await expect(desk).toHaveCount(0);expect(await operationWrites(page)).toBe(0)
})

async function openCheckInDesk(page:Page,width=390,doubles=false){
 await page.setViewportSize({width,height:720});const plan=await operationsPlan(page)
 if(width===390)await page.addStyleTag({content:':root{font-size:16px!important}'})
 await page.evaluate(doubles=>{
  const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day
  day.entrants=doubles?['Morgan Serve / Casey Court','Riley Ace / Drew Return']:['Morgan Serve','Casey Court','Riley Ace','Drew Return']
  day.arrivals=(doubles?day.entrants.slice(0,1):[day.entrants[0],day.entrants[2]]).map(name=>({name,checkedIn:true}))
  day.plan.divisions[0].entries=day.entrants.length
 },doubles)
 await plan.getByRole('button',{name:'Event day & entries',exact:true}).click()
 const desk=page.getByRole('dialog',{name:'Tournament event day',exact:true})
 await desk.getByRole('button',{name:'Check-in',exact:true}).click()
 return {plan,desk,filter:desk.getByLabel('Check-in status'),search:desk.getByLabel('Find an entry or court'),rows:desk.locator('[data-desk-arrival-row]:visible')}
}

for(const width of [320,390])test(`competition operations: completed divisions keep arrival records without offering closed actions at ${width}px`,async({page},info)=>{
 const {desk,filter,rows}=await openCheckInDesk(page,width)
 const staleArrival=await desk.locator('[data-desk-arrival]').first().elementHandle()
 await page.evaluate(()=>{
  const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day
  day.plan.divisions.find(division=>division.id===day.plan.division)!.status='completed'
  for(const match of day.plan.matches){match.winner=match.a;match.score='6-4, 6-3'}
 })
 await desk.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(desk.locator('[data-desk-complete]')).toContainText('This division is complete. Check-in and court calls are closed.')
 await expect(desk.locator('[data-desk-arrival]')).toHaveCount(0)
 await expect(desk.locator('[data-desk-arrival-totals]')).toHaveText('Checked in 2 of 4 entries.')
 await filter.selectOption('checked_in');await expect(rows).toHaveCount(2)
 expect(await desk.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true)
 await desk.screenshot({path:info.outputPath('completed-arrivals.png')})
 await staleArrival?.evaluate(element=>(element as HTMLButtonElement).click());expect(await operationWrites(page)).toBe(0)
 await desk.getByRole('button',{name:'Courts',exact:true}).click()
 await expect(desk.locator('[data-desk-call],[data-desk-match-arrival]')).toHaveCount(0)
 await expect(desk.locator('[data-desk-result-summary]').first()).toContainText('won')
 expect(await operationWrites(page)).toBe(0)
})

test('competition operations: a division completing during review explains closure and refreshes without saving an arrival',async({page})=>{
 const {desk}=await openCheckInDesk(page)
 await desk.getByRole('button',{name:'Check in Casey Court',exact:true}).click()
 await page.evaluate(()=>{
  const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day
  day.plan.divisions.find(division=>division.id===day.plan.division)!.status='completed'
 })
 await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click()
 await expect(desk.getByRole('alert')).toHaveText('This match or division is closed. Discard this change and refresh the desk.')
 await expect(desk.getByRole('button',{name:'Retry same change',exact:true})).toBeDisabled()
 await desk.getByRole('button',{name:'Check saved change',exact:true}).click()
 await expect(desk.getByRole('status')).toContainText('No saved receipt was found.')
 await desk.getByRole('button',{name:'Back',exact:true}).click()
 await desk.getByRole('button',{name:'Discard and refresh desk',exact:true}).click()
 await expect(desk.locator('[data-desk-complete]')).toBeVisible()
 await expect(desk.locator('[data-desk-arrival]')).toHaveCount(0)
 await expect(desk.locator('[data-desk-arrival-totals]')).toHaveText('Checked in 2 of 4 entries.')
 expect(await operationWrites(page)).toBe(1)
})

for(const width of [320,390])test(`competition operations: check-in desk filters and counts fit at ${width}px`,async({page},info)=>{
 const {desk,filter,search,rows}=await openCheckInDesk(page,width),before=await organizerTournamentQueueTraffic(page)
 await expect(desk.locator('[data-desk-arrival-totals]')).toHaveText('Checked in 2 of 4 entries.')
 await expect(filter.getByRole('option')).toHaveText(['All entries (4)','Not checked in (2)','Checked in (2)'])
 await filter.selectOption('outstanding');await expect(rows).toHaveCount(2);await expect(desk.locator('[data-desk-filter-summary]')).toHaveText('Showing 2 of 4 entries.')
 await search.fill('  CASEY   Court  ');await expect(rows).toHaveCount(1);await expect(rows).toContainText('Casey Court')
 await filter.selectOption('checked_in');await expect(rows).toHaveCount(0);await expect(desk.locator('[data-desk-empty]')).toHaveText('No entries match these filters.')
 await desk.getByRole('button',{name:'Clear filters',exact:true}).click();await expect(filter).toBeFocused();await expect(search).toBeEmpty();await expect(rows).toHaveCount(4)
 expect(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);expect(await filter.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
 await desk.screenshot({path:info.outputPath(`tournament-check-in-${width}.png`)});expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
})

test('competition operations: check-in desk returns to the exact entry after cancel, save and reordered rows',async({page})=>{
 test.setTimeout(45000)
 const {desk,filter,search}=await openCheckInDesk(page),casey=desk.getByRole('button',{name:'Check in Casey Court',exact:true})
 await filter.selectOption('outstanding');await search.fill('Casey');const before=await organizerTournamentQueueTraffic(page)
 await casey.click();await desk.getByRole('button',{name:'Back',exact:true}).click();await expect(casey).toBeFocused();expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
 await casey.click();await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click();await expect(filter).toBeFocused();await expect(filter).toHaveValue('outstanding');await expect(search).toHaveValue('Casey');await expect(desk.locator('[data-desk-arrival-totals]')).toHaveText('Checked in 3 of 4 entries.');await expect(desk.locator('[data-desk-arrival-row]:visible')).toHaveCount(0)
 await desk.getByRole('button',{name:'Clear filters',exact:true}).click();const undo=desk.getByRole('button',{name:'Undo check-in Casey Court',exact:true});await undo.click();await expect(desk).toContainText('Remove this entry’s check-in. Match details stay unchanged.');await expect(desk).not.toContainText('available court');await expect(desk).not.toContainText('For doubles')
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day.entrants.reverse())
 await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click();await expect(casey).toBeFocused();await expect(desk.locator('[data-desk-arrival-totals]')).toHaveText('Checked in 2 of 4 entries.')
 const writes=await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{writes:unknown[]}}}}).tournamentFixture.operations.control.writes)
 expect(writes).toMatchObject([{action:'arrival',name:'Casey Court',checkedIn:true},{action:'arrival',name:'Casey Court',checkedIn:false}])
})

test('competition operations: check-in desk distinguishes completed doubles arrivals from an empty division',async({page})=>{
 multiStepJourney(page)
 const {desk,filter,search,rows}=await openCheckInDesk(page,390,true)
 await expect(desk.locator('[data-desk-arrival-totals]')).toHaveText('Checked in 1 of 2 entries.');await filter.selectOption('outstanding')
 await desk.getByRole('button',{name:'Check in Riley Ace / Drew Return',exact:true}).click();await expect(desk).toContainText('check in only when both players are here');await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click()
 await expect(filter).toBeFocused();await expect(rows).toHaveCount(0);await expect(desk.locator('[data-desk-empty]')).toHaveText('All entries are checked in. Clear filters to review them.');await expect(desk.locator('[data-desk-arrival-totals]')).toHaveText('Checked in 2 of 2 entries.')
 await search.fill('missing');await expect(desk.locator('[data-desk-empty]')).toHaveText('No entries match these filters.')
 await page.evaluate(()=>{const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day;day.entrants=[];day.arrivals=[]})
 await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(desk.getByText('No entries are listed for this division.',{exact:true})).toBeVisible();await expect(desk.locator('[data-desk-arrival-totals]')).toHaveText('Checked in 0 of 0 entries.');await expect(desk.locator('[data-desk-empty]')).toBeHidden()
})

test('competition operations: check-in desk ignores hidden, detached and busy controls and late disposed reads',async({page})=>{
 multiStepJourney(page)
 const {desk,filter,search,plan}=await openCheckInDesk(page),hidden=await desk.getByRole('button',{name:'Undo check-in Morgan Serve',exact:true}).elementHandle()
 await filter.selectOption('outstanding');const before=await organizerTournamentQueueTraffic(page);await hidden!.evaluate(el=>(el as HTMLButtonElement).click());await expect(desk.getByRole('heading',{name:'Review desk change',exact:true})).toHaveCount(0);expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
 const old=await filter.elementHandle();await desk.getByRole('button',{name:'Check in Casey Court',exact:true}).click();await old!.evaluate(el=>{(el as HTMLSelectElement).value='checked_in';el.dispatchEvent(new Event('change',{bubbles:true}))});await desk.getByRole('button',{name:'Back',exact:true}).click();await expect(filter).toHaveValue('outstanding')
 await desk.getByRole('button',{name:'Courts',exact:true}).click();await desk.getByRole('button',{name:'Check-in',exact:true}).click();await expect(filter).toHaveValue('outstanding')
 await desk.getByRole('button',{name:'Back to draw',exact:true}).click();await plan.getByRole('button',{name:'Event day & entries',exact:true}).click();await desk.getByRole('button',{name:'Check-in',exact:true}).click();await expect(filter).toHaveValue('all');await filter.selectOption('outstanding')
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day.owner='different-account')
 await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(desk.getByRole('alert')).toContainText('account changed');await expect(desk.locator('[data-desk-arrival-row]')).toHaveCount(0);await expect(filter).toHaveCount(0)
 await page.evaluate(owner=>(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day.owner=owner,tournamentOwner)
 await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(filter).toHaveValue('outstanding')
 await operationControl(page,{hold:true});await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(filter).toBeDisabled();await expect(search).toBeDisabled();await filter.evaluate(el=>{(el as HTMLSelectElement).value='checked_in';el.dispatchEvent(new Event('change',{bubbles:true}))})
 await page.evaluate(()=>{const c=(window as unknown as {tournamentFixture:{operations:{control:{hold:boolean;release:()=>void}}}}).tournamentFixture.operations.control;c.hold=false;c.release()});await expect(filter).toBeEnabled();await expect(filter).toHaveValue('outstanding')
 await operationControl(page,{hold:true});await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(filter).toBeDisabled()
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{dispose:()=>void}}).tournamentFixture.dispose());await expect(desk).toHaveCount(0)
 await page.evaluate(()=>{const c=(window as unknown as {tournamentFixture:{operations:{control:{hold:boolean;release:()=>void}}}}).tournamentFixture.operations.control;c.hold=false;c.release()});await expect(plan).toHaveCount(0);await expect(desk).toHaveCount(0);expect(await operationWrites(page)).toBe(0)
})

test('competition operations: check-in desk checks a lost receipt without repeating the write or restoring an invalid read',async({page})=>{
 test.setTimeout(45000)
 const {desk,filter,search}=await openCheckInDesk(page);await filter.selectOption('outstanding');await search.fill('Casey')
 await desk.getByRole('button',{name:'Check in Casey Court',exact:true}).click();await operationControl(page,{loseReply:true});await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click();await expect(desk.getByRole('alert')).toContainText('Lost response');expect(await operationWrites(page)).toBe(1)
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day.owner='different-account')
 await desk.getByRole('button',{name:'Check saved change',exact:true}).click();await expect(desk.getByRole('alert')).toContainText('account changed');await expect(desk.locator('[data-desk-arrival-row]')).toHaveCount(0)
 await page.evaluate(owner=>(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day.owner=owner,tournamentOwner)
 await desk.getByRole('button',{name:'Check saved change',exact:true}).click();await expect(filter).toBeFocused();await expect(filter).toHaveValue('outstanding');await expect(search).toHaveValue('Casey');await expect(desk.locator('[data-desk-arrival-totals]')).toHaveText('Checked in 3 of 4 entries.');expect(await operationWrites(page)).toBe(1)
})

for(const width of [320,390])test(`organizer tournament queue: status and search work together without requests at ${width}px`,async({page},info)=>{
 const {desk,filter,search}=await openOrganizerTournamentQueue(page,width),before=await organizerTournamentQueueTraffic(page)
 await expect(filter.getByRole('option')).toHaveText(['All matches (5)','Waiting (1)','Ready to call (1)','Called (1)','On court (1)','Finished (1)'])
 for(const phase of ['waiting','ready','called','on_court','finished']){await filter.selectOption(phase);await expect(desk.locator('[data-desk-row]:visible')).toHaveCount(1)}
 await filter.selectOption('ready');await search.fill('Morgan');await expect(desk.locator('[data-desk-row]:visible')).toHaveCount(1)
 await filter.selectOption('called');await expect(desk.locator('[data-desk-row]:visible')).toHaveCount(0);await expect(desk.locator('[data-desk-empty]')).toBeVisible();await expect(desk.locator('[data-desk-filter-summary]')).toHaveText('Showing 0 of 5 matches.')
 await expect(desk.getByText('Division totals: 1 ready · 1 on court',{exact:true})).toBeVisible()
 expect(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);expect(await filter.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
 await desk.screenshot({path:info.outputPath(`organizer-tournament-queue-${width}.png`)})
 await desk.getByRole('button',{name:'Clear filters',exact:true}).click();await expect(filter).toHaveValue('all');await expect(search).toBeEmpty();await expect(filter).toBeFocused();await expect(desk.locator('[data-desk-row]:visible')).toHaveCount(5);expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
})

for(const width of [320,390])test(`organizer tournament queue: reviews identify the players and schedule before each court action at ${width}px`,async({page},info)=>{
 multiStepJourney(page)
 const {desk}=await openOrganizerTournamentQueue(page,width)
 const before=await organizerTournamentQueueTraffic(page)
 const actions=[
  {match:'r1-m1',action:'Call match',players:'Morgan Serve vs Casey Court',court:'Court 1'},
  {match:'r1-m2',action:'Start match',players:'Riley Ace vs Drew Return',court:'Court 2'},
  {match:'r1-m3',action:'Return to queue',players:'Sam Volley vs Taylor Net',court:'Court 3'},
 ]
 for(const item of actions){
  await desk.locator(`[data-desk-match="${item.match}"]`).getByRole('button',{name:item.action,exact:true}).click()
  const review=desk.getByRole('group',{name:'Match being reviewed',exact:true})
  await expect(review.getByText(item.players,{exact:true})).toBeVisible()
  await expect(review).toContainText('Open Singles');await expect(review).toContainText('December 12, 2099');await expect(review).toContainText('10:00 AM · Central time')
  await expect(review.getByText(item.court,{exact:true})).toBeVisible()
  expect(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  const save=desk.getByRole('button',{name:'Save reviewed change',exact:true})
  await save.scrollIntoViewIfNeeded();await expect(save).toBeInViewport()
  expect(await save.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
  if(item.action==='Call match')await desk.screenshot({path:info.outputPath(`court-review-${width}.png`)})
  await desk.getByRole('button',{name:'Back',exact:true}).click();await expect(review).toHaveCount(0)
 }
 expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
})

test('organizer tournament queue: an uncertain court save retains its reviewed schedule until discard',async({page})=>{
 multiStepJourney(page)
 const {desk}=await openOrganizerTournamentQueue(page)
 const match=desk.locator('[data-desk-match="r1-m1"]')
 await match.getByRole('button',{name:'Call match',exact:true}).click()
 const review=desk.getByRole('group',{name:'Match being reviewed',exact:true})
 await expect(review).toContainText('Court 1')
 await operationControl(page,{loseBeforeCommit:true});await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click()
 await expect(desk.getByRole('alert')).toContainText('Lost response before commit');expect(await operationWrites(page)).toBe(1)
 await page.evaluate(()=>{
  const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day
  Object.assign(day.plan.matches[0],{date:'2099-12-13',time:'12:30',court:'Court 9'})
  day.revision='f'.repeat(32);day.plan.revision=day.revision
 })
 await desk.getByRole('button',{name:'Check saved change',exact:true}).click()
 await expect(desk).toContainText('No saved receipt was found. Discard this change and review the current desk.')
 await expect(review).toContainText('Morgan Serve vs Casey Court');await expect(review).toContainText('December 12, 2099');await expect(review).toContainText('10:00 AM · Central time');await expect(review).toContainText('Court 1')
 await expect(review).not.toContainText('December 13');await expect(review).not.toContainText('12:30 PM');await expect(review).not.toContainText('Court 9')
 await expect(desk.getByRole('button',{name:'Retry same change',exact:true})).toBeDisabled()
 await desk.getByRole('button',{name:'Back',exact:true}).click();await desk.getByRole('button',{name:'Keep change',exact:true}).click();await expect(review).toContainText('Court 1')
 await desk.getByRole('button',{name:'Back',exact:true}).click();await desk.getByRole('button',{name:'Discard and refresh desk',exact:true}).click()
 await expect(review).toHaveCount(0);await expect(match).toContainText('Court 9')
 await match.getByRole('button',{name:'Call match',exact:true}).click()
 await expect(review).toContainText('December 13, 2099');await expect(review).toContainText('12:30 PM · Central time');await expect(review).toContainText('Court 9')
 expect(await operationWrites(page)).toBe(1)
})

test('organizer tournament queue: a reviewed call and lost receipt preserve filters and show the updated queue',async({page})=>{
 const {desk,filter,search}=await openOrganizerTournamentQueue(page);await filter.selectOption('ready');await search.fill('Morgan')
 await desk.getByRole('button',{name:'Call match',exact:true}).click();await desk.getByRole('button',{name:'Back',exact:true}).click();await expect(filter).toHaveValue('ready');await expect(search).toHaveValue('Morgan');expect(await operationWrites(page)).toBe(0)
 await desk.getByRole('button',{name:'Call match',exact:true}).click();await operationControl(page,{loseReply:true});await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click();await desk.getByRole('button',{name:'Check saved change',exact:true}).click()
 await expect(filter).toHaveValue('ready');await expect(search).toHaveValue('Morgan');await expect(filter.getByRole('option',{name:'Ready to call (0)',exact:true})).toHaveCount(1);await expect(desk.locator('[data-desk-row]:visible')).toHaveCount(0);await expect(desk.locator('[data-desk-empty]')).toBeVisible();expect(await operationWrites(page)).toBe(1)
 await desk.getByRole('button',{name:'Clear filters',exact:true}).click();await filter.selectOption('called');await expect(desk.locator('[data-desk-row]:visible')).toHaveCount(2);await expect(desk.locator('[data-desk-row]:visible').filter({hasText:'Morgan Serve'}).getByRole('button',{name:'Start match',exact:true})).toBeVisible()
})

test('organizer tournament queue: queue selection survives view changes and refresh while old controls cannot affect re-entry',async({page})=>{
 const {plan,desk,filter}=await openOrganizerTournamentQueue(page);await filter.selectOption('called')
 await desk.getByRole('button',{name:'Check-in',exact:true}).click();await expect(filter).toHaveCount(0);await desk.getByRole('button',{name:'Courts',exact:true}).click();await expect(filter).toHaveValue('called')
 const old=await filter.elementHandle();await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(filter).toHaveValue('called');const before=await organizerTournamentQueueTraffic(page)
 await old!.evaluate(el=>{(el as HTMLSelectElement).value='finished';el.dispatchEvent(new Event('change',{bubbles:true}))});await expect(filter).toHaveValue('called');expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
 await desk.getByRole('button',{name:'Back to draw',exact:true}).click();await plan.getByRole('button',{name:'Event day & entries',exact:true}).click();await expect(filter).toHaveValue('all');const after=await organizerTournamentQueueTraffic(page)
 await old!.evaluate(el=>el.dispatchEvent(new Event('change',{bubbles:true})));await expect(filter).toHaveValue('all');expect(await organizerTournamentQueueTraffic(page)).toEqual(after)
})

test('organizer tournament queue: refresh disables filters and retains the chosen status after the checked response',async({page})=>{
 const {desk,filter,search}=await openOrganizerTournamentQueue(page);await filter.selectOption('called');await search.fill('Riley')
 await operationControl(page,{hold:true});await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(filter).toBeDisabled();await expect(search).toBeDisabled();await expect(desk.getByRole('button',{name:'Clear filters',exact:true})).toBeDisabled()
 await page.evaluate(()=>{const operations=(window as unknown as {tournamentFixture:{operations:{day:EventDay;control:{hold:boolean;release:()=>void}}}}).tournamentFixture.operations;operations.day.plan.matches[1].time='11:00';operations.control.hold=false;operations.control.release()})
 await expect(filter).toBeEnabled();await expect(filter).toHaveValue('called');await expect(search).toHaveValue('Riley');await expect(filter.getByRole('option',{name:'Ready to call (2)',exact:true})).toHaveCount(1);await expect(desk.locator('[data-desk-row]:visible')).toHaveCount(0);await expect(desk.locator('[data-desk-empty]')).toBeVisible();expect(await operationWrites(page)).toBe(0)
})

async function openMatchCheckIn(page:Page,width=390,mode:'single'|'blockers'|'doubles'='single'){
 await page.setViewportSize({width,height:720});const plan=await operationsPlan(page)
 if(width===390)await page.addStyleTag({content:':root{font-size:16px!important}'})
 await page.evaluate(mode=>{
  const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day
  if(mode==='blockers'){
   const match=day.plan.matches[0];Object.assign(match,{date:'',time:'',court:''});day.arrivals=[{name:match.a,checkedIn:true}]
   day.plan.matches.push({...match,id:'r2-m1',label:'Final',round:2,ready:false},{...match,id:'r1-m2',b:'Winner of qualifier',label:'Qualifier'})
  }else if(mode==='doubles'){
   day.entrants=['Morgan Serve / Casey Court','Riley Ace / Drew Return'];Object.assign(day.plan.matches[0],{a:day.entrants[0],b:day.entrants[1]})
  }
 },mode)
 await plan.getByRole('button',{name:'Event day & entries',exact:true}).click()
 const desk=page.getByRole('dialog',{name:'Tournament event day',exact:true})
 return {plan,desk,match:desk.locator('[data-desk-match="r1-m1"]'),filter:desk.getByLabel('Match status'),search:desk.getByLabel('Find an entry or court')}
}

for(const width of [320,390])test(`match check-in: exact blockers and safe entry actions fit at ${width}px`,async({page},info)=>{
 const {desk,match}=await openMatchCheckIn(page,width,'blockers'),before=await organizerTournamentQueueTraffic(page)
 await expect(match.getByText('Schedule needed: date, start time, court.',{exact:true})).toBeVisible();await expect(match.getByText('Check-in needed: Casey Court.',{exact:true})).toBeVisible()
 await expect(match.getByRole('button',{name:'Check in Casey Court',exact:true})).toBeVisible();await expect(match.getByRole('button',{name:'Check in Morgan Serve',exact:true})).toHaveCount(0);await expect(match.getByRole('button',{name:'Call match',exact:true})).toHaveCount(0)
 const earlier=desk.locator('[data-desk-match="r2-m1"]'),unknown=desk.locator('[data-desk-match="r1-m2"]')
 await expect(earlier.getByText('Waiting for earlier results.',{exact:true})).toBeVisible();await expect(earlier.locator('[data-desk-match-arrival]')).toHaveCount(0)
 await expect(unknown.getByText('Entry details need review.',{exact:true})).toBeVisible();await expect(unknown.locator('[data-desk-match-arrival]')).toHaveCount(0)
 expect(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);expect(await match.getByRole('button',{name:'Check in Casey Court',exact:true}).evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
 await desk.screenshot({path:info.outputPath(`match-check-in-blockers-${width}.png`)});await match.scrollIntoViewIfNeeded();await match.screenshot({path:info.outputPath(`match-check-in-card-${width}.png`)});expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
})

test('match check-in: review, cancel and saved arrivals retain the court queue and focus its next action',async({page})=>{
 multiStepJourney(page)
 const {desk,match,filter,search}=await openMatchCheckIn(page);await filter.selectOption('waiting');await search.fill('Morgan')
 const morgan=match.getByRole('button',{name:'Check in Morgan Serve',exact:true}),casey=match.getByRole('button',{name:'Check in Casey Court',exact:true}),before=await organizerTournamentQueueTraffic(page)
 await morgan.click();await expect(desk.getByRole('heading',{name:'Review desk change',exact:true})).toBeVisible();await expect(desk).toContainText('Check in: Morgan Serve');expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
 await desk.getByRole('button',{name:'Back',exact:true}).click();await expect(morgan).toBeFocused();await expect(filter).toHaveValue('waiting');await expect(search).toHaveValue('Morgan');expect(await organizerTournamentQueueTraffic(page)).toEqual(before)
 await morgan.click();await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click();await expect(casey).toBeFocused();await expect(match.getByText('Check-in needed: Casey Court.',{exact:true})).toBeVisible();expect(await operationWrites(page)).toBe(1)
 await casey.click();await operationControl(page,{loseReply:true});await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click();await expect(desk.getByRole('alert')).toContainText('Lost response');expect(await operationWrites(page)).toBe(2)
 await desk.getByRole('button',{name:'Check saved change',exact:true}).click();await expect(filter).toBeFocused();await expect(filter).toHaveValue('waiting');await expect(search).toHaveValue('Morgan');await expect(desk.locator('[data-desk-empty]')).toBeVisible();expect(await operationWrites(page)).toBe(2)
 await desk.getByRole('button',{name:'Clear filters',exact:true}).click();await expect(match.getByRole('button',{name:'Call match',exact:true})).toBeVisible();await expect(match.locator('[data-desk-match-arrival]')).toHaveCount(0)
})

test('match check-in: a match that moves in the queue keeps its next action visible',async({page})=>{
 const {desk}=await openOrganizerTournamentQueue(page,320),match=desk.locator('[data-desk-match="r1-m5"]')
 for(const name of ['Jamie Drop','Quinn Lob']){await match.getByRole('button',{name:'Check in '+name,exact:true}).click();await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click();await expect(desk.getByRole('status')).toContainText('Change saved')}
 const call=match.getByRole('button',{name:'Call match',exact:true});await expect(call).toBeFocused();await expect(call).toBeInViewport({ratio:1});expect(await operationWrites(page)).toBe(2)
})

test('match check-in: native Back cancels the review and doubles remain one explicitly reviewed entry',async({page})=>{
 const {desk,match}=await openMatchCheckIn(page,320,'doubles'),name='Morgan Serve / Casey Court',button=match.getByRole('button',{name:'Check in '+name,exact:true})
 await button.click();await expect(desk.getByText('For doubles, check in only when both players are here.',{exact:true})).toBeVisible();expect(await operationWrites(page)).toBe(0)
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back());await expect(button).toBeFocused();expect(await operationWrites(page)).toBe(0)
 await button.click();await desk.getByRole('button',{name:'Save reviewed change',exact:true}).click();await expect(match.getByRole('button',{name:'Check in Riley Ace / Drew Return',exact:true})).toBeFocused()
 const writes=await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{control:{writes:{action:string;name:string;checkedIn:boolean}[]}}}}).tournamentFixture.operations.control.writes)
 expect(writes).toHaveLength(1);expect(writes[0]).toMatchObject({action:'arrival',name,checkedIn:true});await expect(match.getByText('Check-in needed: Riley Ace / Drew Return.',{exact:true})).toBeVisible()
})

test('match check-in: busy, detached and disposed shortcuts cannot reopen reviews or write arrivals',async({page})=>{
 const {desk,match}=await openMatchCheckIn(page),button=match.getByRole('button',{name:'Check in Morgan Serve',exact:true}),old=await button.elementHandle()
 await operationControl(page,{hold:true});await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(button).toBeDisabled();await old!.evaluate(el=>(el as HTMLButtonElement).click());await expect(desk.getByRole('heading',{name:'Review desk change',exact:true})).toHaveCount(0);expect(await operationWrites(page)).toBe(0)
 const busy=await button.elementHandle();await page.evaluate(()=>{const control=(window as unknown as {tournamentFixture:{operations:{control:{hold:boolean;release:()=>void}}}}).tournamentFixture.operations.control;control.hold=false;control.release()});await expect(button).toBeEnabled()
 await busy!.evaluate(el=>{(el as HTMLButtonElement).disabled=false;(el as HTMLButtonElement).click()});await expect(desk.getByRole('heading',{name:'Review desk change',exact:true})).toHaveCount(0);expect(await operationWrites(page)).toBe(0)
 await button.click();await old!.evaluate(el=>(el as HTMLButtonElement).click());await expect(desk).toContainText('Check in: Morgan Serve');expect(await operationWrites(page)).toBe(0)
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{dispose:()=>void}}).tournamentFixture.dispose());await old!.evaluate(el=>(el as HTMLButtonElement).click());await expect(desk).toHaveCount(0);expect(await operationWrites(page)).toBe(0)
})

async function openQueueSchedule(page:Page,width=390,arrived=false){
 await page.setViewportSize({width,height:720});const plan=await operationsPlan(page)
 if(width===390)await page.addStyleTag({content:':root{font-size:16px!important}'})
 await page.evaluate(arrived=>{
  const fixture=(window as unknown as {tournamentFixture:{state:{losePlanReply:boolean};operations:{day:EventDay}}}).tournamentFixture,day=fixture.operations.day
  fixture.state.losePlanReply=false;day.entrants.push('Riley Ace','Drew Return');day.plan.divisions[0].entries=4
  day.plan.matches.push({...day.plan.matches[0],id:'r1-m2',a:'Riley Ace',b:'Drew Return',date:'',time:'',court:''})
  if(arrived)day.arrivals=['Riley Ace','Drew Return'].map(name=>({name,checkedIn:true}))
 },arrived)
 await plan.getByRole('button',{name:'Event day & entries',exact:true}).click()
 const desk=page.getByRole('dialog',{name:'Tournament event day',exact:true}),filter=desk.getByLabel('Match status'),search=desk.getByLabel('Find an entry or court'),row=desk.locator('[data-desk-match="r1-m2"]')
 await filter.selectOption('waiting');await search.fill('Riley')
 return {plan,desk,filter,search,row,button:row.getByRole('button',{name:'Set time & court',exact:true}),editor:page.getByRole('dialog',{name:'Assign match',exact:true})}
}
const queueScheduleTraffic=(page:Page)=>page.evaluate(()=>{
 const fixture=(window as unknown as {tournamentFixture:{state:{calls:number;planReads:(string|null)[];planWrites:unknown[]};operations:{control:{writes:unknown[]}}}}).tournamentFixture
 return {calls:fixture.state.calls,reads:fixture.state.planReads,writes:fixture.state.planWrites,deskWrites:fixture.operations.control.writes}
})

for(const width of [320,390])test(`queue scheduling: fresh exact-match editor returns to its filtered card at ${width}px`,async({page},info)=>{
 const {desk,filter,search,button,editor}=await openQueueSchedule(page,width),before=await queueScheduleTraffic(page)
 await button.click();await expect(editor.locator('legend')).toHaveText('Riley Ace vs Drew Return');await expect(editor.getByLabel('Date',{exact:true})).toHaveValue('2099-12-12');await expect(editor.getByLabel('Start time')).toBeEmpty();await expect(editor.getByLabel('Court',{exact:true})).toBeEmpty()
 const opened=await queueScheduleTraffic(page);expect(opened.calls).toBe(before.calls+1);expect(opened.reads.at(-1)).toBe('tiq-native-division-10000000-0000-4000-8000-000000000002');expect(opened.writes).toEqual([]);expect(opened.deskWrites).toEqual([])
 expect(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);await editor.screenshot({path:info.outputPath(`queue-schedule-editor-${width}.png`)})
 await editor.getByRole('button',{name:'Back to event day',exact:true}).click();await expect(button).toBeFocused();await expect(button).toBeInViewport({ratio:1});await expect(filter).toHaveValue('waiting');await expect(search).toHaveValue('Riley');await expect(desk).toBeVisible()
 const returned=await queueScheduleTraffic(page);expect(returned.calls).toBe(before.calls+2);expect(returned.writes).toEqual([]);expect(returned.deskWrites).toEqual([])
})

test('queue scheduling: a confirmed save updates only the selected match and refreshes the waiting queue',async({page})=>{
 const {desk,row,filter,search,button,editor}=await openQueueSchedule(page,390,true);await button.click();await editor.getByLabel('Start time').fill('11:00');await editor.getByLabel('Court',{exact:true}).fill('Court 2');await editor.getByRole('button',{name:'Save time and court',exact:true}).click()
 await expect(editor).toHaveCount(0);await expect(filter).toBeFocused();await expect(filter).toHaveValue('waiting');await expect(search).toHaveValue('Riley');await expect(desk.locator('[data-desk-empty]')).toBeVisible()
 const traffic=await queueScheduleTraffic(page);expect(traffic.writes).toHaveLength(1);expect(traffic.writes[0]).toMatchObject({action:'slot',match:'r1-m2',slot:{date:'2099-12-12',time:'11:00',court:'Court 2'}});expect(traffic.deskWrites).toEqual([])
 await desk.getByRole('button',{name:'Clear filters',exact:true}).click();await expect(row.getByRole('button',{name:'Call match',exact:true})).toBeVisible();await expect(row).toContainText('11:00 AM · Court 2');await expect(row.locator('[data-desk-schedule]')).toHaveCount(0);await expect(desk.locator('[data-desk-match="r1-m1"]')).toContainText('10:00 AM · Court 1')
})

test('queue scheduling: unfinished fields retain the existing Back and refresh discard protection',async({page})=>{
 multiStepJourney(page)
 const {button,editor,filter,search}=await openQueueSchedule(page);await button.click();const court=editor.getByLabel('Court',{exact:true}),prompt=page.getByRole('dialog',{name:'Unsaved time and court',exact:true})
 await court.fill('Court draft');await editor.getByRole('button',{name:'Back to event day',exact:true}).click();await expect(prompt).toBeVisible();await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back());await expect(prompt).toHaveCount(0);await expect(court).toHaveValue('Court draft');await expect(court).toBeFocused()
 const before=await queueScheduleTraffic(page);await editor.getByRole('button',{name:'Refresh',exact:true}).click();await prompt.getByRole('button',{name:'Discard and refresh',exact:true}).click();await expect(court).toBeEmpty();expect((await queueScheduleTraffic(page)).calls).toBe(before.calls+1)
 await editor.getByRole('button',{name:'Back to event day',exact:true}).click();await expect(button).toBeFocused();await expect(filter).toHaveValue('waiting');await expect(search).toHaveValue('Riley');expect((await queueScheduleTraffic(page)).writes).toEqual([])
})

for(const change of ['assigned','removed'])test(`queue scheduling: a ${change} match cannot open a stale editor or fall back to another match`,async({page})=>{
 const {button,editor,desk}=await openQueueSchedule(page)
 await page.evaluate(change=>{const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day;if(change==='removed')day.plan.matches=day.plan.matches.filter(match=>match.id!=='r1-m2');else Object.assign(day.plan.matches[1],{date:day.plan.date,time:'12:00',court:'Court 4'});day.plan.revision='4'.repeat(32)},change)
 await button.click();await expect(editor.getByText(change==='assigned'?'Time and court are already assigned. Return to event day to review the current match.':'This match is no longer available to schedule. Return to event day to review the current draw.',{exact:true})).toBeVisible();await expect(editor.locator('form')).toHaveCount(0);await expect(editor.getByRole('button',{name:'Record result',exact:true})).toHaveCount(0)
 await editor.getByRole('button',{name:'Back to event day',exact:true}).click();await expect(desk.getByRole('button',{name:'Refresh',exact:true})).toBeEnabled();expect((await queueScheduleTraffic(page)).writes).toEqual([])
})

test('queue scheduling: conflicts preserve the draft and an uncertain save retries only the same intent',async({page})=>{
 const {button,editor,row}=await openQueueSchedule(page);await change(page,{losePlanReply:true});await button.click();await editor.getByLabel('Start time').fill('11:00');await editor.getByLabel('Court',{exact:true}).fill('Court 9');await editor.getByRole('button',{name:'Save time and court',exact:true}).click();await expect(editor.getByRole('alert')).toContainText('already booked');await expect(editor.getByLabel('Court',{exact:true})).toHaveValue('Court 9')
 await editor.getByLabel('Court',{exact:true}).fill('Court 2');await editor.getByRole('button',{name:'Save time and court',exact:true}).click();await expect(editor.getByRole('alert')).toContainText('Couldn’t confirm the save');await expect(editor.getByRole('button',{name:'Refresh',exact:true})).toBeDisabled();await editor.getByRole('button',{name:'Retry save',exact:true}).click();await expect(editor).toHaveCount(0);await expect(row).toContainText('11:00 AM · Court 2')
 const writes=(await queueScheduleTraffic(page)).writes;expect(writes).toHaveLength(3);expect(writes[1]).toEqual(writes[2]);expect(writes[1]).toMatchObject({match:'r1-m2'})
})

test('queue scheduling: parent controls stay inactive and late reads cannot reopen a disposed tournament',async({page})=>{
 const {desk,button,editor}=await openQueueSchedule(page),refresh=await desk.getByRole('button',{name:'Refresh',exact:true}).elementHandle(),arrival=await desk.getByRole('button',{name:'Check in Riley Ace',exact:true}).elementHandle(),view=await desk.getByRole('button',{name:'Entries',exact:true}).elementHandle()
 const initial=await queueScheduleTraffic(page);await change(page,{delay:true});await button.click();await expect(editor).toContainText('Loading draw and courts');await expect.poll(async()=>(await queueScheduleTraffic(page)).calls).toBe(initial.calls+1);const before=await queueScheduleTraffic(page)
 for(const control of [refresh,arrival,view])await control!.evaluate(el=>(el as HTMLButtonElement).click());expect(await queueScheduleTraffic(page)).toEqual(before);await expect(desk.getByRole('heading',{name:'Review desk change',exact:true})).toHaveCount(0)
 await page.evaluate(()=>{const fixture=(window as unknown as {tournamentFixture:{state:{delay:boolean;active:boolean;release:()=>void};dispose:()=>void}}).tournamentFixture;fixture.state.active=false;fixture.dispose();fixture.state.delay=false;fixture.state.release()});await expect(editor).toHaveCount(0);await expect(desk).toHaveCount(0);expect((await queueScheduleTraffic(page)).writes).toEqual([])
})

test('queue scheduling: Back can leave a read-only load without letting its late response replace the queue',async({page})=>{
 const {button,editor,filter,search}=await openQueueSchedule(page),initial=await queueScheduleTraffic(page);await change(page,{delay:true});await button.click();await expect.poll(async()=>(await queueScheduleTraffic(page)).calls).toBe(initial.calls+1);await expect(editor.getByRole('button',{name:'Back to event day',exact:true})).toBeEnabled()
 await page.evaluate(()=>{const fixture=(window as unknown as {tournamentFixture:{state:{delay:boolean;release:()=>void};back:()=>void}}).tournamentFixture;fixture.state.delay=false;fixture.back();fixture.state.release()});await expect(editor).toHaveCount(0);await expect(button).toBeFocused();await expect(filter).toHaveValue('waiting');await expect(search).toHaveValue('Riley');expect((await queueScheduleTraffic(page)).writes).toEqual([])
})

test('queue scheduling: a failed fresh read withholds the form until an explicit retry succeeds',async({page})=>{
 const {button,editor}=await openQueueSchedule(page);await change(page,{offline:true});await button.click();await expect(editor.getByRole('alert')).toContainText('Couldn’t load the draw');await expect(editor.locator('form')).toHaveCount(0)
 await change(page,{offline:false});await editor.getByRole('button',{name:'Refresh',exact:true}).click();await expect(editor.locator('legend')).toHaveText('Riley Ace vs Drew Return');expect((await queueScheduleTraffic(page)).writes).toEqual([])
})

async function openEventDayResult(page:Page,width=390){
 // Keep the same tested font sizes without an unnecessary 22px-to-16px reflow.
 await page.setViewportSize({width,height:720});const directory=await open(page,'plan-results',width===320)
 await directory.getByRole('button',{name:'Tournament Desk',exact:true}).click();await page.getByRole('button',{name:'Open tournament Winter Open',exact:true}).click();await page.getByRole('button',{name:'Draw & courts',exact:true}).click()
 const plan=page.getByRole('dialog',{name:'Draw & courts',exact:true})
 const target=await page.evaluate(()=>{
  const fixture=(window as unknown as {tournamentFixture:{state:{operationsEnabled:boolean;losePlanReply:boolean};operations:{day:EventDay}}}).tournamentFixture,day=fixture.operations.day
  fixture.state.operationsEnabled=true;fixture.state.losePlanReply=false
  day.entrants=[...new Set(day.plan.matches.filter(match=>match.round===1).flatMap(match=>[match.a,match.b]))];day.arrivals=day.entrants.map(name=>({name,checkedIn:true}))
  day.plan.matches.forEach((match,index)=>Object.assign(match,{date:day.plan.date,time:'10:00',court:'Court '+(index+1)}))
  const match=day.plan.matches.find(match=>match.id==='r1-m2')!
  day.calls=[{match:match.id,a:match.a,b:match.b,slot:[match.date,match.time,match.court].join('|'),status:'on_court',version:'v1'}]
  return {id:match.id,a:match.a,b:match.b,division:day.plan.division}
 })
 await plan.getByRole('button',{name:'Event day & entries',exact:true}).click()
 const desk=page.getByRole('dialog',{name:'Tournament event day',exact:true}),filter=desk.getByLabel('Match status'),search=desk.getByLabel('Find an entry or court'),row=desk.locator('[data-desk-match="r1-m2"]')
 await filter.selectOption('on_court');await search.fill(target.a)
 return {plan,desk,filter,search,row,target,button:row.getByRole('button',{name:'Record result',exact:true}),editor:page.getByRole('dialog',{name:'Record result',exact:true})}
}

for(const width of [320,390])test(`event day result: the current on-court match opens without saving and returns to its card at ${width}px`,async({page},info)=>{
 const {desk,filter,search,target,button,editor}=await openEventDayResult(page,width),before=await queueScheduleTraffic(page)
 await button.click();await expect(editor.locator('legend')).toHaveText(target.a+' vs '+target.b);await expect(editor.getByLabel('Set scores')).toBeEmpty();await expect(editor).toContainText(target.a+'’s games first')
 const opened=await queueScheduleTraffic(page);expect(opened.calls).toBe(before.calls+1);expect(opened.reads.at(-1)).toBe(target.division);expect(opened.writes).toEqual([])
 expect(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);await editor.screenshot({path:info.outputPath(`event-day-result-${width}.png`)})
 await editor.getByRole('button',{name:'Back to event day',exact:true}).click();await expect(button).toBeFocused();await expect(button).toBeInViewport({ratio:1});await expect(filter).toHaveValue('on_court');await expect(search).toHaveValue(target.a);await expect(desk.locator('[data-desk-result-receipt]')).toHaveCount(0);await expect(desk).toBeVisible();expect((await queueScheduleTraffic(page)).calls).toBe(before.calls+2);expect((await queueScheduleTraffic(page)).writes).toEqual([])
})

test('event day result: a played result updates the selected court, advances its winner and refreshes the queue',async({page})=>{
 multiStepJourney(page)
 const {desk,row,target,filter,search,button,editor}=await openEventDayResult(page);await button.click();await editor.getByLabel('Set scores').fill('6-4, 6-3');await editor.getByRole('button',{name:'Save result',exact:true}).click()
 await expect(editor).toHaveCount(0);await expect(desk.locator('[data-desk-result-receipt]')).toBeFocused();await expect(desk.locator('[data-desk-result-receipt]')).toContainText(target.a+' won · 6-4, 6-3');await expect(filter).toHaveValue('on_court');await expect(search).toHaveValue(target.a);await expect(desk.locator('[data-desk-empty]')).toBeVisible()
 const traffic=await queueScheduleTraffic(page);expect(traffic.writes).toHaveLength(1);expect(traffic.writes[0]).toMatchObject({action:'result',match:target.id,sides:[target.a,target.b],result:{outcome:'played',side:'A',score:'6-4, 6-3'}});expect(traffic.deskWrites).toEqual([])
 await desk.getByRole('button',{name:'Clear filters',exact:true}).click();await expect(row).toContainText(target.a+' won · 6-4, 6-3');await expect(row.getByRole('button',{name:'Record result',exact:true})).toHaveCount(0)
 const matches=await page.evaluate(()=>(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day.plan.matches)
 expect(matches.find(match=>match.id==='r1-m1')?.winner).toBe('');expect([matches.find(match=>match.id==='r2-m1')?.a,matches.find(match=>match.id==='r2-m1')?.b]).toContain(target.a)
})

test('event day result: an unfiltered queue focuses the saved result even when its winner appears in the next round',async({page})=>{
 const {row,filter,search,target,button,editor}=await openEventDayResult(page);await filter.selectOption('all');await button.click();await editor.getByLabel('Set scores').fill('6-4, 6-3');await editor.getByRole('button',{name:'Save result',exact:true}).click();await expect(editor).toHaveCount(0)
 const summary=row.locator('[data-desk-result-summary]');await expect(summary).toBeFocused();await expect(summary).toBeInViewport({ratio:1});await expect(summary).toHaveText(target.a+' won · 6-4, 6-3');await expect(filter).toHaveValue('all');await expect(search).toHaveValue(target.a);expect((await queueScheduleTraffic(page)).writes).toHaveLength(1)
})

for(const width of [320,390])test(`event day result: recorded-result confirmation opens the exact finished match locally at ${width}px`,async({page},info)=>{
 multiStepJourney(page)
 const {desk,row,target,filter,search,button,editor}=await openEventDayResult(page,width)
 await button.click();await editor.getByLabel('Set scores').fill('6-4, 6-3');await editor.getByRole('button',{name:'Save result',exact:true}).click();await expect(editor).toHaveCount(0)
 const receipt=desk.locator('[data-desk-result-receipt]'),show=desk.getByRole('button',{name:'Show finished match',exact:true})
 await expect(receipt).toBeFocused();await expect(receipt).toBeInViewport({ratio:1});await expect(receipt).toHaveText('Result recorded'+target.a+' vs '+target.b+target.a+' won · 6-4, 6-3');await expect(filter).toHaveValue('on_court');await expect(search).toHaveValue(target.a);await expect(row).toBeHidden();expect(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);expect(await show.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);expect(await receipt.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)')
 await desk.screenshot({path:info.outputPath(`tournament-result-recorded-${width}.png`)})
 if(width===390)await search.fill('Another court')
 const before=await queueScheduleTraffic(page),old=await show.elementHandle();await show.click();const summary=row.locator('[data-desk-result-summary]')
 await expect(filter).toHaveValue('finished');await expect(search).toHaveValue(width===320?target.a:'');await expect(summary).toBeFocused();await expect(summary).toBeInViewport({ratio:1});await expect(summary).toHaveText(target.a+' won · 6-4, 6-3');await expect(receipt).toHaveCount(0);expect(await queueScheduleTraffic(page)).toEqual(before);expect(before.writes).toHaveLength(1)
 await old!.evaluate(el=>(el as HTMLButtonElement).click());await expect(summary).toBeFocused();expect(await queueScheduleTraffic(page)).toEqual(before)
 await desk.getByRole('button',{name:'Check-in',exact:true}).click();await desk.getByRole('button',{name:'Courts',exact:true}).click();await expect(receipt).toHaveCount(0);await expect(filter).toHaveValue('finished');expect(await queueScheduleTraffic(page)).toEqual(before)
})

test('event day result: failed fresh desk reads withhold confirmation and stale result controls cannot restore it',async({page})=>{
 const {desk,target,filter,search,button,editor}=await openEventDayResult(page);await button.click();await editor.getByLabel('Set scores').fill('6-4, 6-3');await editor.getByRole('button',{name:'Save result',exact:true}).click();await expect(editor).toHaveCount(0)
 const receipt=desk.locator('[data-desk-result-receipt]'),show=desk.getByRole('button',{name:'Show finished match',exact:true});await expect(receipt).toBeVisible();const old=await show.elementHandle()
 await change(page,{offline:true});await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(desk.getByRole('alert')).toContainText('Offline');await expect(receipt).toHaveCount(0);await expect(show).toHaveCount(0);const failed=await queueScheduleTraffic(page);await old!.evaluate(el=>(el as HTMLButtonElement).click());expect(await queueScheduleTraffic(page)).toEqual(failed)
 await change(page,{offline:false});await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(receipt).toContainText(target.a+' won · 6-4, 6-3');await expect(filter).toHaveValue('on_court');await expect(search).toHaveValue(target.a);const fresh=await queueScheduleTraffic(page);await old!.evaluate(el=>(el as HTMLButtonElement).click());await expect(filter).toHaveValue('on_court');expect(await queueScheduleTraffic(page)).toEqual(fresh)
 const hidden=await show.elementHandle();await hidden!.evaluate(el=>{(el as HTMLButtonElement).hidden=true;(el as HTMLButtonElement).click()});await expect(filter).toHaveValue('on_court');expect(await queueScheduleTraffic(page)).toEqual(fresh)
 await page.evaluate(()=>{const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day,match=day.plan.matches.find(match=>match.id==='r1-m2')!;match.winner='';match.score='';delete match.outcome})
 await desk.getByRole('button',{name:'Refresh',exact:true}).click();await expect(filter).toBeVisible();await expect(receipt).toHaveCount(0);await expect(show).toHaveCount(0);const removed=await queueScheduleTraffic(page);await old!.evaluate(el=>(el as HTMLButtonElement).click());expect(await queueScheduleTraffic(page)).toEqual(removed);expect(removed.writes).toHaveLength(1)
})

for(const outcome of ['walkover','retirement'] as const)test(`event day result: ${outcome} records a winner without a fabricated completed score`,async({page})=>{
 const {desk,row,target,button,editor}=await openEventDayResult(page);await button.click();await editor.getByRole('combobox',{name:'Outcome',exact:true}).selectOption(outcome);await editor.getByRole('combobox',{name:'Winner',exact:true}).selectOption('B')
 if(outcome==='walkover')await expect(editor.locator('[name="score"]')).toHaveCount(0);else await editor.locator('[name="score"]').fill('6-4, 2-1')
 await editor.getByRole('button',{name:'Save result',exact:true}).click();await expect(editor).toHaveCount(0);await expect(desk.locator('[data-desk-result-receipt]')).toContainText(target.b+' won · '+(outcome==='walkover'?'Walkover':'Retired · 6-4, 2-1'));await expect(desk.getByRole('button',{name:'Clear filters',exact:true})).toBeEnabled();await desk.getByRole('button',{name:'Clear filters',exact:true}).click();await expect(row).toContainText(target.b+' won · '+(outcome==='walkover'?'Walkover':'Retired · 6-4, 2-1'))
 const writes=(await queueScheduleTraffic(page)).writes;expect(writes).toHaveLength(1);expect(writes[0]).toMatchObject({action:'result',match:target.id,result:{outcome,side:'B',score:outcome==='walkover'?'':'6-4, 2-1'}})
})

for(const location of ['event day','draw'])test(`event day result: unfinished scores keep their fields, focus and discard choices from ${location}`,async({page})=>{
 multiStepJourney(page)
 const {desk,plan,target,button,editor}=await openEventDayResult(page),prompt=page.getByRole('dialog',{name:'Unsaved result',exact:true})
 const opener=location==='event day'?button:plan.locator('[data-plan-score="r1-m2"]')
 if(location==='draw'){await desk.getByRole('button',{name:'Back to draw',exact:true}).click();await expect(opener).toBeEnabled()}
 await opener.click();const score=editor.locator('[name="score"]');await score.fill('6-');await score.evaluate(el=>(el as HTMLInputElement).setSelectionRange(0,1));await editor.getByRole('button',{name:location==='event day'?'Back to event day':'Back to draw',exact:true}).click();await expect(prompt).toBeVisible();await prompt.getByRole('button',{name:'Keep editing',exact:true}).click();await expect(score).toHaveValue('6-');await expect(score).toBeFocused();expect(await score.evaluate(el=>[(el as HTMLInputElement).selectionStart,(el as HTMLInputElement).selectionEnd])).toEqual([0,1])
 await editor.getByRole('combobox',{name:'Outcome',exact:true}).selectOption('retirement');await editor.getByRole('combobox',{name:'Winner',exact:true}).selectOption('B');await page.keyboard.press('Escape');await expect(prompt).toBeVisible();await page.keyboard.press('Escape');await expect(prompt).toHaveCount(0);await expect(editor.getByRole('combobox',{name:'Outcome',exact:true})).toHaveValue('retirement');await expect(editor.getByRole('combobox',{name:'Winner',exact:true})).toHaveValue('B');await expect(score).toHaveValue('6-')
 await editor.getByRole('button',{name:'Refresh',exact:true}).click();await prompt.getByRole('button',{name:'Discard and refresh',exact:true}).click()
 if(location==='event day'){await expect(editor.getByRole('combobox',{name:'Outcome',exact:true})).toHaveValue('played');await expect(score).toBeEmpty();await editor.getByRole('button',{name:'Back to event day',exact:true}).click();await expect(button).toBeFocused()}
 else{await expect(editor).toHaveCount(0);await opener.click();await editor.getByRole('button',{name:'Back to draw',exact:true}).click();await expect(opener).toBeFocused()}
 expect((await queueScheduleTraffic(page)).writes).toEqual([]);expect(target.id).toBe('r1-m2')
})

for(const changed of ['players','slot','result'])test(`event day result: changed ${changed} withhold the stale form and cannot overwrite another result`,async({page})=>{
 const {button,editor}=await openEventDayResult(page)
 await page.evaluate(changed=>{const day=(window as unknown as {tournamentFixture:{operations:{day:EventDay}}}).tournamentFixture.operations.day,match=day.plan.matches.find(match=>match.id==='r1-m2')!;if(changed==='players')match.a='Different Player';else if(changed==='slot')match.time='12:00';else Object.assign(match,{winner:match.a,score:'6-1, 6-2'});day.plan.revision='8'.repeat(32)},changed)
 await button.click();await expect(editor.getByText(changed==='result'?'A result is already recorded. Return to event day to review the current result.':'Match details changed. Return to event day and review the current match before recording a result.',{exact:true})).toBeVisible();await expect(editor.locator('form')).toHaveCount(0);await expect(editor.getByRole('button',{name:'Save result',exact:true})).toHaveCount(0);expect((await queueScheduleTraffic(page)).writes).toEqual([])
})

test('event day result: an uncertain reply keeps the same save and ignores a detached score form',async({page})=>{
 const {desk,row,target,button,editor}=await openEventDayResult(page);await change(page,{losePlanReply:true});await button.click();await editor.getByLabel('Set scores').fill('6-4, 6-3');const old=await editor.locator('form').elementHandle();await editor.getByRole('button',{name:'Save result',exact:true}).click();await expect(editor.getByRole('alert')).toContainText('Couldn’t confirm the save');await expect(desk.locator('[data-desk-result-receipt]')).toHaveCount(0);await expect(editor.getByRole('button',{name:'Refresh',exact:true})).toBeDisabled()
 await old!.evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));expect((await queueScheduleTraffic(page)).writes).toHaveLength(1);await editor.getByRole('button',{name:'Retry save',exact:true}).click();await expect(editor).toHaveCount(0);await expect(desk.locator('[data-desk-result-receipt]')).toContainText(target.a+' won · 6-4, 6-3');await desk.getByRole('button',{name:'Clear filters',exact:true}).click();await expect(row).toContainText(target.a+' won · 6-4, 6-3');const writes=(await queueScheduleTraffic(page)).writes;expect(writes).toHaveLength(2);expect(writes[0]).toEqual(writes[1])
})

test('event day result: failed reads can retry and Back ignores a late read after restoring the queue',async({page})=>{
 const {button,editor,filter,search,target}=await openEventDayResult(page);await change(page,{offline:true});await button.click();await expect(editor.getByRole('alert')).toContainText('Couldn’t load the draw');await expect(editor.locator('form')).toHaveCount(0);await change(page,{offline:false});await editor.getByRole('button',{name:'Refresh',exact:true}).click();await expect(editor.locator('legend')).toHaveText(target.a+' vs '+target.b)
 const before=await queueScheduleTraffic(page);await change(page,{delay:true});await editor.getByRole('button',{name:'Refresh',exact:true}).click();await expect.poll(async()=>(await queueScheduleTraffic(page)).calls).toBe(before.calls+1)
 await page.evaluate(()=>{const fixture=(window as unknown as {tournamentFixture:{state:{delay:boolean;release:()=>void};back:()=>void}}).tournamentFixture;fixture.state.delay=false;fixture.back();fixture.state.release()});await expect(editor).toHaveCount(0);await expect(button).toBeFocused();await expect(filter).toHaveValue('on_court');await expect(search).toHaveValue(target.a);expect((await queueScheduleTraffic(page)).writes).toEqual([])
})

test('event day result: inactive parent controls and disposed score forms cannot send a result',async({page})=>{
 const {desk,button,editor}=await openEventDayResult(page),oldButton=await button.elementHandle(),queue=await desk.getByRole('button',{name:'Return to queue',exact:true}).elementHandle();await button.click();const oldForm=await editor.locator('form').elementHandle(),before=await queueScheduleTraffic(page)
 await queue!.evaluate(el=>(el as HTMLButtonElement).click());await oldButton!.evaluate(el=>(el as HTMLButtonElement).click());expect(await queueScheduleTraffic(page)).toEqual(before)
 await editor.getByRole('combobox',{name:'Outcome',exact:true}).selectOption('retirement');await oldForm!.evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));expect((await queueScheduleTraffic(page)).writes).toEqual([])
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{dispose:()=>void}}).tournamentFixture.dispose());await oldForm!.evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));await expect(editor).toHaveCount(0);await expect(desk).toHaveCount(0);expect((await queueScheduleTraffic(page)).writes).toEqual([])
})

test('competition operations: check-in, reviewed calls, durable confirmations and native Back at 320px',async({page},info)=>{
 test.setTimeout(45000);await page.setViewportSize({width:320,height:720})
 const plan=await operationsPlan(page)
 await plan.getByRole('button',{name:'Event day & entries',exact:true}).click()
 const desk=page.getByRole('dialog',{name:'Tournament event day',exact:true})
 await desk.getByRole('button',{name:'Check-in',exact:true}).click()
 for(const name of ['Morgan Serve','Casey Court']){
  await desk.getByRole('button',{name:'Check in '+name,exact:true}).click()
  const before=await operationWrites(page)
  await expect(desk.getByRole('button',{name:'Save reviewed change'})).toBeVisible()
  expect(await operationWrites(page)).toBe(before)
  await desk.getByRole('button',{name:'Save reviewed change'}).click()
  await expect(desk.getByRole('status')).toContainText('Change saved')
 }
 await desk.getByRole('button',{name:'Courts',exact:true}).click()
 await expect(desk).toContainText('1 ready · 0 on court')
 await desk.getByRole('button',{name:'Call match',exact:true}).click()
 await expect(desk).toContainText('Calling or starting a match requires both entries checked in and an available court.');await expect(desk).not.toContainText('Fees and payments')
 await desk.getByRole('button',{name:'Save reviewed change'}).click()
 await desk.getByRole('button',{name:'Start match',exact:true}).click()
 await desk.getByRole('button',{name:'Save reviewed change'}).click()
 await expect(desk).toContainText('0 ready · 1 on court')
 await desk.getByRole('button',{name:'Schedule confirmations'}).click()
 const ack=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await expect(ack).toContainText('No linked app account — follow up separately')
 await ack.getByRole('button',{name:'Confirm these details'}).click()
 await expect(ack).toContainText('Your confirmation is saved for these details.')
 await ack.getByRole('button',{name:'Back to event day',exact:true}).click()
 await desk.getByRole('button',{name:'Schedule confirmations'}).click()
 await expect(ack).toContainText('You have confirmed these schedule details.')
 expect(await ack.getByRole('button',{name:'Confirm these details'}).count()).toBe(0)
 expect(await ack.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 await ack.getByRole('button',{name:'Back to event day',exact:true}).click()
 await desk.getByRole('button',{name:'Return to queue'}).click()
 await expect(desk).toContainText('Return this match to the queue. Its scheduled time and court stay unchanged.');await expect(desk).not.toContainText('requires both entries')
 await desk.getByRole('button',{name:'Save reviewed change'}).click()
 await expect(desk).toContainText('1 ready · 0 on court')
 expect(await desk.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 await desk.screenshot({path:info.outputPath('event-day-320-large.png')})
 await page.setViewportSize({width:390,height:844});await page.addStyleTag({content:':root{font-size:16px!important}'})
 await desk.screenshot({path:info.outputPath('event-day-390.png')})
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back())
 await expect(desk).toHaveCount(0);await expect(plan).toBeVisible()
})

test('competition operations: weather delay recovers its saved receipt and invalidates old schedule confirmation',async({page},info)=>{
 test.setTimeout(45000)
 const plan=await operationsPlan(page)
 await plan.getByRole('button',{name:'Event day & entries',exact:true}).click()
 const desk=page.getByRole('dialog',{name:'Tournament event day',exact:true})
 await desk.getByRole('button',{name:'Schedule confirmations'}).click()
 const ack=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await ack.getByRole('button',{name:'Confirm these details'}).click()
 await ack.getByRole('button',{name:'Back to event day',exact:true}).click()
 await desk.getByRole('button',{name:'Back to draw',exact:true}).click()
 await plan.getByRole('button',{name:'Weather delay',exact:true}).click()
 const delay=page.getByRole('dialog',{name:'Weather delay',exact:true})
 await delay.getByRole('button',{name:'Select available matches (up to 50)'}).click()
 await delay.getByRole('button',{name:'Review delay',exact:true}).click()
 await expect(delay).toContainText('Was:');await expect(delay).toContainText('Now:')
 expect(await operationWrites(page)).toBe(0)
 await operationControl(page,{loseReply:true})
 await delay.getByRole('button',{name:'Save reviewed delay'}).click()
 await expect(delay.getByRole('alert')).toContainText('Lost response')
 await expect(delay.getByRole('button',{name:'Retry same delay'})).toBeDisabled()
 await delay.getByRole('button',{name:'Check saved delay'}).click()
 await expect(delay).toContainText('Delay saved. The current schedule is shown.')
 expect(await operationWrites(page)).toBe(1)
 expect(await delay.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 await delay.screenshot({path:info.outputPath('weather-delay-large.png')})
 await delay.getByRole('button',{name:'Back',exact:true}).click()
 await plan.getByRole('button',{name:'Event day & entries',exact:true}).click()
 await desk.getByRole('button',{name:'Schedule confirmations'}).click()
 await expect(ack).toContainText('These details changed since your last confirmation.')
 await expect(ack.getByRole('button',{name:'Confirm these details'})).toBeEnabled()
})

test('competition operations: entry changes require review, preserve form on Back and respect draw lock',async({page})=>{
 const plan=await operationsPlan(page)
 await page.evaluate(()=>{(window as unknown as {tournamentFixture:{operations:{day:{plan:{divisions:{status:string}[]}}}}}).tournamentFixture.operations.day.plan.divisions[0].status='open'})
 await plan.getByRole('button',{name:'Event day & entries',exact:true}).click()
 const desk=page.getByRole('dialog',{name:'Tournament event day',exact:true})
 await desk.getByRole('button',{name:'Entries',exact:true}).click()
 await desk.getByRole('button',{name:'Manage entry Morgan Serve',exact:true}).click()
 await desk.getByLabel('Entry status').selectOption('waitlisted')
 await desk.getByLabel('Note to player').fill('Waiting for an available place.')
 await desk.getByRole('button',{name:'Review entry change'}).click()
 expect(await operationWrites(page)).toBe(0)
 await desk.getByRole('button',{name:'Back',exact:true}).click()
 await expect(desk.getByLabel('Note to player')).toHaveValue('Waiting for an available place.')
 await desk.getByRole('button',{name:'Review entry change'}).click()
 await operationControl(page,{loseReply:true})
 await desk.getByRole('button',{name:'Save reviewed change'}).click()
 await expect(desk.getByRole('button',{name:'Retry same change'})).toBeDisabled()
 await desk.getByRole('button',{name:'Check saved change'}).click()
 await expect(desk.locator('[data-desk-entry-row="10000000-0000-4000-8000-000000000008"] > span')).toHaveText('Waitlisted')
 expect(await operationWrites(page)).toBe(1)
 await page.evaluate(()=>{(window as unknown as {tournamentFixture:{operations:{day:{plan:{divisions:{status:string}[]}}}}}).tournamentFixture.operations.day.plan.divisions[0].status='scheduled'})
 await desk.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(desk).toContainText('The published field is locked.')
 await expect(desk.getByRole('button',{name:/Manage entry/})).toHaveCount(0)
})

test('competition operations: late event response cannot reveal a replaced account',async({page})=>{
 const plan=await operationsPlan(page)
 await operationControl(page,{hold:true})
 await plan.getByRole('button',{name:'Event day & entries',exact:true}).click()
 const desk=page.getByRole('dialog',{name:'Tournament event day',exact:true})
 await expect(desk).toContainText('Checking the event desk')
 await page.evaluate(()=>{const f=(window as unknown as {tournamentFixture:{state:{active:boolean;owner:string};operations:{control:{release:()=>void}};dispose:()=>void}}).tournamentFixture;f.state.active=false;f.state.owner='other-account';f.dispose();f.operations.control.release()})
 await expect(desk).toHaveCount(0);await expect(page.getByText('Morgan Serve',{exact:true})).toHaveCount(0)
})
test('a player can recover and reopen a free account tournament draft from Compete',async({page})=>{
 // Allow the complete multi-step rehearsal while keeping each interaction short.
 test.setTimeout(45000)
 page.setDefaultTimeout(5000)
 await page.setViewportSize({width:320,height:720})
 await page.addInitScript(owner=> {
  localStorage.setItem('tournament-draft:v1:'+owner,JSON.stringify({
   name:'Saturday Doubles',date:'2026-12-05',venue:'Northside Tennis',division:'Open Doubles',
   discipline:'doubles',format:'round_robin',
  }))
 },tournamentOwner)
 const directory=await open(page,'draft')
 const deskOpener=directory.getByRole('button',{name:'Tournament Desk',exact:true})
 await deskOpener.click()
 const desk=page.getByRole('dialog',{name:'Tournament Desk',exact:true})
 await expect(desk.getByRole('button',{name:'Practice a tournament'})).toHaveCount(0)
 const setup=desk.getByRole('button',{name:'Set up a tournament',exact:true})
 await setup.click()
 const draft=page.getByRole('dialog',{name:'Set up a tournament',exact:true})
 await expect(draft).toContainText('Publishing a tournament costs $5 per event.')
 await expect(draft.getByLabel('Tournament name')).toHaveValue('Saturday Doubles')
 await expect(draft.getByLabel('Draw format')).toHaveValue('round_robin')
 await page.evaluate(()=> {
  const fixture=(window as unknown as {tournamentFixture:{tournamentDraft:{loseReply:boolean}}}).tournamentFixture
  fixture.tournamentDraft.loseReply=true
 })
 expect(await draft.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true)
 await draft.getByRole('button',{name:'Save draft'}).click()
 await expect(draft.getByRole('alert')).toContainText('Couldn’t confirm the save.')
 await draft.getByRole('button',{name:'Retry save'}).click()
 const saved=page.getByRole('dialog',{name:'Tournament draft'})
 await expect(saved).toContainText('Saved to your account')
 const writes=await page.evaluate(()=>(window as unknown as {tournamentFixture:{tournamentDraft:{writes:string[]}}}).tournamentFixture.tournamentDraft.writes)
 expect(writes).toEqual([writes[0],writes[0]])
 await expect(saved).toContainText('Open Doubles · Doubles · Round robin')
 await saved.getByRole('button',{name:'Back to Tournament Desk'}).click()
 await expect(setup).toBeEnabled()
 await page.evaluate(owner=>localStorage.removeItem('tournament-draft:v1:'+owner),tournamentOwner)
 await setup.click()
 await expect(saved.getByText('Saturday Doubles',{exact:true})).toBeVisible()
 await saved.getByRole('button',{name:'Edit draft'}).click()
 await expect(draft.getByLabel('Tournament name')).toHaveValue('Saturday Doubles')
 await draft.getByLabel('Tournament name').fill('Local edit')
 await page.evaluate(()=> {
  const fixture=(window as unknown as {tournamentFixture:{tournamentDraft:{saved:SavedTournamentDraft}}}).tournamentFixture
  fixture.tournamentDraft.saved.revision='55555555-5555-4555-8555-555555555555'
  fixture.tournamentDraft.saved.draft.name='Edited on another device'
 })
 await draft.getByRole('button',{name:'Save draft'}).click()
 await expect(draft.getByRole('alert')).toContainText('This draft changed on another device.')
 await draft.getByRole('button',{name:'Open saved draft'}).click()
 await expect(saved).toContainText('Edited on another device')
 await page.evaluate(()=> {
  const fixture=(window as unknown as {tournamentFixture:{tournamentDraft:{losePrepareReply:boolean}}}).tournamentFixture
  fixture.tournamentDraft.losePrepareReply=true
 })
 const prepare=saved.getByRole('button',{name:'Create private tournament'})
 await prepare.click()
 await expect(saved.getByRole('alert')).toContainText('Couldn’t confirm the tournament setup.')
 await prepare.click()
 const event=page.getByRole('dialog',{name:'Edited on another device',exact:true})
 await expect(event).toContainText('Private tournament')
 await expect(event.getByRole('region',{name:'Tournament divisions'})).toContainText('Open Doubles')
 await event.getByRole('button',{name:'Back to Tournament Desk'}).click()
 const reopen=desk.getByRole('button',{name:'Open tournament Edited on another device'})
 await expect(reopen).toHaveCount(1)
 await reopen.click()
 await expect(event).toBeVisible()
 await event.getByRole('button',{name:'Back to Tournament Desk'}).click()
 await setup.click()
 await expect(draft.getByLabel('Tournament name')).toHaveValue('')
 await draft.getByLabel('Tournament name').fill('Winter Singles')
 await draft.getByLabel('Date',{exact:true}).fill('2026-12-12')
 await draft.getByLabel('Club or venue').fill('Northside Tennis')
 await draft.getByLabel('Division name').fill('Open Singles')
 await draft.getByRole('button',{name:'Save draft'}).click()
 await expect(saved).toContainText('Winter Singles')
})
for(const width of [320,390]){
test(`Tournament setup protects incomplete details and clears its confirmation on close at ${width}px`,async({page},info)=>{
 test.setTimeout(45000)
 await page.setViewportSize({width,height:844})
 const directory=await open(page,'draft',true)
 await directory.getByRole('button',{name:'Tournament Desk',exact:true}).click()
 const desk=page.getByRole('dialog',{name:'Tournament Desk',exact:true})
 await desk.getByRole('button',{name:'Set up a tournament',exact:true}).click()
 const draft=page.getByRole('dialog',{name:'Set up a tournament',exact:true})
 const back=draft.getByRole('button',{name:'Back to Tournament Desk'})
 await back.click()
 await expect(desk).toBeVisible()
 await desk.getByRole('button',{name:'Set up a tournament',exact:true}).click()
 await draft.getByLabel('Tournament name').fill('Friday Open')
 await back.click()
 const confirm=page.getByRole('alertdialog',{name:'Discard tournament changes?'})
 await expect(confirm.getByRole('button',{name:'Keep editing'})).toBeFocused()
 await confirm.getByRole('button',{name:'Keep editing'}).click()
 await expect(draft.getByLabel('Tournament name')).toBeFocused()
 await expect(draft.getByLabel('Tournament name')).toHaveValue('Friday Open')
 await draft.getByLabel('Date',{exact:true}).fill('2026-12-12')
 await draft.getByLabel('Club or venue').fill('Northside Tennis')
 await draft.getByLabel('Division name').fill('Open Doubles')
 await draft.getByLabel('Entry type').selectOption('doubles')
 await draft.getByLabel('Draw format').selectOption('round_robin')
 await draft.getByLabel('Club or venue').focus()
 await page.keyboard.press('Escape')
 await expect(confirm).toBeVisible()
 expect(await confirm.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 if(width===320&&info.project.name==='mobile-webkit')await page.screenshot({path:info.outputPath('tournament-discard-confirmation.png')})
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back())
 await expect(confirm).toHaveCount(0)
 await expect(draft.getByLabel('Club or venue')).toBeFocused()
 await expect(draft.getByLabel('Date',{exact:true})).toHaveValue('2026-12-12')
 await expect(draft.getByLabel('Division name')).toHaveValue('Open Doubles')
 await expect(draft.getByLabel('Entry type')).toHaveValue('doubles')
 await expect(draft.getByLabel('Draw format')).toHaveValue('round_robin')
 await back.click()
 await confirm.getByRole('button',{name:'Discard changes',exact:true}).click()
 await expect(desk).toBeVisible()
 await desk.getByRole('button',{name:'Set up a tournament',exact:true}).click()
 await expect(draft.getByLabel('Tournament name')).toHaveValue('')
 await draft.getByLabel('Tournament name').fill('Another draft')
 await back.click()
 await expect(confirm).toBeVisible()
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{dispose:()=>void}}).tournamentFixture.dispose())
 await expect(confirm).toHaveCount(0)
 await expect(page.getByRole('dialog')).toHaveCount(0)
 const writes=await page.evaluate(()=>(window as unknown as {tournamentFixture:{tournamentDraft:{writes:string[];settingsWrites:string[];prepares:string[]}}}).tournamentFixture.tournamentDraft)
 expect(writes.writes).toEqual([])
 expect(writes.settingsWrites).toEqual([])
 expect(writes.prepares).toEqual([])
})

test(`Tournament registration protects division edits across add and remove at ${width}px`,async({page})=>{
 test.setTimeout(45000)
 await page.setViewportSize({width,height:844})
 const directory=await open(page,'publish',true)
 await directory.getByRole('button',{name:'Tournament Desk',exact:true}).click()
 await page.getByRole('button',{name:'Open tournament Winter Open',exact:true}).click()
 const event=page.getByRole('dialog',{name:'Winter Open',exact:true})
 const edit=event.getByRole('button',{name:'Edit divisions and registration'})
 await edit.click()
 const settings=page.getByRole('dialog',{name:'Divisions and registration',exact:true})
 const back=settings.getByRole('button',{name:'Back to tournament',exact:true})
 // Opening unchanged settings does not require a discard confirmation.
 await back.click()
 await expect(event).toBeVisible()
 await edit.click()
 await settings.getByLabel('Entry deadline').fill('2026-12-10')
 await settings.getByRole('group',{name:'Division 1',exact:true}).getByLabel('Division name').fill('Advanced Singles')
 await settings.getByRole('button',{name:'Add division',exact:true}).click()
 await back.click()
 const confirm=page.getByRole('alertdialog',{name:'Discard tournament changes?'})
 await expect(confirm).toBeVisible()
 await confirm.getByRole('button',{name:'Keep editing'}).click()
 await expect(settings.getByLabel('Entry deadline')).toHaveValue('2026-12-10')
 await expect(settings.getByRole('group',{name:'Division 1',exact:true}).getByLabel('Division name')).toHaveValue('Advanced Singles')
 const second=settings.getByRole('group',{name:'Division 2',exact:true})
 await expect(second.getByLabel('Division name')).toHaveValue('')
 await second.getByLabel('Division name').fill('Open Doubles')
 await second.getByLabel('Entry type').selectOption('doubles')
 await second.getByLabel('Draw format').selectOption('round_robin')
 await second.getByLabel('Division name').focus()
 await page.keyboard.press('Escape')
 await expect(confirm).toBeVisible()
 await page.keyboard.press('Escape')
 await expect(second.getByLabel('Division name')).toBeFocused()
 await expect(second.getByLabel('Entry type')).toHaveValue('doubles')
 await settings.getByRole('button',{name:'Remove division 1',exact:true}).click()
 await back.click()
 await expect(confirm).toBeVisible()
 await confirm.getByRole('button',{name:'Discard changes',exact:true}).click()
 await expect(event.getByRole('region',{name:'Tournament divisions'})).toContainText('Open Singles')
 await expect(event.getByRole('region',{name:'Tournament divisions'}).getByRole('article')).toHaveCount(1)
 await expect(event.getByRole('region',{name:'Tournament registration'})).toContainText('December 11, 2026')
 await edit.click()
 await settings.getByRole('button',{name:'Add division',exact:true}).click()
 await settings.getByRole('button',{name:'Remove division 2',exact:true}).click()
 await settings.getByLabel('Division name').fill('Temporary')
 await settings.getByLabel('Division name').fill('Open Singles')
 await back.click()
 await expect(confirm).toHaveCount(0)
 await expect(event).toBeVisible()
 const writes=await page.evaluate(()=>(window as unknown as {tournamentFixture:{tournamentDraft:{settingsWrites:string[]}}}).tournamentFixture.tournamentDraft.settingsWrites)
 expect(writes).toEqual([])
})
}

test('organizers can edit divisions and registration and safely retry a settings save',async({page})=>{
 await page.setViewportSize({width:320,height:720})
 const directory=await open(page,'settings')
 await directory.getByRole('button',{name:'Tournament Desk',exact:true}).click()
 const opener=page.getByRole('button',{name:'Open tournament Winter Open',exact:true})
 await opener.click()
 const event=page.getByRole('dialog',{name:'Winter Open',exact:true})
 await event.getByRole('button',{name:'Edit divisions and registration'}).click()
 const settings=page.getByRole('dialog',{name:'Divisions and registration',exact:true})
 await settings.getByLabel('Entry deadline').fill('2026-12-10')
 await settings.getByLabel('Tournament time zone').selectOption('America/Chicago')
 const first=settings.getByRole('group',{name:'Division 1',exact:true})
 await first.getByLabel('Division name').fill('Advanced Singles')
 await settings.getByRole('button',{name:'Add division'}).click()
 const second=settings.getByRole('group',{name:'Division 2',exact:true})
 await expect(second.getByLabel('Division name')).toBeFocused()
 await second.getByLabel('Division name').fill('Open Doubles')
 await second.getByLabel('Entry type').selectOption('doubles')
 await second.getByLabel('Draw format').selectOption('round_robin')
 await settings.getByRole('button',{name:'Add division'}).click()
 await settings.getByRole('button',{name:'Remove division 3'}).click()
 await expect(second.getByLabel('Division name')).toHaveValue('Open Doubles')
 expect(await settings.evaluate(element=>element.scrollWidth<=element.clientWidth)).toBe(true)
 await page.evaluate(()=>{
  const fixture=(window as unknown as {tournamentFixture:{tournamentDraft:{loseSettingsReply:boolean}}}).tournamentFixture
  fixture.tournamentDraft.loseSettingsReply=true
 })
 await settings.getByRole('button',{name:'Save tournament settings'}).click()
 await expect(settings.getByRole('alert')).toContainText('Couldn’t confirm the settings save.')
 await settings.getByRole('button',{name:'Retry settings save'}).click()
 await expect(event.getByRole('status')).toHaveText('Tournament settings saved.')
 const writes=await page.evaluate(()=>(window as unknown as {tournamentFixture:{tournamentDraft:{settingsWrites:string[]}}}).tournamentFixture.tournamentDraft.settingsWrites)
 expect(writes).toEqual([writes[0],writes[0]])
 await event.getByRole('button',{name:'Back to Tournament Desk'}).click()
 await opener.click()
 await expect(event.getByRole('region',{name:'Tournament registration'})).toContainText('December 10, 2026 · Central time')
 const divisions=event.getByRole('region',{name:'Tournament divisions'})
 await expect(divisions).toContainText('Advanced Singles')
 await expect(divisions).toContainText('Open Doubles')
 await expect(divisions.getByRole('article')).toHaveCount(2)
})
for(const width of [320,390])for(const failure of ['checkout','price'] as const)
test(`organizer retries ${failure} loading without starting a purchase at ${width}px`,async({page})=>{
 const productId='com.tenaceiq.app.tournament.publish'
 const eventId='99999999-9999-4999-8999-999999999999'
 await page.setViewportSize({width,height:844})
 await page.addInitScript(({productId,failure})=>{
  const state={products:0,purchases:0}
  Object.assign(window,{
   CapacitorCustomPlatform:{name:'ios'},
   Capacitor:{
    PluginHeaders:[{name:'TiqPurchases',methods:['environment','products','purchase','pending','finish'].map(name=>({name,rtype:'promise'}))}],
    nativePromise:async(_plugin:string,method:string,args:Record<string,string>)=>{
     if(method==='environment')return {environment:'Sandbox'}
     if(args.productId!==productId)throw Error('Unexpected product')
     if(method==='products'){
      state.products++
      return failure==='price'&&state.products===1?{available:false,products:[]}:
       {available:true,products:[{id:productId,price:'$5.00'}]}
     }
     if(method==='pending')return {transactions:[]}
     if(method==='purchase'){state.purchases++;return {state:'cancelled'}}
     throw Error('Unexpected StoreKit request')
    },
   },
   tournamentApple:state,
  })
 },{productId,failure})
 const directory=await open(page,'publish')
 if(failure==='checkout')await page.evaluate(()=>{
  (window as unknown as {tournamentFixture:{publish:{readFailures:number}}}).tournamentFixture.publish.readFailures=2
 })
 await directory.getByRole('button',{name:'Tournament Desk',exact:true}).click()
 await page.getByRole('button',{name:'Open tournament Winter Open',exact:true}).click()
 const event=page.getByRole('dialog',{name:'Winter Open',exact:true})
 const publish=event.getByRole('region',{name:'Publish tournament',exact:true})
 const retry=publish.getByRole('button',{name:failure==='price'?'Retry loading price':'Retry checkout',exact:true})
 const read=()=>page.evaluate(()=>(window as unknown as {tournamentApple:{products:number;purchases:number}}).tournamentApple)
 await expect(retry).toBeVisible()
 await expect(publish.getByRole('button',{name:'Check purchase',exact:true})).toHaveCount(0)
 await expect(publish.locator('[data-publish-buy]')).toHaveCount(0)
 if(failure==='checkout'){
  await expect(publish.getByRole('status')).toHaveText('Couldn’t load tournament checkout. Try again shortly.')
  await retry.click()
  await expect(retry).toBeVisible()
 }
 expect((await read()).purchases).toBe(0)
 await retry.click()
 const buy=publish.getByRole('button',{name:'Test publish · $5.00',exact:true})
 await expect(buy).toBeVisible()
 expect(await read()).toEqual({products:failure==='price'?2:1,purchases:0})
 expect(await event.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 await buy.click()
 await expect(publish.getByRole('status')).toHaveText('Purchase canceled.')
 expect((await read()).purchases).toBe(1)
 const requests=await page.evaluate(()=>(window as unknown as {tournamentFixture:{publish:{prepares:number;reconciles:number;lookups:string[]}}}).tournamentFixture.publish)
 expect(requests.prepares).toBe(1)
 expect(requests.reconciles).toBe(0)
 expect(requests.lookups.length).toBeGreaterThan(2)
 expect(new Set(requests.lookups)).toEqual(new Set([eventId]))
})

for(const privateWorkspace of [false,true])test('publish checkout recovers a verified sandbox purchase after a lost reply'+(privateWorkspace?' and opens private organizer tools':''), async ({page}) => {
 const productId = 'com.tenaceiq.app.tournament.publish'
 const storageKey = `tournament-checkout:Sandbox:${tournamentOwner}:99999999-9999-4999-8999-999999999999`
 const unstarted = '20000000-0000-4000-8000-000000000001'
 await page.setViewportSize({width:320,height:720})
 await page.addInitScript(({storageKey,unstarted}) => {
  localStorage.setItem(storageKey, JSON.stringify({token:unstarted,cancelKey:'20000000-0000-4000-8000-000000000002'}))
 }, {storageKey,unstarted})
 await page.addInitScript(productId => {
  const state = { purchases: 0, finishes: 0 }
  let transaction: {transactionId:string;accountToken:string;signedTransaction:string;environment:string} | null = null
  Object.assign(window, {
   CapacitorCustomPlatform:{name:'ios'},
   Capacitor:{
    PluginHeaders:[{name:'TiqPurchases',methods:['environment','products','purchase','pending','finish'].map(name=>({name,rtype:'promise'}))}],
    nativePromise:async (_plugin:string, method:string, args:Record<string,string>) => {
     if(method==='environment')return {environment:'Sandbox'}
     if(method==='products' && args.productId===productId)return {available:true,products:[{id:productId,price:'$5.00'}]}
     if(method==='purchase' && args.productId===productId){
      if(++state.purchases===1)return {state:'cancelled'}
      transaction={transactionId:'101',accountToken:args.accountToken,signedTransaction:'fixture.purchase.'+args.accountToken,environment:'Sandbox'}
      return {state:'purchased',...transaction}
     }
     if(method==='pending' && args.productId===productId)return {transactions:transaction?[transaction]:[]}
     if(method==='finish' && transaction?.transactionId===args.transactionId){
      state.finishes++;transaction=null
      return {finished:true}
     }
     throw Error('Unexpected StoreKit request')
    },
   },
   tournamentApple:state,
  })
 },productId)
 const directory=await open(page,'publish')
 await page.evaluate(privateWorkspace=>{
  (window as unknown as {tournamentFixture:{publish:{privateWorkspace:boolean}}}).tournamentFixture.publish.privateWorkspace=privateWorkspace
 },privateWorkspace)
 await directory.getByRole('button',{name:'Tournament Desk',exact:true}).click()
 await page.getByRole('button',{name:'Open tournament Winter Open',exact:true}).click()
 const event=page.getByRole('dialog',{name:'Winter Open',exact:true})
 const publish=event.getByRole('region',{name:'Publish tournament',exact:true})
 const buy=publish.getByRole('button',{name:'Test publish · $5.00',exact:true})
 await expect(buy).toBeVisible()
 expect(await page.evaluate(key=>localStorage.getItem(key),storageKey)).toBeNull()
 expect(await page.evaluate(()=>(window as unknown as {tournamentFixture:{publish:{canceledTokens:string[]}}}).tournamentFixture.publish.canceledTokens)).toEqual([unstarted])
 expect(await event.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 await buy.click()
 await expect(publish.getByRole('status')).toHaveText('Purchase canceled.')
 await buy.click()
 await expect(publish.getByRole('status')).toContainText('Checkout is still being checked.')
 await expect(buy).toHaveCount(0)
 const read=()=>page.evaluate(()=>(window as unknown as {tournamentApple:{purchases:number;finishes:number}}).tournamentApple)
 expect(await read()).toEqual({purchases:2,finishes:0})
 await expect(publish.getByRole('button',{name:'Check purchase'})).toBeVisible()
 await page.evaluate(()=>window.dispatchEvent(new Event('online')))
 await expect(publish.getByRole('status')).toHaveText(privateWorkspace?'Your private test tournament is ready. Try the organizer tools here.':'Test purchase complete. Your tournament is private.')
 await expect(publish.getByRole('button',{name:'View tournament'})).toHaveCount(0)
 expect(await read()).toEqual({purchases:2,finishes:1})
 if(privateWorkspace){
  await publish.getByRole('button',{name:'Open organizer tools',exact:true}).click()
  const planner=page.getByRole('dialog',{name:'Draw & courts',exact:true})
  await expect(planner).toContainText('Private test · Only you can open this tournament.')
  await expect(planner.getByRole('combobox',{name:'Choose division',exact:true})).toBeVisible()
  expect(await planner.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
 }
})
async function openTournamentSlotDraft(page:Page,width=390){
 await page.setViewportSize({width,height:720});const plan=await operationsPlan(page)
 if(width===390)await page.addStyleTag({content:':root{font-size:16px!important}'})
 const opener=plan.locator('[data-plan-edit]').first();await opener.click()
 const editor=page.getByRole('dialog',{name:'Assign match',exact:true})
 await expect(editor.getByLabel('Court',{exact:true})).toHaveValue('Court 1')
 return {editor,plan,opener,prompt:page.getByRole('dialog',{name:'Unsaved time and court',exact:true})}
}
const tournamentSlotTraffic=(page:Page)=>page.evaluate(()=>{
 const state=(window as unknown as {tournamentFixture:{state:{calls:number;planWrites:unknown[]}}}).tournamentFixture.state
 return {readsAndWrites:state.calls,writes:state.planWrites}
})

for(const width of [320,390])test(`tournament schedule draft: Back keeps incomplete fields, focus and cursor at ${width}px`,async({page},info)=>{
 const {editor,prompt}=await openTournamentSlotDraft(page,width),court=editor.getByLabel('Court',{exact:true})
 await expectSchedulingFormFits(editor)
 await editor.getByLabel('Date',{exact:true}).fill('');await editor.getByLabel('Start time').fill('');await court.fill('Court 2 draft')
 await court.evaluate(el=>{(el as HTMLInputElement).setSelectionRange(6,11)})
 const before=await tournamentSlotTraffic(page);await editor.getByRole('button',{name:'Back to draw',exact:true}).click()
 await expect(prompt.getByRole('button',{name:'Keep editing',exact:true})).toBeFocused();expect(await prompt.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 await prompt.screenshot({path:info.outputPath(`tournament-slot-discard-${width}.png`)})
 await prompt.getByRole('button',{name:'Keep editing',exact:true}).click();await expect(court).toHaveValue('Court 2 draft');await expect(court).toBeFocused();await expect(editor.getByLabel('Date',{exact:true})).toBeEmpty();await expect(editor.getByLabel('Start time')).toBeEmpty()
 expect(await court.evaluate(el=>[(el as HTMLInputElement).selectionStart,(el as HTMLInputElement).selectionEnd])).toEqual([6,11]);expect(await tournamentSlotTraffic(page)).toEqual(before)
})

test('tournament schedule draft: untouched and reverted forms return directly to the same assignment',async({page})=>{
 const {editor,plan,opener,prompt}=await openTournamentSlotDraft(page)
 const before=await tournamentSlotTraffic(page);await editor.getByRole('button',{name:'Back to draw',exact:true}).click();await expect(prompt).toHaveCount(0);await expect(opener).toBeFocused()
 await opener.click();await editor.getByLabel('Court',{exact:true}).fill('Court 2');await editor.getByLabel('Court',{exact:true}).fill('Court 1');await editor.getByRole('button',{name:'Back to draw',exact:true}).click();await expect(prompt).toHaveCount(0);await expect(opener).toBeFocused();expect(await tournamentSlotTraffic(page)).toEqual(before);await expect(plan).toBeVisible()
})

test('tournament schedule draft: Refresh keeps edits until explicit discard and makes one read without a save',async({page})=>{
 const {editor,plan,opener,prompt}=await openTournamentSlotDraft(page);await editor.getByLabel('Court',{exact:true}).fill('Court 2');await editor.getByLabel('Start time').fill('11:00')
 const before=await tournamentSlotTraffic(page);await editor.getByRole('button',{name:'Refresh',exact:true}).click();await expect(prompt).toContainText('load the current draw');await prompt.getByRole('button',{name:'Keep editing',exact:true}).click();await expect(editor.getByLabel('Court',{exact:true})).toHaveValue('Court 2');expect(await tournamentSlotTraffic(page)).toEqual(before)
 await editor.getByRole('button',{name:'Refresh',exact:true}).click();await prompt.getByRole('button',{name:'Discard and refresh',exact:true}).click();await expect(opener).toBeEnabled();await expect(plan).toBeVisible()
 expect(await tournamentSlotTraffic(page)).toEqual({readsAndWrites:before.readsAndWrites+1,writes:[]});await opener.click();await expect(editor.getByLabel('Court',{exact:true})).toHaveValue('Court 1');await expect(editor.getByLabel('Start time')).toHaveValue('10:00')
})

test('tournament schedule draft: native Back and Escape keep the edited assignment while a discard choice is open',async({page})=>{
 const {editor,prompt}=await openTournamentSlotDraft(page);await editor.getByLabel('Court',{exact:true}).fill('Court 2')
 const before=await tournamentSlotTraffic(page);await editor.getByRole('button',{name:'Back to draw',exact:true}).click();await expect(prompt).toBeVisible();await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back());await expect(prompt).toHaveCount(0);await expect(editor.getByLabel('Court',{exact:true})).toBeFocused()
 await page.keyboard.press('Escape');await expect(prompt).toBeVisible();await page.keyboard.press('Escape');await expect(prompt).toHaveCount(0);await expect(editor.getByLabel('Court',{exact:true})).toHaveValue('Court 2');expect(await tournamentSlotTraffic(page)).toEqual(before)
})

test('tournament schedule draft: detached forms and old discard controls cannot change or submit a later edit',async({page})=>{
 const {editor,opener,prompt}=await openTournamentSlotDraft(page),oldForm=await editor.locator('[data-plan-form]').elementHandle()
 await editor.getByLabel('Court',{exact:true}).fill('Court 2');await editor.getByRole('button',{name:'Back to draw',exact:true}).click();const oldDiscard=await prompt.locator('[data-slot-discard]').elementHandle();await prompt.getByRole('button',{name:'Discard changes',exact:true}).click();await expect(opener).toBeFocused()
 await opener.click();await editor.getByLabel('Court',{exact:true}).fill('Court 3');const before=await tournamentSlotTraffic(page)
 await oldForm!.evaluate(el=>el.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));await expect(editor.getByLabel('Court',{exact:true})).toHaveValue('Court 3');expect(await tournamentSlotTraffic(page)).toEqual(before)
 await editor.getByRole('button',{name:'Back to draw',exact:true}).click();await oldDiscard!.evaluate(el=>(el as HTMLButtonElement).click());await expect(prompt).toBeVisible();await prompt.getByRole('button',{name:'Keep editing',exact:true}).click();await expect(editor.getByLabel('Court',{exact:true})).toHaveValue('Court 3');expect(await tournamentSlotTraffic(page)).toEqual(before)
})

test('tournament schedule draft: declined saves keep fields and the unchanged same-write retry still recovers a lost reply',async({page})=>{
 const {editor,plan,prompt}=await openTournamentSlotDraft(page),court=editor.getByLabel('Court',{exact:true})
 await court.fill('Court 9');await editor.getByLabel('Start time').fill('11:00');await editor.getByRole('button',{name:'Save time and court',exact:true}).click();await expect(editor.getByRole('alert')).toContainText('already booked')
 await editor.getByRole('button',{name:'Back to draw',exact:true}).click();await prompt.getByRole('button',{name:'Keep editing',exact:true}).click();await expect(court).toHaveValue('Court 9');await expect(editor.getByLabel('Start time')).toBeFocused();await expect(editor.getByLabel('Start time')).toHaveValue('11:00')
 await court.fill('Court 2');await editor.getByRole('button',{name:'Save time and court',exact:true}).click();await expect(editor.getByRole('alert')).toContainText('Couldn’t confirm the save');await expect(prompt).toHaveCount(0);await editor.getByRole('button',{name:'Retry save',exact:true}).click();await expect(plan.getByRole('status')).toContainText('Court assignment saved')
 const traffic=await tournamentSlotTraffic(page);expect(traffic.writes).toHaveLength(3);expect(traffic.writes[1]).toEqual(traffic.writes[2]);await expect(plan.locator('[data-plan-form]')).toHaveCount(0)
})

test('tournament schedule draft: disposing the tournament clears the prompt and old actions cannot reopen or save it',async({page})=>{
 const {editor,prompt}=await openTournamentSlotDraft(page);await editor.getByLabel('Court',{exact:true}).fill('Court 2');await editor.getByRole('button',{name:'Back to draw',exact:true}).click();const old=await prompt.locator('[data-slot-discard]').elementHandle(),before=await tournamentSlotTraffic(page)
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{dispose:()=>void}}).tournamentFixture.dispose());await expect(prompt).toHaveCount(0);await old!.evaluate(el=>(el as HTMLButtonElement).click());await expect(prompt).toHaveCount(0);await expect(page.locator('[data-plan-form]')).toHaveCount(0);expect(await tournamentSlotTraffic(page)).toEqual(before)
})

test('Tournament Desk publishes a draw and recovers a court assignment after a lost reply', async ({ page }) => {
 await page.setViewportSize({ width: 320, height: 720 })
 const directory = await open(page, 'plan')
 await directory.getByRole('button', { name:'Tournament Desk', exact:true }).click()
 await page.getByRole('button', { name:'Open tournament Winter Open', exact:true }).click()
 const setup = page.getByRole('dialog', { name:'Winter Open', exact:true })
 await setup.getByRole('button', {name:'Draw & courts',exact:true}).click()
 const plan = page.getByRole('dialog', { name:'Draw & courts', exact:true })
 await expect(plan.getByRole('region',{name:'Draw preview'})).toContainText('Morgan Serve vs Casey Court')
 await plan.getByRole('button', { name:'Review and publish draw' }).click()
 const confirm = page.getByRole('dialog', { name:'Publish draw', exact:true })
 await expect(confirm).toContainText('Publishing closes entries for this division')
 await confirm.getByRole('button', { name:'Publish draw', exact:true }).click()
 await expect(plan.getByRole('status')).toContainText('Draw published.')
 await plan.getByRole('button',{name:/^Assign time and court/}).click()
 const editor=page.getByRole('dialog', {name:'Assign match',exact:true})
 await expect(editor.getByLabel('Date',{exact:true})).toHaveValue('2026-12-12')
 await editor.getByLabel('Start time').fill('14:30')
 await editor.getByLabel('Court',{exact:true}).fill('Court 9')
 await editor.getByRole('button',{name:'Save time and court'}).click()
 await expect(editor.getByRole('alert')).toContainText('already booked')
 await expect(editor.getByLabel('Start time')).toHaveValue('14:30')
 await editor.getByLabel('Court',{exact:true}).fill('Court 2')
 await editor.getByRole('button',{name:'Save time and court'}).click()
 await expect(editor.getByRole('alert')).toContainText('Couldn’t confirm the save.')
 await editor.getByRole('button',{name:'Retry save'}).click()
 await expect(plan.getByRole('status')).toContainText('Court assignment saved')
 await expect(plan.getByRole('region',{name:'Matches'})).toContainText('2:30 PM · Court 2')
 expect(await plan.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 await plan.getByRole('button',{name:/^Edit assignment/}).click()
 await expect(editor.getByLabel('Start time')).toHaveValue('14:30')
 await editor.getByLabel('Start time').fill('15:30')
 await editor.getByLabel('Court',{exact:true}).fill('Court 3')
 await editor.getByRole('button',{name:'Save time and court'}).click()
 await expect(plan.getByRole('region',{name:'Matches'})).toContainText('3:30 PM · Court 3')
 await plan.getByRole('button',{name:/^Edit assignment/}).click()
 await editor.getByRole('button',{name:'Clear assignment'}).click()
 await expect(plan.getByRole('region',{name:'Matches'})).toContainText('Awaiting time and court')
 await plan.getByRole('button',{name:'Back to tournament'}).click()
 await expect(setup.getByRole('button',{name:'Draw & courts',exact:true})).toBeFocused()
})
test('Tournament Desk identifies the private demo tournament', async ({ page }) => {
 const directory = await open(page, 'plan')
 await page.evaluate(() => {
  const fixture = (window as unknown as {tournamentFixture:{tournamentDraft:{events:{publicId:string}[]}}}).tournamentFixture
  fixture.tournamentDraft.events[0].publicId = 'tiq-native-event-74697166-6c74-4e10-8f11-000000000001'
 })
 await directory.getByRole('button', {name:'Tournament Desk',exact:true}).click()
 await page.getByRole('button', {name:'Open tournament Winter Open',exact:true}).click()
 const event = page.getByRole('dialog', {name:'Winter Open',exact:true})
 await expect(event.getByText('Private demo tournament', {exact:true})).toBeVisible()
 await expect(event.getByRole('button', {name:'Draw & courts',exact:true})).toBeVisible()
})
test('Tournament Desk records scores and advances played, walkover and retirement winners', async ({page})=>{
 await page.setViewportSize({width:320,height:720})
 const directory=await open(page,'plan-results')
 await directory.getByRole('button',{name:'Tournament Desk',exact:true}).click()
 await page.getByRole('button',{name:'Open tournament Winter Open',exact:true}).click()
 await page.getByRole('button',{name:'Draw & courts',exact:true}).click()
 const plan=page.getByRole('dialog',{name:'Draw & courts',exact:true})
 const editor=page.getByRole('dialog',{name:'Record result',exact:true})
 await expect(plan.getByRole('button',{name:/^Record result/})).toHaveCount(2)
 await plan.getByRole('button',{name:'Record result for Morgan Serve vs Riley Return'}).click()
 const input=editor.getByLabel('Set scores',{exact:true})
 await input.fill('6-4')
 await editor.getByRole('button',{name:'Save result'}).click()
 await expect(editor.getByRole('alert')).toContainText('completed best-of-3 score')
 await input.fill('4-6, 4-6')
 await editor.getByRole('button',{name:'Save result'}).click()
 await expect(editor.getByRole('alert')).toContainText('Couldn’t confirm the save.')
 await editor.getByRole('button',{name:'Retry save'}).click()
 await expect(plan.getByText('Riley Return won · 4-6, 4-6')).toBeVisible()
 await plan.getByRole('button',{name:'Record result for Casey Court vs Sam Spin'}).click()
 await editor.getByLabel('Outcome').selectOption('walkover')
 await expect(input).toHaveCount(0)
 await editor.getByLabel('Winner').selectOption('A')
 await editor.getByRole('button',{name:'Save result'}).click()
 await expect(plan.getByText('Casey Court won · Walkover')).toBeVisible()
 await plan.getByRole('button',{name:'Record result for Riley Return vs Casey Court'}).click()
 await editor.getByLabel('Outcome').selectOption('retirement')
 await editor.getByLabel('Score when play stopped (optional)').fill('6-4, 2-1')
 await editor.getByLabel('Winner').selectOption('B')
 await editor.getByRole('button',{name:'Save result'}).click()
 await expect(plan.getByRole('region',{name:'Draw status'})).toContainText('Division complete')
 await expect(plan.getByText('Casey Court won · Retired · 6-4, 2-1')).toBeVisible()
 expect(await plan.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
})
test('Tournament Desk awards and withdraws the champion trophy for a completed draw',async({page})=>{
 await page.setViewportSize({width:320,height:720})
 const directory=await open(page,'plan-trophy')
 await directory.getByRole('button',{name:'Tournament Desk',exact:true}).click()
 await page.getByRole('button',{name:'Open tournament Winter Open',exact:true}).click()
 await page.getByRole('button',{name:'Draw & courts',exact:true}).click()
 const plan=page.getByRole('dialog',{name:'Draw & courts',exact:true})
 await plan.getByRole('button',{name:'Champion trophy',exact:true}).click()
 const dialog=page.getByRole('dialog',{name:'Champion trophy',exact:true})
 await expect(dialog.getByRole('group',{name:'Champion'})).toContainText('Morgan Serve')
 await dialog.getByRole('button',{name:'Award champion trophy'}).click()
 await expect(dialog.getByRole('region',{name:'Awarded trophy'})).toContainText('Morgan Serve')
 await dialog.getByRole('button',{name:'Withdraw trophy',exact:true}).click()
 await expect(dialog.getByRole('region',{name:'Withdraw trophy'})).toContainText('removes the trophy from each winner’s Trophy Case')
 await dialog.getByRole('button',{name:'Confirm withdrawal'}).click()
 await expect(dialog.getByRole('status')).toContainText('Champion trophy withdrawn.')
 expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 await dialog.getByRole('button',{name:'Back to draw',exact:true}).click()
 await expect(plan.getByRole('button',{name:'Champion trophy',exact:true})).toBeFocused()
})
test('the internal practice tournament rehearses match day offline and resets on exit', async ({ page }) => {
 // Allow the complete multi-step rehearsal while keeping each interaction short.
 test.setTimeout(45000)
 page.setDefaultTimeout(5000)
 await page.setViewportSize({ width:320, height:720 })
 const directory = await open(page, 'practice')
 await directory.getByRole('button', { name:'Tournament Desk', exact:true }).click()
 const desk = page.getByRole('dialog', { name:'Tournament Desk', exact:true })
 const start = desk.getByRole('button', { name:'Practice a tournament', exact:true })
 await expect(start).toBeEnabled()
 const calls = await requestCount(page)
 await change(page, { offline:true })
 await page.context().setOffline(true)
 await start.click()
 const plan = page.getByRole('dialog', { name:'Draw & courts', exact:true })
 await expect(plan).toContainText('Sample players only')
 await expect(plan.getByRole('button', { name:'Review entries' })).toHaveCount(0)
 await plan.getByRole('button', { name:'Review and publish draw' }).click()
 await page.getByRole('dialog', { name:'Publish draw', exact:true }).getByRole('button', { name:'Publish draw', exact:true }).click()
 await expect(plan.getByRole('status')).toHaveText('Practice draw published.')

 await plan.getByRole('button', { name:/^Assign time and court/ }).first().click()
 const assignment = page.getByRole('dialog', { name:'Assign match', exact:true })
 await assignment.getByLabel('Start time').fill('10:30')
 await assignment.getByLabel('Court', { exact:true }).fill('Court 1')
 await assignment.getByRole('button', { name:'Save time and court' }).click()
 await expect(plan.getByRole('region', { name:'Matches' })).toContainText('10:30 AM · Court 1')

 const record = plan.getByRole('button', { name:/^Record result/ })
 const score = page.getByRole('dialog', { name:'Record result', exact:true })
 await expect(record).toHaveCount(2)
 await record.first().click()
 await score.getByLabel('Set scores').fill('6-4, 6-3')
 await score.getByRole('button', { name:'Save result' }).click()
 await expect(record).toHaveCount(1)
 await record.click()
 await score.getByLabel('Outcome').selectOption('walkover')
 await score.getByLabel('Winner').selectOption('A')
 await score.getByRole('button', { name:'Save result' }).click()
 await expect(plan.getByRole('region', { name:'Matches' })).toContainText('Walkover')
 await record.click()
 await score.getByLabel('Set scores').fill('6-2, 6-3')
 await score.getByRole('button', { name:'Save result' }).click()
 await expect(plan.getByRole('region', { name:'Draw status' })).toContainText('Division complete')
 expect(await plan.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)

 await plan.getByRole('button', { name:'Champion trophy', exact:true }).click()
 const trophy = page.getByRole('dialog', { name:'Champion trophy', exact:true })
 await expect(trophy).toContainText('practice session only')
 await trophy.getByRole('button', { name:'Award champion trophy' }).click()
 await expect(trophy.getByRole('status')).toHaveText('Practice champion trophy awarded.')
 await trophy.getByRole('button', { name:'Back to draw' }).click()
 await plan.getByRole('button', { name:'End practice' }).click()
 await expect(start).toBeFocused()
 await start.click()
 await expect(plan.getByRole('button', { name:'Review and publish draw' })).toBeVisible()
 await expect(plan.getByRole('button', { name:'Champion trophy' })).toHaveCount(0)
 expect(await requestCount(page)).toBe(calls)
})
test('an unlinked doubles partner claims the championship in My Lab',async({page})=>{
 await page.setViewportSize({width:320,height:720})
 await page.goto(origin+prefix+'?view=claim-trophy')
 const honors=page.getByRole('region',{name:'Competition honors',exact:true})
 await honors.getByRole('button',{name:'Claim doubles trophy'}).click()
 const code=honors.getByLabel('Partner code',{exact:true})
 await expect(code).toBeFocused()
 await code.fill('10000000-0000-4000-8000-000000000003')
 await honors.getByRole('button',{name:'Claim trophy',exact:true}).click()
 await expect(honors.getByRole('status').filter({hasText:'This code is unavailable'})).toBeVisible()
 await code.fill('10000000-0000-4000-8000-000000000005')
 await honors.getByRole('button',{name:'Claim trophy',exact:true}).click()
 await expect(honors.getByText('Winter Open',{exact:true})).toBeVisible()
 await expect(honors.getByText('Tournament · Champion',{exact:true})).toBeVisible()
 const success=page.getByRole('status').filter({hasText:'Champion trophy added.'})
 await expect(success).toBeFocused()
 await honors.getByRole('button',{name:'Claim doubles trophy'}).click()
 await expect(code).toHaveValue('')
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
})
test('tournament overview jumps to the upcoming court in the selected division',async({page},info)=>{
 await page.setViewportSize({width:320,height:844})
 await page.clock.setFixedTime(new Date('2026-11-08T15:00:00Z'))
 const dialog=await division(page)
 await page.addStyleTag({content:':root{font-size:22px!important}'})
 const jump=dialog.getByRole('button',{name:/^View in schedule for Alex Ace vs Jordan Serve/})
 await expect(jump).toHaveCount(1)
 await expect(jump.locator('..')).toContainText('Court 1')
 await expect(dialog.getByRole('button',{name:/^View in schedule for Alex Ace vs Casey Court/})).toHaveCount(0)
 const schedule=dialog.getByRole('button',{name:'Schedule',exact:true})
 const match=dialog.locator('[data-competition-schedule-match="r2-m1"]')
 await schedule.click()
 await dialog.locator('.schedule-filters > summary').click()
 await dialog.getByLabel('Player or team name',{exact:true}).fill('Casey')
 await dialog.getByLabel('Match court',{exact:true}).selectOption('2')
 await dialog.getByRole('button',{name:'Apply filters',exact:true}).click()
 await expect(match).toHaveCount(0)
 const requests=await requestCount(page)
 const overview=dialog.getByRole('button',{name:'Overview',exact:true})
 await overview.click();await jump.click()
 await expect(schedule).toHaveAttribute('aria-pressed','true')
 await expect(match.getByRole('heading')).toBeFocused()
 await expect(match.getByRole('heading')).toBeInViewport({ratio:1})
 await expect(match).toContainText('10:00 AM')
 await expect(match).toContainText('Court 1')
 expect(await requestCount(page)).toBe(requests)
 await bounded(page);await page.screenshot({path:info.outputPath('tournament-overview-schedule-jump.png')})
 const back=match.getByRole('button',{name:'Back to overview',exact:true})
 await back.click()
 await expect(jump).toBeFocused()
 await expect(jump).toBeInViewport({ratio:1})
 await schedule.click()
 await expect(dialog.getByLabel('Match court',{exact:true})).toHaveValue('2')
 await expect(match).toHaveCount(0)
 await overview.click();await jump.click()
 await dialog.getByRole('button',{name:'Draw',exact:true}).click()
 await expect(dialog.getByLabel('Player or team name',{exact:true})).toHaveValue('Casey')
 await expect(dialog.locator('.tournament-draw-match')).toHaveCount(1)
 await expect(dialog.locator('.tournament-draw-match')).toContainText('Casey Court')
 await schedule.click()
 await expect(dialog.getByLabel('Match court',{exact:true})).toHaveValue('2')
 await expect(match).toHaveCount(0)
 await overview.click();await jump.click()
 await page.clock.setFixedTime(new Date('2026-11-15T16:01:00Z'))
 await back.click()
 await expect(jump).toHaveCount(0)
 await expect(dialog.getByRole('heading',{name:'Round robin',exact:true})).toBeFocused()
 expect(await requestCount(page)).toBe(requests)
})
test('tournament cards show published signup deadlines for open events',async({page})=>{
 await page.setViewportSize({width:320,height:720})
 const dialog=await open(page,'registration-deadlines')
 await page.addStyleTag({content:':root{font-size:22px!important}'})
 const event=dialog.getByRole('article').filter({has:page.getByRole('heading',{name:'Northside Open',exact:true})})
 await expect(event.getByText('Registration open',{exact:true})).toBeVisible()
 await expect(event.locator('.tournament-card-deadline')).toHaveText('Enter by Thursday, November 12')
 await expect(event.locator('time')).toHaveAttribute('datetime','2026-11-12')
 await expect(dialog.locator('.competition-card time')).toHaveCount(1)
 await expect(dialog.getByText('Registration closed',{exact:true})).toBeVisible()
 await expect(dialog.getByText('Scheduled',{exact:true})).toBeVisible()
 await bounded(page)
 const opener=event.getByRole('button',{name:'Open tournament Northside Open',exact:true})
 await opener.click()
 await expect(dialog.getByRole('button',{name:'Open division 4.0 Doubles',exact:true})).toBeVisible()
 await expect(dialog.locator('.competition-card time')).toHaveCount(0)
 await dialog.getByRole('button',{name:'← Tournaments',exact:true}).click()
 await expect(opener).toBeFocused()
})
test('players can compare division entry types and spot a different date or venue',async({page})=>{
 await page.setViewportSize({width:320,height:720})
 const dialog=await open(page,'division-comparison')
 await page.addStyleTag({content:':root{font-size:22px!important}'})
 await dialog.getByRole('button',{name:'Open tournament Northside Open',exact:true}).click()
 const card=(name:string)=>dialog.getByRole('article').filter({has:page.getByRole('heading',{name,exact:true})})
 const doubles=card('4.0 Doubles'),singles=card('3.5 Singles')
 await expect(doubles.getByText('Round robin',{exact:true})).toBeVisible()
 await expect(doubles.locator('.competition-card-details')).toHaveText('Team entry')
 await expect(dialog.locator('.competition-hero')).toContainText('Saturday, November 14 · Northside Tennis')
 await expect(singles.getByText('Single elimination',{exact:true})).toBeVisible()
 await expect(singles.getByText('Individual entry',{exact:true})).toBeVisible()
 await expect(singles.getByText('Sunday, November 15',{exact:true})).toBeVisible()
 await expect(singles.getByText('Westside Courts',{exact:true})).toBeVisible()
 await bounded(page)
 const opener=singles.getByRole('button',{name:'Open division 3.5 Singles',exact:true})
 await opener.click()
 await expect(dialog.getByRole('heading',{name:'3.5 Singles',exact:true})).toBeVisible()
 await dialog.getByRole('button',{name:'← Event',exact:true}).click()
 await expect(opener).toBeFocused()
})
test('tournament browse return focuses the exact reordered division and event',async({page},info)=>{
 await page.setViewportSize({width:390,height:720})
 const dialog=await open(page,'browse-return')
 await page.addStyleTag({content:':root{font-size:22px!important}'})
 const search=dialog.getByRole('searchbox',{name:'Find a tournament'})
 const event=dialog.getByRole('button',{name:'Open tournament Northside Open',exact:true})
 const division=dialog.getByRole('button',{name:'Open division 4.0 Doubles',exact:true})
 await expect(event).toBeVisible()
 await page.screenshot({path:info.outputPath('tournaments-directory.png')})
 await search.fill('Open')
 await dialog.getByRole('button',{name:'Search',exact:true}).click()
 await expect(event).toHaveAttribute('data-tournament-open','5')
 await event.click()
 await expect(division).toHaveAttribute('data-tournament-division','5')
 await division.click()
 await expect(dialog.getByRole('button',{name:'Draw',exact:true})).toBeVisible()
 await change(page,{reorderCards:true})
 await dialog.getByRole('button',{name:'← Event',exact:true}).click()
 await expect(division).toHaveAttribute('data-tournament-division','6')
 await expect(division).toBeFocused()
 await expect(division).toBeInViewport({ratio:1})

 await dialog.getByRole('button',{name:'← Tournaments',exact:true}).click()
 await expect(event).toHaveAttribute('data-tournament-open','6')
 await expect(event).toBeFocused()
 await expect(event).toBeInViewport({ratio:1})
 await expect(search).toHaveValue('Open')
 expect(await dialog.evaluate(el=>el.scrollTop)).toBeGreaterThan(0)
 await bounded(page)
 await dialog.getByRole('button',{name:'Clear search',exact:true}).click()
 await expect(search).toHaveValue('')
 await expect(event).toBeVisible()
 await dialog.getByRole('button',{name:'← Competitions',exact:true}).click()
 await expect(page.getByRole('button',{name:'Browse tournaments →',exact:true})).toBeFocused()
})
for(const width of [320,390]){
 test('published event, division, draw, schedule, results and standings at '+width+'px',async({page},info)=>{await page.setViewportSize({width,height:844});const d=await division(page);await bounded(page);const registration=d.getByRole('button',{name:'Entry & registration',exact:true});await expect(registration).toBeInViewport({ratio:1});await expect(registration).toHaveClass(/competition-entry-action/);await page.screenshot({path:info.outputPath('tournament-detail-controls.png')});await expect(d.locator('.competition-metrics>p,.competition-metrics>button')).toHaveCount(0);await d.getByRole('button',{name:'Draw',exact:true}).click();await expect(d).toContainText('Jordan Serve');await expect(d.getByRole('heading',{name:'Round 1',exact:true})).toBeInViewport();await expect(d.locator('.tournament-draw-match .competition-opponents').first()).toBeInViewport();await page.screenshot({path:info.outputPath('tournament-draw.png')});await d.getByRole('button',{name:'Schedule',exact:true}).click();await expect(d).toContainText('America/Chicago');await expect(registration).toHaveClass(/competition-entry-compact/);await expect(registration).toBeInViewport({ratio:1});await expect(d.locator('.competition-entry-action')).toHaveCount(0);const days=d.locator('.competition-match-groups .competition-match-group');await expect(days.locator('h4')).toHaveText(['Saturday, November 14, 2026','Sunday, November 15, 2026']);await expect(days.first().locator('h4')).toBeInViewport();const firstDate=days.first().locator('.competition-fixture');await expect(firstDate.locator('.fixture-schedule')).toBeInViewport();await expect(firstDate.getByText('Court 2',{exact:true})).toBeVisible();await expect(firstDate.getByText('6:00 PM',{exact:true})).toBeVisible();await bounded(page);await firstDate.scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('tournaments-schedule.png')});await d.getByRole('button',{name:'Results',exact:true}).click();const recorded=d.locator('.tournament-result-card');await expect(recorded).toHaveCount(1);await expect(recorded.locator(':scope > .competition-opponents .competition-contender')).toHaveText(['Alex Ace','Casey Court']);await expect(recorded.locator('.tournament-result-state')).toHaveText('Played');const result=d.locator('.tournament-match-card .competition-outcome');await expect(d.getByLabel('Player or team name',{exact:true})).toBeHidden();await expect(result).toBeInViewport();await expect(result.locator('[data-recorded-winner]')).toHaveText('Alex Ace');await expect(result.locator('.competition-outcome-score dd')).toHaveText('6-4 6-3');await result.scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('tournament-result-outcome.png')});await expect(d).not.toContainText('Jordan Serve');await d.getByRole('button',{name:'Standings',exact:true}).click();await expect(d.locator('.standing-record')).toHaveText('1 W · 0 L');await expect(d.locator('.standing-metric')).toContainText('100%');await page.screenshot({path:info.outputPath('tournaments-standings.png')});await d.getByRole('button',{name:'← Event',exact:true}).click();await expect(d.getByRole('button',{name:/^Open division/})).toBeVisible();await d.getByRole('button',{name:'← Tournaments',exact:true}).click();await expect(d.getByLabel('Find a tournament')).toBeVisible();await d.getByRole('button',{name:'← Competitions',exact:true}).click();await expect(page.getByRole('dialog',{name:'Competitions',exact:true})).toBeVisible()})
 test('long names and larger text stay within the phone at '+width+'px',async({page},info)=>{await page.setViewportSize({width,height:844});const d=await division(page,'long');await page.addStyleTag({content:':root{font-size:22px!important}'});for(const tab of ['Draw','Schedule','Results','Standings']){await d.getByRole('button',{name:tab,exact:true}).click();await bounded(page)}await page.screenshot({path:info.outputPath('tournaments-large-text.png')})})
}
test('tournament search lets players edit or broaden an empty result in place',async({page},info)=>{
 await page.setViewportSize({width:320,height:720})
 const dialog=await open(page)
 await page.addStyleTag({content:':root{font-size:22px!important}'})
 const search=dialog.getByRole('searchbox',{name:'Find a tournament',exact:true})
 await search.fill('nothing');await dialog.getByRole('button',{name:'Search',exact:true}).click()
 await expect(dialog.getByRole('heading',{name:'No tournaments found',exact:true})).toBeFocused()
 const title=dialog.getByRole('heading',{name:'Tournaments',exact:true})
 const titleFits=()=>title.evaluate(el=>el.getBoundingClientRect().height<=Number.parseFloat(getComputedStyle(el).lineHeight)+1)
 expect(await titleFits()).toBe(true)
 const largerText=await page.addStyleTag({content:':root{font-size:28px!important}'})
 expect(await titleFits()).toBe(true)
 await largerText.evaluate(el=>{el.parentNode?.removeChild(el)})
 await expect(dialog.getByRole('button',{name:'Clear search',exact:true})).toHaveCount(0)
 await dialog.getByRole('button',{name:'Edit search',exact:true}).click()
 await expect(search).toBeFocused();await expect(search).toHaveValue('nothing')
 expect(await search.evaluate(el=>[(el as HTMLInputElement).selectionStart,(el as HTMLInputElement).selectionEnd])).toEqual([0,7])
 await bounded(page);await page.screenshot({path:info.outputPath('tournament-search-empty.png')})
 await dialog.getByRole('button',{name:'Show all tournaments',exact:true}).click()
 await expect(dialog.getByText('1 tournament shown',{exact:true})).toBeFocused()
 await expect(search).toHaveValue('')
 await expect(dialog.getByRole('button',{name:'Open tournament Northside Open',exact:true})).toBeVisible()
})
test('offline refresh clears old draw and then recovers',async({page},info)=>{
 await page.setViewportSize({width:320,height:844})
 const d=await division(page)
 await page.addStyleTag({content:':root{font-size:22px!important}'})
 await d.getByRole('button',{name:'Schedule',exact:true}).click()
 await d.locator('.schedule-filters>summary').click()
 await d.getByLabel('Match court',{exact:true}).selectOption('2')
 await d.getByRole('button',{name:'Apply filters',exact:true}).click()
 await change(page,{offline:true})
 await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click()
 const alert=d.getByRole('alert'),retry=alert.getByRole('button',{name:'Try again',exact:true})
 await expect(alert).toContainText('Couldn’t load')
 await expect(alert).toBeFocused()
 await expect(d.locator('.competition-fixture,.competition-empty')).toHaveCount(0)
 await expect(d).not.toContainText('Alex Ace')
 await expect(retry).toBeVisible()
 await page.keyboard.press('Tab');await expect(retry).toBeFocused()
 expect(await d.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 await alert.screenshot({path:info.outputPath('tournament-retry-large-text.png')})
 const oldRetry=await retry.elementHandle(),before=await requestCount(page)
 await change(page,{offline:false,delay:true})
 await retry.click()
 await expect(d.getByRole('status')).toContainText('Loading published tournaments')
 await expect(d.getByRole('button',{name:'Try again',exact:true})).toHaveCount(0)
 expect(await requestCount(page)).toBe(before+1)
 await oldRetry!.evaluate(el=>(el as HTMLButtonElement).click())
 expect(await requestCount(page)).toBe(before+1)
 await change(page,{delay:false})
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{release:()=>void}}}).tournamentFixture.state.release())
 await expect(d.getByRole('alert')).toHaveCount(0)
 await expect(d.getByRole('button',{name:'Draw',exact:true})).toBeVisible()
 await expect(d.getByLabel('Match court',{exact:true})).toHaveValue('2')
 await expect(d.locator('.competition-fixture')).toHaveCount(1)
 await expect(d).toContainText('Court 2')
 await oldRetry!.evaluate(el=>(el as HTMLButtonElement).click())
 expect(await requestCount(page)).toBe(before+1)
})
test('account changes cannot expose a late tournament response',async({page})=>{const d=await open(page);await change(page,{delay:true});await d.getByRole('button',{name:/^Open tournament/}).click();await change(page,{owner:'other'});await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{release:()=>void}}}).tournamentFixture.state.release());await expect(d.getByRole('alert')).toBeVisible();await expect(d).not.toContainText('4.0 Doubles')})
test('parent disposal closes nested tournaments and ignores late replies',async({page})=>{const d=await open(page);await change(page,{delay:true});await d.getByRole('button',{name:/^Open tournament/}).click();await page.evaluate(()=>(window as unknown as {tournamentFixture:{dispose:()=>void}}).tournamentFixture.dispose());await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{release:()=>void}}}).tournamentFixture.state.release());await expect(page.getByRole('dialog')).toHaveCount(0)})
test('empty events and bounded draws do not imply a complete zero-score event',async({page})=>{let d=await open(page,'empty');await expect(d).toContainText('No public tournaments found');d=await division(page,'limited');await expect(d).toContainText('No partial standings');await expect(d.locator('.competition-metrics')).toHaveCount(0);await d.getByRole('button',{name:'Draw',exact:true}).click();await expect(d).toContainText('No partial standings');await expect(d.locator('.competition-fixture')).toHaveCount(0)})
test('device back preserves the selected event before returning to leagues',async({page})=>{const d=await division(page);const back=()=>page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back());await back();await expect(d.getByRole('button',{name:/^Open division/})).toBeVisible();await back();await expect(d.getByLabel('Find a tournament')).toBeVisible();await back();await expect(page.getByRole('dialog',{name:'Competitions',exact:true})).toBeVisible()})

for(const width of [320,390]){
 test('find published matches locally by player, day and court at '+width+'px',async({page},info)=>{
  await page.setViewportSize({width,height:844});const d=await division(page);await d.getByRole('button',{name:'Schedule',exact:true}).click()
  const calls=()=>page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{calls:number}}}).tournamentFixture.state.calls),before=await calls()
  const filters=d.locator('.schedule-filters > summary')
  await expect(filters).toHaveText('Filter schedule')
  await expect(d.getByLabel('Match court',{exact:true})).toBeHidden()
  await expect(d.locator('.competition-fixture .fixture-schedule').first()).toBeInViewport()
  await filters.click()
  await d.getByLabel('Player or team name',{exact:true}).fill('Jordan');await d.getByRole('button',{name:'Apply filters',exact:true}).click();await expect(d.locator('[data-tournament-filter-status]')).toContainText('1 of 2 matches');await expect(d.locator('.competition-fixture')).toHaveCount(1);await expect(d.locator('.competition-fixture')).toContainText('Jordan Serve');await expect(d.locator('.competition-match-groups h4')).toHaveText('Sunday, November 15, 2026')
  await d.getByLabel('Match day',{exact:true}).selectOption('2026-11-14');await d.getByRole('button',{name:'Apply filters',exact:true}).click();await expect(d).toContainText('No matches fit these filters');await expect(d.locator('.competition-fixture')).toHaveCount(0)
  await d.locator('.competition-empty').getByRole('button',{name:'Show all matches',exact:true}).click()
  await expect(d.locator('[data-tournament-filter-status]')).toBeFocused()
  await expect(d.locator('[data-tournament-filter-status]')).toBeInViewport()
  await expect(d.locator('.competition-fixture')).toHaveCount(2)
  await expect(d.getByLabel('Match court',{exact:true})).toBeHidden()
  await filters.click();await d.getByLabel('Match day',{exact:true}).selectOption('2026-11-14');await d.getByLabel('Match court',{exact:true}).selectOption('2');await d.getByRole('button',{name:'Apply filters',exact:true}).click();await expect(d.locator('.competition-fixture')).toHaveCount(1);expect(await calls()).toBe(before)
  await page.addStyleTag({content:':root{font-size:22px!important}'});await bounded(page);await page.screenshot({path:info.outputPath('tournament-match-finder.png')})
  await expect(filters).toContainText('2 active')
  await filters.click()
  await expect(d.getByLabel('Match court',{exact:true})).toBeHidden()
  await expect(d.locator('.competition-fixture')).toHaveCount(1)
  await d.getByRole('button',{name:'Results',exact:true}).click()
  const resultFilters=d.locator('.results-filters > summary')
  await expect(resultFilters).toHaveText('Filter results')
  await resultFilters.click()
  await d.getByLabel('Player or team name',{exact:true}).fill('Jordan')
  await d.getByRole('button',{name:'Apply filters',exact:true}).click()
  await expect(resultFilters).toContainText('1 active')
  await expect(d.locator('.competition-fixture')).toHaveCount(0)
  await d.locator('.competition-empty').getByRole('button',{name:'Show all results',exact:true}).click()
  await expect(d.getByLabel('Player or team name',{exact:true})).toBeHidden()
  await expect(d.locator('.competition-fixture')).toHaveCount(1)
  expect(await calls()).toBe(before)
 })
 test('match filters preserve refresh and tabs then reset for a newly opened division at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:844});const d=await division(page);await d.getByRole('button',{name:'Schedule',exact:true}).click();await d.locator('.schedule-filters > summary').click();await d.getByLabel('Match day',{exact:true}).selectOption('2026-11-14');await d.getByRole('button',{name:'Apply filters',exact:true}).click();await expect(d.locator('.competition-fixture')).toHaveCount(1)
  await d.getByRole('button',{name:'Draw',exact:true}).click();await expect(d.locator('.competition-fixture')).toHaveCount(2)
  const drawFilter=d.locator('.draw-filters > summary'),round=d.getByLabel('Round',{exact:true}),calls=await requestCount(page)
  await expect(round).toBeHidden();await drawFilter.click();await round.selectOption('Round 2');await d.getByRole('button',{name:'Apply filters',exact:true}).click()
  await expect(drawFilter).toContainText('1 active');await expect(d.getByRole('heading',{name:'Round 2',exact:true})).toBeVisible();await expect(d.getByRole('heading',{name:'Round 1',exact:true})).toHaveCount(0)
  await expect(d.locator('.competition-fixture')).toContainText('Court 1');expect(await requestCount(page)).toBe(calls)
  await d.getByRole('button',{name:'Schedule',exact:true}).click();await expect(d.getByLabel('Match day',{exact:true})).toHaveValue('2026-11-14');await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(d.locator('.competition-fixture')).toHaveCount(1);await expect(d.getByLabel('Match day',{exact:true})).toHaveValue('2026-11-14')
  await d.getByRole('button',{name:'Draw',exact:true}).click();await expect(round).toHaveValue('Round 2');await d.getByRole('button',{name:'Clear filters',exact:true}).click();await expect(round).toBeHidden();await expect(d.locator('.competition-match-groups .competition-match-group')).toHaveCount(2)
  await d.getByRole('button',{name:'← Event',exact:true}).click();await d.getByRole('button',{name:/^Open division/}).click();await d.getByRole('button',{name:'Schedule',exact:true}).click();await expect(d.getByLabel('Match day',{exact:true})).toHaveValue('');await expect(d.locator('.competition-fixture')).toHaveCount(2)
 })
}

for(const width of [320,390]){
 test('standings open exact entrant evidence and return with focus at '+width+'px',async({page},info)=>{
  await page.setViewportSize({width,height:844});const d=await division(page);await d.getByRole('button',{name:'Schedule',exact:true}).click();await d.locator('.schedule-filters > summary').click();await d.getByLabel('Match day',{exact:true}).selectOption('2026-11-14');await d.getByRole('button',{name:'Apply filters',exact:true}).click();await d.getByRole('button',{name:'Standings',exact:true}).click()
  const calls=()=>page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{calls:number}}}).tournamentFixture.state.calls),before=await calls()
  const opener=d.getByRole('button',{name:'View matches for Alex Ace',exact:true}),summary=d.getByRole('heading',{name:'Alex Ace',exact:true});await opener.click();await expect(summary).toBeFocused();await expect(d.locator('.competition-fixture')).toHaveCount(2);await expect(d).toContainText('Awaiting results · 1');await expect(d).toContainText('Recorded results · 1');await expect(d).toContainText('6-4 6-3');await expect(d).toContainText('Court 1');await bounded(page);await page.screenshot({path:info.outputPath('tournament-entrant-matches.png')})
  const history=d.getByRole('navigation',{name:'Tournament match history'}),results=d.locator('[data-competition-history-section="results"]')
  await history.getByRole('button',{name:'Results 1',exact:true}).click();await expect(results.locator(':scope > h4')).toBeFocused();expect(await inSheet(results.locator(':scope > h4'))).toBe(true)
  await results.getByRole('button',{name:'Back to summary ↑',exact:true}).click();await expect(summary).toBeFocused();await expect(summary).toBeInViewport()
  await history.getByRole('button',{name:'Awaiting results 1',exact:true}).click();const schedule=d.getByRole('heading',{name:'Awaiting results · 1',exact:true});await expect(schedule).toBeFocused();expect(await inSheet(schedule)).toBe(true)
  await d.getByRole('button',{name:'← Standings',exact:true}).click();await expect(opener).toBeFocused();expect(await calls()).toBe(before);await d.getByRole('button',{name:'Schedule',exact:true}).click();await expect(d.getByLabel('Match day',{exact:true})).toHaveValue('2026-11-14');await expect(d.locator('.competition-fixture')).toHaveCount(1)
 })
 test('entrant evidence contains long names and enlarged text at '+width+'px',async({page},info)=>{
  await page.setViewportSize({width,height:844});const d=await division(page,'long');await d.getByRole('button',{name:'Standings',exact:true}).click();await d.locator('[data-tournament-entrant]').click();await page.addStyleTag({content:':root{font-size:22px!important}'});await bounded(page);await expect(d.locator('.competition-fixture')).toHaveCount(2);const jump=d.getByRole('button',{name:'Results 1',exact:true});await jump.scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('tournament-entrant-large-text.png')});await jump.press('Enter');await expect(d.getByRole('heading',{name:'Recorded results · 1',exact:true})).toBeFocused();await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back());await expect(d.locator('[data-tournament-entrant]')).toBeFocused();await bounded(page)
 })
}
test('entrant refresh binds by name and group then withholds a removed entry',async({page})=>{
 const d=await division(page);await d.getByRole('button',{name:'Standings',exact:true}).click();await d.getByRole('button',{name:'View matches for Alex Ace',exact:true}).click();await change(page,{prependStanding:true});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(d.getByRole('heading',{name:'Alex Ace',exact:true})).toBeVisible();await expect(d.locator('.competition-fixture')).toHaveCount(2);await d.getByRole('button',{name:'← Standings',exact:true}).click();await expect(d.getByRole('button',{name:'View matches for Alex Ace',exact:true})).toBeFocused();await d.getByRole('button',{name:'View matches for Alex Ace',exact:true}).click();await change(page,{removeEntrant:true});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(d).toContainText('Entry unavailable');await expect(d).not.toContainText('Alex Ace');await expect(d.locator('.competition-fixture')).toHaveCount(0);await d.getByRole('button',{name:'← Standings',exact:true}).click();await expect(d.getByRole('heading',{name:'Standings',exact:true})).toBeFocused()
})
test('entrant refresh clears offline evidence and closes on parent disposal',async({page})=>{
 const d=await division(page);await d.getByRole('button',{name:'Standings',exact:true}).click();await d.getByRole('button',{name:'View matches for Alex Ace',exact:true}).click();await change(page,{offline:true});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(d.getByRole('alert')).toContainText('Couldn’t load');await expect(d).not.toContainText('Alex Ace');await change(page,{offline:false});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(d.getByRole('heading',{name:'Alex Ace',exact:true})).toBeVisible();await change(page,{delay:true});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await page.evaluate(()=>(window as unknown as {tournamentFixture:{dispose:()=>void}}).tournamentFixture.dispose());await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{release:()=>void}}}).tournamentFixture.state.release());await expect(page.getByRole('dialog')).toHaveCount(0)
})

for(const width of [320,390])test('entrant history refresh retains results through reordering and a failed read at '+width+'px',async({page},info)=>{
 await page.setViewportSize({width,height:844});const d=await division(page,'entrant-history'),calls=await requestCount(page)
 await d.getByRole('button',{name:'Standings',exact:true}).click()
 const opener=d.getByRole('button',{name:'View matches for Alex Ace',exact:true})
 await opener.click()
 if(width===320)await page.addStyleTag({content:':root{font-size:22px!important}'})
 const metrics=d.locator('dl[aria-label="Published entrant standings"]').locator('dd');await expect(metrics).toHaveText(['9–0','100%','+45']);expect(await metrics.evaluateAll(values=>values.every(value=>value.getBoundingClientRect().height<=parseFloat(getComputedStyle(value).lineHeight)+1))).toBe(true)
 const jump=d.locator('[data-competition-history-jump="results"]'),heading=d.getByRole('heading',{name:'Recorded results · 9',exact:true}),refresh=d.getByRole('button',{name:'Refresh tournaments',exact:true})
 await jump.click();await expect(jump).toHaveAttribute('aria-current','location')
 expect(await inSheet(refresh)).toBe(true)
 const reading=d.locator('[data-competition-history-result="history-match-4"]'),readingHeading=reading.locator(':scope > .competition-opponents')
 await reading.evaluate(el=>{const dialog=el.closest('dialog')!,toolbar=dialog.querySelector('.competition-history-toolbar')!;dialog.scrollTop+=el.getBoundingClientRect().top-toolbar.getBoundingClientRect().bottom-16})
 await change(page,{prependStanding:true});await refresh.click()
 await expect(readingHeading).toBeFocused();await expect(jump).toHaveAttribute('aria-current','location')
 expect(await readingHeading.evaluate(el=>el.getBoundingClientRect().top>=el.closest('dialog')!.querySelector('.competition-history-toolbar')!.getBoundingClientRect().bottom)).toBe(true)
 await bounded(page);await page.screenshot({path:info.outputPath('tournament-history-refresh.png')})
 await change(page,{offline:true});await refresh.click();await expect(d.getByRole('alert')).toContainText('Couldn’t load');await expect(d.locator('.competition-fixture')).toHaveCount(0)
 await change(page,{offline:false});await d.getByRole('button',{name:'Try again',exact:true}).click();await expect(readingHeading).toBeFocused();await expect(jump).toHaveAttribute('aria-current','location')
 expect(await requestCount(page)).toBe(calls+3)
 await change(page,{historyMatchRemoved:true});await refresh.click();await expect(reading).toHaveCount(0);await expect(d.getByRole('heading',{name:'Recorded results · 8',exact:true})).toBeFocused()
 await change(page,{historyMatchRemoved:false});await refresh.click();await expect(heading).toBeFocused()
 await d.getByRole('button',{name:'← Standings',exact:true}).click();await expect(opener).toBeFocused()
 await opener.click();await expect(d.getByRole('heading',{name:'Alex Ace',exact:true})).toBeFocused();await expect(d.locator('.competition-history-jumps [aria-current]')).toHaveCount(0)
})


const requestCount=(page:Page)=>page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{calls:number}}}).tournamentFixture.state.calls)
for(const width of [320,390])test('draw round shortcuts preserve search, source focus and native Back at '+width+'px',async({page},info)=>{
 multiStepJourney(page)
 await page.setViewportSize({width,height:844})
 const d=await division(page),calls=await requestCount(page)
 await d.getByRole('button',{name:'Draw',exact:true}).click()
 const rounds=d.getByRole('group',{name:'Draw rounds',exact:true})
 await rounds.locator('[data-tournament-round="Round 2"]').click()
 await expect(d.locator('.competition-match-group h4')).toHaveText('Round 2')
 await expect(d.locator('.draw-filters')).not.toHaveAttribute('open','')
 await d.locator('.draw-filters > summary').click()
 await d.getByLabel('Player or team name',{exact:true}).fill('Jordan')
 await rounds.locator('[data-tournament-round="Round 1"]').click()
 await expect(d).toContainText('No matches fit these filters')
 await expect(d.getByLabel('Player or team name',{exact:true})).toHaveValue('Jordan')
 await rounds.locator('[data-tournament-round="Round 2"]').click()
 await expect(d.locator('.draw-filters')).not.toHaveAttribute('open','')
 const opener=d.getByRole('button',{name:/^View match for Alex Ace vs Jordan Serve/})
 await opener.scrollIntoViewIfNeeded()
 const scroll=await d.evaluate(e=>e.scrollTop)
 await opener.click()
 await expect(d.locator('[data-competition-schedule-match="r2-m1"] .competition-opponents')).toBeFocused()
 await d.getByRole('button',{name:'Back to draw',exact:true}).click()
 await expect(opener).toBeFocused()
 expect(Math.abs(await d.evaluate(e=>e.scrollTop)-scroll)).toBeLessThan(1)
 await expect(rounds.locator('[data-tournament-round="Round 2"]')).toHaveAttribute('aria-pressed','true')
 await expect(d.getByLabel('Player or team name',{exact:true})).toHaveValue('Jordan')
 await opener.click()
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back())
 await expect(opener).toBeFocused()
 expect(await requestCount(page)).toBe(calls)
 await page.addStyleTag({content:':root{font-size:22px!important}'})
 await bounded(page)
 await rounds.scrollIntoViewIfNeeded()
 await page.screenshot({path:info.outputPath('draw-round-shortcuts-large.png')})
})
test('draw match refresh clears withheld schedules and returns to the retained round',async({page})=>{
 const d=await division(page)
 await d.getByRole('button',{name:'Draw',exact:true}).click()
 await d.locator('[data-tournament-round="Round 2"]').click()
 await d.getByRole('button',{name:/^View match for Alex Ace vs Jordan Serve/}).click()
 await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click()
 await expect(d.locator('[data-competition-schedule-match="r2-m1"] .competition-opponents')).toBeFocused()
 await expect(d.getByRole('button',{name:'Back to draw',exact:true})).toHaveCount(1)
 await change(page,{withholdDraw:true})
 await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click()
 await expect(d.locator('[data-competition-schedule-match]')).toHaveCount(0)
 await expect(d.locator('[data-tournament-match-missing]')).toBeFocused()
 await d.getByRole('button',{name:'Back to draw',exact:true}).click()
 await expect(d).toContainText('No partial standings')
 await change(page,{withholdDraw:false})
 await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click()
 await expect(d.locator('[data-tournament-round="Round 2"]')).toHaveAttribute('aria-pressed','true')
 await expect(d.locator('.competition-match-group h4')).toHaveText('Round 2')
})
test('native Back from a draw match cancels a held refresh and ignores its late response',async({page})=>{
 const d=await division(page)
 await d.getByRole('button',{name:'Draw',exact:true}).click()
 await d.locator('[data-tournament-round="Round 2"]').click()
 await d.getByRole('button',{name:/^View match for Alex Ace vs Jordan Serve/}).click()
 await change(page,{delay:true})
 await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click()
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back())
 await expect(d.locator('[data-tournament-notice]')).toContainText('Refresh to load the current tournament details.')
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{release:()=>void}}}).tournamentFixture.state.release())
 await expect(d.locator('.competition-fixture')).toHaveCount(0)
 await change(page,{delay:false})
 await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click()
 await expect(d.locator('[data-tournament-round="Round 2"]')).toHaveAttribute('aria-pressed','true')
 await expect(d.locator('.competition-match-group h4')).toHaveText('Round 2')
})
const groupValue=(group:string)=>JSON.stringify(group)

for(const width of [320,390])test(`knockout draw: published connections and expanded details survive a schedule handoff at ${width}px`,async({page},info)=>{
 multiStepJourney(page);await page.setViewportSize({width,height:844})
 const d=await division(page,'bracket');await d.getByRole('button',{name:'Draw',exact:true}).click()
 await d.locator('[data-tournament-round="Round 2"]').click()
 const card=d.locator('[data-competition-draw-match="r2-m1"]'),branch=card.locator('..'),details=card.locator('[data-bracket-details]'),calls=await requestCount(page)
 await expect(branch.locator('[data-bracket-feeder]')).toHaveCount(2)
 await expect(branch.locator('[data-bracket-feeder="r1-m1"]')).toContainText('Alex Ace')
 await expect(branch.locator('[data-bracket-feeder="r1-m2"]')).toContainText('Riley Rally')
 await expect(card).toHaveAttribute('data-bracket-state','on-court');await expect(card.locator('[data-bracket-next]')).toContainText('Final')
 await revealTournamentControl(details.locator('summary'));await details.locator('summary').click();await expect(details).toHaveJSProperty('open',true)
 await expect(details).toContainText('America/Chicago');await expect(details).toContainText('Court 2')
 await page.screenshot({path:info.outputPath(`knockout-details-${width}.png`)})
 const opener=card.getByRole('button',{name:/^View match for Alex Ace vs Riley Rally/});await revealTournamentControl(opener)
 const scroll=await d.evaluate(e=>e.scrollTop);await opener.click()
 await expect(d.locator('[data-competition-schedule-match="r2-m1"] .competition-opponents')).toBeFocused()
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back())
 await expect(opener).toBeFocused();await expect(details).toHaveJSProperty('open',true)
 expect(Math.abs(await d.evaluate(e=>e.scrollTop)-scroll)).toBeLessThan(1)
 await expect(d.locator('[data-tournament-round="Round 2"]')).toHaveAttribute('aria-pressed','true')
 expect(await requestCount(page)).toBe(calls);await bounded(page)
})
for(const width of [320,390])test(`knockout draw: long doubles names, recorded winners and large text fit at ${width}px`,async({page},info)=>{
 multiStepJourney(page);await page.setViewportSize({width,height:844})
 const d=await division(page,'bracket-long');await d.getByRole('button',{name:'Draw',exact:true}).click();await page.addStyleTag({content:':root{font-size:22px!important}'})
 await d.locator('[data-tournament-round="Round 1"]').click()
 await expect(d.locator('[data-competition-draw-match]')).toHaveCount(4)
 const walkover=d.locator('[data-competition-draw-match="r1-m2"]')
 await expect(walkover.locator('[data-bracket-winner="true"]')).toContainText('Riley Rally')
 await expect(walkover.locator('.tournament-bracket-score')).toHaveText('Walkover')
 await expect(walkover).not.toContainText('6-0');await bounded(page)
 await d.locator('[data-tournament-round="Round 2"]').click();await bounded(page)
 const card=d.locator('[data-competition-draw-match="r2-m1"]')
 await revealTournamentControl(card.locator('summary'));await card.locator('summary').press('Enter');await expect(card.locator('details')).toHaveJSProperty('open',true)
 expect(await card.locator('summary').evaluate(e=>e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44)
 await bounded(page);await page.screenshot({path:info.outputPath(`knockout-large-${width}.png`)})
})
test('knockout draw: refresh replaces changed progression, retains details on retry and clears removed matches',async({page})=>{
 multiStepJourney(page)
 const d=await division(page,'bracket');await d.getByRole('button',{name:'Draw',exact:true}).click();await d.locator('[data-tournament-round="Round 2"]').click()
 const card=d.locator('[data-competition-draw-match="r2-m1"]'),details=card.locator('details')
 await revealTournamentControl(details.locator('summary'));await details.locator('summary').click()
 await change(page,{bracketChanged:true});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click()
 await expect(details).toHaveJSProperty('open',true);await expect(card).toContainText('Sam Volley');await expect(card).not.toContainText('Alex Ace');await expect(card).not.toContainText('On court')
 await expect(card.locator('..').locator('[data-bracket-feeder="r1-m1"] strong')).toHaveText('Sam Volley')
 await change(page,{offline:true});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(d.locator('[data-competition-draw-match]')).toHaveCount(0)
 await change(page,{offline:false});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(details).toHaveJSProperty('open',true)
 await change(page,{bracketRemoved:true});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(card).toHaveCount(0)
 await change(page,{bracketRemoved:false});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(details).toHaveJSProperty('open',false)
 await expect(d.locator('[data-tournament-round="Round 2"]')).toHaveAttribute('aria-pressed','true')
})
async function standings(page:Page,mode='standings'){const d=await division(page,mode);await d.getByRole('button',{name:'Standings',exact:true}).click();return d}
async function inSheet(locator:ReturnType<Page['locator']>){return locator.evaluate(el=>{const host=el.closest('dialog')!,frame=host.getBoundingClientRect(),r=el.getBoundingClientRect();return r.top>=frame.top+host.clientTop&&r.bottom<=frame.top+host.clientTop+host.clientHeight})}
for(const width of [320,390]){
 test('standings finder keeps name and group separate from match filters at '+width+'px',async({page},info)=>{
  await page.setViewportSize({width,height:844});const d=await standings(page),calls=await requestCount(page);const filter=d.locator('.standings-filters'),rows=d.locator('.tournament-standings li');await expect(filter).not.toHaveAttribute('open','');await expect(rows).toHaveCount(5);await rows.first().scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('tournament-standings-rows.png')});await d.locator('.standings-filters > summary').click();await d.getByLabel('Entrant name',{exact:true}).fill('  ＡＬＥＸ  ');await d.getByRole('combobox',{name:'Standings group',exact:true}).selectOption(groupValue('Pool B'));await d.getByRole('button',{name:'Find entrants',exact:true}).click();await expect(filter.locator('summary')).toContainText('2 active');await expect(d.locator('[data-tournament-standings-status]')).toContainText('Showing 2 of 5');await expect(d.locator('[data-tournament-standings-status]')).toBeFocused();await expect(d.locator('.tournament-standings li').first()).toHaveAttribute('value','2');expect(await requestCount(page)).toBe(calls);await page.screenshot({path:info.outputPath('tournament-standings-search.png')})
  const action=d.getByRole('button',{name:'View matches for Alex Ace · Pool B',exact:true});await expect(action.locator('.standing-record')).toHaveText('0 W · 1 L');await expect(action).toHaveAccessibleDescription(/List position 2 .*0% win rate/);await action.getByText('Alex Ace',{exact:true}).click();await expect(d).toContainText('Standings · Pool B');await expect(d.locator('.competition-season-summary')).toContainText('0–1');await expect(d).toContainText('Recorded results · 1');await d.getByRole('button',{name:'← Standings',exact:true}).click();await expect(d.getByRole('button',{name:'View matches for Alex Ace · Pool B',exact:true})).toBeFocused();await expect(d.getByLabel('Entrant name',{exact:true})).toHaveValue('ＡＬＥＸ');await expect(d.getByRole('combobox',{name:'Standings group',exact:true})).toHaveValue(groupValue('Pool B'))
  await d.getByRole('button',{name:'Schedule',exact:true}).click();await d.locator('.schedule-filters > summary').click();await d.getByLabel('Match day',{exact:true}).selectOption('2026-11-14');await d.getByRole('button',{name:'Apply filters',exact:true}).click();await d.getByRole('button',{name:'Standings',exact:true}).click();await expect(d.locator('.tournament-standings li')).toHaveCount(2);await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(d.getByRole('combobox',{name:'Standings group',exact:true})).toHaveValue(groupValue('Pool B'));expect(await requestCount(page)).toBe(calls+1);await d.getByRole('button',{name:'Clear entrant filters',exact:true}).click();await expect(filter).not.toHaveAttribute('open','');await expect(rows).toHaveCount(5);await d.getByRole('button',{name:'Schedule',exact:true}).click();await expect(d.getByLabel('Match day',{exact:true})).toHaveValue('2026-11-14');expect(await requestCount(page)).toBe(calls+1)
 })
 test('group-less standings remain distinct and unplayed entrants show a dash at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:844});const d=await standings(page),calls=await requestCount(page);await d.locator('.standings-filters > summary').click();await d.getByRole('combobox',{name:'Standings group',exact:true}).selectOption(groupValue(''));await d.getByRole('button',{name:'Find entrants',exact:true}).click();await expect(d.locator('.tournament-standings li')).toHaveCount(1);await expect(d.locator('.tournament-standings li')).toContainText('Casey Court');await d.getByRole('button',{name:'Clear entrant filters',exact:true}).click();await d.locator('.standings-filters > summary').click();await d.getByLabel('Entrant name',{exact:true}).fill('Jordan');await d.getByRole('button',{name:'Find entrants',exact:true}).click();await expect(d.locator('.standing-record')).toHaveText('0 W · 0 L');await expect(d.locator('.standing-metric strong')).toHaveText('—');await expect(d.locator('.tournament-standings li')).not.toContainText('0%');await bounded(page);expect(await requestCount(page)).toBe(calls)
 })
 test('removed groups keep filters empty and never switch the selected entrant group at '+width+'px',async({page})=>{
  await page.setViewportSize({width,height:844});const d=await standings(page);await d.locator('.standings-filters > summary').click();await d.getByLabel('Entrant name',{exact:true}).fill('Alex');await d.getByRole('combobox',{name:'Standings group',exact:true}).selectOption(groupValue('Pool A'));await d.getByRole('button',{name:'Find entrants',exact:true}).click();await d.getByRole('button',{name:'View matches for Alex Ace · Pool A',exact:true}).click();await change(page,{removeGroup:true});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(d.getByRole('heading',{name:'Entry unavailable',exact:true})).toBeFocused();await expect(d.locator('.competition-season-summary')).toHaveCount(0);await d.getByRole('button',{name:'← Standings',exact:true}).click();await expect(d.getByRole('heading',{name:'Standings',exact:true})).toBeFocused();await expect(d.getByRole('combobox',{name:'Standings group',exact:true})).toHaveValue(groupValue('Pool A'));await expect(d.getByRole('option',{name:'Pool A — no longer published',exact:true})).toHaveCount(1);await expect(d.locator('.tournament-standings li')).toHaveCount(0);await expect(d.locator('[data-tournament-standings-status]')).toContainText('Showing 0 of 3');await d.locator('.competition-empty').getByRole('button',{name:'Show all entrants',exact:true}).click();await expect(d.getByRole('button',{name:'View matches for Alex Ace · Pool B',exact:true})).toBeVisible();await expect(d.getByRole('button',{name:'View matches for Alex Ace · Pool A',exact:true})).toHaveCount(0)
 })
 test('long standings names and groups stay inside enlarged phone controls at '+width+'px',async({page},info)=>{
  await page.setViewportSize({width,height:844});const d=await standings(page,'standings-long');await page.addStyleTag({content:':root{font-size:22px!important}'});await bounded(page);await d.locator('.standings-filters > summary').click();await d.getByLabel('Entrant name',{exact:true}).fill('AlexServe');await d.getByRole('button',{name:'Find entrants',exact:true}).click();await bounded(page);await d.getByRole('form',{name:'Find tournament entrants',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('tournament-standing-finder-large-text.png')});await d.getByRole('button',{name:/^View matches for AlexServe/}).click();await expect(d.locator('.competition-fixture')).toHaveCount(2);await d.getByRole('button',{name:'← Standings',exact:true}).click();await expect(d.getByLabel('Entrant name',{exact:true})).toHaveValue('AlexServe');await bounded(page)
 })
}
test('long standings return keeps the exact entrant visible after refresh reorders rows',async({page})=>{
 await page.setViewportSize({width:320,height:844});const d=await standings(page,'standings-history'),action=d.getByRole('button',{name:'View matches for Alex Ace · Pool A',exact:true});await action.scrollIntoViewIfNeeded();const before=await d.evaluate(e=>e.scrollTop);await action.click();await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back());await expect(action).toBeFocused();expect(await inSheet(action)).toBe(true);expect(Math.abs(await d.evaluate(e=>e.scrollTop)-before)).toBeLessThan(1);await action.click();const calls=await requestCount(page);await change(page,{prependStanding:true});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(d.getByRole('heading',{name:'Alex Ace',exact:true})).toBeVisible();await d.getByRole('button',{name:'← Standings',exact:true}).click();await expect(action).toBeFocused();expect(await inSheet(action)).toBe(true);expect(await d.evaluate(e=>e.scrollTop)).toBeGreaterThan(before+500);expect(await requestCount(page)).toBe(calls+1);await expect(d.locator('[data-tournament-entrant="20"]')).toHaveAccessibleName('View matches for Alex Ace · Pool A')
})
test('standings filters reset when choosing a different event division',async({page})=>{
 const d=await open(page,'standings-divisions');await d.getByRole('button',{name:/^Open tournament/}).click();await d.getByRole('button',{name:'Open division 4.0 Doubles',exact:true}).click();await d.getByRole('button',{name:'Standings',exact:true}).click();await d.locator('.standings-filters > summary').click();await d.getByLabel('Entrant name',{exact:true}).fill('Alex');await d.getByRole('combobox',{name:'Standings group',exact:true}).selectOption(groupValue('Pool A'));await d.getByRole('button',{name:'Find entrants',exact:true}).click();await d.getByRole('button',{name:'← Event',exact:true}).click();await d.getByRole('button',{name:'Open division Second flight',exact:true}).click();await d.getByRole('button',{name:'Standings',exact:true}).click();await expect(d.locator('.standings-filters')).not.toHaveAttribute('open','');await d.locator('.standings-filters > summary').click();await expect(d.getByLabel('Entrant name',{exact:true})).toHaveValue('');await expect(d.getByRole('combobox',{name:'Standings group',exact:true})).toHaveValue('');await expect(d.getByRole('option',{name:'Pool C',exact:true})).toHaveCount(1);await expect(d.getByRole('button',{name:'Clear entrant filters',exact:true})).toHaveCount(0)
})
test('standings refresh errors clear controls and recover without losing filters',async({page})=>{
 const d=await standings(page);await d.locator('.standings-filters > summary').click();await d.getByLabel('Entrant name',{exact:true}).fill('Alex');await d.getByRole('combobox',{name:'Standings group',exact:true}).selectOption(groupValue('Pool B'));await d.getByRole('button',{name:'Find entrants',exact:true}).click();await change(page,{offline:true});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(d.getByRole('alert')).toContainText('Couldn’t load');await expect(d.locator('[data-tournament-standings-finder]')).toHaveCount(0);await expect(d.locator('.tournament-standings li')).toHaveCount(0);await change(page,{offline:false});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(d.getByLabel('Entrant name',{exact:true})).toHaveValue('Alex');await expect(d.getByRole('combobox',{name:'Standings group',exact:true})).toHaveValue(groupValue('Pool B'));await change(page,{withholdDraw:true});await d.getByRole('button',{name:'Refresh tournaments',exact:true}).click();await expect(d).toContainText('No partial standings');await expect(d.locator('[data-tournament-standings-finder]')).toHaveCount(0);await expect(d.locator('.tournament-standings li')).toHaveCount(0)
})

async function entry(page:Page,mode='entry'){const d=await division(page,mode);await d.getByRole('button',{name:'Entry & registration',exact:true}).click();const e=page.getByRole('dialog',{name:'Tournament entry',exact:true});await expect(e.getByRole('heading',{name:'Tournament entry',exact:true})).toBeVisible();await expect(e.getByRole('status')).toBeEmpty();return e}
async function fillEntry(page:Page){const e=await entry(page);await e.getByLabel('Your self-rated level',{exact:true}).selectOption('4');await e.getByLabel('Partner name',{exact:true}).fill('Sam Return');await e.getByLabel('Partner self-rated level',{exact:true}).selectOption('3.5');await e.getByRole('checkbox').nth(0).check();await e.getByRole('checkbox').nth(1).check();return e}
const changePass=(page:Page,values:Record<string,unknown>)=>page.evaluate(values=>Object.assign((window as unknown as {tournamentFixture:{pass:Record<string,unknown>}}).tournamentFixture.pass,values),values)
const playerScheduleTraffic=(page:Page)=>page.evaluate(()=>{
 const f=(window as unknown as {tournamentFixture:{pass:{ackReads:number;ackWrites:string[]};state:{entryPosts:number}}}).tournamentFixture
 return {reads:f.pass.ackReads,writes:f.pass.ackWrites.length,entryWrites:f.state.entryPosts}
})
async function playerMatchCard(page:Page){
 await page.clock.setFixedTime(new Date('2026-11-14T14:00:00Z'))
 const d=await division(page,'event-pass-native')
 await d.getByRole('button',{name:'Entry & registration',exact:true}).click()
 const card=page.getByRole('dialog',{name:'My event',exact:true})
 await expect(card.getByRole('button',{name:'Review & confirm',exact:true})).toBeVisible()
 return {d,card,refresh:card.getByRole('button',{name:'Refresh entry and match details',exact:true})}
}
test('saved schedule changes: tournament player sees the recorded move on My Event and confirms from the same details',async({page},info)=>{
 await page.setViewportSize({width:320,height:844});const {card,refresh}=await playerMatchCard(page)
 const after={date:'2026-11-15',time:'10:00',endTime:'',facility:'Northside Tennis Center',status:'scheduled',court:'1',zone:'America/Chicago'}
 const entry={id:'8',changedAt:'2026-11-14T13:00:00Z',reason:'Indoor courts now available',before:{...after,time:'09:00',court:'3'},after}
 await changePass(page,{changes:{available:true,revision:'a'.repeat(32),baseline:'confirmed',comparison:entry,entries:[entry],limited:false}})
 await refresh.click();await page.addStyleTag({content:':root{font-size:22px!important}'})
 const comparison=card.locator('[data-schedule-change-comparison]')
 await expect(comparison).toContainText('9:00 AM');await expect(comparison).toContainText('10:00 AM');await expect(comparison).toContainText('Indoor courts now available')
 expect(await card.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 await expect(comparison).toHaveCSS('background-color','rgba(0, 0, 0, 0)')
 await comparison.scrollIntoViewIfNeeded();await card.screenshot({path:info.outputPath('tournament-saved-changes-320.png')})
 expect((await playerScheduleTraffic(page)).writes).toBe(0)
 await card.getByRole('button',{name:'Review & confirm',exact:true}).click()
 const ack=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await expect(ack.locator('[data-schedule-change-comparison]')).toContainText('Indoor courts now available')
 await ack.locator('[data-ack-confirm]').click();await ack.getByRole('button',{name:'Back to My Event',exact:true}).click()
 await expect(card.locator('[data-player-schedule-confirmed]')).toBeVisible();await expect(comparison).toHaveCount(0)
 expect((await playerScheduleTraffic(page)).writes).toBe(1)
})

for(const width of [320,390])test(`player match schedule: review and confirm current details at ${width}px`,async({page},info)=>{
 multiStepJourney(page);await page.setViewportSize({width,height:844})
 const {card}=await playerMatchCard(page)
 if(width===320)await page.addStyleTag({content:':root{font-size:22px!important}'})
 const notice=card.locator('[data-player-schedule-changed]'),review=card.getByRole('button',{name:'Review & confirm',exact:true})
 await expect(notice).toContainText('since your last confirmation')
 expect(await playerScheduleTraffic(page)).toEqual({reads:1,writes:0,entryWrites:0})
 expect(await card.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 expect(await notice.evaluate(e=>getComputedStyle(e).backgroundColor)).toBe('rgba(0, 0, 0, 0)')
 await review.scrollIntoViewIfNeeded()
 expect((await review.boundingBox())!.height).toBeGreaterThanOrEqual(44)
 await page.screenshot({path:info.outputPath('schedule-changed-'+width+'.png')})
 await review.click()
 const confirmation=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await expect(confirmation.locator('.schedule-ack-details')).toContainText('10:00 AM')
 await confirmation.getByRole('button',{name:'Back to My Event',exact:true}).click()
 await expect(review).toBeFocused();await expect(notice).toBeVisible()
 expect((await playerScheduleTraffic(page)).writes).toBe(0)
 await review.click()
 await confirmation.locator('[data-ack-confirm]').click()
 await expect(confirmation).toContainText('Your confirmation is saved for these details.')
 await confirmation.getByRole('button',{name:'Back to My Event',exact:true}).click()
 await expect(card.locator('[data-player-schedule-confirmed]')).toHaveText('Current schedule confirmed.')
 await expect(notice).toHaveCount(0)
 await expect(card.getByRole('button',{name:'Review confirmed schedule',exact:true})).toBeFocused()
 expect((await playerScheduleTraffic(page)).writes).toBe(1)
 expect((await playerScheduleTraffic(page)).entryWrites).toBe(0)
})

test('player match schedule: never confirmed and unavailable receipts never imply a schedule change',async({page})=>{
 multiStepJourney(page)
 const {card,refresh}=await playerMatchCard(page)
 await changePass(page,{ackSaved:''});await refresh.click()
 await expect(card.getByRole('button',{name:'Confirm schedule details',exact:true})).toBeVisible()
 await expect(card.locator('[data-player-schedule-changed]')).toHaveCount(0)
 await changePass(page,{ackFailure:true});await refresh.click()
 await expect(card.locator('[data-player-confirmation-unavailable]')).toBeVisible()
 await expect(card.locator('[data-player-schedule-confirmed]')).toHaveCount(0)
 await changePass(page,{ackFailure:false,ackMismatch:true,ackSaved:'earlier'})
 const before=(await playerScheduleTraffic(page)).reads
 await refresh.click();await expect(card.locator('[data-player-confirmation-unavailable]')).toBeVisible()
 expect((await playerScheduleTraffic(page)).reads).toBe(before+2)
 await expect(card.locator('[data-player-schedule-changed]')).toHaveCount(0)
 await changePass(page,{ackMismatch:false});await refresh.click()
 await expect(card.locator('[data-player-schedule-changed]')).toBeVisible()
 expect((await playerScheduleTraffic(page)).writes).toBe(0)
})

test('player match schedule: a change during confirmation requires a fresh explicit confirmation',async({page})=>{
 multiStepJourney(page)
 const {card}=await playerMatchCard(page)
 await card.getByRole('button',{name:'Review & confirm',exact:true}).click()
 const confirmation=page.getByRole('dialog',{name:'Schedule confirmations',exact:true})
 await expect(confirmation.locator('[data-ack-confirm]')).toBeVisible()
 await page.evaluate(()=>{const button=document.querySelector<HTMLButtonElement>('[data-ack-confirm]')!;Object.assign(window,{oldPlayerConfirm:()=>button.click()})})
 await changePass(page,{ackRace:true});await confirmation.locator('[data-ack-confirm]').click()
 await expect(confirmation).toContainText('The schedule changed. Review the latest details below.')
 await expect(confirmation.locator('.schedule-ack-details')).toContainText('7')
 await page.evaluate(()=>(window as unknown as {oldPlayerConfirm:()=>void}).oldPlayerConfirm())
 expect((await playerScheduleTraffic(page)).writes).toBe(1)
 await confirmation.locator('[data-ack-confirm]').click()
 await expect(confirmation).toContainText('Your confirmation is saved for these details.')
 await confirmation.getByRole('button',{name:'Back to My Event',exact:true}).click()
 await expect(card.locator('[data-player-schedule-confirmed]')).toBeVisible()
 await expect(card.getByRole('region',{name:'Next match',exact:true})).toContainText('Court 7')
 expect((await playerScheduleTraffic(page)).writes).toBe(2)
})

test('player match schedule: directions and calendar recheck changed venue and month without manual refresh',async({page})=>{
 multiStepJourney(page)
 const {card,refresh}=await playerMatchCard(page),opened:string[]=[]
 await page.exposeFunction('recordCurrentVenue',(url:string)=>opened.push(url))
 await page.evaluate(()=>{window.open=url=>{(window as unknown as {recordCurrentVenue:(url:string)=>void}).recordCurrentVenue(String(url));return null}})
 const maps=card.getByRole('button',{name:'Find venue in Apple Maps',exact:true})
 await changePass(page,{divisionVenue:'West Tennis Club',divisionAddress:'59 Rally Lane, Suite A & B',court:'8'})
 await maps.click();await expect.poll(()=>opened.length).toBe(1)
 expect(new URL(opened[0]).searchParams.get('q')).toBe('59 Rally Lane, Suite A & B')
 await expect(card).toContainText('Court 8')
 await changePass(page,{divisionAddress:''});await maps.click()
 await expect(card.locator('[data-event-action-status]')).toContainText('current venue address is not available')
 await expect(maps).toHaveCount(0);expect(opened.length).toBe(1)
 await changePass(page,{divisionAddress:'59 Rally Lane'});await refresh.click()
 await expect(maps).toBeVisible()
 await changePass(page,{drawUnavailable:true});await maps.click()
 await expect(card.locator('[data-event-action-status]')).toContainText('Couldn’t verify the latest match details')
 await expect(card.locator('[data-player-schedule-confirmed],[data-player-schedule-changed]')).toHaveCount(0)
 await expect(card.getByRole('button',{name:'Check confirmation',exact:true})).toBeVisible()
 expect(opened.length).toBe(1)
 await changePass(page,{drawUnavailable:false})
 await changePass(page,{date:'2026-12-15',time:'13:15'})
 await card.getByRole('button',{name:'View in Calendar',exact:true}).click()
 const calendar=page.getByRole('dialog',{name:'Your calendar',exact:true})
 await expect(calendar).toContainText('Match schedule updated')
 await expect(calendar.locator('.cal-event-panel')).toContainText('Tue, Dec 15, 2026')
 await expect(calendar.locator('.cal-event-panel')).toContainText('1:15 PM')
 await expect(calendar.locator('.cal-event-panel')).toContainText('Court 8')
 await calendar.getByRole('button',{name:'Back to My Event',exact:true}).click()
 await expect(card.getByRole('region',{name:'Next match',exact:true})).toContainText('December 15, 2026')
 expect(await page.evaluate(()=>{
  const {calendarReads,calendarWrites}=(window as unknown as {tournamentFixture:{pass:{calendarReads:number;calendarWrites:number}}}).tournamentFixture.pass
  return {calendarReads,calendarWrites}
 })).toEqual({calendarReads:1,calendarWrites:0})
 await changePass(page,{entry:'awaiting-draw'});await maps.click()
 await expect(page.getByRole('dialog',{name:'Tournament entry',exact:true})).toContainText('awaiting draw placement')
 expect(opened.length).toBe(1);expect((await playerScheduleTraffic(page)).writes).toBe(0)
})

test('player match schedule: late reads after Back or an account switch cannot open stale actions',async({page})=>{
 multiStepJourney(page)
 const {d,card}=await playerMatchCard(page),opened:string[]=[]
 await page.exposeFunction('recordLateVenue',(url:string)=>opened.push(url))
 await page.evaluate(()=>{window.open=url=>{(window as unknown as {recordLateVenue:(url:string)=>void}).recordLateVenue(String(url));return null}})
 const calendar=card.getByRole('button',{name:'View in Calendar',exact:true})
 await change(page,{delay:true});const before=await requestCount(page)
 await calendar.click();await expect.poll(()=>requestCount(page)).toBe(before+1)
 await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-event-calendar]')?.click())
 expect(await requestCount(page)).toBe(before+1)
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back())
 await change(page,{delay:false})
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{release:()=>void}}}).tournamentFixture.state.release())
 await expect(card).toHaveCount(0);await expect(page.getByRole('dialog',{name:'Your calendar',exact:true})).toHaveCount(0)
 await d.getByRole('button',{name:'Entry & registration',exact:true}).click()
 await expect(card.getByRole('button',{name:'Review & confirm',exact:true})).toBeVisible()
 await change(page,{delay:true})
 const maps=card.getByRole('button',{name:'Find venue in Apple Maps',exact:true}),count=await requestCount(page)
 await maps.click();await expect.poll(()=>requestCount(page)).toBe(count+1)
 await change(page,{delay:false,owner:'20000000-0000-4000-8000-000000000099'})
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{release:()=>void}}}).tournamentFixture.state.release())
 await expect(card.locator('[data-event-action-status]')).toContainText('Couldn’t verify the latest match details')
 expect(opened.length).toBe(0);expect((await playerScheduleTraffic(page)).writes).toBe(0)
 await change(page,{owner:tournamentOwner});await changePass(page,{ackDelay:true})
 const receipts=(await playerScheduleTraffic(page)).reads
 await maps.click();await expect.poll(async()=>(await playerScheduleTraffic(page)).reads).toBe(receipts+1)
 await change(page,{owner:'20000000-0000-4000-8000-000000000099'});await changePass(page,{ackDelay:false})
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{pass:{ackRelease:()=>void}}}).tournamentFixture.pass.ackRelease())
 await expect(card.locator('[data-event-action-status]')).toContainText('Couldn’t verify the latest match details')
 expect(opened.length).toBe(0);expect((await playerScheduleTraffic(page)).writes).toBe(0)
})
test('My event court status refreshes from called to on court and explains unavailable reads',async({page},info)=>{
 await page.setViewportSize({width:320,height:844})
 await page.clock.setFixedTime(new Date('2026-11-14T14:00:00Z'))
 const divisionView=await division(page,'event-pass')
 await page.evaluate(()=>Object.assign((window as unknown as {tournamentFixture:{pass:Record<string,unknown>}}).tournamentFixture.pass,{courtStatusAvailable:true,courtStatus:'called'}))
 await divisionView.getByRole('button',{name:'Entry & registration',exact:true}).click()
 const pass=page.getByRole('dialog',{name:'My event',exact:true}),status=pass.locator('[data-player-court-status]')
 await expect(status).toHaveText('Called to court')
 await page.evaluate(()=>{(window as unknown as {tournamentFixture:{pass:{courtStatus:string}}}).tournamentFixture.pass.courtStatus='on_court'})
 await pass.getByRole('button',{name:'Refresh entry and match details',exact:true}).click();await expect(status).toHaveText('On court')
 expect(await pass.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
 await pass.screenshot({path:info.outputPath('player-on-court.png')})
 await page.evaluate(()=>{(window as unknown as {tournamentFixture:{pass:{courtStatusAvailable:boolean}}}).tournamentFixture.pass.courtStatusAvailable=false})
 await pass.getByRole('button',{name:'Refresh entry and match details',exact:true}).click();await expect(status).toHaveText('Court status unavailable')
 await expect(pass.getByRole('region',{name:'Next match',exact:true})).toContainText('Court 1')
})
test('My event shows the confirmed team’s next match and refreshes the exact assignment',async({page},info)=>{
 await page.setViewportSize({width:320,height:844})
 await page.clock.setFixedTime(new Date('2026-11-14T14:00:00Z'))
 const divisionView=await division(page,'event-pass')
 const opener=divisionView.getByRole('button',{name:'Entry & registration',exact:true})
 await expect(opener).toHaveAccessibleDescription('Enter this division or open My event.')
 const before=await requestCount(page)
 await opener.click()
 const pass=page.getByRole('dialog',{name:'My event',exact:true})
 await page.addStyleTag({content:':root{font-size:22px!important}'})
 await expect(pass.getByRole('heading',{name:'My event',exact:true})).toBeFocused()
 await expect(pass).toContainText('Alex Serve / Sam Return')
 const next=pass.getByRole('region',{name:'Next match',exact:true})
 await expect(next).toContainText('vs Jordan Serve')
 await expect(next).toContainText('10:00 AM')
 await expect(next).toContainText('Court 1')
 await expect(next).toContainText('November 15, 2026')
 await expect(next).toContainText('America/Chicago')
 await expect(next).toContainText('Northside Tennis Center')
 const results=pass.getByRole('region',{name:'Your results',exact:true})
 await expect(results.getByRole('listitem')).toHaveCount(1)
 await expect(results).toContainText('Win')
 await expect(results).toContainText('6-4 6-3')
 await expect(results.locator('.tournament-result-opponent')).toHaveText('OpponentCasey Court')
 await expect(results.getByRole('term')).toHaveText('Score')
 await expect(results.getByRole('definition')).toHaveText('6-4 6-3')
 await results.scrollIntoViewIfNeeded()
 expect(await results.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 await results.screenshot({path:info.outputPath('tournament-my-results.png')})
 await expect(pass).not.toContainText('Unrelated Player')
 expect(await requestCount(page)).toBe(before+2)
 expect(await pass.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 await page.screenshot({path:info.outputPath('tournament-my-event.png')})
 const refresh=pass.getByRole('button',{name:'Refresh entry and match details',exact:true})
 await changePass(page,{court:'7',time:'12:30'})
 await refresh.click()
 await expect(next).toContainText('Court 7')
 await expect(next).toContainText('12:30 PM')
 await changePass(page,{drawUnavailable:true})
 await refresh.click()
 await expect(pass).toContainText('Your draw details are unavailable')
 await expect(pass).toContainText('Approved · in the draw')
 await expect(next).toHaveCount(0)
 await changePass(page,{drawUnavailable:false})
 await refresh.click()
 await expect(next).toContainText('Court 7')
 await page.clock.setFixedTime(new Date('2026-11-15T18:31:00Z'))
 await refresh.click()
 await expect(next).toContainText('The published start has passed.')
 await expect(next).not.toContainText('Court 7')
 await expect(next.getByRole('button',{name:'View in Calendar',exact:true})).toHaveCount(0)
 await expect(next.getByRole('button',{name:'Find venue in Apple Maps',exact:true})).toHaveCount(0)
 await pass.getByRole('button',{name:'← Division',exact:true}).click()
 await expect(opener).toBeFocused()
})
test('My event opens the published address for the current division in Apple Maps',async({page},info)=>{
 await page.setViewportSize({width:320,height:844})
 await page.clock.setFixedTime(new Date('2026-11-14T14:00:00Z'))
 const divisionView=await division(page,'event-pass')
 await divisionView.getByRole('button',{name:'Entry & registration',exact:true}).click()
 const pass=page.getByRole('dialog',{name:'My event',exact:true})
 const next=pass.getByRole('region',{name:'Next match',exact:true})
 const maps=next.getByRole('button',{name:'Find venue in Apple Maps',exact:true})
 const refresh=pass.getByRole('button',{name:'Refresh entry and match details',exact:true})
 await expect(next).toContainText('123 Center Court')
 const before=await requestCount(page)
 await page.evaluate(()=>{window.open=()=>{throw Error('Synthetic browser failure')}})
 await maps.click()
 await expect(next.getByRole('status')).toHaveText('Couldn’t open Apple Maps. Try again.')
 await expect(maps).toBeEnabled()

 const opened:string[]=[]
 await page.exposeFunction('recordEventVenue',(url:string)=>opened.push(url))
 await page.evaluate(()=>{
  const record=(window as unknown as {recordEventVenue:(url:string)=>void}).recordEventVenue
  window.open=url=>{record(String(url));return null}
 })
 await maps.click()
 await expect.poll(()=>opened.length).toBe(1)
 expect(new URL(opened[0]).origin).toBe('https://maps.apple.com')
 expect([...new URL(opened[0]).searchParams]).toEqual([['q','123 Center Court']])
 await expect(next.getByRole('status')).toBeEmpty()
 expect(await requestCount(page)).toBe(before+4)

 await changePass(page,{divisionVenue:'West Tennis Club'})
 await refresh.click()
 await expect(next).toContainText('West Tennis Club')
 await expect(next).not.toContainText('123 Center Court')
 await expect(maps).toHaveCount(0)

 await changePass(page,{divisionAddress:'59 Rally Lane, Suite A & B'})
 await refresh.click()
 await expect(next).toContainText('59 Rally Lane, Suite A & B')
 await page.addStyleTag({content:':root{font-size:22px!important}'})
 await maps.scrollIntoViewIfNeeded()
 expect(await pass.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 await page.screenshot({path:info.outputPath('tournament-my-event-venue.png')})
 await maps.click()
 await expect.poll(()=>opened.length).toBe(2)
 expect([...new URL(opened[1]).searchParams]).toEqual([['q','59 Rally Lane, Suite A & B']])
})
test('My event waits for the earlier knockout round and requires a confirmed draw entry',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-11-14T14:00:00Z'))
 const divisionView=await division(page,'event-pass')
 await changePass(page,{knockout:true,court:'',time:''})
 await divisionView.getByRole('button',{name:'Entry & registration',exact:true}).click()
 const pass=page.getByRole('dialog',{name:'My event',exact:true})
 const next=pass.getByRole('region',{name:'Next match',exact:true})
 await expect(next).toContainText('vs Jordan Serve')
 await expect(next).toContainText('Court to be confirmed')
 await expect(next).not.toContainText('Court 9')
 await expect(next.getByRole('button',{name:'View in Calendar',exact:true})).toHaveCount(0)
 await changePass(page,{entry:'awaiting-draw'})
 const before=await requestCount(page)
 await pass.getByRole('button',{name:'Refresh entry and match details',exact:true}).click()
 const entry=page.getByRole('dialog',{name:'Tournament entry',exact:true})
 await expect(entry).toContainText('Approved · awaiting draw placement')
 await expect(next).toHaveCount(0)
 expect(await requestCount(page)).toBe(before+1)
})
test('My event opens the exact calendar match and rechecks a moved date on return',async({page},info)=>{
 await page.setViewportSize({width:320,height:844})
 await page.clock.setFixedTime(new Date('2026-11-14T14:00:00Z'))
 const divisionView=await division(page,'event-pass')
 await divisionView.getByRole('button',{name:'Entry & registration',exact:true}).click()
 const event=page.getByRole('dialog',{name:'My event',exact:true})
 const open=event.getByRole('button',{name:'View in Calendar',exact:true})
 const calendar=page.getByRole('dialog',{name:'Your calendar',exact:true})
 const back=calendar.getByRole('button',{name:'Back to My Event',exact:true})
 const detail=calendar.locator('.cal-event-panel')
 await expect(open).toBeVisible()
 await open.click()
 await expect(calendar.getByRole('heading',{name:'Your availability',exact:true})).toBeFocused()
 await expect(detail).toContainText('4.0 Doubles: vs Jordan Serve')
 await expect(detail).toContainText('Court 1')
 await expect(detail).not.toContainText('Someone Else')
 await expect(calendar.getByRole('button',{name:'View tournament draw',exact:true})).toHaveCount(0)
 expect(await calendar.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
 await page.screenshot({path:info.outputPath('tournament-match-in-calendar.png')})
 await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back())
 await expect(calendar).toHaveCount(0)
 await expect(open).toBeFocused()

 await changePass(page,{date:'2026-11-19',time:'13:15',court:'7'})
 await open.press('Enter')
 await expect(calendar).toContainText('Match schedule updated')
 await expect(detail).toContainText('Thu, Nov 19, 2026')
 await expect(detail).toContainText('1:15 PM')
 await expect(detail).toContainText('Court 7')
 await back.click()
 await expect(event.getByRole('heading',{name:'My event',exact:true})).toBeFocused()
 await expect(event.getByRole('region',{name:'Next match',exact:true})).toContainText('November 19, 2026')
 await changePass(page,{calendarMissing:true})
 await open.click()
 await expect(calendar.getByRole('status').filter({hasText:'This match moved or is no longer on your calendar.'})).toBeVisible()
 await expect(detail).toHaveCount(0)
 await back.click()
 await expect(event).toBeVisible()
 expect(await page.evaluate(()=>{
  const {calendarReads,calendarWrites}=(window as unknown as {tournamentFixture:{pass:{calendarReads:number;calendarWrites:number}}}).tournamentFixture.pass
  return {calendarReads,calendarWrites}
 })).toEqual({calendarReads:3,calendarWrites:0})
})
test('tournament entry explains the deadline and required player details before the form',async({page},info)=>{
 await page.setViewportSize({width:320,height:844})
 const e=await entry(page)
 await page.addStyleTag({content:':root{font-size:22px!important}'})
 await expect(e.getByRole('heading',{name:'Tournament entry',exact:true})).toBeFocused()
 await expect(e.locator('.entry-hero')).toContainText('Northside Open')
 await expect(e.locator('.entry-hero')).toContainText('4.0 Doubles')
 const checklist=e.getByRole('region',{name:'Before you enter',exact:true})
 await expect(checklist.locator('time')).toHaveText('Friday, November 13, 2026')
 await expect(checklist.locator('time')).toHaveAttribute('datetime','2026-11-13')
 await expect(checklist).toContainText('America/Chicago')
 await expect(checklist).toContainText('both self-rated levels, your partner’s name and their permission to enter')
 await expect(checklist).toContainText('The organizer reviews your request and handles any fees.')
 await expect(e.locator('.tournament-entry-checklist + form')).toBeVisible()
 expect(await e.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
 await page.screenshot({path:info.outputPath('tournament-entry-checklist.png')})

 const singles=await entry(page,'entry-singles')
 const singlesChecklist=singles.getByRole('region',{name:'Before you enter',exact:true})
 await expect(singlesChecklist).toContainText('Have your self-rated level ready.')
 await expect(singlesChecklist).not.toContainText('partner')
 await expect(singles.getByLabel('Partner name',{exact:true})).toHaveCount(0)
})
for(const width of [320,390]){
 test('tournament doubles entry and saved receipt at '+width+'px',async({page},info)=>{await page.setViewportSize({width,height:844});const e=await fillEntry(page);await page.addStyleTag({content:':root{font-size:24px!important}'});await expect(e.getByRole('button',{name:'Request entry',exact:true})).toBeEnabled();expect(await e.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await e.evaluate(el=>el.scrollTop=0);await page.screenshot({path:info.outputPath('tournaments-entry-form.png')});await e.getByLabel('Partner name',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('tournaments-entry-partner.png')});await e.getByRole('button',{name:'Request entry',exact:true}).click();await expect(e).toContainText('Awaiting organizer approval');expect(await e.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);await e.locator('.entry-receipts').scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('tournaments-entry-receipt.png')});await e.getByRole('button',{name:'Refresh entry status',exact:true}).click();await expect(e).toContainText('Alex Serve / Sam Return');await expect(e.getByRole('button',{name:'Request entry',exact:true})).toHaveCount(0);await e.getByRole('button',{name:'← Division',exact:true}).click();await expect(page.getByRole('dialog',{name:'Tournaments',exact:true})).toBeVisible()})
 test('organizer reviews eligibility and approves once at '+width+'px',async({page},info)=>{await page.setViewportSize({width,height:844});const e=await entry(page,'entry-manager');await e.getByRole('button',{name:'Review app entries',exact:true}).click();await e.getByRole('button',{name:/Alex Serve/}).click();await e.getByLabel('Note to player',{exact:true}).fill('Welcome to the draw.');await e.getByRole('button',{name:'Approve and add to draw',exact:true}).click();await expect(e.getByRole('alert')).toContainText('Confirm eligibility');await e.getByRole('checkbox').check();await page.screenshot({path:info.outputPath('tournaments-entry-review.png')});await e.getByRole('button',{name:'Approve and add to draw',exact:true}).click();await expect(e).toContainText('No pending app entry requests');expect(await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{entryPosts:number}}}).tournamentFixture.state.entryPosts)).toBe(1)})
}
test('entry lost reply locks resubmission and refresh recovers the saved receipt',async({page})=>{const e=await fillEntry(page);await change(page,{entryLostReply:true});await e.getByRole('button',{name:'Request entry',exact:true}).click();await expect(e.getByRole('alert')).toContainText('could not be confirmed');await expect(e.getByRole('button',{name:'Request entry',exact:true})).toHaveCount(0);await e.getByRole('button',{name:'Refresh entry status',exact:true}).click();await expect(e).toContainText('Awaiting organizer approval');expect(await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{entryPosts:number}}}).tournamentFixture.state.entryPosts)).toBe(1)})
test('entry account change and parent disposal discard late private replies',async({page})=>{const e=await entry(page);await change(page,{delay:true});await e.getByRole('button',{name:'Refresh entry status',exact:true}).click();await change(page,{owner:'other'});await page.evaluate(()=>(window as unknown as {tournamentFixture:{state:{release:()=>void}}}).tournamentFixture.state.release());await expect(e.getByRole('alert')).toBeVisible();await expect(e.getByLabel('Partner name',{exact:true})).toHaveCount(0);await page.evaluate(()=>(window as unknown as {tournamentFixture:{dispose:()=>void}}).tournamentFixture.dispose());await expect(page.getByRole('dialog')).toHaveCount(0)})
test('director registrations let players copy the address and retry a clipboard failure',async({page})=>{
 await page.addInitScript(()=>{
  let fail=true
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text:string)=>{
   if(fail){fail=false;throw Error('Clipboard unavailable')}
   sessionStorage.setItem('copied-director-address',text)
  }}})
 })
 const e=await entry(page,'entry-director')
 const director=e.getByRole('region',{name:'Enter through the tournament director',exact:true})
 await expect(director).toContainText('director@example.test')
 await expect(e.locator('form')).toHaveCount(0)
 const copy=director.getByRole('button',{name:'Copy director email',exact:true})
 const before=await requestCount(page)
 await copy.click()
 await expect(e.getByRole('status')).toContainText('Couldn’t copy the email')
 await copy.click()
 await expect(e.getByRole('status')).toHaveText('Director email copied.')
 expect(await page.evaluate(()=>sessionStorage.getItem('copied-director-address'))).toBe('director@example.test')
 expect(await requestCount(page)).toBe(before)
})
test('closed registrations show no request form or director action',async({page})=>{
 const e=await entry(page,'entry-closed')
 await expect(e).toContainText('Entry requests are closed')
 await expect(e.locator('form')).toHaveCount(0)
 await expect(e.getByRole('button',{name:'Copy director email',exact:true})).toHaveCount(0)
})
test('large text and long organizer names remain inside the phone',async({page},info)=>{await page.setViewportSize({width:320,height:844});const e=await entry(page,'entry-manager-long');await page.addStyleTag({content:':root{font-size:22px!important}'});await e.getByRole('button',{name:'Review app entries',exact:true}).click();expect(await e.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);await e.getByRole('button',{name:/Review request/}).click();expect(await e.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);await page.screenshot({path:info.outputPath('tournaments-entry-large-text.png')})})
test('device back closes entry before changing the selected division',async({page})=>{await entry(page);await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back());await expect(page.getByRole('dialog',{name:'Tournament entry',exact:true})).toHaveCount(0);await expect(page.getByRole('dialog',{name:'Tournaments',exact:true}).getByRole('button',{name:'Draw',exact:true})).toBeVisible()})

test('registration returns to the same division and retains independent standings and match searches',async({page})=>{
 const d=await division(page,'entry');await d.getByRole('button',{name:'Draw',exact:true}).click();await d.locator('.draw-filters > summary').click();await d.getByLabel('Player or team name',{exact:true}).fill('Jordan');await d.getByRole('button',{name:'Apply filters',exact:true}).click();await d.getByRole('button',{name:'Standings',exact:true}).click();await d.locator('.standings-filters > summary').click();await d.getByLabel('Entrant name',{exact:true}).fill('Alex');await d.getByRole('button',{name:'Find entrants',exact:true}).click();const before=await requestCount(page),registration=d.locator('.competition-header').getByRole('button',{name:'Entry & registration',exact:true});await registration.click();const e=page.getByRole('dialog',{name:'Tournament entry',exact:true});await expect(e.getByLabel('Partner name',{exact:true})).toBeVisible();await expect(e.getByRole('status')).toBeEmpty();await page.evaluate(()=>(window as unknown as {tournamentFixture:{back:()=>void}}).tournamentFixture.back());await expect(e).toHaveCount(0);await expect(registration).toBeFocused();await expect(d.getByLabel('Entrant name',{exact:true})).toHaveValue('Alex');expect(await requestCount(page)).toBe(before+1);await d.getByRole('button',{name:'Draw',exact:true}).click();await expect(d.getByLabel('Player or team name',{exact:true})).toHaveValue('Jordan');await expect(d.locator('.competition-fixture')).toHaveCount(1);await bounded(page)
})
