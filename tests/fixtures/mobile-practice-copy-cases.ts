import {test,expect,type Page} from '@playwright/test'

type CopyFixture=Window&{
 practiceCopyFixture:{roster:{id:string;playerId:string;name:string}[];requests:{path:string;method:string;body:{draft?:{requestId:string;fields:{date:string;time:string;endTime:string;facility:string;focus:string;recurrence:string};roster:{name:string}[]}}|null}[]}
 firstPartyTeamFixture:{integratedReads:number}
 switchNavigationOwner:()=>void
}

export function registerPracticeCopyCases(firstParty:(page:Page)=>Promise<void>){
 for(const {width,source} of [{width:320,source:'upcoming'},{width:390,source:'completed'}])test(`Copy practice reviews a new date and fresh current roster from ${source} at ${width}px`,async({page},info)=>{
  page.setDefaultTimeout(7000)
  await firstParty(page)
  await page.setViewportSize({width,height:844})
  await page.clock.setFixedTime(new Date('2026-12-03T12:00:00'))
  await page.goto('http://127.0.0.1:4283/?private-team-tools=captain&posted-practice=1&large=1&practice-copy='+source)
  await page.evaluate(()=>{
   const fixture=(window as unknown as CopyFixture).practiceCopyFixture
   fixture.roster=[fixture.roster[0],{id:'33333333-3333-4333-8333-333333333333',playerId:'',name:'Casey'}]
  })
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:/^Chats/}).click()
  await page.getByRole('button',{name:/Baseline Aces.*Weekend Tennis/}).click()
  await page.locator('.chat-room-options>summary').click()
  await page.locator('#chat-practices').click()
  const practices=page.getByRole('dialog',{name:'Captain practices',exact:true})
  if(source==='completed')await practices.getByRole('button',{name:'Earlier',exact:true}).click()
  await practices.getByRole('button',{name:/^Open practice/}).click()
  const opener=practices.getByRole('button',{name:'Copy practice',exact:true})
  await opener.click()
  const copy=page.getByRole('dialog',{name:'Copy practice',exact:true})
  await expect(copy.getByRole('heading',{name:'Copy practice',exact:true})).toBeFocused()
  await expect(copy.getByLabel('Date',{exact:true})).toHaveValue('')
  await expect(copy.getByLabel('Start time',{exact:true})).toHaveValue('18:00')
  await expect(copy.getByLabel('End time',{exact:true})).toHaveValue('19:00')
  await expect(copy.getByLabel('Location',{exact:true})).toHaveValue('Court 3')
  await expect(copy.getByLabel('Capacity',{exact:true})).toHaveValue('2')
  await expect(copy.locator('[name="focus"]')).toHaveValue('Backhand returns')
  await expect(copy.locator('[name="recurrence"]')).toHaveValue('')
  await copy.getByRole('button',{name:'Review practice',exact:true}).click()
  await expect(copy.getByRole('heading',{name:'Copy practice',exact:true})).toBeVisible()
  expect(await copy.getByLabel('Date',{exact:true}).evaluate(input=>(input as HTMLInputElement).validity.valueMissing)).toBe(true)
  await copy.locator('[name="focus"]').fill('Changed focus')
  await copy.getByRole('button',{name:'Back to practices',exact:true}).click()
  await expect(copy.getByRole('heading',{name:'Leave this practice?',exact:true})).toBeFocused()
  await copy.getByRole('button',{name:'Keep practice',exact:true}).click()
  await expect(copy.locator('[name="focus"]')).toHaveValue('Changed focus')
  await copy.getByRole('button',{name:'Back to practices',exact:true}).click()
  await copy.getByRole('button',{name:'Discard and close',exact:true}).click()
  await expect(opener).toBeFocused()
  await opener.click()
  await expect(copy.locator('[name="focus"]')).toHaveValue('Backhand returns')
  await copy.getByLabel('Date',{exact:true}).fill('2030-06-16')
  await copy.getByRole('button',{name:'Review practice',exact:true}).click()
  await copy.getByText('RSVP roster · 2 players',{exact:true}).click()
  await expect(copy.getByText('Casey',{exact:true})).toBeVisible()
  await expect(copy.getByText('Alex',{exact:true})).toHaveCount(0)
  expect(await page.evaluate(()=>(window as unknown as CopyFixture).practiceCopyFixture.requests.filter(r=>r.method!=='GET'))).toEqual([])
  await copy.getByRole('button',{name:'Create practice',exact:true}).click()
  await expect(copy.getByRole('heading',{name:'Practice created',exact:true})).toBeFocused()
  await expect(copy).toContainText('Sun, Jun 16')
  await copy.getByRole('button',{name:'Open practice',exact:true}).click()
  const roster=practices.locator('.captain-practice-roster')
  await expect(roster).toContainText('0 In · 0 waitlisted · 0 captain-confirmed')
  await expect(roster).toContainText('Casey')
  await expect(roster).not.toContainText('Alex')
  await expect(roster.getByRole('button',{name:/^Confirm spot/})).toHaveCount(0)
  const result=await page.evaluate(()=>{
   const w=window as unknown as CopyFixture
   return {writes:w.practiceCopyFixture.requests.filter(r=>r.method!=='GET'),integratedReads:w.firstPartyTeamFixture.integratedReads}
  })
  expect(result.integratedReads).toBe(0)
  expect(result.writes).toHaveLength(1)
  expect(result.writes[0].path).toBe('/api/mobile/captain/practices/create')
  expect(result.writes[0].body?.draft?.requestId).not.toBe('99999999-9999-4999-8999-999999999999')
  expect(result.writes[0].body?.draft?.fields).toEqual({date:'2030-06-16',time:'18:00',endTime:'19:00',facility:'Court 3',focus:'Backhand returns',recurrence:''})
  expect(result.writes[0].body?.draft?.roster.map(p=>p.name)).toEqual(['Sam','Casey'])
  expect(await practices.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
  await practices.screenshot({path:info.outputPath('copied-practice-roster.png')})
  await practices.getByRole('button',{name:'Copy practice',exact:true}).click()
  await copy.getByLabel('Date',{exact:true}).fill('2030-06-23')
  await page.evaluate(()=>(window as unknown as CopyFixture).switchNavigationOwner())
  await expect(copy).toHaveCount(0)
  expect(await page.evaluate(()=>(window as unknown as CopyFixture).practiceCopyFixture.requests.filter(r=>r.method!=='GET'))).toHaveLength(1)
 })
}
