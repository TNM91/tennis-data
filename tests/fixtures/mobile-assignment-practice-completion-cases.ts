import {test,expect,type Page} from '@playwright/test'
import type {CoachAssignment} from '../../lib/coach-storage'

type Preview=Window&{
 calendarFixture:typeof import('./mobile-calendar').calendarFixture
 completionFixture:typeof import('./mobile-practice-completion').completionFixture
 completionSnapshot:typeof import('./mobile-practice-completion').completionSnapshot
 trainingAssignmentFocusFixture:{assignments:CoachAssignment[]}
 trainingFeedbackFixture:{practiceSaves:number;assignmentWrites:number}
 practiceCoachFixture:typeof import('./mobile-training-inbox').practiceCoachFixture
}
const origin='http://127.0.0.1:4283',privateNote='Keep this private training note.'
export function registerAssignmentPracticeCompletionCases(firstParty:(page:Page)=>Promise<void>){
 const open=async(page:Page,width=390,recorded=false,schedule=true,withCoach=false,pack=false)=>{
  await firstParty(page);await page.setViewportSize({width,height:844});await page.clock.setFixedTime(new Date('2026-11-29T12:00:00Z'))
  await page.goto(origin+'/?training-inbox-review=1&training-assignment-feedback=1&training-single-assignment-focus=1&practice-completion-review=1'+(width===320?'&large=1':'')+(withCoach?'&practice-coach-review=1':'')+(pack?'&training-practice-pack=1':''))
  await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
  const source=await page.evaluate(()=>{const state=window as unknown as Preview;state.calendarFixture.personal=[];state.calendarFixture.competitions=[];state.calendarFixture.coach=[];state.calendarFixture.requests=[];return JSON.stringify(state.trainingAssignmentFocusFixture.assignments)})
  if(withCoach)await page.evaluate(()=>{const state=window as unknown as Preview,fixture=state.practiceCoachFixture,assignment=structuredClone(state.trainingAssignmentFocusFixture.assignments.find(row=>row.id==='training-return')!);Object.assign(assignment,{id:'cccccccc-cccc-4ccc-8ccc-000000009009',studentLinkId:fixture.links[0].id,title:'Recovery practice check-in',dueDate:'2026-12-05'});fixture.assignments.push(assignment)})
  await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="coach"]').click()
  if(recorded)await page.getByRole('button',{name:'Read feedback Baseline recovery drill',exact:true}).click()
  else await page.locator('[data-coach-next-assignment] button').click()
  const training=page.getByRole('dialog',{name:'Level Up training',exact:true}),calendar=page.getByRole('dialog',{name:'Your calendar',exact:true}),completion=page.getByRole('dialog',{name:'Practice completion',exact:true})
  const card=recorded?training.locator('.training-coach-feedback'):training.locator('.training-assignment-next')
  if(recorded&&pack)await card.locator('.training-feedback-drills summary').click()
  const replay=card.getByRole('button',{name:(recorded?'Revisit ':'Practice privately ')+(pack?'Split before the return':'Split-Step Rhythm'),exact:true})
  await replay.click()
  const scheduledTarget=pack&&width===320&&!recorded?'x'.repeat(160):'Six balanced recoveries.'
  if(schedule){
   await training.locator('[data-schedule-match-practice]').click();await calendar.getByLabel('Title',{exact:true}).fill('Sunday recovery practice')
   await calendar.getByLabel('Practice target',{exact:true}).fill(scheduledTarget);await calendar.locator('[name="date"]').fill('2026-11-29')
   await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Save private practice',exact:true}).click();await expect(calendar).toHaveCount(0)
  }
  await expect(training.locator('[data-assignment-practice-completion]')).toHaveCount(0)
  await training.getByRole('button',{name:'Start training',exact:true}).click();await training.getByRole('textbox',{name:'Your training note',exact:true}).fill(privateNote)
  await training.getByRole('combobox',{name:'Self-rated proof (0–5)',exact:true}).selectOption('4');await training.getByRole('button',{name:'Save completed session',exact:true}).click();await expect(replay).toBeVisible()
  return {training,calendar,completion,replay,source,scheduledTarget,review:training.locator('[data-assignment-practice-completion]')}
 }
 const state=(page:Page)=>page.evaluate(()=>{const s=window as unknown as Preview;return {snapshot:s.completionSnapshot(),reads:s.completionFixture.reads,writes:s.completionFixture.writes,counts:s.trainingFeedbackFixture,source:JSON.stringify(s.trainingAssignmentFocusFixture.assignments)}})
 const scheduleNext=async(page:Page,width=390,pack=true)=>{
  const opened=await open(page,width,true,true,false,pack),{completion,calendar,review,training}=opened
  await review.click();await completion.getByRole('button',{name:'Review completion',exact:true}).click();await completion.getByRole('button',{name:'Confirm completed practice',exact:true}).click();await expect(completion.getByRole('heading',{name:'Completed practice',exact:true})).toBeVisible()
  const original=(await state(page)).snapshot.personal[0],session=(await state(page)).snapshot.sessions[0]
  await completion.getByRole('button',{name:'Schedule again',exact:true}).click();await calendar.getByLabel('Title',{exact:true}).fill('Next recovery practice');await calendar.locator('[name="date"]').fill('2026-12-06');await calendar.locator('[name="time"]').fill('18:30');await calendar.getByRole('button',{name:'Review practice',exact:true}).click()
  if(width===320&&pack)await page.evaluate(()=>{(window as unknown as Preview).calendarFixture.loseWrite=true})
  await calendar.getByRole('button',{name:'Save private practice',exact:true}).click();if(width===320&&pack)await calendar.getByRole('button',{name:'Check saved entry',exact:true}).click();await expect(calendar).toHaveCount(0);await expect(completion).toContainText('New practice saved. The completed practice is unchanged.');await completion.getByRole('button',{name:'Back',exact:true}).click()
  const nextId=(await state(page)).snapshot.personal.find(item=>item.id!==original.id)!.id
  return {...opened,original,session,nextId,next:training.locator('[data-next-coach-practice-open]')}
 }
 for(const width of [320,390])for(const pack of [false,true])test(`Coach next practice: ${pack?'pack':'single'} drill opens the new date and retains its completed session at ${width}px`,async({page},info)=>{
  const {training,calendar,completion,review,source,original,session,nextId,next}=await scheduleNext(page,width,pack),receipt=training.getByRole('region',{name:'Saved coach practice',exact:true})
  await expect(review).toHaveText('View saved session');await expect(receipt).toContainText('Practice completed');await expect(receipt.locator('[data-next-coach-practice]')).toContainText('Next recovery practice');await expect(receipt.locator('[data-next-coach-practice]')).toContainText('Dec 6');await expect(next).toBeFocused();await expect(next).toBeInViewport({ratio:1});expect(await training.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);await training.screenshot({path:info.outputPath('completed-and-next-practice.png'),scale:'css'})
  await review.click();await expect(completion.getByRole('region',{name:'Scheduled practice',exact:true})).toContainText('Sunday recovery practice');await expect(completion).toContainText(privateNote);await completion.getByRole('button',{name:'Back',exact:true}).click();await expect(next).toBeVisible();await next.click();await expect(training.getByRole('region',{name:'Last confirmed practice plan',exact:true})).toContainText('Next recovery practice');await expect(training.locator('[data-assignment-practice-completion]')).toHaveCount(0)
  if(pack)await expect(training.locator('[data-pack-rep-title]')).toHaveText('Split before the return');else await expect(training.locator('[data-assignment-rep-title]')).toHaveText('Baseline recovery drill')
  await training.locator('[data-schedule-match-practice]').click();await expect(calendar.getByRole('heading',{name:'Edit practice date',exact:true})).toBeFocused();await expect(calendar.locator('[name="date"]')).toHaveValue('2026-12-06');await calendar.locator('[name="date"]').fill('2026-12-07');await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Save changes',exact:true}).click();await expect(calendar).toHaveCount(0);await training.getByRole('button',{name:'Back to training inbox',exact:true}).click();await expect(receipt.locator('[data-next-coach-practice]')).toContainText('Dec 7');await expect(review).toHaveText('View saved session')
  const saved=await state(page);expect(saved.snapshot.personal.find(item=>item.id===original.id)).toEqual(original);expect(saved.snapshot.personal.find(item=>item.id===nextId)).toMatchObject({date:'2026-12-07',practiceFocus:original.practiceFocus});expect(saved.snapshot.personal.find(item=>item.id===nextId)).not.toHaveProperty('practiceCompletion');expect(saved.snapshot.receipts).toHaveLength(1);expect(new Map(saved.snapshot.receipts).get(original.id)?.sessionId).toBe(session.id);expect(saved.writes).toBe(1);expect(saved.counts).toMatchObject({practiceSaves:1,assignmentWrites:0});expect(saved.source).toBe(source)
 })
 test('Coach next practice: a new session requires its own confirmation and never inherits the earlier completion',async({page})=>{
  const {training,completion,review,original,session,nextId,next}=await scheduleNext(page);await next.click();await training.getByRole('button',{name:'Start training',exact:true}).click();await training.getByRole('combobox',{name:'Self-rated proof (0–5)',exact:true}).selectOption('2');await training.getByRole('button',{name:'Save completed session',exact:true}).click();await expect(review).toHaveText('Review completion');await expect(training.locator('[data-next-coach-practice-open]')).toHaveCount(0);await expect(training.locator('[data-saved-practice-session]')).toContainText('Self-rated proof 2 / 5')
  const before=await state(page),second=before.snapshot.sessions.find(item=>item.id!==session.id)!;expect(before.snapshot.receipts).toHaveLength(1);expect(before.writes).toBe(1);await review.click();await expect(completion.getByRole('region',{name:'Scheduled practice',exact:true})).toContainText('Next recovery practice');await expect(completion.getByRole('combobox',{name:'Saved session',exact:true})).toHaveValue(second.id);await completion.getByRole('button',{name:'Review completion',exact:true}).click();await completion.getByRole('button',{name:'Confirm completed practice',exact:true}).click();await completion.getByRole('button',{name:'Back',exact:true}).click()
  const saved=await state(page);expect(saved.snapshot.receipts).toHaveLength(2);expect(new Map(saved.snapshot.receipts).get(original.id)?.sessionId).toBe(session.id);expect(new Map(saved.snapshot.receipts).get(nextId)?.sessionId).toBe(second.id);expect(saved.counts).toMatchObject({practiceSaves:2,assignmentWrites:0});await expect(review).toHaveText('View saved session')
 })
 test('Coach next practice: deleting the new date retains the earlier completed practice and its session',async({page})=>{
  const {training,calendar,completion,review,original,session,next}=await scheduleNext(page);await next.click();await training.locator('[data-schedule-match-practice]').click();await calendar.getByRole('button',{name:'Delete event',exact:true}).click();await calendar.getByRole('button',{name:'Delete event',exact:true}).click();await expect(calendar).toHaveCount(0);await training.getByRole('button',{name:'Back to training inbox',exact:true}).click();await expect(next).toHaveCount(0);await expect(review).toHaveText('View saved session');await review.click();await expect(completion.getByRole('heading',{name:'Completed practice',exact:true})).toBeVisible();const saved=await state(page);expect(saved.snapshot.personal).toEqual([original]);expect(saved.snapshot.receipts).toHaveLength(1);expect(saved.snapshot.receipts[0][1].sessionId).toBe(session.id);expect(saved.writes).toBe(1)
 })
 test('Coach next practice: cancelling a new date and changing accounts cannot leave a stale next-practice action',async({page})=>{
  const {training,calendar,completion,review}=await open(page,390,true,true,false,true);await review.click();await completion.getByRole('button',{name:'Review completion',exact:true}).click();await completion.getByRole('button',{name:'Confirm completed practice',exact:true}).click();await completion.getByRole('button',{name:'Schedule again',exact:true}).click();await calendar.getByLabel('Title',{exact:true}).fill('Cancelled practice');await calendar.getByRole('button',{name:'Review practice',exact:true}).click();const oldSave=await calendar.getByRole('button',{name:'Save private practice',exact:true}).elementHandle();await calendar.getByRole('button',{name:'Keep editing',exact:true}).click();await calendar.getByRole('button',{name:'Cancel',exact:true}).click();await calendar.getByRole('button',{name:'Discard and close',exact:true}).click();await completion.getByRole('button',{name:'Back',exact:true}).click();await expect(training.locator('[data-next-coach-practice-open]')).toHaveCount(0);await oldSave!.evaluate(el=>(el as HTMLButtonElement).click());expect((await state(page)).snapshot.personal).toHaveLength(1)
  await review.click();await completion.getByRole('button',{name:'Schedule again',exact:true}).click();await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click());await expect(training).toHaveCount(0);await expect(calendar).toHaveCount(0);await expect(completion).toHaveCount(0);await oldSave!.evaluate(el=>(el as HTMLButtonElement).click());expect((await state(page)).snapshot.personal).toHaveLength(1);expect((await state(page)).writes).toBe(1)
 })
 for(const width of [320,390])for(const recorded of [false,true])test(`Coach pack completion: ${recorded?'reviewed':'active'} drill shows exact saved proof and target before explicit completion at ${width}px`,async({page},info)=>{
  const {training,completion,review,source,scheduledTarget}=await open(page,width,recorded,true,false,true),receipt=training.getByRole('region',{name:'Saved coach practice',exact:true}),before=await state(page),session=before.snapshot.sessions[0]
  await expect(receipt).toContainText('Session saved privately');await expect(receipt.locator('[data-saved-practice-session]')).toContainText(session.drillTitle);await expect(receipt.locator('[data-saved-practice-session]')).toContainText('Self-rated proof 4 / 5');await expect(receipt.locator('[data-saved-practice-session]')).toContainText('0m 0s timed');await expect(receipt.locator('[data-saved-practice-target]')).toContainText(scheduledTarget);await expect(receipt).not.toContainText(privateNote);await expect(receipt).not.toContainText('Practice marked completed.');await expect(review).toBeFocused();await expect(review).toBeInViewport({ratio:1});expect(await receipt.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);expect(await training.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);expect(before.reads).toBe(0);expect(before.writes).toBe(0);expect(before.snapshot.receipts).toHaveLength(0)
  expect(await receipt.evaluate(el=>{const rect=el.getBoundingClientRect(),dialog=el.closest('dialog')!,header=dialog.querySelector('.training-inbox-header')!.getBoundingClientRect(),bounds=dialog.getBoundingClientRect();return rect.top>=header.bottom+8&&rect.bottom<=bounds.bottom-8})).toBe(true);await training.screenshot({path:info.outputPath('pack-saved-session-receipt.png'),scale:'css'});await review.click();await expect(completion.getByRole('combobox',{name:'Saved session',exact:true})).toHaveValue(session.id);await expect(completion.getByRole('region',{name:'Scheduled practice',exact:true})).toContainText(scheduledTarget);await expect(completion).toContainText(privateNote);await completion.getByRole('button',{name:'Review completion',exact:true}).click();expect((await state(page)).writes).toBe(0)
  if(width===320&&!recorded)await page.evaluate(()=>{(window as unknown as Preview).completionFixture.loseWrite=true})
  await completion.getByRole('button',{name:'Confirm completed practice',exact:true}).click();if(width===320&&!recorded)await completion.getByRole('button',{name:'Check saved completion',exact:true}).click();await expect(completion.getByRole('heading',{name:'Completed practice',exact:true})).toBeVisible();await completion.getByRole('button',{name:'Back',exact:true}).click();await expect(receipt).toContainText('Practice completed');await expect(receipt.locator('[data-saved-practice-session]')).toContainText('Self-rated proof 4 / 5');await expect(receipt.locator('[data-saved-practice-target]')).toContainText(scheduledTarget);await expect(review).toHaveText('View saved session');await expect(review).toBeFocused();await expect(review).toBeInViewport({ratio:1})
  const saved=await state(page);expect(saved.writes).toBe(1);expect(saved.snapshot.receipts).toHaveLength(1);expect(saved.snapshot.receipts[0][1].sessionId).toBe(session.id);expect(saved.counts).toMatchObject({practiceSaves:1,assignmentWrites:0});expect(saved.source).toBe(source);await training.screenshot({path:info.outputPath('pack-completion-receipt.png'),scale:'css'})
 })
 test('Coach pack completion: repeated drills keep the exact session, target and completion receipt separate',async({page})=>{
  const {training,calendar,completion,review,source}=await open(page,390,true,true,false,true)
  const first=(await state(page)).snapshot.sessions[0];await review.click();await completion.getByRole('button',{name:'Review completion',exact:true}).click();await completion.getByRole('button',{name:'Confirm completed practice',exact:true}).click();await completion.getByRole('button',{name:'Back',exact:true}).click()
  await training.locator('.training-coach-feedback').getByRole('button',{name:'Revisit Warm up the split step',exact:true}).click();await expect(training.locator('[data-assignment-practice-completion]')).toHaveCount(0);await training.locator('[data-schedule-match-practice]').click();await calendar.getByLabel('Title',{exact:true}).fill('Sunday recovery practice');await calendar.getByLabel('Practice target',{exact:true}).fill('Four quiet split steps.');await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Save private practice',exact:true}).click();await expect(calendar).toHaveCount(0)
  await training.getByRole('button',{name:'Start training',exact:true}).click();await training.getByRole('textbox',{name:'Your training note',exact:true}).fill('SECOND_SESSION_PRIVATE_NOTE');await training.getByRole('combobox',{name:'Self-rated proof (0–5)',exact:true}).selectOption('2');await training.getByRole('button',{name:'Save completed session',exact:true}).click()
  const receipt=training.getByRole('region',{name:'Saved coach practice',exact:true}),second=(await state(page)).snapshot.sessions.find(row=>row.id!==first.id)!
  await expect(receipt.locator('[data-saved-practice-session]')).toContainText('Self-rated proof 2 / 5');await expect(receipt.locator('[data-saved-practice-target]')).toContainText('Four quiet split steps.');await expect(receipt).not.toContainText('Six balanced recoveries.');await expect(receipt).not.toContainText('Self-rated proof 4 / 5');await expect(receipt).not.toContainText('SECOND_SESSION_PRIVATE_NOTE');await review.click();await expect(completion.getByRole('combobox',{name:'Saved session',exact:true})).toHaveValue(second.id);await completion.getByRole('button',{name:'Review completion',exact:true}).click();await completion.getByRole('button',{name:'Confirm completed practice',exact:true}).click();await completion.getByRole('button',{name:'Back',exact:true}).click()
  const saved=await state(page);expect(saved.snapshot.receipts).toHaveLength(2);expect(new Set(saved.snapshot.receipts.map(row=>row[1].sessionId))).toEqual(new Set([first.id,second.id]));expect(saved.snapshot.personal).toHaveLength(2);expect(saved.writes).toBe(2);expect(saved.counts).toMatchObject({practiceSaves:2,assignmentWrites:0});expect(saved.source).toBe(source)
  const old=await review.elementHandle();await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click());await expect(training).toHaveCount(0);await old!.evaluate(el=>(el as HTMLButtonElement).click());await expect(completion).toHaveCount(0);await expect(page.locator('[data-saved-practice-session]')).toHaveCount(0)
 })
 test('Coach pack completion: unscheduled practice has no completion receipt or request',async({page})=>{
  const {training,review}=await open(page,390,true,false,false,true);await expect(review).toHaveCount(0);await expect(training.locator('[data-saved-practice-session]')).toHaveCount(0);const saved=await state(page);expect(saved.snapshot.personal).toHaveLength(0);expect(saved.reads).toBe(0);expect(saved.writes).toBe(0);expect(saved.counts).toMatchObject({practiceSaves:1,assignmentWrites:0})
 })
 for(const width of [320,390])for(const recorded of [false,true])test(`Coach practice completion: ${recorded?'recorded':'active'} practice reviews the exact private session at ${width}px`,async({page},info)=>{
  const {training,completion,review,source}=await open(page,width,recorded)
  await expect(review).toHaveText('Review completion');await expect(review).toBeFocused();await expect(review).toBeInViewport({ratio:1})
  await expect(training.getByRole('region',{name:'Saved coach practice',exact:true})).toContainText('Sunday recovery practice')
  const before=await state(page);expect(before.reads).toBe(0);expect(before.writes).toBe(0);expect(before.counts).toMatchObject({practiceSaves:1,assignmentWrites:0});expect(before.snapshot.personal).toHaveLength(1)
  expect(before.snapshot.sessions[0].note).toContain(privateNote);expect(before.snapshot.sessions[0].note).not.toContain('Six balanced recoveries.')
  await review.click();await expect(completion).toContainText(privateNote);await expect(completion).toContainText('Six balanced recoveries.')
  await expect(completion.getByRole('combobox',{name:'Saved session',exact:true})).toHaveValue(before.snapshot.sessions[0].id)
  await completion.screenshot({path:info.outputPath('coach-practice-completion-review.png'),scale:'css'});expect(await completion.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  await completion.getByRole('button',{name:'Review completion',exact:true}).click();expect((await state(page)).writes).toBe(0)
  if(width===320&&!recorded)await page.evaluate(()=>{(window as unknown as Preview).completionFixture.loseWrite=true})
  await completion.getByRole('button',{name:'Confirm completed practice',exact:true}).click()
  if(width===320&&!recorded)await completion.getByRole('button',{name:'Check saved completion',exact:true}).click()
  await expect(completion.getByRole('heading',{name:'Completed practice',exact:true})).toBeVisible();await completion.getByRole('button',{name:'Back',exact:true}).click()
  await expect(review).toHaveText('View saved session');await expect(review).toBeFocused();await expect(review).toBeInViewport({ratio:1});await training.screenshot({path:info.outputPath('coach-practice-completion-return.png'),scale:'css'})
  const saved=await state(page);expect(saved.writes).toBe(1);expect(saved.snapshot.receipts).toHaveLength(1);expect(saved.snapshot.sessions).toHaveLength(1);expect(saved.source).toBe(source);expect(saved.counts).toMatchObject({practiceSaves:1,assignmentWrites:0})
  await review.click();await expect(completion.getByRole('heading',{name:'Completed practice',exact:true})).toBeVisible();expect((await state(page)).writes).toBe(1)
 })
 test('Coach practice completion: unscheduled practice saves without a completion shortcut or request',async({page})=>{
  const {review}=await open(page,390,false,false);await expect(review).toHaveCount(0)
  const saved=await state(page);expect(saved.snapshot.personal).toHaveLength(0);expect(saved.snapshot.sessions).toHaveLength(1);expect(saved.reads).toBe(0);expect(saved.writes).toBe(0)
 })
 test('Coach practice completion: a title refresh retains the shortcut while a moved practice clears it',async({page})=>{
  const {training,calendar,completion,review,replay}=await open(page);await replay.click();await expect(review).toHaveCount(1)
  const old=await review.elementHandle();await review.click()
  await training.getByRole('button',{name:'Start training',exact:true}).evaluate(button=>(button as HTMLButtonElement).click());await training.locator('[data-schedule-match-practice]').evaluate(button=>(button as HTMLButtonElement).click())
  await expect(training.locator('[data-clock]')).toHaveCount(0);await expect(calendar).toHaveCount(0)
  await completion.getByRole('button',{name:'Back',exact:true}).click();await expect(review).toBeFocused()
  await page.evaluate(()=>{(window as unknown as Preview).calendarFixture.personal[0].title='Renamed recovery practice'})
  await training.locator('[data-schedule-match-practice]').click();await calendar.getByRole('button',{name:'Cancel',exact:true}).click();await expect(review).toHaveCount(1)
  await page.evaluate(()=>{(window as unknown as Preview).calendarFixture.personal[0].date='2026-12-05'})
  await training.locator('[data-schedule-match-practice]').click();await calendar.getByRole('button',{name:'Cancel',exact:true}).click();await expect(review).toHaveCount(0)
  const reads=(await state(page)).reads;await old!.evaluate(button=>(button as HTMLButtonElement).click());await expect(completion).toHaveCount(0);expect((await state(page)).reads).toBe(reads);expect((await state(page)).writes).toBe(0)
 })
 test('Coach practice completion: a deliberate second date never inherits the first session shortcut',async({page})=>{
  const {training,calendar,review,replay}=await open(page);await replay.click();await expect(review).toHaveCount(1)
  await training.locator('[data-drill-fold="tools"] > summary').click();await training.getByRole('button',{name:'Schedule another practice',exact:true}).click()
  await calendar.locator('[name="date"]').fill('2026-12-05');await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Save private practice',exact:true}).click()
  await expect(review).toHaveCount(0);const saved=await state(page);expect(saved.snapshot.personal).toHaveLength(2);expect(saved.snapshot.sessions).toHaveLength(1);expect(saved.writes).toBe(0)
 })
 test('Coach practice completion: failed reads retry and account cleanup discards a pending lookup',async({page})=>{
  const {training,completion,review}=await open(page)
  await page.evaluate(()=>{(window as unknown as Preview).completionFixture.failRead=true});await review.click();await expect(completion).toContainText('Practice completion is unavailable.')
  await completion.getByRole('button',{name:'Retry',exact:true}).click();await expect(completion.getByRole('combobox',{name:'Saved session',exact:true})).toBeVisible();await completion.getByRole('button',{name:'Back',exact:true}).click();await expect(review).toBeFocused()
  const old=await review.elementHandle();await page.evaluate(()=>{(window as unknown as Preview).completionFixture.defer=true});await review.click();await expect(completion).toContainText('Checking the saved practice and session')
  await page.evaluate(()=>{document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click();(window as unknown as Preview).completionFixture.release()})
  await expect(training).toHaveCount(0);await expect(completion).toHaveCount(0);await old!.evaluate(button=>(button as HTMLButtonElement).click());expect((await state(page)).writes).toBe(0)
 })
 test('Coach practice completion: an explicit coach check-in refreshes assignments and returns to the saved practice',async({page})=>{
  const {training,completion,review}=await open(page,390,false,true,true)
  await review.click();await completion.getByRole('button',{name:'Review completion',exact:true}).click();await completion.getByRole('button',{name:'Confirm completed practice',exact:true}).click()
  await completion.getByRole('button',{name:'Prepare coach check-in',exact:true}).click();const handoff=page.getByRole('dialog',{name:'Practice coach check-in',exact:true})
  await handoff.getByRole('radio',{name:/Recovery practice check-in/}).check();await handoff.getByRole('button',{name:'Continue to check-in',exact:true}).click()
  const editor=page.getByRole('dialog',{name:'Coach assignment check-in',exact:true});await expect(editor.getByRole('textbox',{name:'Your recap',exact:true})).not.toHaveValue(new RegExp(privateNote))
  await editor.getByRole('button',{name:'Review check-in',exact:true}).click();await editor.getByRole('button',{name:'Send check-in',exact:true}).click();await expect(handoff.getByRole('heading',{name:'Check-in saved',exact:true})).toBeVisible()
  await handoff.getByRole('button',{name:'Back',exact:true}).click();const reads=await page.evaluate(()=>(window as unknown as Preview).practiceCoachFixture.reads)
  await completion.getByRole('button',{name:'Back',exact:true}).click();await expect(training.locator('[data-coach-refresh]')).toBeEnabled();await expect(review).toHaveText('View saved session');await expect(review).toBeFocused();await expect(review).toBeInViewport({ratio:1})
  expect(await page.evaluate(()=>(window as unknown as Preview).practiceCoachFixture.reads)).toBeGreaterThan(reads);expect(await page.evaluate(()=>(window as unknown as Preview).practiceCoachFixture.writes)).toBe(1);await expect(training.locator('[data-notice]')).toBeEmpty()
 })
}
