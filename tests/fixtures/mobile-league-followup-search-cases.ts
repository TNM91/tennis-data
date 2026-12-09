import {test,expect,type Page} from '@playwright/test'

type FollowupWindow=Window&{
 navigationFixture:{competitionReads:unknown[]}
 scopedLeagueScore:{coordinator:boolean;card:{revision:string;state:string;note:string;lines:unknown[]};reminderRequests:number;scoreRequests:unknown[];lostScoreReply:boolean}
 switchNavigationOwner:(restore?:boolean)=>void
}
const origin='http://127.0.0.1:4283'
const traffic=(page:Page)=>page.evaluate(()=>{const state=window as unknown as FollowupWindow;return {reads:state.navigationFixture.competitionReads.length,reminders:state.scopedLeagueScore.reminderRequests,scores:state.scopedLeagueScore.scoreRequests.length}})
const scoreDialog=(page:Page)=>page.locator('[aria-labelledby="league-scores-title"]')
async function enterLeague(page:Page){
 await page.getByRole('button',{name:'Compete',exact:true}).click();await page.getByRole('button',{name:/^Browse leagues/}).click()
 const league=page.getByRole('dialog',{name:'Competitions',exact:true});await league.getByRole('button',{name:/^Open league Northside Night League/}).click()
 const queue=league.getByRole('region',{name:'Needs attention',exact:true}),search=queue.getByRole('searchbox',{name:'Find a team or player',exact:true}),filter=queue.getByLabel('Follow-up status'),clear=queue.getByRole('button',{name:'Clear search',exact:true})
 await expect(search).toBeVisible();return {league,queue,search,filter,clear}
}
export function registerLeagueFollowupSearchCases(prepare:(page:Page)=>Promise<void>){
 const open=async(page:Page,width=390)=>{
  await prepare(page);await page.setViewportSize({width,height:720});await page.clock.setFixedTime(new Date('2026-11-13T15:00:00Z'));await page.goto(origin+'/?league-score-review=match-day'+(width===320?'&large=1':''))
  await page.evaluate(()=>{const fixture=(window as unknown as FollowupWindow).scopedLeagueScore;fixture.coordinator=true;fixture.card={revision:'30000000-0000-4000-8000-000000000001',state:'changes_requested',note:'Check the second set.',lines:[{format:'doubles',score:'6-4, 6-3',winner:'A'}]}})
  return enterLeague(page)
 }
 for(const width of [320,390])test(`league priorities: opens the requested follow-up without extra reads at ${width}px`,async({page},info)=>{
  const {league,queue,search,filter}=await open(page,width),before=await traffic(page)
  const priorities=league.getByRole('region',{name:'League priorities',exact:true})
  await expect(priorities.getByRole('heading',{name:'Your priorities',exact:true})).toBeVisible()
  await search.fill('Baseline');await priorities.locator('[data-league-priority="missing"]').click()
  await expect(search).toBeEmpty();await expect(filter).toHaveValue('missing');await expect(queue.getByRole('listitem')).toHaveCount(1)
  await priorities.locator('[data-league-priority="corrections"]').click();await expect(filter).toHaveValue('corrections');await expect(queue.getByRole('listitem')).toHaveCount(1)
  expect(await traffic(page)).toEqual(before)
  expect(await priorities.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true)
  await priorities.screenshot({path:info.outputPath(`league-priorities-${width}.png`)})
 })
 for(const width of [320,390])test(`league follow-up search: combined filters preserve order without requests at ${width}px`,async({page},info)=>{
  const {league,queue,search,filter,clear}=await open(page,width),before=await traffic(page),rows=queue.getByRole('listitem')
  await expect(filter.getByRole('option')).toHaveText(['All follow-ups (2)','Missing scores (1)','Corrections (1)']);await expect(rows).toHaveCount(2);await expect(rows.nth(0)).toContainText('Topspin Club');await expect(rows.nth(1)).toContainText('Baseline Aces')
  await search.fill('  BASELINE   ACES  ');await expect(rows).toHaveCount(1);await expect(rows).toContainText('Rally Crew');await expect(search).toBeFocused();await expect(queue.locator('[data-attention-filter-summary]')).toHaveText('Showing 1 of 2 loaded follow-ups.')
  await filter.selectOption('missing');await expect(rows).toHaveCount(0);await expect(queue.locator('[data-attention-filter-empty]')).toHaveText('No follow-ups match this search and status. Clear search or choose All follow-ups.')
  await clear.click();await expect(search).toBeEmpty();await expect(search).toBeFocused();await expect(filter).toHaveValue('missing');await expect(rows).toHaveCount(1);await expect(rows).toContainText('Topspin Club')
  await filter.selectOption('all');await search.fill('RALLY');await expect(rows).toHaveCount(1);await expect(rows).toContainText('Baseline Aces');await expect(clear).toBeVisible()
  expect(await search.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);expect(await clear.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);expect(await queue.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  await queue.getByRole('heading',{name:'Needs attention',exact:true}).scrollIntoViewIfNeeded();await league.screenshot({path:info.outputPath(`league-followup-search-${width}.png`)})
  await clear.click();await expect(rows).toHaveCount(2);await expect(rows.nth(0)).toContainText('Topspin Club');await expect(rows.nth(1)).toContainText('Baseline Aces');await search.fill('   ');await expect(rows).toHaveCount(2);await expect(clear).toBeVisible();await clear.click();expect(await traffic(page)).toEqual(before)
 })
 test('league follow-up search: review, refresh and schedule handoffs retain context and reminder cooldown',async({page})=>{
  const {league,queue,search,filter,clear}=await open(page);await search.fill('Baseline');await filter.selectOption('corrections')
  const opener=queue.getByRole('button',{name:/^Open scorecard/});await opener.click();const score=scoreDialog(page);await expect(score).toContainText('Check the second set.');const before=await traffic(page)
  await score.getByRole('button',{name:'Back to follow-ups',exact:true}).click();await expect(opener).toBeFocused();await expect(search).toHaveValue('Baseline');await expect(filter).toHaveValue('corrections');expect(await traffic(page)).toEqual(before)
  await league.getByRole('button',{name:'Refresh',exact:true}).click();await expect(search).toHaveValue('Baseline');await expect(filter).toHaveValue('corrections');expect((await traffic(page)).reads).toBe(before.reads+1)
  const remind=queue.getByRole('button',{name:/^Remind captain for Baseline/});await remind.click();await expect(queue.getByRole('status')).toHaveText('Reminder sent to 1 captain.');const sent=await traffic(page)
  await search.fill('No such team');await clear.click();await filter.selectOption('missing');await filter.selectOption('corrections');await expect(remind).toBeDisabled();await expect(queue.getByRole('status')).toHaveText('Reminder sent to 1 captain.');expect(await traffic(page)).toEqual(sent)
  await search.fill('Baseline');await league.getByRole('button',{name:'Schedule',exact:true}).click();await league.getByRole('button',{name:'Overview',exact:true}).click();await expect(search).toHaveValue('Baseline');await expect(filter).toHaveValue('corrections');await expect(remind).toBeDisabled();await expect(queue.getByRole('status')).toContainText('Remind again after');expect(await traffic(page)).toEqual(sent);expect(sent.reminders).toBe(1);expect(sent.scores).toBe(0)
  await filter.selectOption('missing');await clear.click();await queue.getByRole('button',{name:/^View match/}).click();await expect(league.getByRole('button',{name:'Schedule',exact:true})).toHaveAttribute('aria-pressed','true');await league.getByRole('button',{name:'Overview',exact:true}).click();await expect(filter).toHaveValue('missing');await expect(search).toBeEmpty();expect(await traffic(page)).toEqual(sent)
 })
 test('league follow-up search: an approval with a lost receipt returns to the retained empty search',async({page})=>{
  const {queue,search,filter,clear}=await open(page);await search.fill('Baseline');await filter.selectOption('corrections');await queue.getByRole('button',{name:/^Open scorecard/}).click();const score=scoreDialog(page)
  await page.evaluate(()=>Object.assign((window as unknown as FollowupWindow).scopedLeagueScore.card,{state:'pending',note:''}));await score.getByRole('button',{name:'Reload',exact:true}).click();await page.evaluate(()=>{(window as unknown as FollowupWindow).scopedLeagueScore.lostScoreReply=true})
  await score.getByRole('button',{name:'Approve score',exact:true}).click();await expect(score.getByRole('button',{name:'Retry same change',exact:true})).toBeVisible();await score.getByRole('button',{name:'Retry same change',exact:true}).click();await expect(score.getByText('Score approved. League standings are updated.',{exact:true})).toBeVisible()
  const before=await traffic(page);await score.getByRole('button',{name:'Return to follow-ups',exact:true}).click();await expect(search).toBeFocused();await expect(search).toBeInViewport({ratio:1});await expect(search).toHaveValue('Baseline');await expect(filter).toHaveValue('corrections');await expect(filter.getByRole('option',{name:'Corrections (0)',exact:true})).toHaveCount(1);await expect(queue.getByRole('listitem')).toHaveCount(0);await expect(queue.locator('[data-attention-filter-summary]')).toHaveText('Showing 0 of 1 loaded follow-ups.');await expect(queue.locator('[data-attention-filter-empty]')).toBeVisible()
  const after=await traffic(page);expect(after.reads).toBe(before.reads+1);expect(after.reminders).toBe(0);expect(after.scores).toBe(2);const writes=await page.evaluate(()=>(window as unknown as FollowupWindow).scopedLeagueScore.scoreRequests);expect(writes[0]).toEqual(writes[1])
  await clear.click();await expect(filter).toHaveValue('corrections');await expect(queue.getByRole('listitem')).toHaveCount(0);await expect(queue.locator('[data-attention-filter-empty]')).toHaveText('No follow-ups match this status. Choose All follow-ups to see the current list.');await filter.selectOption('all');await expect(queue.getByRole('listitem')).toContainText('Topspin Club');expect(await traffic(page)).toEqual(after)
 })
 test('league follow-up search: inactive and detached controls cannot change context or restore removed access',async({page})=>{
  const {league,queue,search,filter,clear}=await open(page);await search.fill('Baseline');await filter.selectOption('corrections')
  const oldSearch=await search.elementHandle(),oldFilter=await filter.elementHandle(),oldClear=await clear.elementHandle(),stale=async()=>{await oldSearch!.evaluate(el=>{(el as HTMLInputElement).value='Topspin';el.dispatchEvent(new Event('input',{bubbles:true}))});await oldFilter!.evaluate(el=>{(el as HTMLSelectElement).value='missing';el.dispatchEvent(new Event('change',{bubbles:true}))});await oldClear!.evaluate(el=>(el as HTMLButtonElement).click())}
  await queue.getByRole('button',{name:/^Open scorecard/}).click();const score=scoreDialog(page);await expect(score).toContainText('Check the second set.');const before=await traffic(page);await stale();await expect(score).toContainText('Check the second set.');expect(await traffic(page)).toEqual(before)
  await score.getByRole('button',{name:'Back to follow-ups',exact:true}).click();await league.getByRole('button',{name:'Refresh',exact:true}).click();await expect(search).toHaveValue('Baseline');await expect(filter).toHaveValue('corrections');const refreshed=await traffic(page);await stale();await expect(search).toHaveValue('Baseline');await expect(filter).toHaveValue('corrections');expect(await traffic(page)).toEqual(refreshed)
  await page.evaluate(()=>{(window as unknown as FollowupWindow).scopedLeagueScore.coordinator=false});await league.getByRole('button',{name:'Refresh',exact:true}).click();await expect(queue).toHaveCount(0);const removed=await traffic(page);await stale();await expect(queue).toHaveCount(0);expect(await traffic(page)).toEqual(removed)
  await page.evaluate(()=>(window as unknown as FollowupWindow).switchNavigationOwner());await expect(league).toHaveCount(0);const changed=await traffic(page);await stale();expect(await traffic(page)).toEqual(changed)
  await page.evaluate(()=>{const state=window as unknown as FollowupWindow;state.scopedLeagueScore.coordinator=true;state.switchNavigationOwner(true)});const reopened=await enterLeague(page);await expect(reopened.search).toBeEmpty();await expect(reopened.filter).toHaveValue('all');await expect(reopened.queue.getByRole('listitem')).toHaveCount(2);expect((await traffic(page)).scores).toBe(0);expect((await traffic(page)).reminders).toBe(0)
 })
}
