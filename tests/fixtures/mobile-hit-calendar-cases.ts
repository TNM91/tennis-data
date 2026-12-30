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

  test('hit calendar offers three private times and confirms only the selected start',async({page},info)=>{
    const {chat,panel}=await setup(page,'draft')
    await expect(panel).toContainText('Same start time')
    await expect(chat.locator('[data-hit-backups]')).toBeHidden()
    await chat.getByRole('button',{name:'Add this time anyway'}).click()
    await expect(chat.getByRole('group',{name:'Times to offer'})).toContainText('Check your calendar')
    await expect(chat.locator('[data-hit-date="2026-11-18"]')).toBeDisabled()
    await chat.getByLabel('Date',{exact:true}).fill('2026-11-18')
    await chat.getByLabel('Start time (CT)').fill('18:00')
    await expect(panel).toContainText('Same start time')
    await chat.getByRole('button',{name:'Send anyway'}).click()
    await expect(chat.locator('[data-hit-issue]')).toContainText('already added')
    await chat.locator('[data-hit-date="2026-11-16"]').click()
    await chat.getByRole('button',{name:'Add another time'}).click()
    await expect(chat.locator('[data-hit-add]')).toHaveCount(0)
    await chat.locator('[data-hit-date="2026-11-17"]').click()
    await expect(panel).toContainText('No conflicts found')
    await expect(panel).toContainText(/Same start time.*Nov 18/)
    await expect(panel).not.toContainText('Private coach details')
    await chat.getByRole('heading',{name:'Plan a hit'}).evaluate(el=>el.scrollIntoView({block:'start'}))
    await page.screenshot({path:info.outputPath('offer-times.png'),scale:'css'})
    await chat.getByRole('button',{name:'Send 3 times'}).click()
    await expect(chat.getByRole('group',{name:'Offered times'}).locator('time')).toHaveCount(3)
    await expect(chat.locator('[data-hit-option]')).toHaveCount(0)
    const hit=()=>page.evaluate(()=>(window as unknown as Preview).playerChatFixture.hit)
    const times=['17','18','19'].map(day=>'2026-11-'+day+'T00:00:00.000Z')
    expect(await hit()).toMatchObject({status:'proposed',offeredStarts:times,date:'2026-11-18'})
    expect(JSON.stringify(await hit())).not.toMatch(/warning|lesson|coach|calendar/i)
    await chat.getByRole('button',{name:'Back to players & groups'}).click()
    await page.evaluate(()=>{
      const fixture=(window as unknown as Preview).playerChatFixture
      fixture.hit!.proposedBy=fixture.player
    })
    await chat.getByRole('button',{name:'Plan a hit with Jamie'}).click()
    await expect(chat.getByRole('button',{name:'Confirm time'})).toBeDisabled()
    await expect(panel).toHaveCount(0)
    const choices=chat.locator('[data-hit-option]')
    await choices.last().click()
    await expect(panel).toContainText('Same start time')
    await choices.nth(1).click()
    await expect(panel).toContainText('No conflicts found')
    await expect(choices.nth(1)).toHaveAttribute('aria-pressed','true')
    await expect(choices.last()).toHaveAttribute('aria-pressed','false')
    expect((await hit())?.status).toBe('proposed')
    await page.screenshot({path:info.outputPath('choose-time.png'),scale:'css'})
    const aligned=()=>choices.first().evaluate(el=>{
      const confirm=el.closest('.chat-plan-card')!.querySelector('[data-chat-hit-reply]')!
      return Math.abs(el.clientWidth-confirm.clientWidth)<3
    })
    expect(await aligned()).toBe(true)
    await page.setViewportSize({width:320,height:740})
    expect(await chat.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
    expect(await aligned()).toBe(true)
    await chat.getByRole('button',{name:'Confirm time'}).click()
    await expect(chat).toContainText('On both calendars')
    expect(await hit()).toMatchObject({status:'accepted',date:'2026-11-17',time:'18:00',startsAt:times[1]})
    await expect(chat.locator('.chat-plan-current time')).toHaveCount(1)
  })

  test('hit calendar keeps backup suggestions private and refreshes stale times before sending',async({page})=>{
    const {chat,panel}=await setup(page,'draft')
    await page.setViewportSize({width:320,height:720})
    await chat.locator('[data-hit-date="2026-11-16"]').click()
    const backups=chat.locator('[data-hit-backups]')
    await expect(backups).toContainText('Add a backup time')
    await expect(backups).toContainText('Tue')
    await expect(backups).not.toContainText('Wed')
    expect(await chat.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
    await page.clock.setFixedTime(new Date('2026-11-16T18:01:10Z'))
    await page.evaluate(()=>{(window as unknown as Preview).calendarFixture.fail=true})
    await backups.click()
    await expect(panel).toContainText('calendar couldn’t load')
    await expect(backups).toBeHidden()
    await expect(chat.locator('.hit-option-saved')).toHaveCount(0)
    await panel.getByRole('button',{name:'Check again'}).click()
    await backups.click()
    await expect(chat.getByLabel('Date',{exact:true})).toHaveValue('2026-11-17')
    await expect(panel).toContainText('2 times · No conflicts found')
    await page.evaluate(()=>{
      const cal=(window as unknown as Preview).calendarFixture
      cal.coach[0].date=cal.coach[0].date.replace(/\d\d$/,day=>String(Number(day)-2))
    })
    await page.clock.setFixedTime(new Date('2026-11-16T18:02:20Z'))
    await chat.getByRole('button',{name:'Send 2 times'}).click()
    await expect(panel).toContainText(/Same start time.*Nov 16/)
    await expect(chat.locator('[data-hit-saved-check]')).toHaveText('Same start time')
    await expect(chat).not.toContainText('Private coach details')
    expect(await page.evaluate(()=>(window as unknown as Preview).playerChatFixture.hit)).toBeNull()
    await chat.locator('[data-hit-remove]').click()
    await expect(panel).toContainText('No conflicts found')
    await expect(panel).not.toContainText('Nov 16')
    await chat.getByRole('button',{name:'Send proposal'}).click()
    await expect(chat).toContainText('Waiting for a reply')
    expect(await page.evaluate(()=>(window as unknown as Preview).playerChatFixture.hit)).toMatchObject({date:'2026-11-17',time:'18:00'})
  })

  test('hit calendar reviews out-of-range times and sends only the chosen club and starts',async({page})=>{
    const {chat,panel}=await setup(page,'draft')
    await chat.locator('[data-hit-date="2026-11-16"]').click()
    await chat.locator('[data-hit-backups]').click()
    const review=panel.locator('[data-hit-review]')
    await expect(review.locator('time')).toHaveCount(2)
    await chat.getByLabel('Date',{exact:true}).fill('2026-12-17')
    await expect(review.locator('time').first()).toContainText('Check your calendar')
    await expect(review.locator('time').last()).toContainText('Dec 17')
    await chat.getByRole('combobox',{name:'Club',exact:true}).selectOption('vetta-sunset')
    await expect(review).toContainText('Vetta Sunset')
    await chat.getByRole('button',{name:'Send 2 times'}).click()
    await expect(chat).toContainText('Waiting for a reply')
    const hit=await page.evaluate(()=>(window as unknown as Preview).playerChatFixture.hit)
    expect(hit).toMatchObject({clubId:'vetta-sunset',offeredStarts:['2026-11-17T00:00:00.000Z','2026-12-18T00:00:00.000Z']})
    expect(JSON.stringify(hit)).not.toMatch(/warning|coach|calendar|lesson/i)
  })

  test('hit calendar omits elapsed options and guards a time that expires while open',async({page})=>{
    const {chat,panel}=await setup(page,'reply')
    await chat.getByRole('button',{name:'Back to players & groups'}).click()
    await page.evaluate(()=>{
      const {playerChatFixture:chat,calendarFixture:cal}=window as unknown as Preview
      cal.fail=false
      chat.hit!.offeredStarts=['2026-11-16T17:00:00Z','2026-11-16T18:01:00Z',chat.hit!.startsAt]
    })
    await chat.getByRole('button',{name:'Plan a hit with Jamie'}).click()
    await expect(chat.locator('[data-hit-option]')).toHaveCount(2)
    await chat.locator('[data-hit-option]').first().click()
    await expect(panel).toContainText('No conflicts found')
    await page.clock.setFixedTime(new Date('2026-11-16T18:01:10Z'))
    await chat.getByRole('button',{name:'Confirm time'}).click()
    await expect(panel).toContainText('has passed')
    expect(await page.evaluate(()=>(window as unknown as Preview).playerChatFixture.hit?.status)).toBe('proposed')
    await chat.locator('[data-hit-option]').last().click()
    await expect(chat.locator('[data-hit-option]')).toHaveCount(1)
    await expect(panel).toContainText('Same start time')
  })

  test('hit calendar can remove or undo extra times without sending anything',async({page})=>{
    const {chat,panel}=await setup(page,'draft')
    await chat.locator('[data-hit-date="2026-11-16"]').click()
    await chat.getByRole('button',{name:'Choose a custom backup'}).click()
    await chat.getByRole('button',{name:'Cancel extra time'}).click()
    await expect(chat.getByLabel('Date',{exact:true})).toHaveValue('2026-11-16')
    await expect(panel).toContainText('No conflicts found')
    await chat.getByRole('button',{name:'Choose a custom backup'}).click()
    await chat.locator('[data-hit-date="2026-11-17"]').click()
    await chat.locator('[data-hit-remove]').click()
    await expect(chat.getByRole('button',{name:'Send proposal'})).toBeEnabled()
    await expect(chat.getByLabel('Date',{exact:true})).toHaveValue('2026-11-17')
    expect(await page.evaluate(()=>(window as unknown as Preview).playerChatFixture.hit)).toBeNull()
  })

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

  test('hit calendar exports only the reviewed confirmation and stops on a move or cancellation',async({page},info)=>{
    test.setTimeout(60000)
    await page.addInitScript(()=>{
      const editor={events:[] as Record<string,string>[],google:[] as string[]}
      Object.assign(window,{hitEditor:editor,Capacitor:{
        PluginHeaders:[{name:'TiqPracticeCalendar',methods:[{name:'present',rtype:'promise'}]}],
        nativePromise:async(plugin:string,method:string,args:Record<string,string>)=>{
          if(plugin!=='TiqPracticeCalendar'||method!=='present')throw Error('Unexpected calendar request')
          editor.events.push(args)
          return {saved:true}
        },
      }})
      window.open=url=>{editor.google.push(String(url));return null}
    })
    const {chat}=await setup(page,'move')
    const editor=()=>page.evaluate(()=>Reflect.get(window,'hitEditor'))
    const options=chat.getByRole('button',{name:'Calendar options'})
    const copy=chat.getByRole('group',{name:'Confirmed hit calendar options'})
    const phone=chat.getByRole('link',{name:/Call club/})
    await expect(phone).toHaveAttribute('href','tel:+16364410006')
    await expect(options).toHaveCount(1)
    await options.click()
    await expect(copy).toContainText('1330 Harvestowne Industrial Dr')
    await expect(copy).not.toContainText('Sunset')
    await copy.getByRole('button',{name:'Apple Calendar'}).click()
    await expect(chat).toContainText('Saved to Apple Calendar.')
    expect((await editor()).events).toEqual([{
      title:'Tennis hit',start:'2026-11-18T23:30:00.000Z',end:'2026-11-19T01:00:00.000Z',
      location:expect.stringContaining('1330 Harvestowne Industrial Dr'),notes:expect.stringContaining('End time estimated'),
    }])
    await options.click()
    await page.evaluate(()=>{
      const f=(window as unknown as Preview).playerChatFixture
      f.hit={...f.hit!,time:'19:30',startsAt:'2026-11-19T01:30:00Z',clubId:'vetta-sunset',status:'accepted'}
      delete f.confirmedHit
    })
    await copy.getByRole('button',{name:'Google Calendar'}).click()
    await expect(chat).toContainText('Your hit changed')
    await expect(chat).toContainText('Update your calendar copy')
    expect((await editor()).google).toEqual([])
    await expect(phone).toHaveAttribute('href','tel:+13148492327')
    await options.click()
    await expect(copy).toContainText('10911 Gravois Industrial')
    await copy.evaluate(el=>el.scrollIntoView({block:'center'}))
    await page.screenshot({path:info.outputPath('calendar-copy.png'),scale:'css'})
    await copy.getByRole('button',{name:'Google Calendar'}).click()
    await expect(chat).toContainText('Finish saving in Google Calendar.')
    const url=new URL((await editor()).google[0])
    expect(url.searchParams.get('dates')).toBe('20261119T013000Z/20261119T030000Z')
    expect(url.searchParams.get('location')).toContain('10911 Gravois Industrial')
    expect(decodeURIComponent(url.href)).not.toMatch(/Jamie|Vetta West|Private coach|f2407652/i)
    await page.setViewportSize({width:320,height:700})
    await options.click()
    expect(await chat.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
    await page.evaluate(()=>{(window as unknown as Preview).playerChatFixture.hit!.status='cancelled'})
    await copy.getByRole('button',{name:'Apple Calendar'}).click()
    await expect(chat).toContainText('no longer confirmed')
    await expect(chat).toContainText('Remove this hit from your other calendar')
    await expect(chat.locator('[data-hit-export]')).toHaveCount(0)
    await expect(phone).toHaveCount(0)
    expect((await editor()).events).toHaveLength(1)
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
