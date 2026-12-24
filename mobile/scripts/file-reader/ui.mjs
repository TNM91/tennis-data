import {readFile,readText} from './read.mjs'
import {seasonDesk} from './season-desk.mjs'
import {openReadiness} from './season-ready.mjs'
import {teamRoster} from './team-roster.mjs'
import {fields,label,infer,suggest,interpret,venueText,check,draft,samePlace,correctPlace,dateOrder,homeAwayTeams,teamNameSuggestion} from './interpret.mjs'

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const opt=(key,value,chosen)=>`<option value="${esc(key)}"${chosen===key?' selected':''}>${esc(value)}</option>`
const examples={
  schedule:'Summer schedule\nMatch date,Start,Home,Away,Site,Court,Home player,Away player\n2027-03-15,4:30 PM,North Ridge,Lakeview,North Ridge Courts,1,Jamie Bell,Lee Chen\n2027-03-22,TBD,North Ridge,Eastfield,Eastfield Park,2,Sam Lee,Blake Lane\n2027-03-29,16:00,North Ridge,West Grove,North Ridge Courts,3,Alex Taylor,Avery Hall',
  roster:'Given name,Last name,Squad,Position,Notes\nJamie,Bell,Varsity,Singles,Demo\nSam,Lee,JV,Doubles,Demo\nAlex,Taylor,Varsity,Doubles,Demo'
}
export function mountReader(root,team,exit,openRoster=false){
const $=q=>root.querySelector(q), app=$('#app'), modal=$('dialog')
let sheets=[],index=0,config,rows=[],filter=false,page=0,busy=false
let setup=null
const columns=team?.fields||fields
const report=text=>{
  $('#message').textContent=text
  $('#message').scrollIntoView({block:'nearest'})
}
async function run(action){
  if(busy)return
  busy=true
  app.inert=true
  $('#message').textContent='Checking team…'
  try{await action()}catch(e){
    report(e.message==='Use a smaller batch. Skip some rows and import the rest separately.'?e.message:
      'Couldn’t verify the team. Check your connection and captain access, then try again.')
  }finally{busy=false;app.inert=false}
}
const size=10
function show(content) {
  app.innerHTML=content
  $('#message').textContent=''
  if(team)root.host.closest('dialog').scrollTop=0
  else window.scrollTo(0,0)
}
function home(){
  setup=null;sheets=[];rows=[];index=0;config=null;filter=false;page=0
  show(`<section class="panel"><small>01 &nbsp; / &nbsp; Choose a file</small><h2>${team?'Smart season setup':'Start with your spreadsheet'}</h2>
  <p>${team?'Choose your roster and schedule together, or compare one updated file. You decide which rows to save.':'Turn a schedule or roster into an editable draft. Your file stays in this browser.'}</p>
  <div class="drop"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><rect x="5" y="6" width="38" height="36" rx="6"/><path d="M5 17h38M5 29h38M18 17v25M30 17v25"/></svg>
  ${team?'<button id="smart" class="primary">Choose season files</button><input type="file" multiple id="smart-files" accept=".xlsx,.xls,.csv,.tsv,application/vnd.ms-excel" hidden>':''}
  <button id="pick" class="${team?'plain':'primary'}">${team?'Quick add from one file':'Choose spreadsheet'}</button><input type="file" id="source" accept=".xlsx,.xls,.csv,.tsv,application/vnd.ms-excel" hidden>
  <p>Excel (.xlsx), .xls table exports, CSV or TSV</p><p>5 MB · 1,500 rows per sheet · 80 columns</p></div>
  <div id="file-list"></div>
  <label class="check" ${team?'hidden':''}><input type="checkbox" id="permission">I created these files or have permission to use these records here.</label>
  <div id="selected"></div></section>
  ${team?'<div class="buttons"><button id="check-season">Season readiness</button><button id="view-roster">View team roster</button></div>':'<section><h3>Try a fictional team</h3><div class="buttons"><button id="sample">Sample schedule</button><button id="roster">Sample roster</button></div></section>'}`)
  const input=$('#source')
  $('#pick').onclick=()=>input.click()
  input.onchange=()=>{pick(input.files[0]);input.value=''}
  $('.drop').ondragover=e=>e.preventDefault()
  $('.drop').ondrop=e=>{e.preventDefault();pick(team?[...e.dataTransfer.files]:e.dataTransfer.files[0])}
  if(team){
    const smart=$('#smart-files')
    $('#smart').onclick=()=>smart.click()
    smart.onchange=()=>{pick([...smart.files]);smart.value=''}
    $('#view-roster').onclick=rosterView
    $('#check-season').onclick=readiness
    return
  }
  for(const [id,kind] of [['sample','schedule'],['roster','roster']]){
    $('#'+id).onclick=()=>{
      sheets=[{name:'Sample '+kind,rows:readText(examples[kind])}]
      configure(0)
    }
  }
}
function pick(source){
  const smart=Array.isArray(source)
  if(!source||smart&&!source.length)return
  const files=smart?source:[source]
  if(files.length>2)return report('Choose one roster and one schedule at a time.')
  const permission=$('#permission')
  if(team||$('#read'))permission.checked=false
  $('#message').textContent=''
  if(team){
    $('.drop').hidden=true
    $('#check-season').closest('.buttons').hidden=true
    permission.closest('label').hidden=false
  }
  $('#file-list').innerHTML=`<div class="chosen">${files.map((f,i)=>team?
    `<div class="file-choice"><strong>${esc(f.name)}</strong><button data-remove-file="${i}" aria-label="Remove ${esc(f.name)}">Remove</button></div>`:
    '<p>'+esc(f.name)+'</p>').join('')}</div>
    ${smart&&files.length===1?'<button id="another">Add second file</button><input id="second" hidden type="file" accept=".xlsx,.xls,.csv,.tsv,application/vnd.ms-excel">':''}`
  $('#selected').innerHTML=`<div class="buttons"><button class="primary" id="read">${smart?'Check files':'Read file'}</button></div>`
  $('#file-list').querySelectorAll('[data-remove-file]').forEach(button=>{
    button.onclick=()=>{
      const keep=files.filter((_,i)=>i!==Number(button.dataset.removeFile))
      if(keep.length){pick(keep);$('#another').focus();return}
      home()
      $(smart?'#smart':'#pick').focus()
    }
  })
  if($('#another')){
    $('#another').onclick=()=>$('#second').click()
    $('#second').onchange=e=>{if(e.target.files.length)pick([...files,e.target.files[0]])}
  }
  const read=$('#read')
  if(team)$('#file-list').scrollIntoView({block:'nearest'})
  permission.onchange=()=>{read.disabled=!permission.checked}
  permission.onchange()
  read.onclick=async()=>{
    if(!permission.checked)return
    read.disabled=true
    $('#message').textContent='Reading file…'
    try{
      const result=await Promise.all(files.map(f=>readFile(f)))
      if(!read.isConnected||!permission.checked){$('#message').textContent='';return}
      if(smart)setup={files:files.map(f=>f.name),sets:result,step:0,configs:{},roster:[],schedule:[],zone:team.zones[0]}
      sheets=result[0];configure(0)
    }catch(error){
      if(read.isConnected)$('#message').textContent=error.message
    }finally{read.disabled=!permission.checked}
  }
}
function configure(i,previous){
  index=i
  const sheet=sheets[i], source=sheet.rows
  config=previous??{...infer(source),zone:team?.zones[0]}
  config.order='auto'
  config.sourceTeam=''
  config={...config,...suggest(source,config.header,config.kind)}
  config.optionalContacts=config.mapping.flatMap((k,i)=>['email','phone'].includes(k)?[i]:[])
  config.mapping=config.mapping.map((k,i)=>columns[config.kind].includes(k)&&
    (!config.optionalContacts.includes(i)||team&&config.kind==='roster'&&!config.guesses.includes(i))?k:'')
  mappingView()
}
function scheduleOptions(source){
  if(!$('#order'))return
  const detected=dateOrder(source.slice(config.header+1),config.mapping.indexOf('date'))
  config.detected=detected
  const auto=detected?'Auto · '+(detected==='mdy'?'Month first':'Day first'):'Auto · Flag unclear dates'
  $('#order').innerHTML=opt('auto',auto,config.order)+opt('','Flag unclear dates',config.order)+
    opt('mdy','Month / Day / Year',config.order)+opt('dmy','Day / Month / Year',config.order)
  if(!team)return
  const choices=homeAwayTeams(source,config)
  $('#review').disabled=false
  if(!choices.length){$('#sides').innerHTML='';config.sourceTeam='';return}
  const exact=choices.find(c=>c.name.toLowerCase()===team.name.trim().toLowerCase())
  const suggested=teamNameSuggestion(choices,team.name)
  const current=choices.find(c=>c.name===config.sourceTeam)||exact
  config.sourceTeam=current?.name||''
  $('#sides').innerHTML=`${suggested?`<div id="team-suggestion">
    <small>Possible match</small>
    <strong id="team-candidate">${esc(suggested.name)}</strong>
    <span>${suggested.home} home · ${suggested.away} away</span>
    <button id="use-team" type="button" class="primary" aria-describedby="team-candidate">Use this team</button>
  </div>`:''}
  <label>My team in this file<select id="source-team">
    ${opt('','Choose your team',config.sourceTeam)+choices.map(c=>opt(c.name,c.name,config.sourceTeam)).join('')}</select></label>
    <p class="hint" id="pairings" role="status"></p>`
  const describe=()=>{
    const choice=choices.find(c=>c.name===config.sourceTeam)
    if(suggested)$('#team-suggestion').hidden=!!choice
    $('#review').disabled=!choice
    $('#pairings').textContent=choice?choice.name+' → '+team.name+' · '+choice.home+' home · '+choice.away+' away':
      suggested?'Confirm the suggestion or choose a different team.':'Choose the name that represents '+team.name+' so each match shows the right opponent.'
  }
  if(suggested)$('#use-team').onclick=()=>{
    config.sourceTeam=suggested.name
    $('#source-team').value=suggested.name
    describe()
    $('#source-team').focus({preventScroll:true})
  }
  $('#source-team').onchange=e=>{config.sourceTeam=e.target.value;describe()}
  describe()
}
function mappingView(){
  const sheet=sheets[index],source=sheet.rows
  const {kind,header,mapping,guesses}=config
  const skipped=[[sheet.omitted,'hidden or unavailable cell'],[sheet.skipped,'hidden row'],[sheet.hidden,'hidden column']]
    .filter(([count])=>count).map(([count,what])=>count+' '+what+(count===1?'':'s')).join(', ')
  const sampleAt=i=>source.slice(header+1,header+21).map(r=>r.values[i]).find(v=>String(v??'').trim())
  const main=[],extra=[]
  mapping.forEach((key,i)=>{
    const heading=source[header]?.values[i]||'Column '+(i+1)
    const sample=sampleAt(i)
    if(!source[header]?.values[i]&&sample===undefined&&!source.slice(header+1).some(r=>r.values[i]!==undefined&&r.values[i]!==''))return
    const group=sheet.table&&!key&&!config.optionalContacts.includes(i)?extra:main
    group.push(`<div class="map"><div><strong>${esc(heading)}</strong><p>${key?esc(String(sample??'').slice(0,80)):''}</p>${guesses.includes(i)&&key?'<p class="warn">Suggested from values</p>':''}</div>
      <select aria-label="Map ${esc(heading)}" data-col="${i}">${opt('','Ignore',key)+columns[kind].map(k=>opt(k,label(k),key)).join('')}</select></div>`)
  })
  show(`<section class="panel"><div class="row"><small>02 &nbsp; / &nbsp; Match columns</small><button class="plain" id="reset">Change file</button></div>
  <h2>Check your columns</h2>
  ${setup?`<p class="source-label">${setup.paired?'Worksheet':'File'} ${setup.step+1} of ${setup.files.length} · ${esc(setup.files[setup.step])}</p>`:''}
  <p>${esc(sheet.name)} · ${source.length-header-1} data rows</p>
  ${header<0?'<p class="warn">No heading row selected. Check the first row and choose the fields to keep.</p>':header>0?`<p class="hint">Skipping ${header} ${header===1?'row':'rows'} above the selected headings.</p>`:''}
  ${skipped?`<p class="warn">Skipped ${skipped}. Check for missing values before saving.</p>`:''}
  <div class="grid">
  ${sheets.length>1?`<label>Worksheet<select id="sheet">${sheets.map((s,i)=>opt(i,s.name,index)).join('')}</select></label>`:''}
  ${setup?.files.length===1&&sheets.length>1?`<label>Include another worksheet<select id="pair-sheet">
    ${opt('','Only this worksheet','')+sheets.map((s,i)=>i===index?'':opt(i,s.name)).join('')}</select></label>`:''}
  <label>${team?'Add to':'Draft type'}<select id="kind">${opt('schedule','Schedule',kind)+opt('roster','Roster',kind)}</select></label>
  <label>Heading row<select id="header">${opt(-1,'No headings',header)+source.map((r,i)=>opt(i,'Row '+r.number,header)).join('')}</select></label>
  ${kind==='schedule'?`<label>Date order<select id="order"></select></label>`:''}
  ${team&&kind==='schedule'?`<label>Match time zone<select id="zone">${team.zones.map(z=>opt(z,z.replaceAll('_',' '),config.zone)).join('')}</select></label>`:''}
  </div>${team&&kind==='schedule'?'<div id="sides"></div>':''}
  <hr><div class="row meta"><strong>Column & sample</strong><strong>Use as</strong></div>
  ${main.join('')}
  ${extra.length?`<details class="other-fields"><summary>Other columns · ${extra.length}</summary>${extra.join('')}</details>`:''}
  ${team?`<p class="hint">${kind==='schedule'?'Use one match per date. Map Home to Team and Away to Opponent. We’ll switch sides when your team is away.':'Recognized phone and email columns are selected for captains. Choose Ignore to leave one out. Check each player before saving.'}</p>`:''}
  <p class="hint">Only matched columns go into the draft. Changing the sheet, heading row or draft type resets suggestions.</p>
  <div class="buttons"><button class="primary" id="review">${setup?setup.step+1<setup.files.length?'Next file':'Review season':'Review rows'} →</button></div></section>`)
  $('#reset').onclick=()=>setup?.step?confirmDiscard(home):home()
  if($('#sheet'))$('#sheet').onchange=e=>configure(+e.target.value)
  if($('#pair-sheet'))$('#pair-sheet').onchange=e=>{$('#review').textContent=e.target.value?'Next worksheet →':'Review season →'}
  $('#kind').onchange=e=>configure(index,{...config,kind:e.target.value})
  $('#header').onchange=e=>configure(index,{...config,header:+e.target.value})
  if($('#zone'))$('#zone').onchange=e=>config.zone=e.target.value
  scheduleOptions(source)
  if($('#order'))$('#order').onchange=e=>config.order=e.target.value
  for(const select of app.querySelectorAll('[data-col]'))select.onchange=()=>{
    const column=+select.dataset.col
    config.mapping[column]=select.value
    const sample=sampleAt(column)
    select.closest('.map').querySelector('p').textContent=select.value?String(sample??'').slice(0,80):''
    scheduleOptions(source)
    select.closest('.map').querySelector('.warn')?.remove()
    config.guesses=config.guesses.filter(i=>i!==+select.dataset.col)
  }
  $('#review').onclick=()=>{
    try{
      if(sheet.merged)throw Error('This table has merged rows. Unmerge them in Excel and save as .xlsx or CSV.')
      if($('#source-team')&&!config.sourceTeam){
        $('#source-team').focus()
        $('#source-team').scrollIntoView({block:'center'})
        return
      }
      rows=interpret(sheet,{...config,order:config.order==='auto'?config.detected:config.order})
      if(!rows.length)throw Error('No rows below these headings. Choose an earlier heading row or another sheet.')
      page=0;filter=false
      if(setup){
        if(setup.step&&setup.first===kind)return report('Choose one roster and one schedule. Check the file type or change files.')
        if(setup.last&&setup.last!==kind){setup[setup.last]=[];delete setup.configs[setup.last]}
        team.prepare(rows,kind,config.sourceTeam)
        setup[kind]=rows
        setup.configs[kind]=config
        const other=$('#pair-sheet')?.value
        if(other){
          setup.paired=true
          setup.files.push(setup.files[0])
          setup.sets.push([sheets[Number(other)]])
        }
        if(kind==='schedule')setup.zone=config.zone
        if(setup.step+1<setup.files.length){
          setup.first=kind
          sheets=setup.sets[++setup.step]
          return configure(0)
        }
        setup.last=kind
        return run(async()=>{
          await team.setup.refresh()
          setup.desk=seasonDesk(setup,{$,team,show,run,report,esc,opt,exit,rosterView,reset:()=>confirmDiscard(home),
            editRow:(type,row)=>{config=setup.configs[type];rows=setup[type];edit(row)},
            release:()=>{setup=null;rows=[];config=null;sheets=[]}})
          setup.desk.render()
        })
      }
      if(team)return run(async()=>{
        await team.load(kind)
        team.prepare(rows,kind,config.sourceTeam)
        review()
      })
      review()
    }catch(e){report(e.message)}
  }
}
function review(focusRow,notice=''){
  if(setup?.desk)return setup.desk.render(focusRow)
  const {kind}=config
  const {included}=check(rows,kind)
  const limit=team?.check(included,kind,config.zone)
  for(const row of included)if(row.choices)row.errors.push('Choose a phone or email from this contact.')
  const fills=included.filter(r=>r.fill).length
  const problems=included.filter(r=>r.errors.length)
  const past=team&&kind==='schedule'?included.filter(row=>team.past(row,config.zone)):[]
  const visible=filter?problems:[...included,...rows.filter(r=>r.skip)]
  page=Math.max(0,Math.min(page,Math.ceil(visible.length/size)-1))
  const issueCount=problems.length
  const ready=!limit&&!issueCount&&included.length>0
  const roster=kind==='roster'
  const destination=team?`<h3>${roster?'Add to roster':'Publish to Team season'}</h3><p>${roster?
    'Only team captains see imported contacts. No invitations are sent and no one joins chat automatically.':
    'Players will see these matches in Team season and their calendars. Existing dates and replies stay in place.'}</p>`:
    '<h3>Save a local copy</h3><p>Only included rows will be saved. No messages, invites or team updates will be sent.</p>'
  show(`<section><div class="row"><small>03 &nbsp; / &nbsp; Review</small><button id="back" class="plain">${config.manual?'Back to roster':'Edit columns'}</button></div>
  ${notice?`<p class="warn" role="alert">${esc(notice)}</p>`:''}
  <div class="row"><h2>${kind==='roster'?'Roster':'Schedule'} draft</h2><button id="filter" aria-pressed="${filter}">${filter?'Show all':'Needs review'}</button></div>
  ${team?`<p class="hint">${esc(team.name)} · ${roster?'Captains only':esc(config.zone.replaceAll('_',' '))}</p>`:''}
  ${limit?`<p class="warn">${esc(limit)}</p>`:''}
  <div class="summary"><span><b>${included.length-issueCount}</b> ready</span><span class="warn">${issueCount} to check</span><span>${rows.length-included.length} skipped</span></div>
  ${past.length?`<div class="bulk"><p>Team season is for upcoming matches. You can still review skipped rows.</p><button id="skip-past">Skip ${past.length} past ${past.length===1?'match':'matches'}</button></div>`:''}
  ${visible.slice(page*size,(page+1)*size).map(({number:n,data:d,errors,skip,side,fill})=>{
    const title=kind==='roster'?d.player:[d.team,d.opponent].filter(Boolean).join(' vs ')||d.event||d.player||d.opposingPlayer
    const details=kind==='roster'?[d.team,d.role,d.email,d.phone]:[d.date,d.time,venueText(d),d.court&&(/^court\b/i.test(d.court)?d.court:'Court '+d.court)]
    const names=kind==='schedule'?[d.event!==title&&d.event,d.role,[d.player,d.partner].filter(Boolean).join(' & '),d.opposingPlayer&&'Against '+[d.opposingPlayer,d.opposingPartner].filter(Boolean).join(' & '),!d.opposingPlayer&&d.opposingPartner].filter(Boolean):[]
    return `<article class="tile" data-warning="${!!errors.length}"><div><small>Row ${n}${side==='home'?' · Home':side==='away'?' · Away':''}${skip?' · Skipped':''}</small><h3>${esc(title||'Missing details')}</h3>
      <p>${esc(details.filter(Boolean).join(' · '))}</p>${fill?'<p class="warn">Same name · Fill missing details on the saved player</p>':''}${names.length?`<p>${esc(names.join(' · '))}</p>`:''}
      ${errors.length?`<p class="warn">${esc(errors.join(' · '))}</p>`:''}</div>
      <button data-edit="${n}">${skip?'Include':errors.length?'Fix':'Edit'}</button></article>`
  }).join('')||'<p>All issues resolved. Show all rows to review the draft.</p>'}
  ${visible.length>size?`<div class="row"><button id="prev" ${page?'':'disabled'}>Previous</button>Page ${page+1} of ${Math.ceil(visible.length/size)}<button id="next" ${(page+1)*size>=visible.length?'disabled':''}>Next</button></div>`:''}</section>
  <section class="panel">${destination}<hr>
  ${ready?`<label class="check"><input type="checkbox" id="confirmed">I reviewed the ${included.length} included ${included.length===1?'row':'rows'} and confirmed the details.${config.manual?' I have permission to add these contacts to the team.':''}${fills?' I checked the names for '+fills+' existing roster update'+(fills===1?'':'s')+'.':''}</label>`:'<p class="warn">Fix or skip flagged rows and include at least one record.</p>'}
  <div class="buttons"><button id="restart">Start over</button><button disabled class="primary" id="save">${team?(roster?'Import players':'Publish matches'):'Save draft (.json)'}</button></div></section>`)
  $('#back').onclick=()=>confirmDiscard(config.manual?()=>{rows=[];config=null;rosterView()}:mappingView)
  $('#restart').onclick=()=>confirmDiscard(home)
  $('#filter').onclick=()=>{filter=!filter;page=0;review()}
  if($('#skip-past'))$('#skip-past').onclick=()=>{
    for(const row of past)row.skip=true
    filter=false;page=0;review()
  }
  if($('#prev')){
    $('#prev').onclick=()=>{page--;review()}
    $('#next').onclick=()=>{page++;review()}
  }
  for(const b of app.querySelectorAll('[data-edit]')){
    const row=rows.find(r=>r.number===+b.dataset.edit)
    if(row.number===focusRow)b.focus()
    b.onclick=()=>{if(row.skip){row.skip=false;review(row.number)}else edit(row)}
  }
  if(ready){
    $('#confirmed').onchange=e=>{$('#save').disabled=!e.target.checked}
    $('#save').onclick=()=>{
      if(team)return run(async()=>{
        if(!$('#confirmed').checked)return
        $('#save').disabled=true
        $('#save').textContent='Saving…'
        try{
          const saved=await team.save(included,kind,config.zone,$('#confirmed').checked)
          const count=included.length
          rows=[];sheets=[];config=null
          if(roster)return renderRoster(saved,[count>fills?(count-fills)+' added':'',fills?fills+' updated':'','No invites sent.'].filter(Boolean).join(' · '))
          show(`<section class="panel"><small>Team season</small><h2>${count} ${count===1?'match':'matches'} published</h2><p>Open Next match → Team season to track replies or make the first date your next match.</p><div class="buttons"><button id="again">Import another file</button><button id="done" class="primary">Done</button></div></section>`)
          $('#done').onclick=()=>exit()
          $('#again').onclick=home
        }catch(e){
          let message='Couldn’t confirm the import. Check the team before trying again.'
          try{
            await team.load(kind)
            message='Team refreshed. Check for rows already saved before trying again.'
          }catch{/* Keep the edited draft after a failed refresh. */}
          if(e.message.startsWith('Use a smaller batch.'))message=e.message
          filter=false;page=0;review(undefined,message)
        }
      })
      const data=draft(rows,kind,$('#confirmed').checked)
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
      link.download='TenAceIQ-'+kind+'-draft.json'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }
  }
}
function readiness(){run(()=>openReadiness({$,team,show,run,report,esc,opt,exit,rosterView}))}
function rosterView(){run(()=>renderRoster())}
function renderRoster(saved,notice){
  return teamRoster({$,team,show,run,report,esc,exit,home,add:addPlayers,ready:readiness,modal},saved,notice)
}
function addPlayers(fromPhone){
  run(async()=>{
    let selected
    try{selected=fromPhone?await team.pickPlayers():[{player:'',phones:[],emails:[]}]}
    catch{report('Couldn’t open contacts. Choose up to 150 players or use Add player.');return}
    if(!team.active()||!selected.length){$('#message').textContent='';return}
    await team.load('roster')
    if(!team.active())return
    config={kind:'roster',manual:true,mapping:[],zone:team.zones[0]}
    rows=selected.map(({player,phones,emails},i)=>{
      const data={player,phone:phones.length===1?phones[0]:'',email:emails.length===1?emails[0]:'',role:''}
      const choices=phones.length>1||emails.length>1?{phone:phones,email:emails}:undefined
      return {number:i+1,data,original:{...data},choices,skip:false,issue:''}
    })
    page=0;filter=false
    review()
    if(!fromPhone||rows.length===1&&rows[0].choices)edit(rows[0])
  })
}
function confirmDiscard(action){
  modal.innerHTML='<h2>Leave this draft?</h2><p>Row edits and skips will be lost. Your original file stays unchanged.</p><div class="buttons"><button id="cancel">Keep editing</button><button id="discard">Discard edits</button></div>'
  $('#cancel').onclick=()=>modal.close()
  $('#discard').onclick=()=>{modal.close();action()}
  modal.showModal()
}
function edit(row){
  const kind=config.kind,schedule=kind==='schedule'
  const matches=schedule?samePlace(rows,row):[]
  const keys=columns[kind].filter(k=>!['first','last'].includes(k)&&(!team||k!=='team'||config.mapping.includes('team')))
  const type=k=>k==='date'||k==='time'?k:k==='phone'?'tel':k==='email'?'email':'text'
  modal.innerHTML=`<div class="row"><h2>${config.manual?'Player details':'Edit row '+row.number}</h2><button class="plain" id="cancel">Cancel</button></div>
    <p class="warn">${esc(row.errors.join(' · '))}</p>
    <details><summary>Original values</summary>${Object.entries(row.original).map(([k,v])=>`<p>${label(k)} · ${esc(v)}</p>`).join('')}</details>
    ${row.choices?Object.entries(row.choices).map(([key,items])=>items.length>1?`<label>Choose ${label(key).toLowerCase()}<select data-choice="${key}"><option value="">Leave blank</option>${items.map(v=>opt(v,v)).join('')}</select></label>`:'').join(''):''}
    <div class="grid">${keys.map(k=>`<label>${label(k)}<input type="${type(k)}" autocomplete="off" id="field-${k}" maxlength="4000" value="${esc(row.data[k])}"></label>`).join('')}</div>
    ${team&&schedule?`<label>Playing side<select id="field-side">${opt('','Unspecified',row.side)+opt('home','Home',row.side)+opt('away','Away',row.side)}</select></label>`:''}
    ${schedule?'<hr><p class="hint">Check the location in a map. Only the venue, address and city are sent when you open a link.</p><div id="maps" class="buttons"></div>':''}
    ${matches.length?`<hr><label class="check"><input type="checkbox" id="repeat">Use this location for ${matches.length} other ${matches.length===1?'row':'rows'} at ${esc(venueText(row.data))}. Keep each court number.</label>`:''}
    <p class="warn" role="alert" id="edit-error"></p>
    <hr><div class="buttons"><button id="skip">Skip row</button><button id="apply" class="primary">Apply changes</button></div>`
  for(const field of modal.querySelectorAll('[data-choice]'))field.onchange=()=>{$('#field-'+field.dataset.choice).value=field.value}
  const values=()=>Object.fromEntries(keys.map(k=>[k,$('#field-'+k).value.trim()]))
  if(schedule){
    const maps=()=>{
      const place=venueText(values())
      const q=encodeURIComponent(place)
      $('#maps').innerHTML=place?`<a target="_blank" rel="noopener noreferrer" href="https://maps.apple.com/?q=${q}">Apple Maps ↗</a><a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=${q}">Google Maps ↗</a>`:''
    }
    for(const k of ['venue','address','city'])$('#field-'+k).oninput=maps
    maps()
  }
  $('#cancel').onclick=()=>modal.close()
  $('#skip').onclick=()=>{row.skip=true;delete row.approved;delete row.resolve;modal.close();review(row.number)}
  $('#apply').onclick=()=>{
    const data=values()
    if($('#repeat')?.checked){
      try{correctPlace(matches,data)}catch(e){$('#edit-error').textContent=e.message;return}
      for(const other of matches)delete other.approved
    }
    if(schedule&&team)row.side=$('#field-side').value||undefined
    delete row.approved;delete row.resolve
    delete row.choices;row.data=data;row.issue='';modal.close();review(row.number)
  }
  modal.showModal();modal.scrollTop=0
}
if(openRoster)rosterView();else home()
return ()=>{
  if(busy)return
  if(modal.open){modal.close();return}
  if(setup?.step||setup?.desk||rows.length&&$('#back'))confirmDiscard(exit)
  else exit()
}
}
