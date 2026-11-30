import {test,expect,type Page} from '@playwright/test'

const origin='http://127.0.0.1:4283',privateNote='Keep my timing cue private.',ownProof='Recover before the next ball.'
type Preview=Window&{coachRoundWrites:{path:string;method:string;body:string}[]}
export function registerCoachRoundCheckInCases(firstParty:(page:Page)=>Promise<void>){
 const open=async(page:Page,width=390,counts=true,lost=false,context='alone')=>{
  await firstParty(page);await page.setViewportSize({width,height:844})
  await page.goto(origin+'/?training-inbox-review=1&training-assignment-feedback=1&training-single-assignment-focus=1'+(width===320?'&large=1':'')+(lost?'&training-session-lost-response=1&training-check-in-lost-response=1':''))
  await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
  await page.evaluate(()=>{
   const state=window as unknown as Preview;state.coachRoundWrites=[];const original=window.fetch.bind(window)
   window.fetch=async(input,init)=>{const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href),method=init?.method??'GET';if(['POST','PATCH'].includes(method)&&['/api/player/level-up-sessions','/api/player/coach-assignments'].includes(url.pathname))state.coachRoundWrites.push({path:url.pathname,method,body:String(init?.body)});return original(input,init)}
  })
  await page.getByRole('button',{name:'More',exact:true}).click();await page.locator('[data-app-destination="coach"]').click();await page.locator('[data-coach-next-assignment] button').click()
  const training=page.getByRole('dialog',{name:'Level Up training',exact:true}),assignment=training.locator('.training-assignment-next'),checkIn=assignment.getByRole('button',{name:'Open check-in Return depth under pressure',exact:true})
  await assignment.getByRole('button',{name:'Practice privately Split-Step Rhythm',exact:true}).click();await training.getByRole('button',{name:'Start training',exact:true}).click()
  await training.getByRole('combobox',{name:'Training context',exact:true}).selectOption(context)
  if(counts){await training.getByRole('spinbutton',{name:'Round 1',exact:true}).fill('0');await training.getByRole('spinbutton',{name:'Round 3',exact:true}).fill('8')}
  await training.getByRole('combobox',{name:'Self-rated proof (0–5)',exact:true}).selectOption('4');await training.getByRole('textbox',{name:'Your training note',exact:true}).fill(privateNote)
  await training.getByRole('button',{name:'Save completed session',exact:true}).click();if(lost)await training.getByRole('button',{name:'Check whether this session saved',exact:true}).click()
  await expect(checkIn).toBeFocused();await checkIn.click()
  const editor=page.getByRole('dialog',{name:'Coach assignment check-in',exact:true}),proof=editor.getByRole('textbox',{name:'Proof or next-match cue',exact:true}),recap=editor.getByRole('textbox',{name:'Your recap',exact:true}),add=editor.getByRole('button',{name:'Add practice stats',exact:true})
  await expect(proof).toBeEmpty();await expect(recap).toBeEmpty()
  return {training,editor,proof,recap,add}
 }
 const writes=async(page:Page)=>page.evaluate(()=>(window as unknown as Preview).coachRoundWrites)
 for(const width of [320,390])test(`Coach proof budget: live counts preserve typing and track Add, Undo and draft returns at ${width}px`,async({page},info)=>{
  const {editor,proof,recap,add}=await open(page,width),recapCount=editor.locator('[data-recap-count]'),proofCount=editor.locator('[data-evidence-count]'),space=editor.locator('[data-practice-space]')
  await expect(recapCount).toHaveText('700 characters left.');await expect(proofCount).toHaveText('300 characters left.');await expect(space).toBeHidden();await expect(recap).toHaveAccessibleDescription('700 characters left.');await expect(proof).toHaveAccessibleDescription(/300 characters left/)
  await recap.fill('My recap.');await expect(recapCount).toHaveText('691 characters left.');await proof.fill(ownProof)
  await proof.evaluate(input=>(input as HTMLTextAreaElement).setSelectionRange(3,3));await proof.press('x');const typed=ownProof.slice(0,3)+'x'+ownProof.slice(3)
  await expect(proof).toHaveValue(typed);expect(await proof.evaluate(input=>(input as HTMLTextAreaElement).selectionStart)).toBe(4);await expect(proof).toBeFocused();await expect(proofCount).toHaveText(`${300-typed.length} characters left.`)
  await add.click();const added=await proof.inputValue();await expect(proofCount).toHaveText(`${300-added.length} characters left.`);await editor.locator('[data-undo-practice]').click();await expect(proof).toHaveValue(typed);await expect(proofCount).toHaveText(`${300-typed.length} characters left.`)
  await editor.getByRole('button',{name:'Review check-in',exact:true}).click();await editor.getByRole('button',{name:'Edit recap',exact:true}).click();await expect(recapCount).toHaveText('691 characters left.');await expect(proofCount).toHaveText(`${300-typed.length} characters left.`)
  await editor.getByRole('button',{name:'Close check-in',exact:true}).click();await editor.getByRole('button',{name:'Keep check-in',exact:true}).click();await expect(proof).toHaveValue(typed);await expect(proofCount).toHaveText(`${300-typed.length} characters left.`)
  expect(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);await proof.scrollIntoViewIfNeeded();await editor.screenshot({path:info.outputPath('coach-check-in-character-guidance.png'),scale:'css'});expect((await writes(page)).filter(row=>row.method==='PATCH')).toHaveLength(0)
 })
 test('Coach proof budget: exact space guidance counts only missing stats and clears at the limit',async({page},info)=>{
  const {editor,proof,add}=await open(page,320),space=editor.locator('[data-practice-space]'),proofCount=editor.locator('[data-evidence-count]'),stats=`Split-Step Rhythm · ${await editor.locator('#coach-practice-stats p').textContent()}`,rounds=(await editor.locator('[data-coach-practice-rounds]').textContent())!.replace('Logged rounds',''),needed=rounds.length+1,before=stats+'\n'+'x'.repeat(300-stats.length-1)
  await proof.fill(before);const help=`Shorten your proof by ${needed} characters to add these stats.`;await expect(space).toHaveText(help);await expect(add).toHaveAccessibleDescription(new RegExp(help.replace('.','\\.')));await expect(proofCount).toHaveText('0 characters left.')
  await space.scrollIntoViewIfNeeded();await editor.screenshot({path:info.outputPath('coach-proof-space-guidance.png'),scale:'css'})
  await add.click();await expect(proof).toHaveValue(before);await expect(editor.getByRole('status')).toHaveText(help);await expect(proof).toBeFocused();await expect(space).toBeHidden()
  await proof.fill(before.slice(0,301-needed));await expect(space).toHaveText('Shorten your proof by 1 character to add these stats.');await add.click();await expect(editor.getByRole('status')).toHaveText('Shorten your proof by 1 character to add these stats.')
  const fitting=before.slice(0,300-needed);await proof.fill(fitting);await expect(space).toBeHidden();await expect(editor.locator('[data-check-in-status]')).toBeEmpty();await add.click();await expect(proof).toHaveValue(fitting+'\n'+rounds);await expect(proofCount).toHaveText('0 characters left.');await expect(space).toBeHidden()
  await editor.locator('[data-undo-practice]').click();await expect(proof).toHaveValue(fitting);await expect(proofCount).toHaveText(`${needed} characters left.`);await expect(space).toBeHidden();expect(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  await proof.scrollIntoViewIfNeeded();await editor.screenshot({path:info.outputPath('coach-proof-space-at-limit.png'),scale:'css'});expect((await writes(page)).filter(row=>row.method==='PATCH')).toHaveLength(0)
 })
 test('Coach proof budget: field limits and over-limit messages identify the correct field',async({page})=>{
  const {editor,proof,recap}=await open(page);await expect(recap).toHaveAttribute('maxlength','700');await expect(proof).toHaveAttribute('maxlength','300')
  await recap.fill('x'.repeat(699));await expect(editor.locator('[data-recap-count]')).toHaveText('1 character left.');await proof.fill('🎾'+'x'.repeat(297));await expect(editor.locator('[data-evidence-count]')).toHaveText('1 character left.')
  await recap.fill('x'.repeat(700));await expect(editor.locator('[data-recap-count]')).toHaveText('0 characters left.');await proof.fill('x'.repeat(300));await expect(editor.locator('[data-evidence-count]')).toHaveText('0 characters left.')
  await editor.getByRole('button',{name:'Review check-in',exact:true}).click();await expect(editor.getByRole('heading',{name:'Review check-in',exact:true})).toBeVisible();await editor.getByRole('button',{name:'Edit recap',exact:true}).click();await expect(editor.locator('[data-evidence-count]')).toHaveText('0 characters left.')
  await proof.evaluate(input=>{(input as HTMLTextAreaElement).value='x'.repeat(301);input.dispatchEvent(new Event('input',{bubbles:true}))});await expect(editor.locator('[data-evidence-count]')).toHaveText('1 character over the limit.')
  await editor.locator('[data-form]').evaluate(form=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));await expect(editor.getByRole('status')).toHaveText('Keep your proof to 300 characters.');await expect(proof).toBeFocused()
  await recap.evaluate(input=>{(input as HTMLTextAreaElement).value='x'.repeat(701);input.dispatchEvent(new Event('input',{bubbles:true}))});await expect(editor.locator('[data-recap-count]')).toHaveText('1 character over the limit.')
  await editor.locator('[data-form]').evaluate(form=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));await expect(editor.getByRole('status')).toHaveText('Keep your recap to 700 characters.');await expect(recap).toBeFocused();expect((await writes(page)).filter(row=>row.method==='PATCH')).toHaveLength(0)
  await recap.fill('My completed practice recap.');await proof.fill('x'.repeat(300));await editor.getByRole('button',{name:'Review check-in',exact:true}).click();await editor.getByRole('button',{name:'Send check-in',exact:true}).click();await expect(editor).toHaveCount(0)
  const sent=(await writes(page)).filter(row=>row.method==='PATCH');expect(sent).toHaveLength(1);expect(JSON.parse(sent[0].body).evidence).toBe('x'.repeat(300));expect(sent[0].body).not.toContain(privateNote)
 })
 for(const width of [320,390])test(`Coach stats undo: restores earlier proof without removing pre-existing lines at ${width}px`,async({page},info)=>{
  const {editor,proof,recap,add}=await open(page,width),undo=editor.locator('[data-undo-practice]')
  await expect(undo).toBeHidden();const stats=`Split-Step Rhythm · ${await editor.locator('#coach-practice-stats p').textContent()}`,before=width===320?ownProof+'\n \n':ownProof+'\n'+stats
  await proof.fill(before);await recap.fill('My first recap.');await add.click();const added=await proof.inputValue();expect(added).not.toBe(before);await expect(undo).toBeVisible()
  await add.click();await expect(proof).toHaveValue(added);await expect(editor.getByRole('status')).toHaveText('These practice stats are already in your proof.')
  await recap.fill('My revised recap.');await undo.scrollIntoViewIfNeeded();await editor.screenshot({path:info.outputPath('coach-stats-undo.png'),scale:'css'});expect(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  await undo.click();await expect(proof).toHaveValue(before);await expect(proof).toBeFocused();await expect(proof).toBeInViewport({ratio:1});await expect(recap).toHaveValue('My revised recap.');await expect(undo).toBeHidden()
  await expect(editor.getByRole('status')).toHaveText('Stats addition undone. Your earlier proof is restored.');expect((await writes(page)).filter(row=>row.method==='PATCH')).toHaveLength(0)
  await add.click();await undo.click();await expect(proof).toHaveValue(before)
 })
 test('Coach stats undo: editing proof invalidates undo and hidden old controls cannot replace the new text',async({page})=>{
  const {editor,proof,add}=await open(page),undo=editor.locator('[data-undo-practice]');await proof.fill(ownProof);await add.click();const added=await proof.inputValue(),old=await undo.elementHandle()
  await proof.fill('My new proof after editing the stats.');await expect(undo).toBeHidden();await old!.evaluate(button=>(button as HTMLButtonElement).click());await expect(proof).toHaveValue('My new proof after editing the stats.')
  await proof.fill(added);await expect(undo).toBeHidden();await add.click();await expect(undo).toBeHidden();await expect(proof).toHaveValue(added)
  expect((await writes(page)).filter(row=>row.method==='PATCH')).toHaveLength(0)
 })
 test('Coach stats undo: matching stats already in the player’s proof create no undo action',async({page})=>{
  const {editor,proof,add}=await open(page),undo=editor.locator('[data-undo-practice]'),stats=`Split-Step Rhythm · ${await editor.locator('#coach-practice-stats p').textContent()}`,rounds=(await editor.locator('[data-coach-practice-rounds]').textContent())!.replace('Logged rounds',''),before=`${ownProof}\n${stats}\n${rounds}`
  await proof.fill(before);await add.click();await expect(proof).toHaveValue(before);await expect(undo).toBeHidden();await expect(editor.getByRole('status')).toHaveText('These practice stats are already in your proof.')
  expect((await writes(page)).filter(row=>row.method==='PATCH')).toHaveLength(0)
 })
 test('Coach stats undo: Keep and Edit retain undo while detached inputs cannot alter a reviewed draft',async({page})=>{
  const {editor,proof,recap,add}=await open(page),undo=editor.locator('[data-undo-practice]');await proof.fill(ownProof);await recap.fill('My own recap.');await add.click()
  await editor.getByRole('button',{name:'Close check-in',exact:true}).click();await editor.getByRole('button',{name:'Keep check-in',exact:true}).click();await expect(undo).toBeVisible()
  const added=await proof.inputValue(),oldUndo=await undo.elementHandle(),oldProof=await proof.elementHandle(),oldRecap=await recap.elementHandle(),oldForm=await editor.locator('[data-form]').elementHandle()
  await editor.getByRole('button',{name:'Review check-in',exact:true}).click();await oldUndo!.evaluate(button=>(button as HTMLButtonElement).click())
  for(const input of [oldProof,oldRecap])await input!.evaluate(element=>{(element as HTMLTextAreaElement).value='A detached edit.';element.dispatchEvent(new Event('input',{bubbles:true}))})
  await oldForm!.evaluate(form=>form.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true})));await expect(editor.locator('.coach-check-in-preview')).toContainText(added);await expect(editor.locator('.coach-check-in-preview')).toContainText('My own recap.')
  await editor.getByRole('button',{name:'Edit recap',exact:true}).click();await expect(proof).toHaveValue(added);await expect(recap).toHaveValue('My own recap.');await expect(undo).toBeVisible();await undo.click();await expect(proof).toHaveValue(ownProof)
  await editor.getByRole('button',{name:'Review check-in',exact:true}).click();await editor.getByRole('button',{name:'Send check-in',exact:true}).click();await expect(editor).toHaveCount(0)
  const checks=(await writes(page)).filter(row=>row.method==='PATCH');expect(checks).toHaveLength(1);expect(JSON.parse(checks[0].body)).toMatchObject({recap:'My own recap.',evidence:ownProof});expect(checks[0].body).not.toContain(privateNote)
 })
 test('Coach stats undo: account cleanup disables retained undo and proof controls',async({page})=>{
  const {editor,proof,add}=await open(page);await proof.fill(ownProof);await add.click();const undo=await editor.locator('[data-undo-practice]').elementHandle(),oldProof=await proof.elementHandle()
  await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click());await expect(editor).toHaveCount(0)
  await undo!.evaluate(button=>(button as HTMLButtonElement).click());await oldProof!.evaluate(element=>{(element as HTMLTextAreaElement).value='A stale proof.';element.dispatchEvent(new Event('input',{bubbles:true}))});await expect(editor).toHaveCount(0)
  expect((await writes(page)).filter(row=>row.method==='PATCH')).toHaveLength(0)
 })
 for(const [context,label,width] of [['alone','Solo',320],['partner','With a partner',390],['singles','Singles',320],['doubles','Doubles',390]] as const)test(`Coach practice context: ${context} is previewed and explicitly included at ${width}px`,async({page},info)=>{
  const {editor,proof,recap,add}=await open(page,width,true,false,context),stats=editor.locator('#coach-practice-stats p')
  await expect(stats).toContainText(`Self-rated proof 4/5 · ${label}`);await expect(add).toHaveAccessibleDescription(new RegExp(label));await expect(proof).toBeEmpty();await expect(editor).not.toContainText(privateNote)
  expect((await writes(page)).filter(row=>row.method==='PATCH')).toHaveLength(0)
  const line=`Split-Step Rhythm · ${await stats.textContent()}`,roundText=(await editor.locator('[data-coach-practice-rounds]').textContent())!.replace('Logged rounds',''),expected=`${ownProof}\n${line}\n${roundText}`
  await proof.fill(ownProof);await add.click();await expect(proof).toHaveValue(expected);await expect(proof).toBeFocused();await add.click();await expect(proof).toHaveValue(expected)
  if(context==='singles'||context==='partner'){await add.scrollIntoViewIfNeeded();await editor.screenshot({path:info.outputPath('coach-recorded-context.png'),scale:'css'})}
  expect(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  await recap.fill('Worked on balanced recovery.');await editor.getByRole('button',{name:'Review check-in',exact:true}).click();await expect(editor.locator('.coach-check-in-preview')).toContainText(line);await expect(editor.locator('.coach-check-in-preview')).not.toContainText(privateNote)
  await editor.getByRole('button',{name:'Edit recap',exact:true}).click();await expect(proof).toHaveValue(expected);await editor.getByRole('button',{name:'Review check-in',exact:true}).click();await editor.getByRole('button',{name:'Send check-in',exact:true}).click();await expect(editor).toHaveCount(0)
  const saved=await writes(page),session=saved.filter(row=>row.method==='POST'),checks=saved.filter(row=>row.method==='PATCH');expect(session).toHaveLength(1);expect(checks).toHaveLength(1)
  expect(JSON.parse(session[0].body).session.context).toBe(context);expect(JSON.parse(session[0].body).session.note).toContain(privateNote);expect(JSON.parse(checks[0].body).evidence).toBe(expected);expect(checks[0].body).not.toContain(privateNote)
 })
 test('Coach practice context: declining stats keeps the recorded setup private',async({page})=>{
  const {editor,proof,recap}=await open(page,320,true,false,'doubles');await expect(editor.locator('#coach-practice-stats p')).toContainText('Doubles')
  await recap.fill('Worked on the next recovery.');await proof.fill(ownProof);await editor.getByRole('button',{name:'Review check-in',exact:true}).click();await expect(editor.locator('.coach-check-in-preview')).not.toContainText('Doubles')
  await editor.getByRole('button',{name:'Send check-in',exact:true}).click();await expect(editor).toHaveCount(0)
  const check=(await writes(page)).filter(row=>row.method==='PATCH');expect(check).toHaveLength(1);expect(JSON.parse(check[0].body).evidence).toBe(ownProof);expect(check[0].body).not.toContain(privateNote)
 })
 for(const width of [320,390])test(`Coach round proof: confirmed partial results are optional and reviewed before sharing at ${width}px`,async({page},info)=>{
  const {training,editor,proof,recap,add}=await open(page,width,true,true),rounds=editor.locator('[data-coach-practice-rounds]')
  await expect(rounds).toContainText(/8\/20.*2 of 3 rounds logged/);await expect(add).toHaveAccessibleDescription(/8\/20/);await expect(editor).not.toContainText(privateNote)
  expect((await writes(page)).filter(row=>row.method==='PATCH')).toHaveLength(0)
  const stats=`Split-Step Rhythm · ${await editor.locator('#coach-practice-stats p').textContent()}`,roundText=(await rounds.textContent())!.replace('Logged rounds','')
  await proof.fill('x'.repeat(300));await add.click();await expect(proof).toHaveValue('x'.repeat(300));await expect(editor.getByRole('status')).toHaveText(`Shorten your proof by ${stats.length+roundText.length+2} characters to add these stats.`)
  await proof.fill(`${ownProof}\n${stats}`);await add.click();await expect(proof).toBeFocused();await expect(proof).toHaveValue(`${ownProof}\n${stats}\n${roundText}`);await add.click();await expect(proof).toHaveValue(`${ownProof}\n${stats}\n${roundText}`)
  expect(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);await add.scrollIntoViewIfNeeded();await editor.screenshot({path:info.outputPath('coach-logged-rounds.png'),scale:'css'})
  await recap.fill('I recovered with balance after each return.');await editor.getByRole('button',{name:'Review check-in',exact:true}).click()
  const review=editor.locator('.coach-check-in-preview');await expect(review).toContainText(roundText);await expect(review).toContainText(ownProof);await expect(review).not.toContainText(privateNote);await expect(review).not.toContainText('R1 0/10')
  expect((await writes(page)).filter(row=>row.method==='PATCH')).toHaveLength(0)
  await editor.getByRole('button',{name:'Edit recap',exact:true}).click();await expect(proof).toHaveValue(`${ownProof}\n${stats}\n${roundText}`);await editor.getByRole('button',{name:'Review check-in',exact:true}).click();await editor.screenshot({path:info.outputPath('coach-round-proof-review.png'),scale:'css'})
  await editor.getByRole('button',{name:'Send check-in',exact:true}).click();await editor.getByRole('button',{name:'Check saved check-in',exact:true}).click();await expect(editor).toHaveCount(0)
  const saved=await writes(page),sessions=saved.filter(row=>row.method==='POST'),checks=saved.filter(row=>row.method==='PATCH');expect(sessions).toHaveLength(1);expect(checks).toHaveLength(1)
  expect(JSON.parse(sessions[0].body).session.note).toContain(privateNote);expect(JSON.parse(checks[0].body).evidence).toBe(`${ownProof}\n${stats}\n${roundText}`);expect(checks[0].body).not.toContain(privateNote)
  const completed=training.locator('[data-inbox-fold="completed"]');await completed.locator('summary').first().click();await expect(completed).toContainText(roundText);await expect(completed).not.toContainText(privateNote)
 })
 test('Coach round proof: sending a personal cue without adding stats does not share the previewed counts',async({page})=>{
  const {editor,proof,recap}=await open(page);await expect(editor.locator('[data-coach-practice-rounds]')).toContainText('8/20')
  await recap.fill('Worked on my first move.');await proof.fill(ownProof);await editor.getByRole('button',{name:'Review check-in',exact:true}).click()
  await expect(editor.locator('.coach-check-in-preview')).not.toContainText('8/20');await editor.getByRole('button',{name:'Send check-in',exact:true}).click();await expect(editor).toHaveCount(0)
  const check=(await writes(page)).filter(row=>row.method==='PATCH');expect(check).toHaveLength(1);expect(JSON.parse(check[0].body).evidence).toBe(ownProof);expect(check[0].body).not.toContain(privateNote)
 })
 test('Coach round proof: uncounted notes keep the original stats and disconnected controls cannot add proof after owner cleanup',async({page})=>{
  const {editor,proof,add}=await open(page,390,false);await expect(editor.locator('[data-coach-practice-rounds]')).toHaveCount(0);await expect(add).not.toHaveAccessibleDescription(/rounds logged/)
  await add.click();await expect(proof).toHaveValue(/Split-Step Rhythm · Self-rated proof 4\/5/);await expect(proof).not.toHaveValue(/rounds logged/)
  const old=await add.elementHandle();await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-preview-owner]')!.click());await expect(editor).toHaveCount(0);await old!.evaluate(button=>(button as HTMLButtonElement).click());await expect(editor).toHaveCount(0);expect((await writes(page)).filter(row=>row.method==='PATCH')).toHaveLength(0)
 })
}
