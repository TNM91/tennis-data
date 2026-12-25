import {test,expect,type Page} from '@playwright/test'

const origin='http://127.0.0.1:4283'
const invite='44444444-4444-4444-8444-444444444444'
const link='https://www.tenaceiq.com/team-room/join?token='+invite
type Journey=Window&{
 signupJourneyFixture:{codeRequests:{email:string;acceptedTerms:boolean}[]}
 chatUnreadFixture:{empty:boolean;emit:()=>void}
 firstPartyTeamFixture:{requests:string[];posts:string[];integratedReads:number}
 setupFixture:{competitionTrophies:unknown[]}
 calendarTeamFixture:{enabled:boolean;requests:{method:string;path:string;body:{eventId?:string}|null}[];items:{response:string}[]}
}

export function registerFirstPracticeCases(firstParty:(page:Page)=>Promise<void>){
 for(const width of [320,390])test(`First practice journey retains the team invite through Free email signup at ${width}px`,async({page},info)=>{
  page.setDefaultTimeout(7000)
  await firstParty(page)
  await page.setViewportSize({width,height:844})
  await page.clock.setFixedTime(new Date('2026-12-03T17:00:00'))
  await page.goto(origin+'/?signedOut=1&age=unknown&unlinked=1&free-training=1&large=1&link='+encodeURIComponent(link))
  await page.evaluate(()=>{
   const w=window as unknown as Journey
   w.chatUnreadFixture.empty=true
   w.setupFixture.competitionTrophies=[]
   w.calendarTeamFixture.enabled=true
   w.calendarTeamFixture.items[0].response='unanswered'
  })
  await page.locator('[data-link-open]').click()
  await page.getByRole('button',{name:'Create account or use an email code',exact:true}).click()
  await page.getByLabel('18 or older',{exact:true}).check()
  await page.getByRole('button',{name:'Continue',exact:true}).click()
  const email=page.getByRole('textbox',{name:'Email',exact:true})
  await expect(page.getByRole('heading',{name:'Continue with email',exact:true})).toBeFocused()
  await expect(page.locator('.native-email-auth')).toContainText('Free account')
  await email.fill('new-player@example.test')
  await page.getByRole('checkbox').check()
  await page.getByRole('button',{name:'Send sign-in code',exact:true}).click()
  const code=page.getByRole('textbox',{name:'Verification code',exact:true})
  await expect(code).toBeFocused()
  await code.fill('000000')
  await page.getByRole('button',{name:'Verify and continue',exact:true}).click()
  await expect(page.locator('[data-code-error]')).toContainText('That code could not be verified.')
  await expect(code).toHaveValue('')
  await code.fill('123456')
  await page.getByRole('button',{name:'Verify and continue',exact:true}).click()
  const preview=page.getByRole('dialog',{name:'Join a team',exact:true})
  await expect(preview.getByRole('heading',{name:'Baseline Aces',exact:true})).toBeFocused()
  expect(await page.evaluate(()=>(window as unknown as Journey).firstPartyTeamFixture.requests.filter(r=>r.startsWith('invite:')))).toEqual(['invite:preview'])
  await preview.getByRole('button',{name:'Join as player',exact:true}).click()
  const welcome=page.getByRole('region',{name:'You joined the team',exact:true})
  await expect(welcome.getByRole('heading')).toBeFocused()
  const message=page.getByRole('textbox',{name:'Message your team',exact:true})
  await message.fill('Looking forward to my first practice!')
  const practices=welcome.getByRole('button',{name:'Team practices',exact:true})
  await practices.click()
  const view=page.getByRole('dialog',{name:'Team practices',exact:true})
  await view.locator('[data-practice="'+invite+'"]').click()
  await expect(view.locator('.player-practice-reply-status')).toHaveText('No reply')
  await view.getByRole('button',{name:'In',exact:true}).click()
  expect(await page.evaluate(()=>(window as unknown as Journey).calendarTeamFixture.requests.filter(r=>r.method==='PATCH'))).toEqual([])
  await view.getByRole('button',{name:'Save RSVP',exact:true}).click()
  await expect(view).toContainText('Your RSVP is saved. In.')
  await page.evaluate(()=>(window as unknown as Journey).chatUnreadFixture.emit())
  await view.getByRole('button',{name:'Back to chat',exact:true}).click()
  await expect(practices).toBeFocused()
  await expect(message).toHaveValue('Looking forward to my first practice!')
  const result=await page.evaluate(()=>{
   const w=window as unknown as Journey
   return {codeRequests:w.signupJourneyFixture.codeRequests,invites:w.firstPartyTeamFixture.requests.filter(r=>r.startsWith('invite:')),posts:w.firstPartyTeamFixture.posts,integratedReads:w.firstPartyTeamFixture.integratedReads,replies:w.calendarTeamFixture.requests.filter(r=>r.method==='PATCH')}
  })
  expect(result.codeRequests).toEqual([{email:'new-player@example.test',acceptedTerms:true,age:'adult'}])
  expect(await page.evaluate(()=>Reflect.get(window,'familyFixture').calls)).toEqual([{action:'screen'},{action:'declare',band:'adult'}])
  expect(result.invites).toEqual(['invite:preview','invite:join'])
  expect(result.posts).toEqual([])
  expect(result.integratedReads).toBe(0)
  expect(result.replies).toHaveLength(1)
  expect(result.replies[0].body?.eventId).toBe(invite)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await welcome.screenshot({path:info.outputPath('first-practice-welcome.png')})
 })
}
