import {test,expect,type Page} from '@playwright/test'
import type {CoachAssignment} from '../../lib/coach-storage'
import {stLouisHittingClubs} from '../../lib/hitting-clubs'
import {practiceCourtLocation} from '../../mobile/src/practice-court'
type Preview=Window&{calendarFixture:typeof import('./mobile-calendar').calendarFixture;calendarPracticeFixture:typeof import('./mobile-calendar').calendarPracticeFixture;trainingAssignmentFocusFixture:{assignments:CoachAssignment[]};trainingFeedbackFixture:{practiceSaves:number;assignmentWrites:number}}
const origin='http://127.0.0.1:4283',target='Six of ten returns past the service line.'
const club=stLouisHittingClubs.find(club=>club.id==='vetta-west')!
export function registerAssignmentPracticeCalendarCases(firstParty:(page:Page)=>Promise<void>){
 const open=async(page:Page,width=390,recorded=false,long=false)=>{
  await firstParty(page);await page.setViewportSize({width,height:844})
  await page.goto(origin+'/?training-inbox-review=1&training-assignment-feedback=1&training-single-assignment-focus=1'+(width===320?'&large=1':''))
  await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
  const before=await page.evaluate(long=>{
   const state=window as unknown as Preview
   state.calendarFixture.personal=[];state.calendarFixture.competitions=[];state.calendarFixture.coach=[];state.calendarFixture.requests=[]
   if(long)state.trainingAssignmentFocusFixture.assignments.find(row=>row.id==='training-return')!.assignment.expectedEvidence='First line\n'+('Recover with balance before the next return. ').repeat(8)
   return JSON.stringify(state.trainingAssignmentFocusFixture.assignments)
  },long)
  await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="coach"]').click()
  if(recorded)await page.getByRole('button',{name:'Read feedback Baseline recovery drill',exact:true}).click()
  else await page.locator('[data-coach-next-assignment] button').click()
  const training=page.getByRole('dialog',{name:'Level Up training',exact:true})
  const source=recorded?training.locator('.training-coach-feedback'):training.locator('.training-assignment-next')
  await source.getByRole('button',{name:recorded?'Revisit Split-Step Rhythm':'Practice privately Split-Step Rhythm',exact:true}).click()
  return {training,before,schedule:training.locator('[data-schedule-match-practice]'),calendar:page.getByRole('dialog',{name:'Your calendar',exact:true})}
 }
 const writes=async(page:Page)=>page.evaluate(()=>{const state=window as unknown as Preview;return {calendar:state.calendarFixture.requests.filter(row=>row.method==='POST'),sessions:state.trainingFeedbackFixture.practiceSaves,assignments:state.trainingFeedbackFixture.assignmentWrites,source:JSON.stringify(state.trainingAssignmentFocusFixture.assignments)}})
 const openPack=async(page:Page,width=390,recorded=true,long=false)=>{
  await firstParty(page);await page.setViewportSize({width,height:844});await page.goto(origin+'/?training-inbox-review=1&training-assignment-feedback=1&training-single-assignment-focus=1&training-practice-pack=1'+(width===320?'&large=1':''))
  const before=await page.evaluate(({recorded,long})=>{
   const state=window as unknown as Preview;state.calendarFixture.personal=[];state.calendarFixture.competitions=[];state.calendarFixture.coach=[];state.calendarFixture.requests=[]
   if(long){const pack=state.trainingAssignmentFocusFixture.assignments.find(row=>row.id===(recorded?'training-finished':'training-return'))!.assignment.levelUpPack as {items:{proof:string}[]};pack.items[1].proof='Land before contact.\n'+'Recover before the next return. '.repeat(8)}
   return JSON.stringify(state.trainingAssignmentFocusFixture.assignments)
  },{recorded,long})
  await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="coach"]').click()
  if(recorded)await page.getByRole('button',{name:'Read feedback Baseline recovery drill',exact:true}).click();else await page.locator('[data-coach-next-assignment] button').click()
  const training=page.getByRole('dialog',{name:'Level Up training',exact:true}),source=recorded?training.locator('.training-coach-feedback'):training.locator('.training-assignment-next')
  if(recorded)await source.locator('.training-feedback-drills summary').click()
  await source.getByRole('button',{name:(recorded?'Revisit':'Practice privately')+' Split before the return',exact:true}).click()
  return {training,before,schedule:training.locator('[data-schedule-match-practice]'),calendar:page.getByRole('dialog',{name:'Your calendar',exact:true})}
 }
 for(const width of [320,390])for(const recorded of [false,true])test(`Coach pack calendar: ${recorded?'reviewed':'active'} drill keeps its own target through review and save at ${width}px`,async({page},info)=>{
  const {training,before,schedule,calendar}=await openPack(page,width,recorded),chosen='Land on time for eight of ten returns.'
  await expect(training.locator('.training-pack-focus')).toContainText('Pack drill · 2 of 4');await expect(training.locator('[data-assignment-rep-title]')).toHaveCount(0)
  if(recorded)await expect(training.locator('.training-coach-cue')).toContainText('Recover toward the center after the return.')
  await expect(schedule).toBeInViewport();await schedule.click();await expect(calendar.getByRole('heading',{name:'Schedule practice',exact:true})).toBeFocused();await expect(calendar.getByLabel('Title',{exact:true})).toHaveValue('Split before the return');await expect(calendar.getByLabel('Practice target',{exact:true})).toHaveValue('Land as your opponent makes contact.')
  await calendar.locator('.cal-practice-target-source summary').click();await expect(calendar.locator('.cal-practice-target-source p')).toHaveText('Land as your opponent makes contact.');await calendar.getByLabel('Practice target',{exact:true}).fill(chosen);await calendar.locator('[name="time"]').fill('18:30');await calendar.getByRole('combobox',{name:'Tennis club (optional)',exact:true}).selectOption(club.id);await calendar.getByLabel('Court (optional)',{exact:true}).fill('Court 2');await calendar.getByRole('button',{name:'Review practice',exact:true}).click();expect((await writes(page)).calendar).toHaveLength(0)
  await calendar.getByRole('button',{name:'Keep editing',exact:true}).click();await expect(calendar.getByLabel('Practice target',{exact:true})).toHaveValue(chosen);await calendar.getByRole('button',{name:'Review practice',exact:true}).click();const reviewHeading=calendar.getByRole('heading',{name:'Review practice',exact:true});await expect(reviewHeading).toBeFocused();expect(await reviewHeading.evaluate(el=>{const heading=el.getBoundingClientRect(),body=el.closest('.cal-body')!.getBoundingClientRect();return heading.top>=body.top&&heading.bottom<=body.bottom})).toBe(true);await expect(calendar).toContainText('Split before the return');await expect(calendar).toContainText(chosen);expect(await calendar.locator('.cal-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);await calendar.screenshot({path:info.outputPath('pack-drill-calendar-review.png'),scale:'css'})
  if(width===320&&!recorded)await page.evaluate(()=>{(window as unknown as Preview).calendarFixture.loseWrite=true})
  await calendar.getByRole('button',{name:'Save private practice',exact:true}).click();if(width===320&&!recorded)await calendar.getByRole('button',{name:'Check saved entry',exact:true}).click()
  await expect(calendar).toHaveCount(0);await expect(schedule).toHaveText('Edit practice date');await expect(schedule).toBeFocused();await expect(training.getByRole('region',{name:'Last confirmed practice plan',exact:true})).toContainText(chosen);expect(await training.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  const saved=await writes(page);expect(saved.calendar).toHaveLength(1);expect(saved.calendar[0].body).toMatchObject({action:'create',item:{title:'Split before the return',time:'18:30',location:practiceCourtLocation(club,'Court 2'),practiceFocus:{cardId:'split-step-rhythm',target:chosen}}});expect(JSON.stringify(saved.calendar[0].body)).not.toMatch(/packRep|assignmentRep|levelUpPack|sourceText|Balanced on the first step/);expect(saved.sessions).toBe(0);expect(saved.assignments).toBe(0);expect(saved.source).toBe(before)
 })
 test('Coach pack calendar: feedback and history share a saved slot while repeated drills keep separate dates',async({page})=>{
  const {training,schedule,calendar,before}=await openPack(page);await schedule.click();await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Save private practice',exact:true}).click();await expect(calendar).toHaveCount(0)
  const secondId=await page.evaluate(()=>(window as unknown as Preview).calendarFixture.personal[0].id)
  await training.getByRole('button',{name:'Back to training inbox',exact:true}).click();const history=training.locator('[data-inbox-fold="completed"]');await history.locator('summary').first().click();const record=history.locator('.training-assignment').filter({has:page.getByRole('heading',{name:'Baseline recovery drill',exact:true})});await record.locator('.training-pack-fold summary').click();await record.getByRole('button',{name:'Practice privately Split before the return',exact:true}).click();await expect(schedule).toHaveText('Edit practice date');await schedule.click();await expect(calendar.getByRole('heading',{name:'Edit practice date',exact:true})).toBeFocused();await expect(calendar).toContainText('Land as your opponent makes contact.');await calendar.getByRole('button',{name:'Cancel',exact:true}).click()
  await training.getByRole('button',{name:'Back to training inbox',exact:true}).click();await record.getByRole('button',{name:'Practice privately Warm up the split step',exact:true}).click();await expect(schedule).toHaveText('Schedule practice');await schedule.click();await expect(calendar.getByLabel('Title',{exact:true})).toHaveValue('Warm up the split step');await expect(calendar.getByLabel('Practice target',{exact:true})).toHaveValue('Land before the toss peaks.');await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Save private practice',exact:true}).click();await expect(calendar).toHaveCount(0)
  const items=await page.evaluate(()=>(window as unknown as Preview).calendarFixture.personal);expect(items).toHaveLength(2);expect(items.find(item=>item.id===secondId)).toMatchObject({title:'Split before the return',practiceFocus:{target:'Land as your opponent makes contact.'}});expect(items.find(item=>item.id!==secondId)).toMatchObject({title:'Warm up the split step',practiceFocus:{target:'Land before the toss peaks.'}})
  await training.getByRole('button',{name:'Back to training inbox',exact:true}).click();await record.getByRole('button',{name:'Practice privately Split before the return',exact:true}).click();await expect(schedule).toHaveText('Edit practice date');await expect(training.getByRole('region',{name:'Last confirmed practice plan',exact:true})).toContainText('Land as your opponent makes contact.');await training.getByRole('button',{name:'Back to training inbox',exact:true}).click();await record.getByRole('button',{name:'Practice privately Reset under pressure',exact:true}).click();await expect(schedule).toHaveCount(0)
  const saved=await writes(page);expect(saved.calendar).toHaveLength(2);expect(saved.assignments).toBe(0);expect(saved.sessions).toBe(0);expect(saved.source).toBe(before)
 })
 test('Coach pack calendar: long drill proof stays complete and cancellation saves nothing',async({page},info)=>{
  const {training,schedule,calendar,before}=await openPack(page,320,true,true);await schedule.click();await expect(calendar.getByLabel('Practice target',{exact:true})).toHaveValue('');await calendar.locator('.cal-practice-target-source summary').click();await expect(calendar.locator('.cal-practice-target-source p')).toHaveText('Land before contact.\n'+'Recover before the next return. '.repeat(8).trimEnd());await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await expect(calendar.getByLabel('Practice target',{exact:true})).toBeFocused();expect((await writes(page)).calendar).toHaveLength(0)
  await calendar.getByLabel('Practice target',{exact:true}).fill('Land early for eight of ten returns.');await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.screenshot({path:info.outputPath('pack-drill-shortened-target-review.png'),scale:'css'});await calendar.getByRole('button',{name:'Keep editing',exact:true}).click();await calendar.getByRole('button',{name:'Cancel',exact:true}).click();await calendar.getByRole('button',{name:'Discard and close',exact:true}).click();await expect(schedule).toBeFocused();await expect(training.locator('.training-pack-focus')).toContainText('Split before the return');const saved=await writes(page);expect(saved.calendar).toHaveLength(0);expect(saved.assignments).toBe(0);expect(saved.sessions).toBe(0);expect(saved.source).toBe(before)
 })
 test('Coach pack calendar: account cleanup during a capability read cannot reopen the pack editor',async({page})=>{
  const {training,schedule,calendar}=await openPack(page);await page.evaluate(()=>{(window as unknown as Preview).calendarFixture.defer=true});await schedule.click();await expect(schedule).toBeDisabled();await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click());await expect(training).toHaveCount(0);await page.evaluate(async()=>{(window as unknown as Preview).calendarFixture.release();await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))});await expect(calendar).toHaveCount(0);const saved=await writes(page);expect(saved.calendar).toHaveLength(0);expect(saved.assignments).toBe(0);expect(saved.sessions).toBe(0)
 })
 for(const width of [320,390])for(const recorded of [false,true])test(`Coach practice calendar: ${recorded?'feedback cue':'assigned proof'} reviews the exact private drill at ${width}px`,async({page},info)=>{
  const {training,before,schedule,calendar}=await open(page,width,recorded)
  const source=JSON.parse(before).find((row:CoachAssignment)=>row.id===(recorded?'training-finished':'training-return')) as CoachAssignment
  const start=await training.getByRole('button',{name:'Start training',exact:true}).elementHandle()
  await expect(schedule).toBeInViewport();await schedule.click()
  await expect(calendar.getByRole('heading',{name:'Schedule practice',exact:true})).toBeFocused()
  await expect(calendar.getByLabel('Title',{exact:true})).toHaveValue(source.title)
  await expect(calendar.getByLabel('Practice target',{exact:true})).toHaveValue(recorded?'Recover toward the center after the return.':String(source.assignment.expectedEvidence))
  await start!.evaluate(button=>(button as HTMLButtonElement).click());await expect(training.locator('[data-clock]')).toHaveCount(0)
  await calendar.getByLabel('Practice target',{exact:true}).fill(target)
  const date=await calendar.locator('[name="date"]').inputValue();await calendar.locator('[name="time"]').fill('18:30')
  await calendar.getByRole('combobox',{name:'Tennis club (optional)',exact:true}).selectOption(club.id)
  await expect(calendar.getByLabel('Practice target',{exact:true})).toHaveValue(target)
  await calendar.getByLabel('Court (optional)',{exact:true}).fill('Court 2')
  await calendar.getByRole('button',{name:'Review practice',exact:true}).click()
  await expect(calendar).toContainText(target);expect((await writes(page)).calendar).toHaveLength(0)
  await calendar.getByRole('button',{name:'Keep editing',exact:true}).click()
  await expect(calendar.getByLabel('Practice target',{exact:true})).toHaveValue(target)
  await calendar.getByRole('button',{name:'Review practice',exact:true}).click()
  expect(await calendar.locator('.cal-body').evaluate(element=>element.scrollWidth<=element.clientWidth+1)).toBe(true)
  await calendar.screenshot({path:info.outputPath('coach-practice-calendar-review.png'),scale:'css'})
  if(width===320&&!recorded)await page.evaluate(()=>{(window as unknown as Preview).calendarFixture.loseWrite=true})
  await calendar.getByRole('button',{name:'Save private practice',exact:true}).click()
  if(width===320&&!recorded)await calendar.getByRole('button',{name:'Check saved entry',exact:true}).click()
  await expect(calendar).toHaveCount(0);await expect(schedule).toBeFocused();await expect(training.locator('[data-notice]')).toHaveText('Practice added to Calendar.')
  await expect(schedule).toHaveText('Edit practice date')
  const saved=await writes(page);expect(saved.calendar).toHaveLength(1);expect(saved.sessions).toBe(0);expect(saved.assignments).toBe(0);expect(saved.source).toBe(before)
  const body=saved.calendar[0].body as {action:string;item:Record<string,unknown>}
  expect(body).toMatchObject({action:'create',item:{title:source.title,date,time:'18:30',location:practiceCourtLocation(club,'Court 2'),practiceFocus:{cardId:'split-step-rhythm',target}}})
  expect(body.item).not.toHaveProperty('assignmentRep');expect(JSON.stringify(body)).not.toContain('sourceText');expect(JSON.stringify(body)).not.toContain(String(source.assignment.detail))
  await training.getByRole('button',{name:'Close Level Up',exact:true}).click()
  await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="calendar"]').click()
  await calendar.getByRole('button',{name:new RegExp(source.title)}).first().click()
  await calendar.getByRole('button',{name:'Open practice drill',exact:true}).click()
  const practiceTarget=training.getByRole('textbox',{name:'Practice target',exact:true})
  await expect(practiceTarget).toBeEditable()
  await expect(practiceTarget).toHaveValue(target)
  await expect(training.getByRole('region',{name:'Scheduled practice',exact:true})).toContainText('6:30 PM')
  await expect(training.getByRole('region',{name:'Scheduled practice',exact:true})).toContainText('Court 2')
  expect((await writes(page)).calendar).toHaveLength(1)
 })
 test('Coach practice calendar: long coach text stays complete and an empty target cannot be reviewed',async({page},info)=>{
  const {schedule,calendar,before}=await open(page,320,false,true)
  const original=String((JSON.parse(before) as CoachAssignment[]).find(row=>row.id==='training-return')!.assignment.expectedEvidence)
  await schedule.click();await expect(calendar.getByLabel('Practice target',{exact:true})).toHaveValue('')
  await calendar.locator('.cal-practice-target-source summary').click();await expect(calendar.locator('.cal-practice-target-source p')).toHaveText(original)
  await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await expect(calendar.getByLabel('Practice target',{exact:true})).toBeFocused()
  await expect(calendar.locator('.cal-practice-target-field')).toBeInViewport({ratio:1})
  const clearance=await calendar.locator('.cal-practice-target-field').evaluate(element=>{const field=element.getBoundingClientRect(),body=element.closest('.cal-body')!.getBoundingClientRect();return {above:field.top-body.top,below:body.bottom-field.bottom}})
  expect(clearance.above).toBeGreaterThanOrEqual(8);expect(clearance.below).toBeGreaterThanOrEqual(8)
  await expect(calendar).toContainText('Enter a single-line practice target of 160 characters or fewer.');expect((await writes(page)).calendar).toHaveLength(0)
  await calendar.getByLabel('Practice target',{exact:true}).fill(target)
  await expect(calendar).not.toContainText('Enter a single-line practice target of 160 characters or fewer.')
  await expect(calendar.locator('.cal-practice-target-field')).toBeInViewport({ratio:1})
  await calendar.screenshot({path:info.outputPath('coach-practice-calendar-long-source.png'),scale:'css'})
  await calendar.getByRole('button',{name:'Cancel',exact:true}).click();await calendar.getByRole('button',{name:'Discard and close',exact:true}).click()
  await expect(schedule).toBeFocused();expect((await writes(page)).calendar).toHaveLength(0);expect((await writes(page)).source).toBe(before)
 })
 test('Coach practice calendar: unsupported calendar version offers a retry without opening an editor',async({page})=>{
  const {schedule,calendar,training}=await open(page)
  await page.evaluate(()=>{(window as unknown as Preview).calendarPracticeFixture.version=null});await schedule.click()
  await expect(training).toContainText('Practice scheduling isn’t available right now. Try again later.');await expect(schedule).toBeEnabled();await expect(calendar).toHaveCount(0)
  expect((await writes(page)).calendar).toHaveLength(0)
  await page.evaluate(()=>{(window as unknown as Preview).calendarPracticeFixture.version=2});await schedule.click()
  await expect(calendar.getByLabel('Practice target',{exact:true})).toHaveValue('Count the returns that land past the service line.')
 })
 for(const leave of ['switch','owner'] as const)test(`Coach practice calendar: ${leave} during a late capability read never opens the old editor`,async({page})=>{
  const {training,schedule,calendar}=await open(page)
  await page.evaluate(()=>{(window as unknown as Preview).calendarFixture.defer=true});await schedule.click();await expect(schedule).toBeDisabled()
  if(leave==='owner')await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click())
  else{
   await training.getByRole('button',{name:'Back to training inbox',exact:true}).click()
   const completed=training.locator('[data-inbox-fold="completed"]');await completed.locator('summary').first().click()
   await completed.locator('.training-assignment').filter({has:page.getByRole('heading',{name:'Baseline recovery drill',exact:true})}).getByRole('button',{name:'Practice privately Split-Step Rhythm',exact:true}).click()
   await expect(training.locator('[data-assignment-rep-title]')).toHaveText('Baseline recovery drill')
  }
  await page.evaluate(async()=>{(window as unknown as Preview).calendarFixture.release();await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))})
  if(leave==='switch')await expect(training.getByRole('button',{name:'Schedule practice',exact:true})).toBeEnabled()
  else await expect(training).toHaveCount(0)
  await expect(calendar).toHaveCount(0);expect((await writes(page)).calendar).toHaveLength(0)
 })
}
