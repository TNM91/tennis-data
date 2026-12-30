import {expect,test,type Page,type TestInfo} from '@playwright/test'
import {writeFile} from 'node:fs/promises'
import {tiqAccountServer,tiqAnswers,tiqPlayer,type TiqFixtureRequest} from './tiq-account-server'

// Run with TIQ_VISUAL_REVIEW=1 and the native navigation config. All accounts are synthetic.
// Optional TIQ_VISUAL_AXE=1 records WCAG A/AA issues separately from manual review.
async function accessibility(page:Page,info:TestInfo,name:string){
 if(process.env.TIQ_VISUAL_AXE!=='1')return
 const result=await page.evaluate(async()=>{
  const {axe}=window as unknown as {axe:typeof import('axe-core')}
  const {violations,incomplete,passes}=await axe.run({exclude:[['.preview-controls']]},{
   runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},
  })
  return {passed:passes.length,review:incomplete.map(item=>item.id),violations:violations.map(item=>({
   rule:item.id,impact:item.impact,targets:item.nodes.map(node=>({target:node.target,reason:node.failureSummary})),
  }))}
 })
 await writeFile(info.outputPath(name+'.axe.json'),JSON.stringify(result,null,2))
 expect.soft(result.violations.map(v=>v.rule),name+' accessibility').toEqual([])
}
// A dialog can fit the page while a child fieldset scrolls sideways inside it.
async function checkPanelWidths(page:Page,name:string){
 const issues=await page.evaluate(()=>{
  const root=[...document.querySelectorAll('dialog[open]')].at(-1)??document.body
  const problems:string[]=[]
  for(const el of [root,...root.querySelectorAll('form,fieldset,section,main,nav,article,details[open],div,label,input,select,textarea,button,summary')]){
   if(!el.clientWidth||!el.clientHeight||el.closest('[hidden],.preview-controls,.sr-only,details:not([open]) > :not(summary)'))continue
   const rect=el.getBoundingClientRect()
   const style=getComputedStyle(el)
   if(style.visibility!=='visible'||rect.width<3||rect.height<3)continue
   const key=el.tagName.toLowerCase()+' '+(el.className||el.getAttribute('name')||el.getAttribute('aria-label')||'')
   if(!el.matches('input,textarea,select')&&el.scrollWidth>el.clientWidth+1&&
      (style.overflowX==='auto'||style.overflowX==='scroll'||el.matches('form,fieldset,button,summary'))){
    problems.push(key+' overflows by '+(el.scrollWidth-el.clientWidth)+'px')
   }
   if(el.matches('select,textarea,input:not([type=checkbox],[type=radio],[type=range],[type=file])')){
    const area=el.closest('label,form,fieldset')?.getBoundingClientRect()
    if(area?.width&&(rect.left<area.left-1||rect.right>area.right+1))problems.push(key+' outside its field')
   }
  }
  return problems
 })
 expect.soft(issues,name+' nested controls').toEqual([])
}
export async function checkNativePanel(page:Page,info:TestInfo,name:string){
 await checkPanelWidths(page,name)
 await accessibility(page,info,name)
}
export function registerNativeVisualReview(setFirstPartyProfile:(page:Page)=>Promise<void>,origin:string){
 const prepare=async(page:Page)=>{
  await setFirstPartyProfile(page)
 }
 test('Native role review at 390',async({page},info)=>{
  test.setTimeout(120000)
  await prepare(page)
  await page.setViewportSize({width:390,height:844})
  await page.clock.setFixedTime(new Date(2026,11,18,12))
  const snapshot=async(name:string)=>{
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))})
   await page.screenshot({path:info.outputPath(name+'.png'),scale:'css',animations:'disabled'})
   expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name).toBe(true)
   await checkPanelWidths(page,name)
   await accessibility(page,info,name)
  }
  const inbox=async(params:string)=>{
   await page.goto(origin+'/?'+params)
   await page.locator('.app-navigation').getByRole('button',{name:/^Chats/}).click()
  }
  await page.goto(origin+'/?unlinked=1&empty-calendar=1')
  await expect(page.locator('.lab-today')).toContainText('Open day')
  await expect(page.locator('.lab-rating-jump')).toHaveText(/Find my TiQ/)
  await snapshot('welcome')
  await page.locator('.lab-rating-jump').click()
  await expect(page.locator('#starter-tiq-title')).toBeFocused()
  await snapshot('assessment')
  await page.goto(origin+'/?hit-alerts=ios&unavailable-alerts=1')
  await page.getByRole('button',{name:'Account settings',exact:true}).click()
  const settings=page.getByRole('dialog',{name:'Account settings',exact:true})
  await expect(settings.getByRole('button',{name:'Notifications',exact:true})).toBeVisible()
  await snapshot('account')
  await settings.getByRole('button',{name:'Notifications',exact:true}).click()
  await expect(settings.getByRole('region',{name:'Practice & coaching alerts',exact:true})).toBeVisible()
  const alerts=settings.getByRole('group',{name:'Coach & player alerts',exact:true})
  await expect(alerts.getByRole('heading',{name:'Coach & player alerts',exact:true})).toBeVisible()
  await expect(alerts.getByRole('button',{name:/Coach alerts/})).toBeVisible()
  await snapshot('notifications')
  await inbox('player-chat=1&chat-hit=1')
  await page.getByRole('button',{name:'Contacts',exact:true}).click()
  await expect(page.locator('dialog.player-chats-dialog').getByRole('button',{name:'Plan a hit with Jamie',exact:true})).toBeVisible()
  await snapshot('contacts')
  await inbox('private-team-tools=captain&practice-reminder=1&practice-roll=1')
  await page.getByRole('button',{name:/Baseline Aces.*Weekend Tennis/}).click()
  const emoji=page.locator('.chat-compose-line .chat-emoji-picker > summary')
  await emoji.click()
  const choices=page.getByRole('group',{name:'Choose an emoji'})
  await expect(choices).toBeVisible()
  for(const width of [320,390]){
   await page.setViewportSize({width,height:844})
   await expect(choices.getByRole('button').last()).toBeInViewport({ratio:1})
   expect(await choices.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight)).toBe(true)
  }
  await snapshot('team-emoji')
  await emoji.click()
  await page.locator('.chat-room-options>summary').click()
  await expect(page.locator('#chat-practices')).toBeVisible()
  await snapshot('team')
  await page.locator('#chat-practices').click()
  const practices=page.getByRole('dialog',{name:'Captain practices',exact:true})
  await expect(practices.locator('[data-practice-season]')).toBeVisible()
  await snapshot('practices')
  await practices.locator('[data-practice-season]').click()
  await expect(page.getByRole('dialog',{name:'Practice season'})).toBeVisible()
  await snapshot('season')
  await page.goto(origin+'/?program=1&school-office=1&school-match=1&school-lineup=1&school-check-in=1')
  await page.locator('[data-switch-workspace]').click()
  const school=page.locator('[data-space]').filter({hasText:'North Ridge High'})
  await expect(school).toContainText('School staff')
  await snapshot('switcher')
  await school.click()
  await expect(page.locator('nav.ws-dock')).toBeVisible()
  await snapshot('schools')
 })
 for(const [width,height,large] of [[390,844,false],[320,690,true],[820,1180,false]] as const){
  test('Native visual review at '+width,async({page},info)=>{
   test.setTimeout(150000)
   await prepare(page)
   const errors:string[]=[]
   page.on('pageerror',error=>errors.push(error.message))
   await page.setViewportSize({width,height})
   await page.clock.setFixedTime(new Date(2026,11,18,12))
   const account=tiqAccountServer()
   account.add(tiqPlayer,tiqAnswers,'2026-11-10')
   await page.exposeFunction('tiqAccountServer',(request:TiqFixtureRequest)=>account.request(request))
   const start=async(extra='')=>{
    await page.goto(origin+'/?tiq-account=1&'+(large?'large=1&':'')+extra)
    await expect(page.locator('.starter-tiq-score')).toBeVisible()
   }
   const tab=async(label:string)=>{
    const button=page.locator('.app-navigation').getByRole('button',{name:new RegExp('^'+label)})
    await button.click()
    await expect(button).toHaveAttribute('aria-current','page')
   }
   const capture=async(name:string)=>{
    await page.evaluate(async()=>{
     await document.fonts.ready
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    })
    const bounds=await page.evaluate(()=>{
     const root=document.querySelector('dialog[open]:last-of-type')||document.body
     const controls=Array.from(root.querySelectorAll<HTMLElement>('button,a[href],summary,select,input:not([type=hidden]),h1,h2,h3,section,nav'))
      .filter(el=>el.offsetWidth&&el.offsetHeight&&!el.closest('[hidden],.preview-controls')).map(el=>{
       const r=el.getBoundingClientRect()
       return {tag:el.tagName,cls:el.className,label:(el.getAttribute('aria-label')||el.innerText||'').trim().slice(0,50),
        x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),overflow:el.scrollWidth-el.clientWidth}
      })
     return {width:innerWidth,scroll:document.documentElement.scrollWidth,text:getComputedStyle(document.documentElement).fontSize,controls}
    })
    await writeFile(info.outputPath(name+'.json'),JSON.stringify(bounds,null,2))
    await page.screenshot({path:info.outputPath(name+'.png'),scale:'css',animations:'disabled'})
    expect.soft(bounds.scroll,name+' page width').toBeLessThanOrEqual(bounds.width)
    await checkPanelWidths(page,name)
    await expect.soft(page.locator('.app-navigation button[aria-current=page]')).toHaveCount(1)
    await accessibility(page,info,name)
   }
   await start('empty-calendar=1')
   await expect(page.locator('.lab-today')).toContainText('Open day')
   const drill=page.locator('.daily-actions button:visible').last()
   await expect(drill).toBeVisible()
   await expect.poll(()=>drill.evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('.app-navigation')!.getBoundingClientRect().top)).toBe(true)
   await capture('lab')
   await page.locator('[data-lab-fast=matches]').click()
   await expect(page.locator('#personal-matches-title')).toBeInViewport()
   await capture('results')
   await page.locator('[data-lab-fast=trophies]').click()
   await expect(page.locator('.lab-trophy-case')).toHaveAttribute('open','')
   await capture('trophies')
   await page.locator('[data-lab-fast=drills]').click()
   await expect(page.getByRole('dialog',{name:'Level Up training'})).toBeVisible()
   await capture('training')
   const filters=page.locator('.training-filters')
   await expect(page.locator('[data-cards] [data-card]').first()).toBeInViewport()
   await filters.locator('summary').click()
   await filters.locator('[data-catalog-time]').selectOption('10')
   await filters.locator('summary').click()
   await expect(filters.locator('summary')).toContainText('Up to 10 min')
   await expect(page.locator('[data-catalog-clear]')).toBeVisible()
   await start('team-practice-review=1&private-calendar-invite=1&empty-calendar=1&today-reply=1')
   const reply=page.locator('[data-today-replies]')
   await expect(reply).toBeVisible()
   await capture('reply')
   await reply.click()
   await expect(page.getByRole('dialog',{name:'Your calendar'})).toBeVisible()
   await capture('calendar')
   const eventFields=page.locator('.cal-event-summary dl>div:nth-child(-n+2) dd')
   await expect(eventFields).toHaveCount(2)
   expect(await eventFields.evaluateAll(nodes=>nodes.map(el=>{
    const range=document.createRange()
    range.selectNodeContents(el.querySelector('time')??el)
    return range.getClientRects().length
   })),'Practice date and time each fit on one line').toEqual([1,1])
   await start('player-chat=1&chat-inbox-search=1')
   await tab('Explore')
   await expect(page.locator('.explore-other-events [data-nearby-leagues]')).toBeVisible()
   await capture('explore')
   await tab('Chats')
   await expect(page.getByRole('searchbox',{name:'Search chats'})).toBeVisible()
   await capture('chats')
   await page.getByRole('button',{name:'New',exact:true}).click()
   await expect(page.getByRole('dialog',{name:'New chat or team'})).toBeVisible()
   await capture('new-chat')
   await start('scoped-league-entry=1')
   await tab('Compete')
   await expect(page.locator('[data-app-destination="browse-leagues"]')).toBeVisible()
   await capture('compete')
   await page.getByRole('button',{name:/^Browse leagues/}).click()
   await expect(page.getByRole('dialog',{name:'Competitions',exact:true})).toBeVisible()
   await capture('leagues')
   await start()
   await tab('Compete')
   await page.getByRole('button',{name:/^Browse tournaments/}).click()
   await expect(page.getByRole('button',{name:/^Open tournament Northside Open/})).toBeVisible()
   await capture('tournaments')
   await start()
   await tab('More')
   await expect(page.locator('[data-app-destination="coach"]')).toBeVisible()
   await capture('more')
   await page.locator('[data-app-destination="coach"]').click()
   await page.getByRole('button',{name:'For coaches',exact:true}).click()
   await expect(page.locator('[data-app-destination="coach-workspace"]')).toBeVisible()
   await capture('coach')
   const title=page.locator('[data-hub="coach"] .app-hub-heading h1')
   expect(await title.evaluate(el=>el.getBoundingClientRect().height/parseFloat(getComputedStyle(el).lineHeight)),'Coach & training title lines').toBeLessThanOrEqual(2.05)
   expect(errors).toEqual([])
  })
 }
}
