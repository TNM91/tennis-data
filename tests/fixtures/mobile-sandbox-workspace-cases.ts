import {test,expect,type Page} from '@playwright/test'
import type {sandboxWorkspaceFixture} from './mobile-sandbox-workspaces'

type PreviewWindow=Window&{sandboxWorkspaceFixture:typeof sandboxWorkspaceFixture}
const origin='http://127.0.0.1:4283'
const seedDialog=(page:Page)=>page.getByRole('dialog',{name:'Load sample participants?',exact:true})
const state=(page:Page)=>page.evaluate(()=>{
  const value=(window as unknown as PreviewWindow).sandboxWorkspaceFixture.state
  return {inserts:value.inserts,requests:value.requests}
})
export function registerSandboxWorkspaceCases(prepare:(page:Page)=>Promise<void>){
  const open=async(page:Page,kind:'league'|'tournament'|'direct',width=390)=>{
    await prepare(page);await page.setViewportSize({width,height:844});await page.goto(origin+(width===320?'/?large=1':'/'))
    await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Compete',exact:true}).click()
    await page.evaluate(kind=>(window as unknown as PreviewWindow).sandboxWorkspaceFixture.open(kind),kind)
  }
  test('Sandbox organizer: an empty league loads sample entries and returns to the same private overview',async({page})=>{
    await open(page,'league',320)
    const league=page.getByRole('dialog',{name:'Competitions',exact:true})
    await expect(league.getByText('Private test · Only you can open this league.',{exact:true})).toBeVisible()
    await league.getByRole('button',{name:'Load sample participants',exact:true}).click()
    const review=seedDialog(page);await expect(review).toContainText('No invitations are sent.')
    expect(await review.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
    await review.getByRole('button',{name:'Load sample participants',exact:true}).click()
    await expect(review).toHaveCount(0)
    await expect(league.getByRole('button',{name:'Load sample participants',exact:true})).toHaveCount(0)
    await expect(league.getByRole('button',{name:'Review entry requests',exact:true})).toBeVisible()
    await league.getByRole('button',{name:'Teams',exact:true}).click()
    await expect(league).toContainText('Sample Aces')
    expect((await state(page)).inserts).toBe(1)
    expect(await league.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  })
  test('Sandbox organizer: a tournament returns from sample setup to its saved draw and pending review',async({page})=>{
    await open(page,'tournament')
    const planner=page.getByRole('dialog').filter({has:page.locator('[data-plan-division]')})
    await expect(planner.getByText('Private test · Only you can open this tournament.',{exact:true})).toBeVisible()
    await planner.getByRole('button',{name:'Load sample participants',exact:true}).click()
    await seedDialog(page).getByRole('button',{name:'Load sample participants',exact:true}).click()
    await expect(seedDialog(page)).toHaveCount(0)
    await expect(planner).toContainText('Sample Avery')
    await expect(planner).toContainText('Sample Casey')
    await expect(planner.getByRole('button',{name:'Load sample participants',exact:true})).toHaveCount(0)
    await expect(planner.getByRole('button',{name:'Review entries',exact:true})).toBeVisible()
    expect((await state(page)).inserts).toBe(1)
    expect(await planner.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  })
  test('Sandbox organizer: a lost receipt retries the same request and ignores detached controls',async({page})=>{
    await open(page,'direct')
    await page.evaluate(()=>{(window as unknown as PreviewWindow).sandboxWorkspaceFixture.state.failOnce=true})
    const review=seedDialog(page),old=await review.getByRole('button',{name:'Load sample participants',exact:true}).elementHandle()
    await review.getByRole('button',{name:'Load sample participants',exact:true}).click()
    await expect(review.getByRole('button',{name:'Check sample participants',exact:true})).toBeVisible()
    const before=await state(page)
    await old!.evaluate(button=>(button as HTMLButtonElement).click())
    expect(await state(page)).toEqual(before)
    await review.getByRole('button',{name:'Check sample participants',exact:true}).click()
    await expect(review).toHaveCount(0)
    const saved=await state(page);expect(saved.inserts).toBe(1);expect(saved.requests).toHaveLength(2)
    expect(saved.requests[0]).toEqual(saved.requests[1])
    await old!.evaluate(button=>(button as HTMLButtonElement).click())
    expect(await state(page)).toEqual(saved)
  })
  test('Sandbox organizer: cancel, account mismatch and an unbound receipt cannot complete setup',async({page})=>{
    await open(page,'direct')
    await seedDialog(page).getByRole('button',{name:'Back',exact:true}).click()
    expect((await state(page)).requests).toHaveLength(0)
    await page.evaluate(()=>{const preview=(window as unknown as PreviewWindow).sandboxWorkspaceFixture;preview.open('direct');preview.state.wrongOwner=true})
    await seedDialog(page).getByRole('button',{name:'Load sample participants',exact:true}).click()
    await expect(seedDialog(page)).toContainText('Sign in again to use this private test.')
    expect((await state(page)).requests).toHaveLength(0)
    await page.evaluate(()=>{const preview=(window as unknown as PreviewWindow).sandboxWorkspaceFixture;preview.state.wrongOwner=false;preview.state.mismatched=true})
    await seedDialog(page).getByRole('button',{name:'Load sample participants',exact:true}).click()
    await expect(seedDialog(page)).toContainText('Could not confirm the sample entries.')
    await page.evaluate(()=>{(window as unknown as PreviewWindow).sandboxWorkspaceFixture.close()})
    await expect(seedDialog(page)).toHaveCount(0)
  })
}
