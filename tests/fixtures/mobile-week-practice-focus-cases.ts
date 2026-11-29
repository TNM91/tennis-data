import {test,expect,type Page} from '@playwright/test'
const origin='http://127.0.0.1:4283'
export function registerWeekPracticeFocusCases(firstParty:(page:Page)=>Promise<void>){
 for(const width of [320,390])for(const coached of [false,true])test(`Weekly practice instructions: ${coached?'coach replacement':'saved rep'} stays exact at ${width}px`,async({page},info)=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message))
  await firstParty(page);await page.setViewportSize({width,height:844});await page.clock.setFixedTime(new Date('2026-11-29T18:00:00Z'))
  await page.goto(origin+'/?training-inbox-review=1'+(width===320?'&large=1':'')+(coached?'&training-week-coach-cue=1':''))
  await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
  await page.evaluate(()=>{
   const capture={sessions:[] as string[],weekWrites:0};Object.assign(window,{weekFocusCapture:capture});const original=window.fetch.bind(window)
   window.fetch=async(input,init)=>{const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href)
    if(url.pathname==='/api/player/level-up-sessions'&&init?.method==='POST')capture.sessions.push(String(init.body))
    if(url.pathname==='/api/player/level-up-weekly-plan'&&['POST','PATCH'].includes(init?.method||''))capture.weekWrites++
    return original(input,init)
   }
  })
  await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="coach"]').click()
  await page.locator('[data-app-destination="training-inbox"]').click()
  const training=page.getByRole('dialog',{name:'Level Up training',exact:true})
  await training.getByRole('button',{name:'Saved weeks',exact:true}).click()
  const week=training.locator('.training-week').first(),next=week.locator('.training-week-rep-next')
  const title=coached?'Reset before the second serve':'Split and recover'
  const detail=coached?'Choose a big second-serve target.':'Land the split before contact.'
  const replay=next.getByRole('button',{name:'Practice privately '+title,exact:true})
  await replay.click()
  const focus=training.locator('.training-week-focus')
  await expect(focus).toHaveCount(1);await expect(training.locator('.training-pack-focus')).toHaveCount(0)
  await expect(focus.locator('[data-week-rep-title]')).toHaveText(title)
  await expect(focus.locator('[data-week-rep-detail]')).toHaveText(detail)
  await expect(focus.locator('time')).toHaveAttribute('datetime','2026-11-23')
  await expect(focus).toContainText('Weekly rep · 2 of 3')
  expect(await training.evaluate(element=>element.scrollWidth<=element.clientWidth+1)).toBe(true)
  await focus.scrollIntoViewIfNeeded();await training.screenshot({path:info.outputPath('weekly-practice-instructions.png'),scale:'css'})
  await training.getByRole('button',{name:'Start training',exact:true}).click()
  await expect(focus.locator('[data-week-rep-detail]')).toHaveText(detail)
  const court=training.getByRole('button',{name:'On-court view',exact:true})
  if(await court.count()){
   await court.click();await expect(focus).not.toHaveAttribute('open','')
   const summary=focus.locator('summary');await expect(summary).toHaveAccessibleName('Weekly rep · 2 of 3');await summary.click()
   await expect(focus.locator('[data-week-rep-detail]')).toHaveText(detail)
   await training.getByRole('button',{name:'Rounds',exact:true}).click();await expect(focus).toHaveAttribute('open','')
   await training.getByRole('spinbutton',{name:'Round 1',exact:true}).fill('4')
   await summary.click();await training.getByRole('button',{name:'Rest',exact:true}).click()
   await expect(summary).toBeVisible();await expect(focus).not.toHaveAttribute('open','')
   if(width===390){await page.setViewportSize({width:844,height:390});await expect(training.getByRole('button',{name:'Finish & log',exact:true})).toBeInViewport({ratio:1});await page.setViewportSize({width,height:844})}
   await training.screenshot({path:info.outputPath('weekly-practice-court.png'),scale:'css'})
   await training.getByRole('button',{name:'Finish & log',exact:true}).click()
  }
  await expect(focus.locator('[data-week-rep-detail]')).toHaveText(detail)
  await training.getByRole('combobox',{name:'Self-rated proof (0–5)',exact:true}).selectOption('4')
  await training.getByRole('button',{name:'Save completed session',exact:true}).click()
  await expect(next.getByRole('button',{name:'Mark rep done '+title,exact:true})).toBeFocused()
  await expect(week.locator('.training-week-progress')).toContainText('1 of 3 reps complete')
  const capture=await page.evaluate(()=>(window as unknown as {weekFocusCapture:{sessions:string[];weekWrites:number}}).weekFocusCapture)
  expect(capture.sessions).toHaveLength(1);expect(capture.weekWrites).toBe(0)
  const saved=JSON.parse(capture.sessions[0]).session;expect(saved).not.toHaveProperty('weekRep');expect(saved.note).not.toContain(detail)
  if(coached){
   await week.locator('[data-inbox-fold]').first().locator('summary').first().click()
   await week.getByRole('button',{name:'Practice privately Serve to a target',exact:true}).click()
   await expect(focus.locator('[data-week-rep-title]')).toHaveText('Serve to a target')
   await expect(focus).toContainText('Weekly rep · 3 of 3');await expect(training.locator('.training-coach-cue')).toHaveCount(0)
  }else{
   const previous=training.locator('[data-inbox-fold="saved-weeks"]');await previous.locator('summary').first().click()
   await previous.getByRole('button',{name:'Practice privately Move through the return',exact:true}).click()
   await expect(focus.locator('[data-week-rep-title]')).toHaveText('Move through the return')
   await expect(focus.locator('time')).toHaveAttribute('datetime','2026-11-16');await expect(focus).toContainText('Weekly rep · 1 of 1')
  }
  await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click())
  await expect(training).toHaveCount(0);await expect(page.locator('.training-week-focus')).toHaveCount(0)
  expect(errors).toEqual([])
 })
}
