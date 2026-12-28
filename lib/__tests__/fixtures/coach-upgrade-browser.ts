import {webkit,chromium,type Browser,type Page} from 'playwright'
import {expect} from 'vitest'
import {upgradePageLoader} from '../../../scripts/verify-native-account-upgrade.mjs'

type Family=(owner:string,body?:object)=>Promise<unknown>
type Pair={coach:string;player:string;family:Family;visible:(open:boolean)=>Promise<void>;reset:()=>Promise<void>}
type Loader=Awaited<ReturnType<typeof upgradePageLoader>>
type FixtureWindow=Window & {storeCalls:string[];familyFixture:{coachReads:number}}
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})

async function session(browser:Browser,load:Loader,owner:string,family:Family,errors:string[]){
 const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:360,height:790},serviceWorkers:'block'})
 page.setDefaultTimeout(8500)
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(value=>Object.assign(window,{pairedTestOwner:value}),owner)
 await page.exposeFunction('pairedFamily',async(token:string,body?:object)=>{
  try{
   expect(token).toBe('Bearer '+owner)
   return await family(owner,body)
  }catch(error){errors.push(String(error));throw error}
 })
 const origin=await load(page)
 return {page,origin}
}

async function choose(page:Page,origin:string,choice:'adult'|'teen'|'defer'){
 await page.goto(origin)
 await page.getByText('What’s your age range?').waitFor()
 await page.locator('.app-navigation').waitFor({state:'hidden'})
 if(choice==='defer')await button(page,'Decide later').click()
 else{
  await page.getByLabel(choice==='adult'?'18 or older':'13–17',{exact:true}).check()
  await button(page,'Continue').click()
 }
 if(choice==='adult')await page.locator('.app-navigation').waitFor()
 else{
  await page.locator('[data-safety]').waitFor()
  await page.locator('.app-navigation').waitFor({state:'hidden'})
  expect(await page.evaluate(()=>(window as unknown as FixtureWindow).familyFixture.coachReads)).toBe(0)
 }
}

async function restore(page:Page,android:boolean){
 await page.locator('[data-settings]').click()
 const selector=(key:string)=>page.locator('[data-'+(android?'google':'apple')+'-'+key+']')
 await selector('manage').waitFor()
 expect(await selector('buy').count()).toBe(0)
 await selector('restore').click()
 const wait=(name:string)=>page.waitForFunction(key=>(window as unknown as FixtureWindow).storeCalls.includes(key),name)
 await wait(android?'pending':'restore')
 await selector('manage').click()
 await wait('manage')
 const calls=await page.evaluate(()=>(window as unknown as FixtureWindow).storeCalls)
 expect(calls).not.toContain('purchase')
 expect(calls).not.toContain('products')
}

// Each session runs the mobile entry point. Only identity, store and network
// are simulated. The same local family route and SQL records serve both sides.
export async function verifyPairedSessions({coach,player,family,visible,reset}:Pair){
 const ios=await upgradePageLoader(false),android=await upgradePageLoader(true)
 const apple=await webkit.launch()
 const errors:string[]=[]
 try{
  const google=await chromium.launch()
  try{
   for(const scenario of ['coach first','player first','teen','defer'] as const){
    const playerOnApple=scenario==='teen'||scenario==='defer'
    const playerFirst=scenario==='player first'||scenario==='teen'
    const staff=await session(playerOnApple?google:apple,playerOnApple?android:ios,coach,family,errors)
    const athlete=await session(playerOnApple?apple:google,playerOnApple?ios:android,player,family,errors)
    try{
     const order=playerFirst?[athlete,staff]:[staff,athlete]
     for(const current of order){
      const choice=current===athlete&&playerOnApple?scenario==='teen'?'teen':'defer':'adult'
      await choose(current.page,current.origin,choice)
      await visible(current===order[1]&&!playerOnApple)
     }
     if(playerOnApple){
      await restore(athlete.page,false)
      await visible(false)
      await athlete.page.reload()
      if(scenario==='teen')await athlete.page.getByRole('heading',{name:'Your practice',exact:true}).waitFor()
      else await athlete.page.getByText('What’s your age range?').waitFor()
      await visible(false)
     }
     expect(errors).toEqual([])
    }finally{await staff.page.close();await athlete.page.close()}
    await reset()
    await visible(false)
   }
  }finally{await google.close()}
 }finally{await apple.close()}
}

export async function verifyPlayerSafety(player:string,family:Family){
 const android=await upgradePageLoader(true)
 const browser=await chromium.launch()
 const errors:string[]=[]
 try{
  const {page,origin}=await session(browser,android,player,family,errors)
  await page.goto(origin+'/?link='+encodeURIComponent('https://www.tenaceiq.com/coach/invite/fixture-token'))
  await page.getByText(/Only adults can accept private coach invitations/).waitFor()
  await page.locator('[data-safety]').click()
  const entry=page.locator('[data-earlier] details')
  await entry.locator('summary').click()
  expect(await entry.count()).toBe(1)
  expect(await page.locator('body').innerText()).not.toContain('Private coaching text')
  await button(page,'Report and block').click()
  await page.getByText('Report sent and player blocked.',{exact:true}).waitFor()
  await page.reload()
  await page.locator('[data-safety]').click()
  await entry.locator('summary').click()
  await entry.getByText('Blocked',{exact:true}).waitFor()
  await entry.getByText('Reported',{exact:true}).waitFor()
  expect(await page.evaluate(()=>(window as unknown as FixtureWindow).familyFixture.coachReads)).toBe(0)
  await restore(page,true)
  expect(errors).toEqual([])
 }finally{await browser.close()}
}
