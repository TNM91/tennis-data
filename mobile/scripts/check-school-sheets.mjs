import {chromium} from '@playwright/test'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

// Print the isolated sheets with fictitious names in an ephemeral browser profile.
const browser=await chromium.launch(existsSync(chromium.executablePath())?{}:{channel:'msedge'})
try{
 const page=await browser.newPage({viewport:{width:816,height:1056}})
 page.setDefaultTimeout(5000)
 await page.route('**/*',route=>route.abort())
 const app=fileURLToPath(new URL('../bundled/schools.html',import.meta.url))
 await page.route('https://localhost/schools.html',r=>r.fulfill({path:app}))
 await page.goto('https://localhost/schools.html')
 await page.click('[data-board=lineup]')
 await page.click('.matchFormat summary')
 await page.click('[data-nine]')
 await page.click('[data-format-apply]')
 await page.click('[data-fill]')
 await page.click('[data-rehearse]')
 await page.click('[data-dual=sheets]')
 assert.equal(await page.locator('.lineSheet').count(),2)
 await page.evaluate(()=>{window.print=()=>{document.body.dataset.printRequested='yes'}})
 await page.click('[data-program=print]')
 assert.equal(await page.locator('body').getAttribute('data-print-requested'),'yes')
 await page.emulateMedia({media:'print'})
 assert.equal(await page.locator('button:visible, main:visible, .dualDay:visible').count(),0)
 const dir=process.argv[2]
 const pdf=await page.pdf({format:'Letter',printBackground:true,margin:{top:'10mm',bottom:'10mm',left:'10mm',right:'10mm'},...(dir?{path:resolve(dir,'Schools-lineup.pdf')}:{})})
 const count=pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length
 assert.equal(count,2)
 console.log('Standalone school lineup printed on two letter pages without controls.')
 await page.emulateMedia({media:'screen'})
 await page.reload()
 await page.click('[data-board=celebrate]')
 await page.evaluate(()=>{window.print=()=>{document.body.dataset.printRequested='yes'}})
 for(const [kind,label] of [['team','team-report'],['player','player-summary'],['award','certificate']]){
  await page.selectOption('[name=keepsake]',kind)
  if(kind==='player')await page.selectOption('[name=recipient]',{label:'Taylor West'})
  if(kind==='award')await page.selectOption('[name=honorIndex]','1')
  await page.evaluate(()=>{delete document.body.dataset.printRequested})
  await page.click('[data-program=print]')
  assert.equal(await page.locator('body').getAttribute('data-print-requested'),'yes')
  await page.emulateMedia({media:'print'})
  assert.equal(await page.locator('button:visible,main:visible,select:visible').count(),0)
  assert.equal(await page.locator('.paper-'+kind+':visible').count(),1)
  const report=await page.pdf({format:'Letter',printBackground:true,margin:{top:'10mm',bottom:'10mm',left:'10mm',right:'10mm'},...(dir?{path:resolve(dir,'Schools-'+label+'.pdf')}:{})})
  assert.equal(report.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length,1,label)
  await page.emulateMedia({media:'screen'})
 }
 console.log('Team report, player summary and award certificate printed on one letter page each.')
}finally{await browser.close()}
