// Run against the actual packaged iOS web resources. No live API access.
import {webkit} from '@playwright/test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {existsSync} from 'node:fs'
const base=fileURLToPath(new URL(process.argv[2]||'../bundled/',import.meta.url))
const browser=await webkit.launch()
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  page.setDefaultTimeout(6000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url())
    const path=base+(url.pathname==='/'?'index.html':url.pathname.slice(1))
    if(req.frame()!==page.mainFrame() && (url.origin!=='https://localhost'||url.pathname!=='/schools.html'))errors.push('Unexpected Schools request')
    return url.origin==='https://localhost'&&existsSync(path)?route.fulfill({path}):route.abort()
  })
  await page.goto('https://localhost/')
  const entry=page.locator('#welcome-schools')
  for(const width of [390,320,820]){
    await page.setViewportSize({width,height:844})
    await entry.click()
    const dialog=page.getByRole('dialog',{name:'Schools demo'})
    await dialog.frameLocator('iframe').getByText('Run practice',{exact:true}).waitFor()
    assert.equal(await dialog.locator('iframe').getAttribute('sandbox'),'allow-scripts')
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await dialog.getByRole('button',{name:'Back',exact:true}).click()
    await dialog.waitFor({state:'detached'})
    assert.ok(await entry.evaluate(button=>document.activeElement===button))
  }
  assert.deepEqual(errors,[])
  console.log('Schools beta passed signed-out launch, isolated demo and return on 320, 390 and 820px WebKit.')
}finally{await browser.close()}
