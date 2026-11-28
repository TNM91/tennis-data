import {test,expect,type Page} from '@playwright/test'

type Notice={id:string;recipient_profile_id:string;notification_type:string;title:string;body:string;href:string;conversation_id:null;schedule_event_id:null;read_at:string|null;created_at:string}
type Preview=Window&{firstPartyUpdatesFixture:{leagueNotices:Notice[];calls:string[]};scopedLeagueScore:{scoreRequests:unknown[]}}
const id=(n:number)=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0')
const title=(n:number)=>'Captain match update '+n

export function registerMatchUpdateReturnCases(firstParty:(page:Page)=>Promise<void>){
 async function start(page:Page,query='Captain match',plainNext=false,unread=true){
  await firstParty(page);await page.routeWebSocket('**/*',ws=>ws.close())
  await page.setViewportSize({width:320,height:720})
  await page.goto('http://127.0.0.1:4283/?large=1&league-score-review=match-day')
  await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
  await page.evaluate(({plainNext})=>{
   const w=window as unknown as Preview
   w.firstPartyUpdatesFixture.leagueNotices=Array.from({length:3},(_,i)=>({
    id:'20000000-0000-4000-8000-'+String(101+i).padStart(12,'0'),recipient_profile_id:'11111111-1111-4111-8111-111111111111',notification_type:'system',
    title:'Captain match update '+(i+1),body:'Baseline Aces vs Rally Crew · Review the scheduled match scorecard.',
    href:plainNext&&i===1?'':'/explore/leagues/tiq/league-one?scoreMatch=20000000-0000-4000-8000-000000000010#league-scores',
    conversation_id:null,schedule_event_id:null,read_at:null,created_at:new Date(Date.UTC(2026,10,13,15,0)-i*60000).toISOString(),
   }))
  },{plainNext})
  await page.locator('.native-updates-entry').click()
  const inbox=page.getByRole('dialog',{name:'Updates',exact:true})
  await expect(inbox.getByText(title(1),{exact:true})).toBeVisible()
  if(unread)await inbox.getByRole('button',{name:'Unread',exact:true}).click()
  await inbox.locator('[data-updates-tools-toggle]').click()
  await inbox.getByRole('searchbox',{name:'Find an update',exact:true}).fill(query)
  await expect(inbox.locator('.updates-item')).toHaveCount(query===title(1)?1:3)
  return inbox
 }
 const row=(page:Page,n:number)=>page.getByRole('dialog',{name:'Updates',exact:true}).locator('[data-update="'+id(100+n)+'"]')
 async function openMatch(page:Page,n:number){
  await row(page,n).getByRole('button',{name:'Open scorecard',exact:true}).click()
  const match=page.getByRole('dialog',{name:'Match scorecard',exact:true})
  await expect(match).toContainText('Baseline Aces')
  await expect(match).toContainText('Rally Crew')
  return match
 }
 async function unchangedScores(page:Page){expect(await page.evaluate(()=>(window as unknown as Preview).scopedLeagueScore.scoreRequests)).toEqual([])}

 for(const position of [1,2,3])test('Match update return follows the remaining unread row from position '+position,async({page})=>{
  const inbox=await start(page),match=await openMatch(page,position)
  await match.getByRole('button',{name:'Back to updates',exact:true}).click()
  const next=row(page,position===3?2:position+1).getByRole('button',{name:'Open scorecard',exact:true})
  await expect(next).toBeFocused();await expect(next).toBeInViewport()
  await expect(inbox.getByRole('button',{name:'Unread',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect(inbox.getByRole('searchbox')).toHaveValue('Captain match')
  await expect(row(page,position)).toHaveCount(0)
  expect(await page.evaluate(()=>(window as unknown as Preview).firstPartyUpdatesFixture.calls.filter(call=>call==='mark').length)).toBe(1)
  await unchangedScores(page)
 })

 test('Match update return focuses Unread when the matching unread view is caught up',async({page})=>{
  const inbox=await start(page,title(1)),match=await openMatch(page,1)
  await match.getByRole('button',{name:'Back to updates',exact:true}).click()
  const unread=inbox.getByRole('button',{name:'Unread',exact:true})
  await expect(unread).toBeFocused();await expect(unread).toBeInViewport()
  await expect(inbox.getByRole('searchbox')).toHaveValue(title(1))
  await expect(inbox).toContainText('No matching updates loaded.')
  expect(await page.evaluate(()=>(window as unknown as Preview).firstPartyUpdatesFixture.leagueNotices.filter(row=>!row.read_at).length)).toBe(2)
  await unchangedScores(page)
 })

 test('Match update return can land on Mark read when the next update has no app destination',async({page})=>{
  await start(page,'Captain match',true);const match=await openMatch(page,1)
  await match.getByRole('button',{name:'Back to updates',exact:true}).click()
  await expect(row(page,2).getByRole('button',{name:'Mark read',exact:true})).toBeFocused()
  expect(await page.evaluate(()=>(window as unknown as Preview).firstPartyUpdatesFixture.calls.filter(call=>call==='mark').length)).toBe(1)
  await unchangedScores(page)
 })

 test('Match update return keeps score drafts until the captain explicitly discards them',async({page})=>{
  await start(page);const match=await openMatch(page,1),sets=match.locator('[name="score-0"]')
  await sets.fill('6-4, 6-3')
  await match.getByRole('button',{name:'Back to updates',exact:true}).click()
  let prompt=page.getByRole('dialog',{name:'Keep unsent scores',exact:true})
  await prompt.getByRole('button',{name:'Keep editing',exact:true}).click()
  await expect(sets).toHaveValue('6-4, 6-3');await unchangedScores(page)
  await match.getByRole('button',{name:'Back to updates',exact:true}).click()
  prompt=page.getByRole('dialog',{name:'Keep unsent scores',exact:true})
  await prompt.getByRole('button',{name:'Discard edits and continue',exact:true}).click()
  await expect(row(page,2).getByRole('button',{name:'Open scorecard',exact:true})).toBeFocused()
  await unchangedScores(page)
 })

 test('Match update return through Escape keeps the exact read row in All',async({page})=>{
  const inbox=await start(page,'Captain match',false,false);await openMatch(page,2)
  await page.keyboard.press('Escape')
  await expect(row(page,2).getByRole('button',{name:'Open scorecard',exact:true})).toBeFocused()
  await expect(row(page,2)).not.toHaveClass(/is-unread/)
  await expect(inbox.getByRole('searchbox')).toHaveValue('Captain match')
  await unchangedScores(page)
 })
}
