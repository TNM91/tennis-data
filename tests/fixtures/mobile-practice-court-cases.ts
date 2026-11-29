import {test,expect,type Page} from '@playwright/test'
import {stLouisHittingClubs} from '../../lib/hitting-clubs'
import {practiceCourtLocation} from '../../mobile/src/practice-court'

const origin='http://127.0.0.1:4283',owner='11111111-1111-4111-8111-111111111111'
const club=stLouisHittingClubs.find(club=>club.id==='vetta-west')!
type Preview=Window&{calendarFixture:typeof import('./mobile-calendar').calendarFixture;navigationFixture:{trainingWrites:number};switchNavigationOwner:()=>void}
export function registerPracticeCourtCases(firstParty:(page:Page)=>Promise<void>){
 const setup=async(page:Page,width=390)=>{
  await firstParty(page);await page.clock.setFixedTime(new Date('2026-11-24T12:00:00Z'))
  await page.setViewportSize({width,height:844});await page.goto(origin+'/?unlinked=1&training-inbox-review=1'+(width===320?'&large=1':''))
  await expect(page.locator('#app')).toHaveAttribute('data-state','ready')
  await page.evaluate(owner=>{
   const fixture=(window as unknown as Preview).calendarFixture
   fixture.personal=[];fixture.competitions=[];fixture.coach=[];fixture.requests=[]
   localStorage.setItem('tiq.explore.saved-courts:'+owner,JSON.stringify({home:'vetta-west',favorites:['vetta-sunset','francis-park','not-a-club']}))
   window.open=url=>{if(document.body.dataset.failPracticeMaps)throw Error('Synthetic map failure');document.body.dataset.practiceMapUrl=String(url);return null}
  },owner)
 }
 const create=async(page:Page,width=390)=>{
  await setup(page,width)
  await page.getByRole('button',{name:'Log a match',exact:true}).click()
  const score=page.locator('[data-match-editor]')
  await score.getByLabel('Opponent or doubles team').fill('Taylor and Riley')
  await score.getByLabel('Format',{exact:true}).selectOption('doubles')
  await score.getByLabel('Score',{exact:true}).fill('6-4 6-3')
  await score.getByLabel('Result',{exact:true}).selectOption('Won')
  await score.getByRole('button',{name:'Save scorecard',exact:true}).click()
  await page.getByRole('article',{name:'Saved scorecard',exact:true}).getByRole('button',{name:'Work on my game',exact:true}).click()
  const training=page.getByRole('dialog',{name:'Level Up training',exact:true})
  await training.getByRole('button',{name:'Doubles first move',exact:true}).click()
  await training.getByRole('button',{name:'Schedule practice',exact:true}).click()
  return page.getByRole('dialog',{name:'Your calendar',exact:true})
 }
 const edit=async(page:Page,location=practiceCourtLocation(club,'Court 2'))=>{
  await setup(page)
  await page.evaluate(location=>{
   const fixture=(window as unknown as Preview).calendarFixture
   fixture.personal=[{id:'player-calendar-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',title:'Private serve practice',date:'2026-11-25',time:'18:30',location,kind:'practice',recurrenceRule:'',availabilityStatus:'',createdAt:'2026-11-20T12:00:00Z',updatedAt:'2026-11-20T12:00:00Z',practiceFocus:{cardId:'serve-target-call',target:'Call the wide target.'}}]
  },location)
  await page.getByRole('button',{name:'More',exact:true}).click()
  await page.locator('[data-app-destination="calendar"]').click()
  const calendar=page.getByRole('dialog',{name:'Your calendar',exact:true})
  await calendar.getByRole('button',{name:/Private serve practice/}).first().click()
  await calendar.getByRole('button',{name:'Edit practice date',exact:true}).click()
  return calendar
 }
 const writes=(page:Page)=>page.evaluate(()=>(window as unknown as Preview).calendarFixture.requests.filter(row=>row.method==='POST'))

 for(const width of [320,390])test(`Practice clubs: home and favorites stay optional and preserve the reviewed date at ${width}px`,async({page},info)=>{
  const calendar=await create(page,width),picker=calendar.getByRole('combobox',{name:'Tennis club (optional)',exact:true})
  await expect(picker).toHaveValue('');await expect(calendar.getByLabel('Location (optional)',{exact:true})).toBeVisible()
  expect(await picker.locator('optgroup[label="Home court"] option').getAttribute('value')).toBe('vetta-west')
  expect(await picker.locator('optgroup[label="Favorites"] option').evaluateAll(options=>options.map(option=>(option as HTMLOptionElement).value))).toEqual(['vetta-sunset'])
  expect(await picker.locator('option').evaluateAll(options=>options.map(option=>(option as HTMLOptionElement).value))).toHaveLength(5)
  await calendar.locator('[name="date"]').fill('2026-11-25');await calendar.locator('[name="time"]').fill('18:30')
  await picker.selectOption('vetta-west');await expect(picker).toBeFocused()
  await expect(calendar.locator('[name="date"]')).toHaveValue('2026-11-25');await expect(calendar.locator('[name="time"]')).toHaveValue('18:30')
  await expect(calendar.getByLabel('Location (optional)',{exact:true})).toHaveCount(0)
  await calendar.getByLabel('Court (optional)',{exact:true}).fill('Court 2')
  expect(await writes(page)).toHaveLength(0)
  expect(await calendar.locator('.cal-body').evaluate(body=>body.scrollWidth<=body.clientWidth+1)).toBe(true)
  await calendar.screenshot({path:info.outputPath('practice-club-picker.png'),scale:'css'})
  await calendar.getByRole('button',{name:'Review practice',exact:true}).click()
  await expect(calendar).toContainText(practiceCourtLocation(club,'Court 2'))
  await calendar.screenshot({path:info.outputPath('practice-club-review.png'),scale:'css'})
  await calendar.getByRole('button',{name:'Keep editing',exact:true}).click()
  await expect(picker).toHaveValue('vetta-west');await expect(calendar.getByLabel('Court (optional)',{exact:true})).toHaveValue('Court 2')
  await calendar.getByRole('button',{name:'Review practice',exact:true}).click()
  await calendar.getByRole('button',{name:'Save private practice',exact:true}).click()
  await expect(calendar).toHaveCount(0)
  const saved=await page.evaluate(()=>(window as unknown as Preview).calendarFixture.personal[0])
  expect(saved).toMatchObject({date:'2026-11-25',time:'18:30',location:practiceCourtLocation(club,'Court 2'),practiceFocus:{cardId:'doubles-return-first-move'},venueDirectoryId:'',venuePreferenceId:''})
  expect(saved).not.toHaveProperty('hittingPlan');expect(await writes(page)).toHaveLength(1)
 })

 test('Practice clubs: switching clubs clears the old court and manual locations remain private text',async({page})=>{
  const calendar=await edit(page),picker=calendar.getByRole('combobox',{name:'Tennis club (optional)',exact:true})
  await expect(picker).toHaveValue('vetta-west');await expect(calendar.getByLabel('Court (optional)',{exact:true})).toHaveValue('Court 2')
  await picker.selectOption('vetta-sunset');await expect(calendar.getByLabel('Court (optional)',{exact:true})).toHaveValue('')
  await calendar.getByLabel('Court (optional)',{exact:true}).fill('Court 4')
  await picker.selectOption('');const location=calendar.getByLabel('Location (optional)',{exact:true})
  await location.fill('Other courts · ask at reception')
  await calendar.getByRole('button',{name:'Review practice',exact:true}).click()
  await expect(calendar.getByRole('button',{name:'Directions',exact:true})).toHaveCount(0)
  await calendar.getByRole('button',{name:'Keep editing',exact:true}).click()
  await expect(picker).toHaveValue('');await expect(location).toHaveValue('Other courts · ask at reception')
  await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Save changes',exact:true}).click()
  expect((await writes(page))[0].body).toMatchObject({item:{location:'Other courts · ask at reception',practiceFocus:{cardId:'serve-target-call',target:'Call the wide target.'}}})
 })

 test('Practice clubs: directions use only the selected club address and preserve unsaved edits',async({page})=>{
  const calendar=await edit(page),directions=page.getByRole('dialog',{name:'Directions',exact:true})
  await calendar.locator('[name="time"]').fill('19:15');await calendar.getByLabel('Court (optional)',{exact:true}).fill('Court 7')
  await calendar.getByRole('button',{name:'Directions',exact:true}).click()
  await expect(directions).toContainText(club.destination);await directions.getByRole('button',{name:'Apple Maps',exact:true}).click()
  await expect(directions).toHaveCount(0);await expect(calendar.getByRole('button',{name:'Directions',exact:true})).toBeFocused()
  let route=new URL((await page.locator('body').getAttribute('data-practice-map-url'))!)
  expect(route.origin).toBe('https://maps.apple.com');expect([...route.searchParams]).toEqual([['daddr',club.destination]])
  await expect(calendar.locator('[name="time"]')).toHaveValue('19:15');await expect(calendar.getByLabel('Court (optional)',{exact:true})).toHaveValue('Court 7')
  await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Directions',exact:true}).click()
  await directions.getByRole('button',{name:'Google Maps',exact:true}).click()
  route=new URL((await page.locator('body').getAttribute('data-practice-map-url'))!)
  expect(route.origin+route.pathname).toBe('https://www.google.com/maps/dir/');expect(route.searchParams.get('destination')).toBe(club.destination)
  expect(route.searchParams.has('origin')).toBe(false);expect(await writes(page)).toHaveLength(0)
 })

 test('Practice clubs: saved practice directions work after reopening and a failed map can be retried',async({page},info)=>{
  const calendar=await edit(page)
  await calendar.getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(calendar.getByRole('heading',{name:'Scheduled practice',exact:true})).toBeVisible()
  await calendar.getByRole('button',{name:'Directions',exact:true}).click()
  const directions=page.getByRole('dialog',{name:'Directions',exact:true})
  await page.evaluate(()=>{document.body.dataset.failPracticeMaps='1'})
  const google=directions.getByRole('button',{name:'Google Maps',exact:true});await google.click()
  await expect(directions.getByRole('status')).toContainText('Couldn’t open Google Maps');await expect(google).toBeFocused()
  await page.evaluate(()=>{delete document.body.dataset.failPracticeMaps});await google.click()
  await expect(directions).toHaveCount(0);expect(await writes(page)).toHaveLength(0)
  const openDrill=calendar.getByRole('button',{name:'Open practice drill',exact:true})
  await openDrill.click()
  const training=page.getByRole('dialog',{name:'Level Up training',exact:true}),context=training.getByRole('region',{name:'Scheduled practice',exact:true})
  await expect(context).toContainText(club.name+' · Court 2');await expect(context).not.toContainText(club.destination)
  await context.screenshot({path:info.outputPath('practice-club-drill-context.png'),scale:'css'})
  await context.getByRole('button',{name:'Back to Calendar',exact:true}).click()
  await expect(openDrill).toBeFocused();await expect(calendar).toContainText(club.destination)
 })

 test('Practice clubs: storage failure keeps the chooser usable without selecting a club',async({page})=>{
  const calendar=await edit(page,'My usual courts')
  await page.evaluate(()=>{const read=Storage.prototype.getItem;Storage.prototype.getItem=function(key){if(key.startsWith('tiq.explore.saved-courts:'))throw Error('Synthetic storage failure');return read.call(this,key)}})
  await calendar.getByRole('button',{name:'Review practice',exact:true}).click();await calendar.getByRole('button',{name:'Keep editing',exact:true}).click()
  const picker=calendar.getByRole('combobox',{name:'Tennis club (optional)',exact:true})
  await expect(picker).toHaveValue('');await expect(calendar.getByLabel('Location (optional)',{exact:true})).toHaveValue('My usual courts')
  await picker.selectOption('vetta-west');await expect(calendar).toContainText(club.destination)
  expect(await writes(page)).toHaveLength(0)
 })

 test('Practice clubs: cancelled edits and disconnected controls cannot change another account',async({page})=>{
  const calendar=await edit(page),picker=calendar.getByRole('combobox',{name:'Tennis club (optional)',exact:true})
  const old=await picker.elementHandle();await picker.selectOption('vetta-sunset')
  await calendar.getByRole('button',{name:'Cancel',exact:true}).click();await calendar.getByRole('button',{name:'Discard changes',exact:true}).click()
  await expect(calendar).toContainText(club.destination);expect(await writes(page)).toHaveLength(0)
  await calendar.getByRole('button',{name:/Private serve practice/}).first().click()
  await calendar.getByRole('button',{name:'Edit practice date',exact:true}).click();await calendar.getByRole('button',{name:'Directions',exact:true}).click()
  await page.evaluate(()=>(window as unknown as Preview).switchNavigationOwner())
  await expect(calendar).toHaveCount(0);await expect(page.getByRole('dialog',{name:'Directions',exact:true})).toHaveCount(0)
  await old!.evaluate(select=>{(select as HTMLSelectElement).value='vetta-concord';select.dispatchEvent(new Event('change',{bubbles:true}))})
  await expect(calendar).toHaveCount(0);expect(await writes(page)).toHaveLength(0)
 })

 test('Practice clubs: an interrupted private save retains the club and target without duplicating a practice',async({page})=>{
  const calendar=await create(page)
  await calendar.getByRole('combobox',{name:'Tennis club (optional)',exact:true}).selectOption('vetta-west')
  await calendar.getByLabel('Court (optional)',{exact:true}).fill('Court 2');await calendar.getByRole('button',{name:'Review practice',exact:true}).click()
  await page.evaluate(()=>(window as unknown as Preview).calendarFixture.loseWrite=true)
  await calendar.getByRole('button',{name:'Save private practice',exact:true}).click();await calendar.getByRole('button',{name:'Check saved entry',exact:true}).click()
  await expect(calendar).toHaveCount(0);expect(await writes(page)).toHaveLength(1)
  const state=await page.evaluate(()=>({personal:(window as unknown as Preview).calendarFixture.personal,trainingWrites:(window as unknown as Preview).navigationFixture.trainingWrites}))
  expect(state.personal).toHaveLength(1);expect(state.personal[0].location).toBe(practiceCourtLocation(club,'Court 2'));expect(state.trainingWrites).toBe(0)
 })
}
