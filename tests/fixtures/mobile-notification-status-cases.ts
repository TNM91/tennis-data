import {test,expect,type Page} from '@playwright/test'

type Status={available:boolean;failRead:boolean;holdReads:boolean;reads:number;readOwners:string[];permission:'granted'|'prompt'|'denied';prompts:number;registrations:number;unregistrations:number;writes:boolean[];releaseReads:()=>void}
type Preview=Window&{hitAlertsFixture:Status;switchNavigationOwner:()=>void}
const fixture=(page:Page)=>page.evaluate(()=>{const f=(window as unknown as Preview).hitAlertsFixture;return {reads:f.reads,prompts:f.prompts,registrations:f.registrations,unregistrations:f.unregistrations,writes:f.writes}})
async function settings(page:Page){
 await page.getByRole('button',{name:'Account settings',exact:true}).click()
 const dialog=page.getByRole('dialog',{name:'Account settings',exact:true})
 await dialog.getByRole('button',{name:'Notifications',exact:true}).click()
 return dialog
}

export function registerNotificationStatusCases(firstParty:(page:Page)=>Promise<void>){
 for(const platform of ['ios','android']){
  const phone=platform==='android'?'Android phone':'iPhone'
  async function start(page:Page,extra='&unavailable-alerts=1'){
   await firstParty(page);await page.routeWebSocket('**/*',ws=>ws.close())
   await page.setViewportSize({width:320,height:720})
   await page.goto('http://127.0.0.1:4283/?large=1&hit-alerts='+platform+extra)
   await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
  }

  test('Notification status check never enables alerts on '+platform,async({page})=>{
   await start(page);const dialog=await settings(page)
   await expect(dialog.getByRole('button',{name:'Check app notifications',exact:true})).toBeEnabled()
   await page.evaluate(()=>(window as unknown as Preview).hitAlertsFixture.available=true)
   await dialog.getByRole('button',{name:'Check app notifications',exact:true}).click()
   await expect(dialog.getByRole('button',{name:'Enable app notifications',exact:true})).toBeEnabled()
   expect(await fixture(page)).toMatchObject({prompts:0,registrations:0,writes:[]})
   await dialog.getByRole('button',{name:'Enable app notifications',exact:true}).click()
   await expect(dialog).toContainText('App notifications are on for this '+phone+'.')
   expect(await fixture(page)).toMatchObject({prompts:1,registrations:1,writes:[true]})
  })

  test('Reopening notification settings refreshes availability without restarting on '+platform,async({page})=>{
   await start(page);let dialog=await settings(page)
   await expect(dialog).toContainText('App notifications are unavailable right now.')
   await dialog.getByRole('button',{name:'Close account settings',exact:true}).click()
   await page.evaluate(()=>(window as unknown as Preview).hitAlertsFixture.available=true)
   dialog=await settings(page)
   await expect(dialog.getByRole('button',{name:'Enable app notifications',exact:true})).toBeEnabled()
   expect(await fixture(page)).toMatchObject({prompts:0,registrations:0,writes:[]})
  })

  test('Notification status retries a failed read without changing consent on '+platform,async({page})=>{
   await start(page,'')
   await page.evaluate(()=>(window as unknown as Preview).hitAlertsFixture.failRead=true)
   const dialog=await settings(page)
   await expect(dialog).toContainText('Couldn’t check app notifications.')
   await expect(dialog.getByRole('button',{name:'Check app notifications',exact:true})).toBeEnabled()
   await page.evaluate(()=>(window as unknown as Preview).hitAlertsFixture.failRead=false)
   await dialog.getByRole('button',{name:'Check app notifications',exact:true}).click()
   await expect(dialog.getByRole('button',{name:'Enable app notifications',exact:true})).toBeEnabled()
   expect(await fixture(page)).toMatchObject({prompts:0,registrations:0,writes:[]})
  })

  test('Notification status shares one pending check when returning to Chats on '+platform,async({page})=>{
   await start(page)
   const before=await fixture(page)
   await page.evaluate(()=>{const f=(window as unknown as Preview).hitAlertsFixture;f.available=true;f.holdReads=true})
   const dialog=await settings(page)
   await expect.poll(async()=>(await fixture(page)).reads).toBe(before.reads+1)
   await expect(dialog.getByRole('button',{name:'Check app notifications',exact:true})).toBeDisabled()
   await dialog.getByRole('button',{name:'Close account settings',exact:true}).click()
   await page.locator('.app-navigation [data-screen="teams"]').click()
   expect((await fixture(page)).reads).toBe(before.reads+1)
   await page.evaluate(()=>{const f=(window as unknown as Preview).hitAlertsFixture;f.holdReads=false;f.releaseReads()})
   await expect(page.getByRole('button',{name:'Enable app notifications',exact:true})).toBeEnabled()
   expect(await fixture(page)).toMatchObject({prompts:0,registrations:0,writes:[]})
  })

  test('Notification status preserves saved registration when phone permission changes on '+platform,async({page})=>{
   await start(page,'&registered-alerts=1')
   await page.locator('.app-navigation [data-screen="teams"]').click()
   await expect(page.getByRole('button',{name:'Turn off app notifications',exact:true})).toBeEnabled()
   const before=await fixture(page)
   await page.evaluate(()=>(window as unknown as Preview).hitAlertsFixture.permission='denied')
   const dialog=await settings(page)
   await expect(dialog).toContainText('Allow notifications for TenAceIQ in '+(platform==='android'?'Android notification settings':'iPhone Settings'))
   await expect(dialog.getByRole('button',{name:'Turn off app notifications',exact:true})).toBeEnabled()
   expect(await fixture(page)).toMatchObject({prompts:before.prompts,registrations:before.registrations,unregistrations:before.unregistrations,writes:before.writes})
   await page.evaluate(()=>(window as unknown as Preview).hitAlertsFixture.permission='granted')
   await dialog.getByRole('button',{name:'Check notification status',exact:true}).click()
   await expect(dialog).toContainText('App notifications are on for this '+phone+'.')
   expect(await fixture(page)).toMatchObject({prompts:before.prompts,registrations:before.registrations,unregistrations:before.unregistrations,writes:before.writes})
  })

  test('Notification status offers read-only retry for an already registered phone on '+platform,async({page})=>{
   await start(page,'&registered-alerts=1')
   await page.locator('.app-navigation [data-screen="teams"]').click()
   await expect(page.getByRole('button',{name:'Turn off app notifications',exact:true})).toBeEnabled()
   const before=await fixture(page)
   await page.evaluate(()=>(window as unknown as Preview).hitAlertsFixture.failRead=true)
   const dialog=await settings(page)
   await expect(dialog).toContainText('Couldn’t check app notifications.')
   await expect(dialog.getByRole('button',{name:'Turn off app notifications',exact:true})).toBeEnabled()
   await page.evaluate(()=>(window as unknown as Preview).hitAlertsFixture.failRead=false)
   await dialog.getByRole('button',{name:'Check notification status',exact:true}).click()
   await expect(dialog).toContainText('App notifications are on for this '+phone+'.')
   await expect(dialog.getByRole('button',{name:'Check notification status',exact:true})).toHaveCount(0)
   expect(await fixture(page)).toMatchObject({prompts:before.prompts,registrations:before.registrations,unregistrations:before.unregistrations,writes:before.writes})
  })

  test('Notification status discards an old account read before checking the new account on '+platform,async({page})=>{
   await start(page)
   await page.evaluate(()=>(window as unknown as Preview).hitAlertsFixture.holdReads=true)
   const before=await fixture(page),dialog=await settings(page)
   await expect.poll(async()=>(await fixture(page)).reads).toBe(before.reads+1)
   await dialog.getByRole('button',{name:'Close account settings',exact:true}).click()
   await page.evaluate(()=>{const w=window as unknown as Preview;w.switchNavigationOwner();w.hitAlertsFixture.available=true;w.hitAlertsFixture.holdReads=false;w.hitAlertsFixture.releaseReads()})
   await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
   const next=await settings(page)
   await expect(next.getByRole('button',{name:'Enable app notifications',exact:true})).toBeEnabled()
   expect(await page.evaluate(()=>(window as unknown as Preview).hitAlertsFixture.readOwners.at(-1))).toBe('22222222-2222-4222-8222-222222222222')
   expect(await fixture(page)).toMatchObject({prompts:0,registrations:0,writes:[]})
  })
 }
}
