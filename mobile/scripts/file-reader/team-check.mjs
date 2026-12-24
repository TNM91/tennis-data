import {nativeWebsiteAdapters} from '../native-website-adapters.mjs'
import {build} from 'esbuild'
import {chromium,webkit} from '@playwright/test'
import {existsSync,readFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {fixture} from './fixture.mjs'

const out=resolve(process.argv[2]||'output/captain-import')
mkdirSync(out,{recursive:true})
const mobile=resolve(import.meta.dirname,'../..')
const js=(await build({
  stdin:{resolveDir:mobile,contents:`
    import {chatRoomHeaderHtml} from './src/chat-room-chrome'
    import {openCaptainImport} from './src/captain-import-view'
    const owner='captain',room={id:'aces',teamName:'North Ridge',leagueName:'City',flight:'4.0',
      chatReady:true,canScheduleMatch:true,manualFixture:true,canInviteTeammates:true}
    const client={auth:{getSession:async()=>({data:{session:{access_token:'test',user:{id:window.owner||owner}}}})}}
    const trigger=other=>chatRoomHeaderHtml({...room,...other},[],'Conversation',false).includes('chat-team-import')
    window.visibility=[trigger({}),trigger({canScheduleMatch:false}),trigger({scheduleLinked:true}),trigger({chatRoom:{name:'Sub'}}),trigger({chatReady:false}),trigger({manualFixture:false})]
    const id='00000000-0000-4000-8000-000000000001'
    const roster={contacts:[],joined:['Taylor Lee']}
    const rows=[]
    window.writes=[]
    window.shares=[]
    Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true})
    Object.defineProperty(navigator,'share',{value:async payload=>{
      if(payload.files?.length)window.shares.push(await payload.files[0].text())
      else window.shares.push(payload.url)
    },configurable:true})
    const response=data=>({status:200,data:{ok:true,releaseScope:'first-party',owner,roomId:room.id,...data}})
    // CapacitorHttp is a proxy. Mock its web transport in this local page only.
    window.fetch=async(url,init)=>{
      const data=async()=>{
        if(String(url).includes('/team-match-reminder?')){
          if(init.body)throw Error('Unexpected reminder delivery')
          const revision=new URL(url).searchParams.get('seasonReminder')
          if(!rows.some(r=>r.id===revision))throw Error('Unknown season match')
          return response({revision,season:true,recipients:[{name:'Alex Brown',id}],alreadySent:false})
        }
        if(!init.body)return response({revision:id,nextMatch:{date:'2098-05-01',time:'14:00',timeZone:'UTC',opponent:'Tigers',facility:'Club'}})
        const body=JSON.parse(init.body)
        const {action,change}=body
        if(String(url).endsWith('/team-invites')){
          const scope={teamName:room.teamName,leagueName:room.leagueName,flight:room.flight}
          if(action!=='list')throw Error('Existing link should be reused')
          return response({scope,nativeCaptainInvites:1,action,invites:[{id,token:id,active:true,acceptedCount:0,revokedAt:null,expiresAt:'2099-09-30T00:00:00Z'}]})
        }
        if(action==='season_hub'&&change.kind==='invite-status'){
          window.tracked=change.invited
          const contacts=roster.contacts.map(c=>({...c,invited:change.invited,memberId:null,hasEmail:!!c.email}))
          return response({desk:{contacts,members:[],rows,replies:[]}})
        }
        if(change.kind!=='list')window.writes.push(body)
        if(action==='captain_roster'){
          if(change.kind==='add')roster.contacts=change.players.map(p=>({...p,id}))
          if(change.kind==='remove')roster.contacts=[]
          return response({roster})
        }
        if(action==='season_setup'){
          if(window.stale){window.stale=false;return {status:409,data:{}}}
          change.players.forEach(p=>roster.contacts.push({...p,id:crypto.randomUUID()}))
          for(const edit of change.fixtures){
            const saved=rows.find(r=>r.id===edit.id)
            if(saved)saved.match=edit.match
            else rows.push({id:crypto.randomUUID(),match:edit.match,choice:null,counts:[1,0,0]})
          }
          return response({roster,rows,notified:change.notify?1:0})
        }
        if(action!=='team_season')throw Error('Unknown action')
        if(change.kind==='publish'){
          if(!window.conflicted){
            window.conflicted=true
            rows.push({id,match:change.matches[0],choice:null,counts:[0,0,0]})
            return {status:409,data:{}}
          }
          for(const match of change.matches)rows.push({id,match,choice:null,counts:[0,0,0]})
        }
        return response({rows})
      }
      const result=await data()
      return new Response(JSON.stringify(result.data),{status:result.status,headers:{'Content-Type':'application/json'}})
    }
    window.openImport=()=>openCaptainImport(client,owner,room,()=>true,(changed,dateId)=>{window.changed=changed;window.reviewDate=dateId})
    window.openImport()
  `},
  outfile:'test.js',write:false,bundle:true,platform:'browser',jsx:'automatic',plugins:[nativeWebsiteAdapters()],
  define:{TIQ_FIRST_PARTY_BUILD:'true',TIQ_TOURNAMENT_PRACTICE:'true',TIQ_SCHOOLS_PILOT:'false',TIQ_SCHOOLS_BETA:'false',TIQ_SCHOOLS_DEMO:'false'},
})).outputFiles[0].text
const html=readFileSync(resolve(mobile,'bundled/index.html'),'utf8').split('<body')[0]+'<body><script src="./check.js"></script></body></html>'
for(const engine of [webkit,chromium]){
  const browser=await engine.launch(engine===chromium&&!existsSync(chromium.executablePath())?{channel:'msedge'}:{})
  const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Chicago'})
  page.setDefaultTimeout(6500)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,220))})
  // Playwright injects a temporary inline stylesheet on WebKit screenshots. Keep CSP strict.
  const shot=name=>engine===chromium&&page.screenshot({caret:'initial',path:resolve(out,engine.name()+'-'+name+'.png')})
  const fit=async()=>assert.ok(await page.locator('.captain-file-dialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
  const writes=()=>page.evaluate(()=>window.writes)
  const start=async(name,buffer)=>{
    await page.setInputFiles('#source',{name,mimeType:name.endsWith('.xlsx')?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv',buffer})
    assert.equal(await page.isDisabled('#read'),true)
    await page.check('#permission')
    await page.click('#read')
    await page.waitForSelector('#review')
    await fit()
  }
  try{
    await page.route('**/*',route=>{
      const u=new URL(route.request().url())
      if(u.origin==='https://localhost'){
        if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:html})
        if(u.pathname==='/check.js')return route.fulfill({contentType:'application/javascript',body:js})
        if(/\.(css|webp|woff2|png)$/.test(u.pathname))return route.fulfill({path:resolve(mobile,'bundled',u.pathname.slice(1))})
        if(u.pathname==='/favicon.ico')return route.fulfill({status:204})
      }
      errors.push('Unexpected network request '+u.pathname)
      return route.abort()
    })
    await page.goto('https://localhost/')
    await page.waitForSelector('#pick')
    assert.deepEqual(await page.evaluate(()=>window.visibility),[true,false,false,false,false,false])
    await fit()
    await shot('start')
    for(const width of [320,390,820]){
      await page.setViewportSize({width,height:844})
      await fit()
      const mark=await page.locator('.timing .dial').evaluate(async logo=>{
        const image=logo.previousElementSibling
        await Promise.all([image.decode(),logo.decode()])
        const a=image.getBoundingClientRect(),b=logo.getBoundingClientRect()
        return {x:(b.x-a.x+b.width/2)/a.width,y:(b.y-a.y+b.height/2)/a.height,scale:b.width/a.width}
      })
      assert.ok(Math.abs(mark.x-932/1200)<.002&&Math.abs(mark.y-.61)<.002&&Math.abs(mark.scale-.065)<.002)
    }
    await page.setViewportSize({width:390,height:844})
    // A table-based .xls can have multiple metadata tables and external resources.
    const table=rows=>'<table>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</table>'
    const exported=rows=>Buffer.from(`<!DOCTYPE HTML><html><head><link rel="stylesheet" href="https://invalid.example/font.css"></head>
      <body><script>window.executed=true</script><img src="https://invalid.example/track" onerror="window.executed=true">
      <table><tr><td>${table([['Captain name','Captain phone'],['PRIVATE','PRIVATE']])}</td></tr>
      <tr><td>${table(rows).replace('</table>', '<tr style="display:none"><td>PRIVATE</td></tr><tr><td colspan="8">&nbsp;</td></tr></table>')}</td></tr></table></body></html>`)
    await start('team.xls',exported([
      ['Member #','Expiry Date','Player','Phone no','Total Matches'],
      ['PRIVATE','2/6/2028','<a href="https://invalid.example/player">Avery&nbsp;Smith</a>','555-0101','22'],
      ['PRIVATE','3/8/2028','Casey <span hidden>PRIVATE</span>Hall','555-0102','24']
    ]))
    assert.equal(await page.inputValue('#kind'),'roster')
    assert.equal(await page.inputValue('[data-col="3"]'),'')
    assert.doesNotMatch(await page.innerText('#app'),/PRIVATE|555-/)
    await page.selectOption('[data-col="3"]','phone')
    await page.click('#review')
    await page.waitForSelector('#confirmed')
    assert.match(await page.innerText('#app'),/Avery Smith/)
    assert.match(await page.innerText('#app'),/555-0102/)
    assert.doesNotMatch(await page.innerText('#app'),/PRIVATE/)
    await page.click('#restart')
    await page.click('#discard')
    await start('season.xls',exported([
      ['Match ID','Schedule Date','Schedule Time','Home Team','Captain/Phone','Visiting Team','Captain/Phone','Facility/Match Site'],
      ['1','9/13/2020','2 PM','City TC / North Ridge (A)','PRIVATE','Suns','PRIVATE','Club'],
      ['2','1/3/2099','8 AM','City TC / North Ridge (A)','PRIVATE','Lions','PRIVATE','South Hall'],
      ['3','1/10/2099','4 PM','Bears','PRIVATE','City TC / North Ridge (A)','PRIVATE','West &amp; East'],
      ['4','1/17/2099','5 PM','Other','PRIVATE','Suns','PRIVATE','Park']
    ]))
    assert.equal(await page.isDisabled('#review'),true)
    assert.equal(await page.inputValue('#source-team'),'')
    assert.match(await page.innerText('#team-suggestion'),/City TC .*North Ridge/)
    await page.locator('#sides').evaluate(el=>el.scrollIntoView({block:'center'}))
    await fit()
    await shot('team-match')
    await page.click('#use-team')
    assert.equal(await page.inputValue('#source-team'),'City TC / North Ridge (A)')
    assert.equal(await page.isVisible('#team-suggestion'),false)
    assert.equal(await page.isDisabled('#review'),false)
    await page.selectOption('#source-team','Bears')
    assert.match(await page.textContent('#pairings'),/1 home · 0 away/)
    await page.selectOption('#source-team','')
    assert.equal(await page.isDisabled('#review'),true)
    await page.click('#use-team')
    assert.deepEqual(await writes(),[])
    assert.match(await page.textContent('#pairings'),/2 home · 1 away/)
    await fit()
    await shot('season-file')
    await page.click('#review')
    await page.click('#skip-past')
    assert.match(await page.innerText('#app'),/Neither side/)
    await page.click('[data-edit="5"]')
    await page.click('#skip')
    assert.match(await page.innerText('.summary'),/2 ready.*2 skipped/s)
    assert.match(await page.locator('.tile').first().textContent(),/Home.*North Ridge vs Lions.*2099-01-03.*08:00/s)
    assert.match(await page.locator('.tile').nth(1).textContent(),/Away.*North Ridge vs Bears.*2099-01-10.*16:00.*West & East/s)
    assert.equal(await page.evaluate(()=>!!window.executed),false)
    assert.deepEqual(await writes(),[])
    await page.click('[data-edit="2"]')
    assert.equal(await page.locator('#confirmed').count(),0)
    await page.click('#restart')
    await page.click('#discard')
    await start('winter.xlsx',fixture())
    await page.selectOption('#sheet','1')
    assert.equal(await page.inputValue('#kind'),'roster')
    await page.click('#review')
    await page.click('[data-edit="2"]')
    await page.fill('#field-player','Taylor Lee')
    await page.click('#apply')
    assert.match(await page.innerText('.tile'),/already on the team/)
    await page.click('[data-edit="2"]')
    await page.fill('#field-player','Lee Green')
    await page.fill('#field-role','Doubles')
    await page.click('#apply')
    await fit()
    await shot('review')
    assert.equal(await page.isDisabled('#save'),true)
    assert.deepEqual(await writes(),[])
    await page.check('#confirmed')
    await page.click('#save')
    await page.waitForSelector('[data-remove]')
    assert.deepEqual((await writes())[0].change,{kind:'add',confirmed:true,players:[{player:'Lee Green',role:'Doubles',email:'',phone:''}]})
    await page.click('#leave')
    await page.evaluate(()=>{window.openImport()})
    await page.click('#view-roster')
    await page.click('[data-remove]')
    await page.click('#remove')
    await page.getByText('No imported players yet.').waitFor()
    await page.click('#again')
    await page.setViewportSize({width:320,height:755})
    const file=Buffer.from('Date,Time,Home,Away,Site,Court,Notes\n2098-06-03,5 PM,North Ridge,Hawks,South Club,1,PRIVATE\n2098-06-02,6 PM,Bears,North Ridge,East Park,3,PRIVATE\n2098-06-02,6 PM,North Ridge,West,Other,2,PRIVATE\n2098-05-01,TBD,North Ridge,Old,Other,2,PRIVATE')
    await start('dates.csv',file)
    await page.click('#review')
    await page.waitForSelector('[data-edit="2"]')
    await fit()
    assert.match(await page.innerText('#app'),/North Ridge vs Bears/)
    assert.match(await page.innerText('#app'),/Date also on row 3/)
    assert.match(await page.innerText('#app'),/after the current match/)
    for(const n of [4,5]){
      await page.click('[data-edit="'+n+'"]')
      await page.click('#skip')
    }
    await page.click('[data-edit="2"]')
    await page.fill('#field-venue','Lake Club')
    await page.click('#apply')
    await page.check('#confirmed')
    await page.click('#leave')
    await page.click('#cancel')
    assert.equal((await writes()).length,2)
    await page.click('#save')
    await page.getByText(/Team refreshed/).waitFor()
    assert.match(await page.innerText('#app'),/Date already in Team season/)
    assert.equal(await page.isDisabled('#save'),true)
    await fit()
    await shot('conflict')
    await page.click('[data-edit="3"]')
    await page.click('#skip')
    await page.check('#confirmed')
    await page.click('#save')
    await page.waitForSelector('#done')
    const calls=await writes()
    assert.equal(calls.length,4)
    assert.equal(calls[2].change.matches[0].opponent,'Bears')
    assert.deepEqual(calls[3].change,{kind:'publish',matches:[{date:'2098-06-03',time:'17:00',timeZone:'America/Chicago',opponent:'Hawks',facility:'Lake Club · Court 1',side:'home'}]})
    assert.ok(calls.every(c=>c.roomId==='aces'&&c.leagueName==='City'&&!JSON.stringify(c).includes('PRIVATE')))
    await page.click('#done')
    assert.equal(await page.evaluate(()=>window.changed),true)
    await page.evaluate(()=>{window.openImport()})
    await start('contacts.csv',Buffer.from('Name,Email,Phone\nLee Green,lee@example.org,5551234567'))
    assert.equal(await page.inputValue('[data-col="1"]'),'')
    assert.equal(await page.inputValue('[data-col="2"]'),'')
    await page.click('#review')
    await page.check('#confirmed')
    await page.evaluate(()=>{window.owner='different'})
    await page.click('#save')
    await page.getByText(/Couldn’t confirm the import/).waitFor()
    assert.equal((await writes()).length,4)
    assert.equal(await page.isChecked('#confirmed'),false)
    assert.deepEqual(errors,[])
    await page.reload()
    const csv=(name,data)=>({name:name+'.csv',mimeType:'text/csv',buffer:Buffer.from(data)})
    const people=csv('players','Name,Phone\nTaylor Lee,555-0101\nLee Taylor,555-0101\nJordan Hill,555-0102')
    const games=csv('season','Date,Time,Home,Away,Site,Court\n2098-06-04,5 PM,North Ridge,Hawks,Vetta West,1\n2098-06-11,6 PM,Bears,North Ridge,Vetta West,2')
    await page.setInputFiles('#smart-files',people)
    await page.click('[data-remove-file="0"]')
    assert.ok(await page.isVisible('#smart'))
    await page.setInputFiles('#smart-files',[people,csv('old-version','Wrong season')])
    await page.check('#permission')
    await page.click('[data-remove-file="1"]')
    assert.equal(await page.isChecked('#permission'),false)
    assert.equal(await page.isDisabled('#read'),true)
    assert.match(await page.innerText('#file-list'),/players.csv/)
    await page.check('#permission')
    await page.setInputFiles('#second',games)
    assert.equal(await page.isChecked('#permission'),false)
    assert.equal(await page.isDisabled('#read'),true)
    assert.equal(await page.locator('.file-choice').count(),2)
    assert.equal(await page.isVisible('#smart'),false)
    assert.equal((await writes()).length,0)
    await fit()
    await shot('season-files')
    await page.check('#permission')
    await page.click('#read')
    await page.waitForSelector('#review')
    assert.equal(await page.inputValue('#kind'),'roster')
    await page.click('#review')
    assert.equal(await page.inputValue('#kind'),'schedule')
    await page.click('#review')
    await page.waitForSelector('[data-state=possible]')
    await page.click('[data-action=changes]')
    assert.equal(await page.locator('[data-state=saved]').count(),0)
    assert.match(await page.innerText('[data-state=new]'),/Jordan Hill/)
    await page.click('[data-action=all-rows]')
    await fit()
    await shot('season-summary')
    assert.equal(await page.locator('[data-state=saved]').count(),1)
    assert.doesNotMatch(await page.innerText('#app'),/555-/)
    await page.click('[data-state=possible] [data-action=skip]')
    await page.click('nav [data-action=courts]')
    await page.setViewportSize({width:320,height:700})
    await fit()
    assert.match(await page.innerText('#app'),/1330 Harvestowne/)
    assert.equal(await page.locator('.map-links').count()>=2,true)
    await page.click('[data-action=place-0]')
    await fit()
    await page.setViewportSize({width:390,height:844})
    await shot('season-matches')
    await page.click('nav [data-action=finish]')
    assert.deepEqual(await writes(),[])
    assert.equal(await page.isDisabled('#publish-season'),true)
    await page.check('#season-confirm')
    await page.click('#publish-season')
    await page.waitForSelector('#availability')
    await fit()
    await shot('season-launch')
    assert.equal(await page.isDisabled('#share-invite'),true)
    await page.selectOption('#invite-player',{index:1})
    assert.equal(await page.isDisabled('#share-invite'),false)
    assert.equal(await page.isVisible('#mail-invite'),false)
    await page.click('#share-invite')
    await page.waitForFunction(()=>window.shares.length===1)
    assert.equal(await page.evaluate(()=>window.tracked),undefined)
    await page.click('#track-invite')
    await page.getByText('Undo invited').waitFor()
    assert.equal(await page.evaluate(()=>window.tracked),true)
    await page.click('#track-invite')
    await page.waitForFunction(()=>window.tracked===false)
    assert.match(await page.evaluate(()=>window.shares[0]),/^https:\/\/www\.tenaceiq\.com\/team-room\/join\?token=/)
    await page.click('#availability')
    await page.getByText('Alex Brown').waitFor()
    await page.click('.match-reminder-dialog [data-close]')
    await page.click('#export-season')
    await page.waitForFunction(()=>window.shares.length===2)
    const calendar=await page.evaluate(()=>window.shares[1])
    assert.equal(calendar.split('BEGIN:VEVENT').length,3)
    assert.match(calendar,/Home · North Ridge vs Hawks/)
    assert.match(calendar,/Away · North Ridge vs Bears/)
    assert.match(calendar,/DTSTART:20980604T220000Z/)
    assert.doesNotMatch(calendar,/Jordan Hill|555-/)
    const setup=(await writes())[0]
    assert.equal(setup.action,'season_setup')
    assert.equal(setup.change.notify,false)
    assert.deepEqual(setup.change.players,[{player:'Jordan Hill',phone:'',role:'',email:''}])
    assert.deepEqual(setup.change.fixtures.map(e=>e.match.side),['home','away'])
    assert.match(setup.change.fixtures[1].match.facility,/Harvestowne.*Court 2/)
    await page.click('#done')
    await page.evaluate(()=>{window.openImport();window.stale=true})
    await page.setInputFiles('#smart-files',csv('moved','Date,Time,Home,Away,Site\n2098-06-05,6 PM,North Ridge,Hawks,City Club'))
    await page.check('#permission')
    await page.click('#read')
    await page.click('#review')
    assert.match(await page.innerText('[data-state=link]'),/Review move/)
    await page.click('[data-action=move-0]')
    await page.waitForSelector('[data-state=change]')
    assert.match(await page.innerText('.change-fields'),/Date · Time · Court or venue/)
    assert.match(await page.innerText('.reply-note'),/1 RSVP stays/)
    assert.match(await page.innerText('#app'),/Missing dates · 1 kept/)
    await page.locator('.season nav').evaluate(el=>el.scrollIntoView({block:'start'}))
    await shot('season-reschedule')
    for(let attempt=0;attempt<2;attempt++){
      await page.click('[data-action=approve]')
      await page.click('nav [data-action=finish]')
      await page.locator('.change-list summary').click()
      assert.match(await page.innerText('.change-list'),/City Club/)
      assert.equal(await page.isChecked('#notify-changes'),false)
      await page.check('#notify-changes')
      await page.check('#season-confirm')
      await page.click('#publish-season')
      if(attempt===0){
        await page.click('#recheck')
        await page.click('[data-action=move-0]')
      }
    }
    await page.waitForSelector('#export-season')
    assert.match(await page.innerText('#app'),/1 in-app update sent/)
    assert.equal((await writes()).length,3)
    const moved=(await writes())[2].change.fixtures[0]
    assert.ok(moved.id)
    assert.equal(moved.expected.date,'2098-06-04')
    assert.equal(moved.match.date,'2098-06-05')
    await page.click('#done')
    await page.evaluate(()=>{window.openImport()})
    await page.setInputFiles('#smart-files',csv('revised','Date,Time,Home,Away,Site,Match status\n2098-06-05,6 PM,North Ridge,Hawks,City Club,Confirmed\n2098-06-11,,Bears,North Ridge,,Cancelled'))
    await page.check('#permission')
    await page.click('#read')
    await page.click('#review')
    await page.waitForSelector('[data-state=notice]')
    assert.equal(await page.locator('[data-state=same]').count(),1)
    await page.click('[data-action=changes]')
    assert.equal(await page.locator('[data-state=same]').count(),0)
    assert.match(await page.innerText('[data-state=notice]'),/Cancelled in file/)
    await page.locator('.kept-dates summary').click()
    assert.match(await page.innerText('.kept-dates'),/Bears/)
    await page.setViewportSize({width:320,height:700})
    await fit()
    await page.setViewportSize({width:390,height:844})
    await page.locator('.season nav').evaluate(el=>el.scrollIntoView({block:'start'}))
    await shot('season-revision')
    await page.click('nav [data-action=finish]')
    assert.equal(await page.locator('#publish-season').count(),0)
    await page.click('[data-action=tools]')
    await page.waitForSelector('[data-review-date]')
    assert.match(await page.innerText('[data-review-date]'),/Bears/)
    await page.click('[data-review-date]')
    assert.ok(await page.evaluate(()=>!!window.reviewDate&&window.changed===false))
    assert.notEqual(await page.evaluate(()=>window.reviewDate),moved.id)
    assert.equal((await writes()).length,3)
    await page.evaluate(()=>{window.openImport()})
    await page.setInputFiles('#smart-files',csv('conflict','Date,Time,Opponent,Site,Status\n2098-06-18,5 PM,Falcons,City Club,Scheduled\n2098-06-18,5 PM,Falcons,City Club,Canceled'))
    await page.check('#permission')
    await page.click('#read')
    await page.click('#review')
    await page.waitForSelector('[data-state=fix]')
    assert.match(await page.innerText('[data-state=fix]'),/Conflicting status/)
    await page.click('nav [data-action=finish]')
    assert.equal(await page.locator('#publish-season').count(),0)
    await page.click('nav [data-action=matches]')
    await page.click('[data-state=notice] [data-action=skip]')
    assert.match(await page.innerText('[data-state=new]'),/Falcons/)
    await page.click('#leave')
    await page.click('#discard')
    await page.evaluate(()=>{window.openImport()})
    await page.setInputFiles('#smart-files',{name:'workbook.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:fixture()})
    await page.check('#permission')
    await page.click('#read')
    await page.selectOption('#pair-sheet','1')
    await page.click('#review')
    assert.equal(await page.inputValue('#kind'),'roster')
    await page.click('#review')
    await page.waitForSelector('nav [data-action=matches]')
    assert.match(await page.innerText('.season'),/Lee Bell/)
    await page.click('#leave')
    await page.click('#discard')
    assert.equal((await writes()).length,3)
    assert.deepEqual(errors,[])
    console.log(engine.name(),'captain import passed')
  }catch(e){
    console.log(errors.slice(0,3),await page.locator('#message').allTextContents())
    await shot('error')
    throw e
  }finally{await browser.close()}
}
