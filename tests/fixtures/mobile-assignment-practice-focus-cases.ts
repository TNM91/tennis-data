import {test,expect,type Page} from '@playwright/test'
import type {CoachAssignment} from '../../lib/coach-storage'
const origin='http://127.0.0.1:4283'
type FixtureWindow=Window&{trainingAssignmentFocusFixture:{assignments:CoachAssignment[]};trainingFeedbackFixture:{practiceSaves:number;assignmentWrites:number};assignmentPracticeWrites:string[]}
export function registerAssignmentPracticeFocusCases(firstParty:(page:Page)=>Promise<void>){
 for(const width of [320,390])for(const recorded of [false,true])test(`Assigned practice instructions: ${recorded?'recorded feedback':'active assignment'} stays exact at ${width}px`,async({page},info)=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message))
  await firstParty(page);await page.setViewportSize({width,height:844})
  await page.goto(origin+'/?training-inbox-review=1&training-assignment-feedback=1&training-single-assignment-focus=1'+(width===320?'&large=1':''))
  await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
  const before=await page.evaluate(()=>{
   const writes:string[]=[];Object.assign(window,{assignmentPracticeWrites:writes});const original=window.fetch.bind(window)
   window.fetch=async(input,init)=>{const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href)
    if(url.pathname==='/api/player/level-up-sessions'&&init?.method==='POST')writes.push(String(init.body))
    return original(input,init)
   }
   return JSON.stringify((window as unknown as FixtureWindow).trainingAssignmentFocusFixture.assignments)
  })
  const assignment=JSON.parse(before).find((row:CoachAssignment)=>row.id===(recorded?'training-finished':'training-return')) as CoachAssignment
  await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="coach"]').click()
  if(recorded)await page.getByRole('button',{name:'Read feedback Baseline recovery drill',exact:true}).click()
  else await page.locator('[data-coach-next-assignment] button').click()
  const training=page.getByRole('dialog',{name:'Level Up training',exact:true})
  const source=recorded?training.locator('.training-coach-feedback'):training.locator('.training-assignment-next')
  const replay=source.getByRole('button',{name:recorded?'Revisit Split-Step Rhythm':'Practice privately Split-Step Rhythm',exact:true})
  await replay.click()
  const focus=training.getByRole('region',{name:'Assigned practice',exact:true})
  await expect(focus.locator('[data-assignment-rep-title]')).toHaveText(assignment.title)
  await expect(focus.locator('[data-assignment-rep-focus]')).toHaveText(assignment.focus)
  await expect(focus.locator('[data-assignment-rep-detail]')).toHaveText(String(assignment.assignment.detail))
  await expect(focus.locator('[data-assignment-rep-proof]')).toHaveText(String(assignment.assignment.expectedEvidence))
  await expect(focus.locator('time')).toHaveAttribute('datetime',assignment.dueDate!)
  await expect(focus).toContainText(recorded?'2 sets':'10 reps');await expect(focus).toContainText(String(assignment.assignment.playerPlusPrompt))
  expect(await training.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  await focus.scrollIntoViewIfNeeded();await training.screenshot({path:info.outputPath('assigned-practice-instructions.png'),scale:'css'})
  await training.getByRole('button',{name:'Start training',exact:true}).click()
  await training.getByRole('button',{name:'On-court view',exact:true}).click()
  const reminder=training.locator('.training-court-assignment-focus'),summary=reminder.locator('summary')
  await expect(reminder).not.toHaveAttribute('open','');await expect(summary).toHaveAccessibleName(recorded?'Recorded coach assignment':'Coach assignment');await summary.click()
  await expect(reminder.locator('[data-assignment-rep-detail]')).toHaveText(String(assignment.assignment.detail))
  await training.getByRole('button',{name:'Rounds',exact:true}).click();await expect(reminder).toHaveAttribute('open','')
  await training.getByRole('spinbutton',{name:'Round 1',exact:true}).fill('4')
  await summary.click();await training.getByRole('button',{name:'Rest',exact:true}).click();await expect(summary).toBeVisible();await expect(reminder).not.toHaveAttribute('open','')
  if(width===390){await page.setViewportSize({width:844,height:390});await expect(training.getByRole('button',{name:'Finish & log',exact:true})).toBeInViewport({ratio:1});expect(await training.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);await page.setViewportSize({width,height:844})}
  await training.screenshot({path:info.outputPath('assigned-practice-court.png'),scale:'css'})
  await training.getByRole('button',{name:'Finish & log',exact:true}).click()
  await expect(training.locator('[data-assignment-rep-detail]')).toHaveText(String(assignment.assignment.detail))
  await training.getByRole('combobox',{name:'Self-rated proof (0–5)',exact:true}).selectOption('4')
  await training.getByRole('button',{name:'Save completed session',exact:true}).click()
  await expect(replay).toBeVisible()
  const capture=await page.evaluate(()=>({writes:(window as unknown as FixtureWindow).assignmentPracticeWrites,counts:(window as unknown as FixtureWindow).trainingFeedbackFixture,assignments:JSON.stringify((window as unknown as FixtureWindow).trainingAssignmentFocusFixture.assignments)}))
  expect(capture.writes).toHaveLength(1);expect(capture.counts.practiceSaves).toBe(1);expect(capture.counts.assignmentWrites).toBe(0);expect(capture.assignments).toBe(before)
  const saved=JSON.parse(capture.writes[0]).session;expect(saved).not.toHaveProperty('assignmentRep');expect(saved.note).not.toContain(assignment.assignment.detail)
  if(recorded)await training.locator('.training-assignment-next [data-inbox-card]').first().click()
  else{
   const completed=training.locator('[data-inbox-fold="completed"]');await completed.locator('summary').first().click()
   await completed.locator('.training-assignment').filter({has:page.getByRole('heading',{name:'Baseline recovery drill',exact:true})}).getByRole('button',{name:'Practice privately Split-Step Rhythm',exact:true}).click()
  }
  await expect(training.locator('[data-assignment-rep-title]')).toHaveText(recorded?'Return depth under pressure':'Baseline recovery drill')
  await expect(training.locator('[data-assignment-rep-detail]')).not.toHaveText(String(assignment.assignment.detail))
  await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click())
  await expect(training).toHaveCount(0);await expect(page.locator('.training-assignment-focus')).toHaveCount(0);expect(errors).toEqual([])
 })
}
