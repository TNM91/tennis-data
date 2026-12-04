import {test,expect,type Page} from '@playwright/test'

type Preview=Window&{
 practiceTravelFixture:{patch:(fields:{facility?:string;status?:'cancelled'})=>void;requests:{path:string;method:string;body:{clientMessageId?:string}|null}[]}
 practiceCopyFixture:{loseNextAnnouncement:boolean;announcements:number}
 switchNavigationOwner:()=>void
}

export function registerPracticeFollowupCases(firstParty:(page:Page)=>Promise<void>){
 const setup=async(page:Page,width=390)=>{
  page.setDefaultTimeout(7000)
  await firstParty(page)
  await page.setViewportSize({width,height:844})
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00'))
  await page.goto('http://127.0.0.1:4283/?private-team-tools=captain&posted-practice=1&practice-location=1&practice-copy=upcoming&large=1')
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:/^Chats/}).click()
  await page.getByRole('button',{name:/Baseline Aces.*Weekend Tennis/}).click()
  await page.locator('.chat-room-options>summary').click()
  await page.locator('#chat-practices').click()
  const practices=page.getByRole('dialog',{name:'Captain practices',exact:true})
  await practices.getByRole('button',{name:/^Open practice/}).click()
  return practices
 }
 const editAndReturn=async(page:Page)=>{
  const practices=page.getByRole('dialog',{name:'Captain practices',exact:true})
  await practices.getByRole('button',{name:'Edit practice details',exact:true}).click()
  const edit=page.getByRole('dialog',{name:'Edit practice',exact:true})
  await edit.getByLabel('End time',{exact:true}).fill('20:00')
  await edit.getByRole('button',{name:'Review changes',exact:true}).click()
  await edit.getByRole('button',{name:'Save details only',exact:true}).click()
  await expect(edit.getByRole('heading',{name:'Practice updated',exact:true})).toBeFocused()
  await edit.getByRole('button',{name:'Back to practice',exact:true}).click()
  return practices.getByRole('region',{name:'Practice update follow-up',exact:true})
 }
 const writes=(page:Page)=>page.evaluate(()=>(window as unknown as Preview).practiceTravelFixture.requests.filter(r=>r.method!=='GET'))
 const share=(page:Page)=>page.getByRole('dialog',{name:'Share practice',exact:true})

 for(const width of [320,390])test('Captain practice follow-up survives navigation and clears only after the update is confirmed at '+width+'px',async({page},info)=>{
  const practices=await setup(page,width),followup=await editAndReturn(page)
  await expect(followup).toBeVisible()
  expect(await writes(page)).toHaveLength(1)
  await practices.getByRole('button',{name:'Back to practices',exact:true}).click()
  await practices.getByRole('button',{name:/^Open practice/}).click()
  await practices.getByRole('button',{name:'Refresh practices',exact:true}).click()
  await expect(followup).toBeVisible()
  expect(await practices.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  expect(await followup.evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)')
  await followup.screenshot({path:info.outputPath('captain-practice-followup.png'),scale:'css'})
  await followup.getByRole('button',{name:'Review team update',exact:true}).click()
  const announcement=share(page)
  await expect(announcement.getByRole('heading',{name:'Review practice announcement',exact:true})).toBeFocused()
  await expect(announcement).toContainText('Changed: Time:')
  expect(await writes(page)).toHaveLength(1)
  await announcement.getByRole('button',{name:'Keep editing',exact:true}).click()
  await announcement.getByRole('button',{name:'Back to practice',exact:true}).click()
  await announcement.getByRole('button',{name:'Discard and close',exact:true}).click()
  await expect(followup).toBeVisible()
  await followup.getByRole('button',{name:'Review team update',exact:true}).click()
  if(width===320)await page.evaluate(()=>(window as unknown as Preview).practiceCopyFixture.loseNextAnnouncement=true)
  await announcement.getByRole('button',{name:/^Post to /}).click()
  if(width===320){
   await expect(announcement.getByRole('status')).toContainText('Announcement not confirmed.')
   await expect(practices.locator('[data-review-practice-update]')).toHaveCount(1)
   await announcement.getByRole('button',{name:'Check saved announcement',exact:true}).click()
  }
  await expect(announcement.getByRole('heading',{name:'Announcement posted',exact:true})).toBeFocused()
  await announcement.getByRole('button',{name:'View sign-ups',exact:true}).click()
  await expect(practices.locator('[data-roster-heading]')).toBeFocused()
  await expect(followup).toHaveCount(0)
  const posts=(await writes(page)).filter(r=>r.path.endsWith('/share'))
  expect(posts).toHaveLength(width===320?2:1)
  expect(new Set(posts.map(r=>r.body?.clientMessageId)).size).toBe(1)
  expect(await page.evaluate(()=>(window as unknown as Preview).practiceCopyFixture.announcements)).toBe(1)
 })

 test('Captain practice follow-up remains after posting an invitation instead of an update',async({page})=>{
  await setup(page)
  const followup=await editAndReturn(page)
  await followup.getByRole('button',{name:'Review team update',exact:true}).click()
  const announcement=share(page)
  await announcement.getByRole('button',{name:'Keep editing',exact:true}).click()
  await announcement.getByRole('combobox',{name:'Announcement type',exact:true}).selectOption('invitation')
  await announcement.getByRole('textbox',{name:'Team note',exact:true}).fill('')
  await announcement.getByRole('button',{name:'Review team announcement',exact:true}).click()
  await announcement.getByRole('button',{name:/^Post to /}).click()
  await expect(announcement.getByRole('heading',{name:'Announcement posted',exact:true})).toBeFocused()
  await announcement.getByRole('button',{name:'View sign-ups',exact:true}).click()
  await expect(followup).toBeVisible()
  expect(await writes(page)).toHaveLength(2)
 })

 test('Captain practice follow-up checks fresh details before reusing a saved suggestion',async({page})=>{
  await setup(page)
  const followup=await editAndReturn(page)
  await page.evaluate(()=>(window as unknown as Preview).practiceTravelFixture.patch({facility:'Changed again · Court 6'}))
  await followup.getByRole('button',{name:'Review team update',exact:true}).click()
  const announcement=share(page)
  await expect(announcement).toContainText('The practice changed again.')
  await expect(announcement.getByRole('button',{name:/^Post to /})).toHaveCount(0)
  await expect(announcement.getByLabel('Team note',{exact:true})).toHaveValue('')
  await announcement.getByRole('button',{name:'Back to practice',exact:true}).click()
  await expect(followup).toHaveCount(0)
  expect(await writes(page)).toHaveLength(1)
 })

 test('Captain practice follow-up drops a saved suggestion when the practice closes',async({page})=>{
  const practices=await setup(page),followup=await editAndReturn(page)
  await page.evaluate(()=>(window as unknown as Preview).practiceTravelFixture.patch({status:'cancelled'}))
  await practices.getByRole('button',{name:'Refresh practices',exact:true}).click()
  await expect(practices).toContainText('This occurrence is cancelled.')
  await expect(followup).toHaveCount(0)
  expect(await writes(page)).toHaveLength(1)
 })

 test('Captain practice follow-up stays only in the open captain session',async({page})=>{
  const practices=await setup(page),followup=await editAndReturn(page)
  await practices.locator('[data-close]').click()
  await expect(practices).toHaveCount(0)
  await page.locator('#chat-practices').click()
  await practices.getByRole('button',{name:/^Open practice/}).click()
  await expect(followup).toHaveCount(0)
  expect(await writes(page)).toHaveLength(1)
 })

 test('Captain practice follow-up disappears on account switch without sending a message',async({page})=>{
  const practices=await setup(page)
  await editAndReturn(page)
  await page.evaluate(()=>(window as unknown as Preview).switchNavigationOwner())
  await expect(practices).toHaveCount(0)
  await expect(page.locator('[data-review-practice-update]')).toHaveCount(0)
  expect(await writes(page)).toHaveLength(1)
 })
}
