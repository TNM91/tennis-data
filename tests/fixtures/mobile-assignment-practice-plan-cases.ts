import {test,expect,type Page} from '@playwright/test'
import type {CoachAssignment} from '../../lib/coach-storage'
import {stLouisHittingClubs} from '../../lib/hitting-clubs'
import {practiceCourtLocation} from '../../mobile/src/practice-court'

type Preview=Window&{calendarFixture:typeof import('./mobile-calendar').calendarFixture;trainingAssignmentFocusFixture:{assignments:CoachAssignment[]};trainingFeedbackFixture:{practiceSaves:number;assignmentWrites:number};planPracticeWrites:string[]}
const origin='http://127.0.0.1:4283',target='Six balanced returns beyond the service line.',club=stLouisHittingClubs.find(club=>club.id==='vetta-west')!
export function registerAssignmentPracticePlanCases(firstParty:(page:Page)=>Promise<void>){
 const open=async(page:Page,width=390,recorded=false)=>{
  await firstParty(page);await page.setViewportSize({width,height:844})
  await page.goto(origin+'/?training-inbox-review=1&training-assignment-feedback=1&training-single-assignment-focus=1'+(width===320?'&large=1':''))
  await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
  const source=await page.evaluate(()=>{
   const state=window as unknown as Preview;state.calendarFixture.personal=[];state.calendarFixture.competitions=[];state.calendarFixture.coach=[];state.calendarFixture.requests=[];state.planPracticeWrites=[]
   const fetch=window.fetch.bind(window);window.fetch=async(input,init)=>{const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href);if(url.pathname==='/api/player/level-up-sessions'&&init?.method==='POST')state.planPracticeWrites.push(String(init.body));return fetch(input,init)}
   window.open=url=>{document.body.dataset.practiceMapUrl=String(url);return null}
   return JSON.stringify(state.trainingAssignmentFocusFixture.assignments)
  })
  await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="coach"]').click()
  if(recorded)await page.getByRole('button',{name:'Read feedback Baseline recovery drill',exact:true}).click()
  else await page.locator('[data-coach-next-assignment] button').click()
  const training=page.getByRole('dialog',{name:'Level Up training',exact:true}),calendar=page.getByRole('dialog',{name:'Your calendar',exact:true})
  const card=recorded?training.locator('.training-coach-feedback'):training.locator('.training-assignment-next')
  const replay=card.getByRole('button',{name:recorded?'Revisit Split-Step Rhythm':'Practice privately Split-Step Rhythm',exact:true});await replay.click()
  const plan=training.getByRole('region',{name:'Last confirmed practice plan',exact:true}),schedule=training.locator('[data-schedule-match-practice]')
  await expect(plan).toHaveCount(0)
  return {training,calendar,source,replay,plan,schedule}
 }
 const save=async(page:Page,calendar:ReturnType<Page['getByRole']>)=>{
  await calendar.getByLabel('Title',{exact:true}).fill('Friday return practice');await calendar.getByLabel('Practice target',{exact:true}).fill(target)
  await calendar.locator('[name="date"]').fill('2026-12-18');await calendar.locator('[name="time"]').fill('19:30')
  await calendar.getByRole('combobox',{name:'Tennis club (optional)',exact:true}).selectOption(club.id);await calendar.getByLabel('Court (optional)',{exact:true}).fill('Court 2')
  await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Save private practice',exact:true}).click()
  if(await calendar.getByRole('button',{name:'Check saved entry',exact:true}).isVisible())await calendar.getByRole('button',{name:'Check saved entry',exact:true}).click()
  await expect(calendar).toHaveCount(0)
 }
 const state=async(page:Page)=>page.evaluate(()=>{const state=window as unknown as Preview;return {items:state.calendarFixture.personal,requests:state.calendarFixture.requests,writes:state.planPracticeWrites,counts:state.trainingFeedbackFixture,source:JSON.stringify(state.trainingAssignmentFocusFixture.assignments)}})
 for(const width of [320,390])for(const recorded of [false,true])test(`Coach practice plan: ${recorded?'recorded':'active'} target stays distinct through training at ${width}px`,async({page},info)=>{
  const {training,calendar,source,replay,plan,schedule}=await open(page,width,recorded),assignment=(JSON.parse(source) as CoachAssignment[]).find(row=>row.id===(recorded?'training-finished':'training-return'))!
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message))
  await schedule.click();if(width===320&&!recorded)await page.evaluate(()=>{(window as unknown as Preview).calendarFixture.loseWrite=true});await save(page,calendar)
  await expect(plan.locator('[data-assignment-schedule-target]')).toHaveText(target);await expect(plan).toContainText('Friday return practice');await expect(plan.locator('time')).toHaveAttribute('datetime','2026-12-18');await expect(plan).toContainText('7:30 PM');await expect(plan).toContainText(club.name+' · Court 2')
  await expect(training.locator('[data-assignment-rep-proof]')).toHaveText(String(assignment.assignment.expectedEvidence))
  const directions=plan.getByRole('button',{name:'Directions',exact:true});await directions.click();const maps=page.getByRole('dialog',{name:'Directions',exact:true})
  const start=training.getByRole('button',{name:'Start training',exact:true});await start.evaluate(button=>(button as HTMLButtonElement).click());await expect(training.locator('[data-clock]')).toHaveCount(0)
  await schedule.evaluate(button=>(button as HTMLButtonElement).click());await expect(calendar).toHaveCount(0)
  await maps.getByRole('button',{name:'Apple Maps',exact:true}).click();await expect(directions).toBeFocused()
  const url=new URL((await page.locator('body').getAttribute('data-practice-map-url'))!);expect(url.searchParams.get('daddr')).toBe(club.destination)
  await plan.scrollIntoViewIfNeeded();await training.screenshot({path:info.outputPath('confirmed-coach-practice-plan.png'),scale:'css'});expect(await training.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  const readCount=(await state(page)).requests.length
  await start.click();await training.getByRole('button',{name:'On-court view',exact:true}).click()
  const reminder=training.locator('.training-court-assignment-schedule'),summary=reminder.locator('summary');await expect(reminder).not.toHaveAttribute('open','');await expect(summary).toHaveAccessibleName('Your scheduled target');await summary.click()
  await expect(reminder.locator('[data-assignment-schedule-target]')).toHaveText(target);await expect(reminder).toContainText('Court 2')
  await training.getByRole('button',{name:'Rounds',exact:true}).click();await expect(reminder).toHaveAttribute('open','');await training.getByRole('spinbutton',{name:'Round 1',exact:true}).fill('4')
  await training.getByRole('button',{name:'Rest',exact:true}).click();await expect(reminder).toHaveAttribute('open','');await summary.click()
  if(width===390){await page.setViewportSize({width:844,height:390});await expect(training.getByRole('button',{name:'Finish & log',exact:true})).toBeInViewport({ratio:1});expect(await training.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);await page.setViewportSize({width,height:844})}
  await training.screenshot({path:info.outputPath('confirmed-coach-practice-court.png'),scale:'css'})
  await training.getByRole('button',{name:'Full log',exact:true}).click();await expect(plan.locator('[data-assignment-schedule-target]')).toHaveText(target);await expect(plan.getByRole('button',{name:'Directions',exact:true})).toHaveCount(0)
  await training.getByRole('button',{name:'On-court view',exact:true}).click();await expect(reminder).not.toHaveAttribute('open','')
  await training.getByRole('button',{name:'Finish & log',exact:true}).click();await training.getByRole('combobox',{name:'Self-rated proof (0–5)',exact:true}).selectOption('4');await training.getByRole('button',{name:'Save completed session',exact:true}).click();await expect(replay).toBeVisible()
  const saved=await state(page);expect(saved.items).toHaveLength(1);expect(saved.requests.length).toBe(readCount);expect(saved.requests.filter(row=>row.method==='POST')).toHaveLength(1);expect(saved.counts.practiceSaves).toBe(1);expect(saved.counts.assignmentWrites).toBe(0);expect(saved.source).toBe(source);expect(saved.writes).toHaveLength(1)
  expect(JSON.parse(saved.writes[0]).session.note).not.toContain(target);expect(JSON.parse(saved.writes[0]).session).not.toHaveProperty('assignmentSchedule')
  await replay.click();await expect(plan.locator('[data-assignment-schedule-target]')).toHaveText(target);await start.click();await training.getByRole('button',{name:'On-court view',exact:true}).click();await expect(reminder).not.toHaveAttribute('open','')
  await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click());await expect(training).toHaveCount(0);expect(errors).toEqual([])
 })
 test('Coach practice plan: exact-entry reads and confirmed edits update the snapshot without another save',async({page})=>{
  const {calendar,plan,schedule}=await open(page);await schedule.click();await save(page,calendar)
  const changedTarget='Track eight balanced returns.'
  await page.evaluate(({changedTarget,location})=>Object.assign((window as unknown as Preview).calendarFixture.personal[0],{title:'Moved return practice',date:'2026-12-25',time:'20:00',location,practiceFocus:{cardId:'split-step-rhythm',target:changedTarget}}),{changedTarget,location:practiceCourtLocation(club,'Court 5')})
  await expect(plan.locator('[data-assignment-schedule-target]')).toHaveText(target)
  await schedule.click();await calendar.getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(plan.locator('[data-assignment-schedule-target]')).toHaveText(changedTarget);await expect(plan.locator('time')).toHaveAttribute('datetime','2026-12-25');await expect(plan).toContainText('Court 5');expect((await state(page)).requests.filter(row=>row.method==='POST')).toHaveLength(1)
  await schedule.click();await calendar.locator('[name="time"]').fill('18:00');await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Save changes',exact:true}).click();await expect(plan).toContainText('6:00 PM');await expect(plan).toContainText('Moved return practice')
  await page.evaluate(()=>{(window as unknown as Preview).calendarFixture.fail=true});await schedule.click();await calendar.getByRole('button',{name:'Close',exact:true}).click();await expect(plan).toContainText('6:00 PM')
  await page.evaluate(()=>{(window as unknown as Preview).calendarFixture.personal=[]});await schedule.click();await calendar.getByRole('button',{name:'Close',exact:true}).click();await expect(plan).toHaveCount(0);await expect(schedule).toHaveText('Schedule practice')
 })
 test('Coach practice plan: cancelled saves, another source and owner cleanup do not inherit a plan',async({page})=>{
  const {training,calendar,plan,schedule}=await open(page);await schedule.click();await calendar.getByRole('button',{name:'Cancel',exact:true}).click();await calendar.getByRole('button',{name:'Discard and close',exact:true}).click();await expect(calendar).toHaveCount(0);await expect(plan).toHaveCount(0)
  await schedule.click();await save(page,calendar);await expect(plan).toBeVisible()
  await training.getByRole('button',{name:'Back to training inbox',exact:true}).click();const completed=training.locator('[data-inbox-fold="completed"]');await completed.locator('summary').first().click()
  await completed.locator('.training-assignment').filter({has:page.getByRole('heading',{name:'Baseline recovery drill',exact:true})}).getByRole('button',{name:'Practice privately Split-Step Rhythm',exact:true}).click();await expect(plan).toHaveCount(0)
  await training.getByRole('button',{name:'Back to training inbox',exact:true}).click();await training.locator('.training-assignment-next [data-inbox-card]').first().click();await expect(plan.locator('[data-assignment-schedule-target]')).toHaveText(target)
  await plan.getByRole('button',{name:'Directions',exact:true}).click();await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click())
  await expect(training).toHaveCount(0);await expect(page.getByRole('dialog',{name:'Directions',exact:true})).toHaveCount(0);expect((await state(page)).items).toHaveLength(1);expect((await state(page)).requests.filter(row=>row.method==='POST')).toHaveLength(1)
 })
 test('Coach practice plan: closing training clears the shortcut but keeps the calendar entry',async({page})=>{
  const {training,calendar,plan,schedule}=await open(page);await schedule.click();await save(page,calendar)
  const directions=await plan.getByRole('button',{name:'Directions',exact:true}).elementHandle()
  await training.getByRole('button',{name:'Close Level Up',exact:true}).click();await expect(training).toHaveCount(0)
  await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="coach"]').click();await page.locator('[data-coach-next-assignment] button').click();await training.locator('.training-assignment-next [data-inbox-card]').first().click()
  await expect(plan).toHaveCount(0);await expect(schedule).toHaveText('Schedule practice');await directions!.evaluate(button=>(button as HTMLButtonElement).click());await expect(page.getByRole('dialog',{name:'Directions',exact:true})).toHaveCount(0)
  expect((await state(page)).items).toHaveLength(1);expect((await state(page)).requests.filter(row=>row.method==='POST')).toHaveLength(1)
 })
}
