import {test,expect,type Page} from '@playwright/test'
import type {CoachAssignment} from '../../lib/coach-storage'
import {stLouisHittingClubs} from '../../lib/hitting-clubs'
import {practiceCourtLocation} from '../../mobile/src/practice-court'
type Preview=Window&{calendarFixture:typeof import('./mobile-calendar').calendarFixture;calendarPracticeFixture:typeof import('./mobile-calendar').calendarPracticeFixture;trainingAssignmentFocusFixture:{assignments:CoachAssignment[]};trainingFeedbackFixture:{practiceSaves:number;assignmentWrites:number}}
const origin='http://127.0.0.1:4283',club=stLouisHittingClubs.find(club=>club.id==='vetta-west')!
export function registerAssignmentPracticeReturnCases(firstParty:(page:Page)=>Promise<void>){
 const open=async(page:Page,width=390,recorded=false)=>{
  await firstParty(page);await page.setViewportSize({width,height:844})
  await page.goto(origin+'/?training-inbox-review=1&training-assignment-feedback=1&training-single-assignment-focus=1'+(width===320?'&large=1':''))
  await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
  const source=await page.evaluate(()=>{const state=window as unknown as Preview;state.calendarFixture.personal=[];state.calendarFixture.competitions=[];state.calendarFixture.coach=[];state.calendarFixture.requests=[];return JSON.stringify(state.trainingAssignmentFocusFixture.assignments)})
  await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="coach"]').click()
  if(recorded)await page.getByRole('button',{name:'Read feedback Baseline recovery drill',exact:true}).click()
  else await page.locator('[data-coach-next-assignment] button').click()
  const training=page.getByRole('dialog',{name:'Level Up training',exact:true}),calendar=page.getByRole('dialog',{name:'Your calendar',exact:true})
  const card=recorded?training.locator('.training-coach-feedback'):training.locator('.training-assignment-next')
  await card.getByRole('button',{name:recorded?'Revisit Split-Step Rhythm':'Practice privately Split-Step Rhythm',exact:true}).click()
  const schedule=training.locator('[data-schedule-match-practice]');await expect(schedule).toHaveText('Schedule practice');await schedule.click()
  await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Save private practice',exact:true}).click()
  await expect(calendar).toHaveCount(0);await expect(schedule).toHaveText('Edit practice date');await expect(schedule).toBeFocused()
  const id=await page.evaluate(()=>(window as unknown as Preview).calendarFixture.personal[0].id)
  return {training,calendar,schedule,source,id}
 }
 const capture=async(page:Page)=>page.evaluate(()=>{const state=window as unknown as Preview;return {items:state.calendarFixture.personal,writes:state.calendarFixture.requests.filter(row=>row.method==='POST'),sessions:state.trainingFeedbackFixture.practiceSaves,assignments:state.trainingFeedbackFixture.assignmentWrites,source:JSON.stringify(state.trainingAssignmentFocusFixture.assignments)}})
 for(const width of [320,390])test(`Coach practice return: edit rereads the exact moved practice without creating another at ${width}px`,async({page},info)=>{
  const {training,calendar,schedule,source,id}=await open(page,width)
  const stamp='2026-11-29T22:00:00.333333+00:00',target='Track six balanced returns out of ten.'
  await page.evaluate(({stamp,target,location})=>{Object.assign((window as unknown as Preview).calendarFixture.personal[0],{title:'Moved private practice',date:'2026-12-16',time:'20:00',location,updatedAt:stamp,practiceFocus:{cardId:'split-step-rhythm',target}})},{stamp,target,location:practiceCourtLocation(club,'Court 4')})
  await schedule.click();await expect(calendar.getByRole('heading',{name:'Edit practice date',exact:true})).toBeFocused()
  await expect(calendar.getByLabel('Title',{exact:true})).toHaveValue('Moved private practice')
  await expect(calendar.locator('[name="date"]')).toHaveValue('2026-12-16');await expect(calendar.locator('[name="time"]')).toHaveValue('20:00')
  await expect(calendar.getByLabel('Court (optional)',{exact:true})).toHaveValue('Court 4');await expect(calendar).toContainText(target)
  await expect(calendar.locator('[name="practiceTarget"]')).toHaveCount(0)
  await calendar.locator('[name="date"]').fill('2026-12-17');await calendar.locator('[name="time"]').fill('19:00');await calendar.getByLabel('Court (optional)',{exact:true}).fill('Court 5')
  await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.screenshot({path:info.outputPath('coach-practice-reschedule-review.png'),scale:'css'})
  await calendar.getByRole('button',{name:'Save changes',exact:true}).click();await expect(calendar).toHaveCount(0);await expect(schedule).toBeFocused();await expect(schedule).toHaveText('Edit practice date')
  const state=await capture(page);expect(state.items).toHaveLength(1);expect(state.items[0]).toMatchObject({id,title:'Moved private practice',date:'2026-12-17',time:'19:00',location:practiceCourtLocation(club,'Court 5'),practiceFocus:{cardId:'split-step-rhythm',target}})
  expect(state.writes).toHaveLength(2);expect(state.writes[1].body).toMatchObject({action:'update',expectedUpdatedAt:stamp,item:{id}})
  expect(state.sessions).toBe(0);expect(state.assignments).toBe(0);expect(state.source).toBe(source)
  await schedule.click();await expect(calendar.locator('[name="time"]')).toHaveValue('19:00');await calendar.getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(schedule).toBeFocused();expect((await capture(page)).writes).toHaveLength(2);await expect(training.locator('[data-clock]')).toHaveCount(0)
 })
 test('Coach practice return: feedback and assignment history share the confirmed shortcut during the same visit',async({page})=>{
  const {training,calendar,id}=await open(page,390,true)
  await training.getByRole('button',{name:'Back to training inbox',exact:true}).click()
  const completed=training.locator('[data-inbox-fold="completed"]');await completed.locator('summary').first().click()
  await completed.locator('.training-assignment').filter({has:page.getByRole('heading',{name:'Baseline recovery drill',exact:true})}).getByRole('button',{name:'Practice privately Split-Step Rhythm',exact:true}).click()
  const schedule=training.locator('[data-schedule-match-practice]');await expect(schedule).toHaveText('Edit practice date');await schedule.click()
  await expect(calendar.getByRole('heading',{name:'Edit practice date',exact:true})).toBeFocused();expect((await capture(page)).writes).toHaveLength(1);expect((await capture(page)).items[0].id).toBe(id)
 })
 test('Coach practice return: another practice is explicit and the shortcut follows the newest confirmed entry',async({page},info)=>{
  const {training,calendar,schedule,id}=await open(page)
  await training.locator('[data-drill-fold="tools"] summary').click()
  const another=training.getByRole('button',{name:'Schedule another practice',exact:true});await another.click()
  await expect(calendar.getByRole('heading',{name:'Schedule practice',exact:true})).toBeFocused()
  await calendar.locator('[name="date"]').fill('2026-12-18');await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Save private practice',exact:true}).click()
  await expect(calendar).toHaveCount(0);await expect(another).toBeFocused();await expect(another).toBeInViewport({ratio:1});await training.screenshot({path:info.outputPath('coach-practice-another-action.png'),scale:'css'})
  const state=await capture(page);expect(state.items).toHaveLength(2);expect(state.writes).toHaveLength(2)
  expect(state.items.find(item=>item.id===id)).toBeDefined();expect(state.items.find(item=>item.id!==id)?.date).toBe('2026-12-18')
  await schedule.click();await expect(calendar.locator('[name="date"]')).toHaveValue('2026-12-18');expect((await capture(page)).writes).toHaveLength(2)
 })
 for(const mode of ['missing','different-drill','unavailable'] as const)test(`Coach practice return: ${mode} never overwrites or recreates a saved entry`,async({page})=>{
  const {calendar,schedule,id}=await open(page)
  await page.evaluate(mode=>{const state=window as unknown as Preview;if(mode==='missing')state.calendarFixture.personal=[];else if(mode==='different-drill')state.calendarFixture.personal[0].practiceFocus={cardId:'serve-target-call',target:'A different drill target.'};else state.calendarFixture.fail=true},mode)
  await schedule.click()
  await expect(calendar).toContainText(mode==='unavailable'?'Couldn’t check this practice. Try again.':'This scheduled practice is no longer available.')
  await expect(calendar.getByRole('button',{name:'Save changes',exact:true})).toHaveCount(0)
  await calendar.getByRole('button',{name:'Close',exact:true}).click();await expect(schedule).toHaveText(mode==='unavailable'?'Edit practice date':'Schedule practice')
  expect((await capture(page)).writes).toHaveLength(1)
  if(mode==='unavailable'){
   await page.evaluate(()=>{(window as unknown as Preview).calendarPracticeFixture.version=null});await schedule.click();await expect(calendar).toContainText('Couldn’t check this practice. Try again.')
   await calendar.getByRole('button',{name:'Close',exact:true}).click();await expect(schedule).toHaveText('Edit practice date')
   await page.evaluate(()=>{(window as unknown as Preview).calendarPracticeFixture.version=2});await schedule.click();await expect(calendar.getByRole('heading',{name:'Edit practice date',exact:true})).toBeFocused();expect((await capture(page)).items[0].id).toBe(id)
  }else if(mode==='different-drill')expect((await capture(page)).items[0].practiceFocus?.cardId).toBe('serve-target-call')
 })
 test('Coach practice return: deleting the saved entry removes its shortcut without creating a replacement',async({page})=>{
  const {calendar,schedule}=await open(page);await schedule.click()
  await calendar.getByRole('button',{name:'Delete event',exact:true}).click();await calendar.getByRole('button',{name:'Delete event',exact:true}).click()
  await expect(calendar).toHaveCount(0);await expect(schedule).toHaveText('Schedule practice');await expect(schedule).toBeFocused()
  const state=await capture(page);expect(state.items).toHaveLength(0);expect(state.writes).toHaveLength(2);expect(state.writes[1].body).toMatchObject({action:'delete'})
 })
 test('Coach practice return: account cleanup ignores a late exact-entry lookup',async({page})=>{
  const {training,calendar,schedule}=await open(page)
  await page.evaluate(()=>{(window as unknown as Preview).calendarFixture.defer=true});await schedule.click();await expect(calendar).toContainText('Checking your saved practice…')
  await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click())
  await page.evaluate(async()=>{(window as unknown as Preview).calendarFixture.release();await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))})
  await expect(calendar).toHaveCount(0);await expect(training).toHaveCount(0);expect((await capture(page)).writes).toHaveLength(1)
 })
}
