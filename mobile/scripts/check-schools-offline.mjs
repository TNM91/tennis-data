import {webkit} from '@playwright/test'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'

// Run after building first-party-full with TIQ_IOS_DISTRIBUTION=internal.
const base=fileURLToPath(new URL(process.argv[2]||'../bundled/',import.meta.url))
const script=(await build({stdin:{contents:`import {workspacePicker,openSchoolWorkspace} from '../src/school-workspace'
document.body.innerHTML=workspacePicker+'<div style="height:200vh"></div>'
const b=document.querySelector('button')
b.onclick=()=>openSchoolWorkspace(b)`,resolveDir:import.meta.dirname},bundle:true,write:false})).outputFiles[0].text
const b=await webkit.launch()
try{
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 p.setDefaultTimeout(4500)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,120))})
 await p.route('**/*',async route=>{
  const url=new URL(route.request().url())
  assert.equal(url.origin,'https://localhost')
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="website-parity.css"><link rel="stylesheet" href="app-atmosphere.css"><link rel="stylesheet" href="premium-surfaces.css"><body data-screen="lab"><script src="test.js"></script>'})
  if(url.pathname==='/test.js')return route.fulfill({contentType:'text/javascript',body:script})
  if(route.request().frame()!==p.mainFrame() && url.pathname!=='/schools.html'){errors.push(url.pathname); return route.abort()}
  return route.fulfill({path:base+url.pathname.slice(1)})
 })
 await p.goto('https://localhost/')
 for(const width of [390,320,820]){
  await p.setViewportSize({width,height:844})
  await p.click('[data-app-destination=schools]')
  const f=p.frameLocator('iframe')
  await f.getByText('Run practice',{exact:true}).waitFor()
  assert.equal(await f.locator('.demoTop a').count(),0)
  assert(await f.locator('body').evaluate(el=>el.scrollWidth<=innerWidth))
  assert.equal(await f.locator('.schoolToday').evaluate(el=>getComputedStyle(el).display),'grid')
  await f.locator('.setupLaunch').click()
  await f.locator('.directorTour [data-close]').click()
  const action=name=>f.locator('[data-board="'+name+'"]').click()
  await action('roll')
  await f.locator('.attendance[open]').first().waitFor()
  await action('builder')
  await action('build')
  assert.equal(await f.locator('.courtStation b').count(),24)
  await action('edit')
  await action('short')
  await action('build')
  assert.equal(new Set(await f.locator('.courtStation b').allTextContents()).size,19)
  await action('close')
  await action('lineup')
  await f.locator('[data-fill]').click()
  const lineup=await f.locator('.squadBoard .courtStation [data-member]').allTextContents()
  assert.equal(new Set(lineup).size,6)
  assert(!lineup.includes('Open'))
  await f.locator('[data-save]').click()
  await action('recap')
  await f.locator('.recapPlayer').filter({hasText:'Taylor West'}).click()
  await f.locator('.playerBadge').getByText('Taylor West').waitFor()
  await f.locator('#roles [value=athlete]').click()
  await f.getByText('My player card',{exact:true}).waitFor()
  await f.getByText('Guardian',{exact:true}).click()
  await f.getByText('Shared progress',{exact:true}).click()
  assert.equal(await f.locator('.seasonPulse').count(),0)
  await f.locator('.schoolDock [value=Updates]').click()
  await f.locator('[data-bus]').click()
  await f.locator('#roles [value=coach]').click()
  await action('family')
  await f.getByText('5 of 8 guardians reviewed').waitFor()
  await p.getByRole('button',{name:'Personal'}).click()
  await p.locator('dialog').waitFor({state:'detached'})
  assert(await p.evaluate(()=>document.activeElement.dataset.appDestination==='schools'))
 }
 assert.deepEqual(errors,[])
 console.log('School workspace and return passed at 390, 320 and 820px')
}finally{await b.close()}
