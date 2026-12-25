import {expect,test,type Page} from '@playwright/test'
import type {ChatHit} from '../../lib/chat-hit-contract'

type Preview=Window&{
  calendarFixture:typeof import('./mobile-calendar').calendarFixture
  playerChatFixture:{title:string;room:string;player:string;hit:ChatHit|null;confirmedHit?:ChatHit;outgoing:unknown[]}
}

export function registerHitCalendarCases(firstParty:(page:Page)=>Promise<void>,origin:string){
  async function setup(page:Page,mode:'draft'|'reply'|'move'|'slow'){
    await firstParty(page)
    await page.clock.setFixedTime(new Date('2026-11-16T18:00:00Z'))
    await page.setViewportSize({width:mode==='reply'?320:390,height:844})
    await page.goto(origin+'/?player-chat=1&chat-hit=1')
    await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:/^Chats/}).click()
    await page.evaluate(mode=>{
      const {calendarFixture:cal,playerChatFixture:chat}=window as unknown as Preview
      const start=new Date('2026-11-19T00:00:00Z')
      const pad=(n:number)=>String(n).padStart(2,'0')
      const date=[start.getFullYear(),pad(start.getMonth()+1),pad(start.getDate())].join('-')
      cal.competitions=[];cal.personal=[]
      cal.coach=mode==='move'?[]:[{...cal.coach[0],title:'Private coach details',date,time:start.toTimeString().slice(0,5)}]
      cal.requests=[];cal.fail=mode==='reply';cal.defer=mode==='slow'
      chat.title='Jamie'
      if(mode==='reply'||mode==='move'){
        chat.hit={id:'f2407652-e697-4388-aa96-0ea474852368',room:chat.room,proposedBy:chat.player,
          clubId:'vetta-west',date:'2026-11-18',time:'18:00',startsAt:start.toISOString(),status:'proposed'}
        if(mode==='move')chat.confirmedHit={...chat.hit,id:'a3407652-e697-4388-aa96-0ea474852368',time:'17:30',
          startsAt:'2026-11-18T23:30:00Z',status:'accepted'}
      }
    },mode)
    await page.getByRole('button',{name:'Contacts',exact:true}).click()
    const chat=page.locator('dialog.player-chats-dialog')
    await chat.getByRole('button',{name:'Plan a hit with Jamie',exact:true}).click()
    const panel=chat.locator('[data-hit-calendar]')
    if(mode==='draft'||mode==='slow'){
      await chat.getByRole('combobox',{name:'Club',exact:true}).selectOption('vetta-west')
      await chat.locator('[data-hit-date="2026-11-18"]').click()
    }
    return {chat,panel}
  }

  test('hit calendar warns privately before sending, reuses one read and clears on edit',async({page},info)=>{
    const {chat,panel}=await setup(page,'draft')
    await expect(panel).toContainText('Same start time')
    await expect(panel).toContainText('Lesson')
    await expect(chat).not.toContainText('Private coach details')
    await expect(chat.getByRole('button',{name:'Send anyway'})).toBeEnabled()
    await page.screenshot({path:info.outputPath('private-hit.png'),scale:'css'})
    await panel.getByRole('button',{name:/Try .*7:00/}).click()
    await expect(chat.getByLabel('Start time (CT)')).toHaveValue('19:00')
    await expect(panel).toContainText('No conflicts found')
    await chat.getByLabel('Start time (CT)').fill('18:30')
    await expect(panel).toContainText('30 min apart')
    await chat.getByLabel('Start time (CT)').fill('20:00')
    await expect(panel).toContainText('No conflicts found')
    const snapshot=await page.evaluate(()=>{
      const {calendarFixture:cal,playerChatFixture:chat}=window as unknown as Preview
      return {reads:cal.requests.filter(r=>r.method==='GET').length,hit:chat.hit,messages:chat.outgoing.length}
    })
    expect(snapshot).toEqual({reads:1,hit:null,messages:0})
    await chat.getByRole('button',{name:'Send proposal'}).click()
    await expect(chat).toContainText('Waiting for a reply')
    expect(await page.evaluate(()=>(window as unknown as Preview).playerChatFixture.hit?.time)).toBe('20:00')
  })

  test('hit calendar can retry an unavailable check and requires a choice before accepting',async({page},info)=>{
    const {chat,panel}=await setup(page,'reply')
    await expect(panel).toContainText('calendar couldn’t load')
    await expect(chat.getByRole('button',{name:'Accept without checking'})).toBeVisible()
    await panel.getByRole('button',{name:'Check again'}).click()
    await expect(panel).toContainText('Same start time')
    await expect(chat.getByRole('button',{name:'Suggest another time'})).toBeVisible()
    expect(await page.evaluate(()=>(window as unknown as Preview).playerChatFixture.hit?.status)).toBe('proposed')
    expect(await chat.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
    await page.screenshot({path:info.outputPath('incoming-hit.png'),scale:'css'})
    await panel.getByRole('button',{name:/Try .*7:00/}).click()
    await expect(chat.getByLabel('Start time (CT)')).toHaveValue('19:00')
    await expect(chat.getByRole('combobox',{name:'Club'})).toHaveValue('vetta-west')
    expect(await page.evaluate(()=>(window as unknown as Preview).playerChatFixture.hit?.time)).toBe('18:00')
    await chat.locator('[data-chat-hit-dismiss]').click()
    await chat.getByRole('button',{name:'Accept anyway'}).click()
    await expect(chat).toContainText('Confirmed · On both calendars')
  })

  test('hit calendar excludes the existing hit from a change on either side',async({page})=>{
    const {chat,panel}=await setup(page,'move')
    await expect(panel).toContainText('No conflicts found')
    await chat.getByRole('button',{name:'Suggest another time'}).click()
    await expect(panel).toContainText('No conflicts found')
    await chat.getByRole('button',{name:'Back',exact:true}).last().click()
    await chat.getByRole('button',{name:'Accept change'}).click()
    await expect(chat).toContainText('Updated on both calendars.')
  })

  test('hit calendar ignores a late result for another day and never submits a pending check',async({page})=>{
    const {chat,panel}=await setup(page,'slow')
    await expect.poll(()=>page.evaluate(()=>(window as unknown as Preview).calendarFixture.defer)).toBe(false)
    await expect(chat.getByRole('button',{name:'Send proposal'})).toBeDisabled()
    await chat.locator('[data-chat-hit-form]').evaluate(form=>(form as HTMLFormElement).requestSubmit())
    await chat.getByLabel('Date',{exact:true}).fill('2026-12-22')
    await expect(panel).toContainText('No conflicts found')
    await page.evaluate(()=>(window as unknown as Preview).calendarFixture.release())
    await chat.getByLabel('Start time (CT)').fill('18:15')
    await expect(panel).toContainText('No conflicts found')
    expect(await page.evaluate(()=>(window as unknown as Preview).playerChatFixture.hit)).toBeNull()
    await expect(chat.getByRole('button',{name:'Send proposal'})).toBeEnabled()
  })

  test('hit calendar rechecks a stale draft and never gives the all clear on partial data',async({page})=>{
    const {chat,panel}=await setup(page,'draft')
    await expect(panel).toContainText('Same start time')
    await chat.getByLabel('Start time (CT)').fill('20:00')
    await expect(panel).toContainText('No conflicts found')
    await page.evaluate(()=>history.replaceState(null,'',location.href+'&partial-calendar=1'))
    await page.clock.setFixedTime(new Date('2026-11-16T18:01:01Z'))
    await chat.getByRole('button',{name:'Send proposal'}).click()
    await expect(panel).toContainText('Some dates couldn’t load')
    await expect(panel).not.toContainText('No conflicts found')
    await chat.getByLabel('Start time (CT)').fill('18:00')
    await expect(panel).toContainText('Same start time')
    await expect(panel).toContainText('Some dates couldn’t load')
    await expect(panel.locator('[data-hit-later]')).toBeHidden()
    expect(await page.evaluate(()=>(window as unknown as Preview).playerChatFixture.hit)).toBeNull()
    await chat.getByRole('button',{name:'Send anyway'}).click()
    await expect(chat).toContainText('Waiting for a reply')
    expect(await page.evaluate(()=>(window as unknown as Preview).playerChatFixture.hit?.time)).toBe('18:00')
  })
}
