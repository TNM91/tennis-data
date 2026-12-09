import {test,expect,type Page} from '@playwright/test'
type FixtureWindow=Window&{entryReadinessFixture:{pending:number;linked:boolean;unavailable:boolean;removed:boolean;copies:string[]};navigationFixture:{competitionReads:unknown[]};switchNavigationOwner:()=>void}
const state=(page:Page,patch:Record<string,unknown>)=>page.evaluate(v=>Object.assign((window as unknown as FixtureWindow).entryReadinessFixture,v),patch)
const reads=(page:Page)=>page.evaluate(()=>(window as unknown as FixtureWindow).navigationFixture.competitionReads.length)
export function registerLeagueEntryReadinessCases(prepare:(page:Page)=>Promise<void>){
 const open=async(page:Page,width=390)=>{
  await prepare(page);await page.setViewportSize({width,height:844});await page.clock.setFixedTime(new Date('2026-12-09T14:00:00Z'))
  await page.goto('http://127.0.0.1:4283/?league-score-review=match-day&entry-readiness=1'+(width===320?'&large=1':''))
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text:string)=>{(window as unknown as FixtureWindow).entryReadinessFixture.copies.push(text)}}}))
  await page.getByRole('button',{name:'Compete',exact:true}).click();await page.getByRole('button',{name:/^Browse leagues/}).click()
  const league=page.getByRole('dialog',{name:'Competitions',exact:true});await league.getByRole('button',{name:/^Open league Northside Night League/}).click()
  const priorities=league.getByRole('region',{name:'League priorities',exact:true});await expect(priorities).toContainText('2 entries awaiting approval')
  return {league,priorities}
 }
 for(const width of [320,390])test(`league entry readiness: precise captain follow-up and honest refresh at ${width}px`,async({page},info)=>{
  const {league,priorities}=await open(page,width),before=await reads(page)
  await expect(priorities).toContainText('2 teams need a captain link');await priorities.locator('[data-league-priority="entry-contacts"]').click()
  const contacts=page.getByRole('dialog',{name:'Entry contacts',exact:true});await expect(contacts.getByRole('listitem')).toHaveCount(2);expect(await reads(page)).toBe(before)
  await expect(contacts).toContainText('Entry account connected · captain link missing');await expect(contacts).toContainText('No reachable entry account');await expect(contacts).not.toContainText('Topspin Club')
  const opener=contacts.getByRole('button',{name:'Review my team setup for Baseline Aces',exact:true});await opener.click()
  await expect(contacts).toContainText('account that submitted this team entry');await expect(contacts.getByRole('button',{name:'Open my team connections',exact:true})).toBeVisible()
  await expect(contacts.getByRole('button',{name:'Open my team connections',exact:true})).toBeDisabled();await contacts.getByRole('checkbox',{name:'I’m this team’s captain or co-captain.',exact:true}).check();await expect(contacts.getByRole('button',{name:'Open my team connections',exact:true})).toBeEnabled()
  await contacts.getByRole('button',{name:'Copy setup request',exact:true}).click();await expect(contacts.getByRole('status')).toContainText('Setup request copied')
  const copies=await page.evaluate(()=>(window as unknown as FixtureWindow).entryReadinessFixture.copies);expect(copies).toHaveLength(1);expect(copies[0]).toContain('Baseline Aces');expect(copies[0]).not.toContain('Rally Crew');expect(copies[0]).toContain('does not confirm a link')
  await contacts.getByRole('button',{name:'Back to entry contacts',exact:true}).click();await expect(opener).toBeFocused();await expect(contacts.getByRole('listitem')).toHaveCount(2)
  expect(await contacts.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);await contacts.screenshot({path:info.outputPath(`entry-contacts-${width}.png`)})
  await state(page,{linked:true,pending:1});await contacts.getByRole('button',{name:'Refresh contacts',exact:true}).click();await expect(contacts.getByRole('listitem')).toHaveCount(1)
  await contacts.getByRole('button',{name:'← League',exact:true}).click();await expect(league.getByRole('button',{name:'Review entry contacts',exact:true})).toBeFocused();await expect(priorities).toContainText('1 entry awaiting approval');await expect(priorities).toContainText('1 team needs a captain link')
  await priorities.screenshot({path:info.outputPath(`entry-priorities-${width}.png`)})
  await priorities.locator('[data-league-priority="entries"]').click();const decisions=page.getByRole('dialog',{name:'Entry requests',exact:true})
  await decisions.getByRole('button',{name:'Review New Team 1',exact:true}).click();await expect(decisions.getByRole('button',{name:'Approve entry',exact:true})).toBeDisabled()
  await decisions.getByLabel('Review note / question',{exact:true}).fill('Confirmed team and division.');await decisions.getByRole('checkbox').check();await decisions.getByRole('button',{name:'Approve entry',exact:true}).click();await expect(decisions).toContainText('Decision saved.')
  await decisions.getByRole('button',{name:'← League',exact:true}).click();await expect(league.getByRole('button',{name:'Review entry requests',exact:true})).toBeFocused();await expect(priorities.locator('[data-league-priority="entries"]')).toHaveCount(0);await expect(priorities).toContainText('1 team needs a captain link')
 })
 test('league entry readiness: a changed link or removed permission prevents an outdated copy',async({page})=>{
  const {priorities}=await open(page);await priorities.locator('[data-league-priority="entry-contacts"]').click();const contacts=page.getByRole('dialog',{name:'Entry contacts',exact:true})
  await contacts.getByRole('button',{name:'Review my team setup for Baseline Aces',exact:true}).click();const detached=await contacts.getByRole('button',{name:'Copy setup request',exact:true}).elementHandle()
  await state(page,{linked:true});await contacts.getByRole('button',{name:'Copy setup request',exact:true}).click();await expect(contacts.getByRole('status')).toContainText('Entry contacts changed');await expect(contacts.getByRole('listitem')).toHaveCount(1)
  const count=await reads(page);await detached!.evaluate(e=>(e as HTMLButtonElement).click());expect(await reads(page)).toBe(count)
  await contacts.getByRole('button',{name:'Review contact follow-up for Rally Crew',exact:true}).click();await state(page,{removed:true});await contacts.getByRole('button',{name:'Copy setup request',exact:true}).click();await expect(contacts.getByRole('alert')).toContainText('could not be verified');await expect(contacts.getByRole('listitem')).toHaveCount(0)
  expect(await page.evaluate(()=>(window as unknown as FixtureWindow).entryReadinessFixture.copies)).toEqual([])
 })
 test('league entry readiness: unknown checks remain actionable and an account switch closes the contact tool',async({page})=>{
  const {league,priorities}=await open(page);await state(page,{unavailable:true});await league.getByRole('button',{name:'Refresh',exact:true}).click();await expect(priorities).toContainText('Entry readiness could not be checked');await expect(priorities.locator('[data-league-priority="entries"]')).toHaveText('Check entry approvals ›')
  await priorities.locator('[data-league-priority="entry-contacts"]').click();const contacts=page.getByRole('dialog',{name:'Entry contacts',exact:true});await expect(contacts.getByRole('alert')).toContainText('could not be checked');await expect(contacts.getByRole('listitem')).toHaveCount(0)
  await state(page,{unavailable:false});await contacts.getByRole('button',{name:'Refresh contacts',exact:true}).click();await expect(contacts.getByRole('listitem')).toHaveCount(2)
  const stale=await contacts.getByRole('button',{name:'Review my team setup for Baseline Aces',exact:true}).elementHandle();await page.evaluate(()=>(window as unknown as FixtureWindow).switchNavigationOwner());await expect(contacts).toHaveCount(0);const count=await reads(page);await stale!.evaluate(e=>(e as HTMLButtonElement).click());expect(await reads(page)).toBe(count)
 })
}
