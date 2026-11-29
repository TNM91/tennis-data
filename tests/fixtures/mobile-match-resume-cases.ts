import {test,expect,type Page} from '@playwright/test'

type Manual={revision:string;nextMatch:{opponent:string;date:string;time:string;facility:string;timeZone:string};reply:{id:string;choice:string};caseyChoice:string|null;loseNextLineupSave:boolean;lineupWrites:string[];writes:string[];replyWrites:string[];matchReads:{schedule:number;replies:number};holdNextMatch:boolean;releaseNextMatch:(()=>void)|null;holdNextLineupSave:boolean;releaseNextLineupSave:(()=>void)|null}
type Preview=Window&{manualScheduleFixture:Manual;firstPartyTeamFixture:{posts:string[]};switchNavigationOwner:()=>void}
const cycle=async(page:Page)=>{await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'))});await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'))})}
const writes=(page:Page)=>page.evaluate(()=>{const w=window as unknown as Preview,f=w.manualScheduleFixture;return {match:f.writes.length,lineup:f.lineupWrites.length,replies:f.replyWrites.length,posts:w.firstPartyTeamFixture.posts.length}})

export function registerMatchResumeCases(firstParty:(page:Page)=>Promise<void>){
 async function start(page:Page,width=320,open=true){
  await firstParty(page);await page.routeWebSocket('**/*',ws=>ws.close())
  await page.setViewportSize({width,height:720})
  await page.goto('http://127.0.0.1:4283/?manual-team-schedule=1&large=1')
  await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
  await page.evaluate(()=>Object.assign((window as unknown as Preview).manualScheduleFixture,{
   revision:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
   nextMatch:{opponent:'Topspin Club',date:'2030-06-09',time:'18:00',facility:'Court 2',timeZone:'America/Chicago'},
   reply:{id:'22222222-2222-4222-8222-222222222222',choice:'in'},
  }))
  await page.locator('.app-navigation [data-screen="teams"]').click()
  await page.getByRole('button',{name:/^Baseline Aces/}).click()
  const match=page.getByRole('dialog',{name:'Next match',exact:true})
  if(open){await page.locator('.chat-room-options > summary').click();await page.locator('#chat-next-match').click();await expect(match.getByRole('button',{name:'Plan lineup',exact:true})).toBeEnabled()}
  return match
 }
 async function lineup(page:Page,person='Alex · In'){
  const match=await start(page)
  await match.getByRole('button',{name:'Plan lineup',exact:true}).click()
  await match.getByRole('button',{name:'Add singles court',exact:true}).click()
  const player=match.getByRole('group',{name:'Singles 1',exact:true}).getByRole('combobox',{name:'Player',exact:true})
  await player.selectOption({label:person})
  return {match,player}
 }

 test('Match resume retains unsaved match fields and the active input',async({page})=>{
  const match=await start(page)
  await match.getByRole('button',{name:'Edit match',exact:true}).click()
  const opponent=match.getByLabel('Opponent',{exact:true}),original=await opponent.elementHandle()
  await opponent.fill('Friday captain match')
  await match.getByLabel('Court or facility',{exact:true}).fill('Northside · Court 5')
  await opponent.focus();await opponent.evaluate(el=>(el as HTMLInputElement).setSelectionRange(3,8))
  const before=await writes(page)
  await cycle(page)
  await expect(match).toBeVisible();await expect(opponent).toHaveValue('Friday captain match')
  await expect(match.getByLabel('Court or facility',{exact:true})).toHaveValue('Northside · Court 5')
  expect(await original!.evaluate(el=>el.isConnected)).toBe(true)
  expect(await opponent.evaluate(el=>[(el as HTMLInputElement).selectionStart,(el as HTMLInputElement).selectionEnd])).toEqual([3,8])
  expect(await writes(page)).toEqual(before)
  await expect(match.locator('[data-match-return-note]')).toBeVisible()
 })

 test('Match resume retains court picks and an unsent chat message',async({page})=>{
  await start(page,390,false)
  const composer=page.getByRole('textbox',{name:'Message your team',exact:true})
  await composer.fill('Keep this captain message')
  await page.locator('.chat-room-options > summary').click();await page.locator('#chat-next-match').click()
  const match=page.getByRole('dialog',{name:'Next match',exact:true})
  await match.getByRole('button',{name:'Plan lineup',exact:true}).click()
  await match.getByRole('button',{name:'Add singles court',exact:true}).click()
  const player=match.getByRole('group',{name:'Singles 1',exact:true}).getByRole('combobox',{name:'Player',exact:true})
  await player.selectOption({label:'Alex · In'})
  await cycle(page)
  await expect(match).toBeVisible();await expect(player.locator('option:checked')).toHaveText('Alex · In')
  await page.keyboard.press('Escape')
  let prompt=page.getByRole('dialog',{name:'Keep match edits',exact:true})
  await expect(prompt).toBeVisible();await page.keyboard.press('Escape')
  await expect(prompt).toHaveCount(0);await expect(player.locator('option:checked')).toHaveText('Alex · In')
  await page.keyboard.press('Escape');prompt=page.getByRole('dialog',{name:'Keep match edits',exact:true})
  await prompt.getByRole('button',{name:'Discard edits and return to match',exact:true}).click()
  await match.getByRole('button',{name:'Close',exact:true}).click()
  await expect(composer).toHaveValue('Keep this captain message')
  expect(await writes(page)).toEqual({match:0,lineup:0,replies:0,posts:0})
 })

 test('Match resume marks readiness for explicit recheck without another request',async({page})=>{
  const match=await start(page),before=await page.evaluate(()=>(window as unknown as Preview).manualScheduleFixture.matchReads)
  await page.evaluate(()=>(window as unknown as Preview).manualScheduleFixture.nextMatch.facility='Northside · Court 8')
  await cycle(page)
  await expect(match).toBeVisible()
  await expect(match.locator('[data-match-readiness-state]')).toHaveAttribute('data-match-readiness-state','unchecked')
  await expect(match.getByRole('button',{name:'Recheck match readiness',exact:true})).toBeEnabled()
  expect(await page.evaluate(()=>(window as unknown as Preview).manualScheduleFixture.matchReads)).toEqual(before)
  await match.getByRole('button',{name:'Recheck match readiness',exact:true}).click()
  await expect(match.getByText('Northside · Court 8',{exact:true})).toBeVisible()
  await expect(match.locator('[data-match-return-note]')).toHaveCount(0)
  expect(await writes(page)).toEqual({match:0,lineup:0,replies:0,posts:0})
 })

 test('Match resume preserves an unconfirmed lineup save until the same retry is chosen',async({page})=>{
  const {match}=await lineup(page)
  await match.getByRole('button',{name:'Save lineup',exact:true}).click()
  const retry=match.getByRole('button',{name:'Retry same lineup',exact:true})
  await expect(retry).toBeEnabled()
  const before=await page.evaluate(()=>(window as unknown as Preview).manualScheduleFixture.lineupWrites)
  expect(before).toHaveLength(1)
  await cycle(page)
  await expect(match).toBeVisible();await expect(retry).toBeEnabled()
  expect(await page.evaluate(()=>(window as unknown as Preview).manualScheduleFixture.lineupWrites)).toEqual(before)
  await retry.click()
  await expect(match.getByRole('status')).toHaveText('Private lineup saved. Your published lineup is unchanged.')
  expect(await page.evaluate(()=>(window as unknown as Preview).manualScheduleFixture.lineupWrites)).toEqual([before[0],before[0]])
  expect((await writes(page)).posts).toBe(0)
 })

 test('Match resume keeps the discard prompt open until its captain chooses',async({page})=>{
  const match=await start(page)
  await match.getByRole('button',{name:'Edit match',exact:true}).click()
  await match.getByLabel('Opponent',{exact:true}).fill('Keep this match edit')
  await page.keyboard.press('Escape')
  const prompt=page.getByRole('dialog',{name:'Keep match edits',exact:true})
  await expect(prompt).toBeVisible();await cycle(page)
  await expect(prompt).toBeVisible();await expect(prompt.getByRole('button',{name:'Keep editing',exact:true})).toBeFocused()
  await prompt.getByRole('button',{name:'Keep editing',exact:true}).click()
  await expect(match.getByLabel('Opponent',{exact:true})).toHaveValue('Keep this match edit')
  expect(await writes(page)).toEqual({match:0,lineup:0,replies:0,posts:0})
 })

 test('Match resume keeps the confirmation of a save that completes while away',async({page})=>{
  const {match}=await lineup(page)
  await page.evaluate(()=>Object.assign((window as unknown as Preview).manualScheduleFixture,{loseNextLineupSave:false,holdNextLineupSave:true}))
  await match.getByRole('button',{name:'Save lineup',exact:true}).click()
  await expect.poll(()=>page.evaluate(()=>Boolean((window as unknown as Preview).manualScheduleFixture.releaseNextLineupSave))).toBe(true)
  await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));(window as unknown as Preview).manualScheduleFixture.releaseNextLineupSave!()})
  await expect(match.getByRole('status')).toHaveText('Private lineup saved. Your published lineup is unchanged.')
  await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'))})
  await expect(match).toBeVisible();await expect(match.locator('[data-match-return-note]')).toBeVisible()
  expect(await writes(page)).toEqual({match:0,lineup:1,replies:0,posts:0})
 })

 test('Match resume still rechecks changed availability before drafting a lineup',async({page})=>{
  const {match}=await lineup(page,'Casey · Awaiting reply')
  await page.evaluate(()=>(window as unknown as Preview).manualScheduleFixture.caseyChoice='out')
  await cycle(page)
  await expect(match).toBeVisible()
  await match.getByRole('button',{name:'Draft lineup in chat',exact:true}).click()
  await expect(match.getByRole('status')).toContainText('Availability or roster details changed.')
  await expect(page.getByRole('textbox',{name:'Message your team',exact:true})).toHaveValue('')
  expect(await writes(page)).toEqual({match:0,lineup:0,replies:0,posts:0})
 })

 test('Match resume clears private edits when the signed-in account changes',async({page})=>{
  const match=await start(page)
  await match.getByRole('button',{name:'Edit match',exact:true}).click()
  await match.getByLabel('Court or facility',{exact:true}).fill('Private captain venue edit')
  await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));(window as unknown as Preview).switchNavigationOwner()})
  await expect(match).toHaveCount(0)
  await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'))})
  await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
  await expect(page.locator('body')).not.toContainText('Private captain venue edit')
  await expect(page.locator('[data-match-return-note]')).toHaveCount(0)
 })
}
