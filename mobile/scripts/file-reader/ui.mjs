import {readFile,readText} from './read.mjs'
import {fields,label,infer,suggest,interpret,venueText,check,draft,samePlace,correctPlace} from './interpret.mjs'

const $=q=>document.querySelector(q), app=$('#app'), modal=$('dialog')
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const opt=(key,value,chosen)=>`<option value="${esc(key)}"${chosen===key?' selected':''}>${esc(value)}</option>`
const examples={
  schedule:'Summer schedule\nMatch date,Start,Home,Away,Site,Court,Home player,Away player\n2027-03-15,4:30 PM,North Ridge,Lakeview,North Ridge Courts,1,Jamie Bell,Lee Chen\n2027-03-22,TBD,North Ridge,Eastfield,Eastfield Park,2,Sam Lee,Blake Lane\n2027-03-29,16:00,North Ridge,West Grove,North Ridge Courts,3,Alex Taylor,Avery Hall',
  roster:'Given name,Last name,Squad,Position,Notes\nJamie,Bell,Varsity,Singles,Demo\nSam,Lee,JV,Doubles,Demo\nAlex,Taylor,Varsity,Doubles,Demo'
}
let sheets=[],index=0,config,rows=[],filter=false,page=0
const size=10
function show(content) {
  app.innerHTML=content
  $('#message').textContent=''
  window.scrollTo(0,0)
}
function home(){
  sheets=[];rows=[];index=0;config=null
  show(`<section class="panel"><small>01 &nbsp; / &nbsp; Choose a file</small><h2>Start with your spreadsheet</h2>
  <p>Turn a schedule or roster into an editable draft. Your file stays in this browser.</p>
  <div class="drop"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><rect x="5" y="6" width="38" height="36" rx="6"/><path d="M5 17h38M5 29h38M18 17v25M30 17v25"/></svg>
  <button id="pick" class="primary">Choose spreadsheet</button><input type="file" id="source" accept=".xlsx,.csv,.tsv" hidden>
  <p>Or drop an Excel (.xlsx), CSV or TSV file here</p><p>5 MB · 1,500 rows per sheet · 80 columns</p></div>
  <label class="check"><input type="checkbox" id="permission">I created this file or have permission to use these records here.</label>
  <div id="selected"></div></section>
  <section><h3>Try a fictional team</h3><div class="buttons"><button id="sample">Sample schedule</button><button id="roster">Sample roster</button></div></section>`)
  const input=$('#source')
  $('#pick').onclick=()=>input.click()
  input.onchange=()=>pick(input.files[0])
  $('.drop').ondragover=e=>e.preventDefault()
  $('.drop').ondrop=e=>{e.preventDefault();pick(e.dataTransfer.files[0])}
  for(const [id,kind] of [['sample','schedule'],['roster','roster']]){
    $('#'+id).onclick=()=>{
      sheets=[{name:'Sample '+kind,rows:readText(examples[kind])}]
      configure(0)
    }
  }
}
function pick(file){
  if(!file)return
  $('#message').textContent=''
  $('#selected').innerHTML=`<div class="buttons"><span>${esc(file.name)}</span><button class="primary" id="read">Read file</button></div>`
  const read=$('#read'), permission=$('#permission')
  permission.onchange=()=>{read.disabled=!permission.checked}
  permission.onchange()
  read.onclick=async()=>{
    if(!permission.checked)return
    read.disabled=true
    $('#message').textContent='Reading file…'
    try{
      const result=await readFile(file)
      if(!read.isConnected||!permission.checked)return
      sheets=result;configure(0)
    }catch(error){
      if(read.isConnected)$('#message').textContent=error.message
    }finally{read.disabled=!permission.checked}
  }
}
function configure(i,previous){
  index=i
  const sheet=sheets[i], source=sheet.rows
  config=previous??{...infer(source),order:''}
  config={...config,...suggest(source,config.header,config.kind)}
  mappingView()
}
function mappingView(){
  const sheet=sheets[index],source=sheet.rows
  const {kind,header,order,mapping,guesses}=config
  show(`<section class="panel"><div class="row"><small>02 &nbsp; / &nbsp; Match columns</small><button class="plain" id="reset">Change file</button></div>
  <h2>Check your columns</h2><p>${esc(sheet.name)} · ${source.length-header-1} data rows</p>
  ${header<0?'<p class="warn">No heading row selected. Check the first row and choose the fields to keep.</p>':header>0?`<p class="hint">Skipping ${header} ${header===1?'row':'rows'} above the selected headings.</p>`:''}
  ${sheet.omitted||sheet.skipped||sheet.hidden?`<p class="warn">Skipped ${sheet.omitted} formulas or errors, ${sheet.skipped} hidden rows and ${sheet.hidden} hidden columns. Check for missing values before saving.</p>`:''}
  <div class="grid">
  ${sheets.length>1?`<label>Worksheet<select id="sheet">${sheets.map((s,i)=>opt(i,s.name,index)).join('')}</select></label>`:''}
  <label>Draft type<select id="kind">${opt('schedule','Schedule',kind)+opt('roster','Roster',kind)}</select></label>
  <label>Heading row<select id="header">${opt(-1,'No headings',header)+source.map((r,i)=>opt(i,r.number+' · '+r.values.filter(v=>String(v).trim()).join(' / ').slice(0,50),header)).join('')}</select></label>
  ${kind==='schedule'?`<label>Date order<select id="order">${opt('','Flag unclear dates',order)+opt('mdy','Month / Day / Year',order)+opt('dmy','Day / Month / Year',order)}</select></label>`:''}
  </div><hr><div class="row meta"><strong>Column & sample</strong><strong>Use as</strong></div>
  ${mapping.map((key,i)=>{
    const heading=source[header]?.values[i]||'Column '+(i+1)
    const sample=source.slice(header+1,header+21).map(r=>r.values[i]).find(v=>String(v??'').trim())
    if(!source[header]?.values[i]&&sample===undefined&&!source.slice(header+1).some(r=>r.values[i]!==undefined&&r.values[i]!==''))return ''
    return `<div class="map"><div><strong>${esc(heading)}</strong><p>${esc(String(sample??'').slice(0,80))}</p>${guesses.includes(i)?'<p class="warn">Suggested from values</p>':''}</div>
      <select aria-label="Map ${esc(heading)}" data-col="${i}">${opt('','Ignore',key)+fields[kind].map(k=>opt(k,label(k),key)).join('')}</select></div>`
  }).join('')}
  <p class="hint">Only matched columns go into the draft. Changing the sheet, heading row or draft type resets suggestions.</p>
  <div class="buttons"><button class="primary" id="review">Review rows →</button></div></section>`)
  $('#reset').onclick=home
  if($('#sheet'))$('#sheet').onchange=e=>configure(+e.target.value)
  $('#kind').onchange=e=>configure(index,{...config,kind:e.target.value})
  $('#header').onchange=e=>configure(index,{...config,header:+e.target.value})
  if($('#order'))$('#order').onchange=e=>config.order=e.target.value
  for(const select of app.querySelectorAll('[data-col]'))select.onchange=()=>{
    config.mapping[+select.dataset.col]=select.value
    select.closest('.map').querySelector('.warn')?.remove()
    config.guesses=config.guesses.filter(i=>i!==+select.dataset.col)
  }
  $('#review').onclick=()=>{
    try{
      rows=interpret(sheet,config)
      if(!rows.length)throw Error('No rows below these headings. Choose an earlier heading row or another sheet.')
      page=0;filter=false;review()
    }catch(e){$('#message').textContent=e.message}
  }
}
function review(focusRow){
  const {kind}=config
  const {included,problems}=check(rows,kind)
  const visible=filter?problems:rows
  page=Math.max(0,Math.min(page,Math.ceil(visible.length/size)-1))
  const issueCount=problems.length
  const ready=!issueCount&&included.length>0
  show(`<section><div class="row"><small>03 &nbsp; / &nbsp; Review</small><button id="back" class="plain">Edit columns</button></div>
  <div class="row"><h2>${kind==='roster'?'Roster':'Schedule'} draft</h2><button id="filter" aria-pressed="${filter}">${filter?'Show all':'Needs review'}</button></div>
  <div class="summary"><span><b>${included.length-issueCount}</b> ready</span><span class="warn">${issueCount} to check</span><span>${rows.length-included.length} skipped</span></div>
  ${visible.slice(page*size,(page+1)*size).map(({number:n,data:d,errors,skip})=>{
    const title=kind==='roster'?d.player:[d.team,d.opponent].filter(Boolean).join(' vs ')||d.event||d.player||d.opposingPlayer
    const details=kind==='roster'?[d.team,d.role,d.email,d.phone]:[d.date,d.time,venueText(d),d.court&&'Court '+d.court]
    const names=kind==='schedule'?[d.event!==title&&d.event,d.role,[d.player,d.partner].filter(Boolean).join(' & '),d.opposingPlayer&&'Against '+[d.opposingPlayer,d.opposingPartner].filter(Boolean).join(' & '),!d.opposingPlayer&&d.opposingPartner].filter(Boolean):[]
    return `<article class="tile" data-warning="${!!errors.length}"><div><small>Row ${n}${skip?' · Skipped':''}</small><h3>${esc(title||'Missing details')}</h3>
      <p>${esc(details.filter(Boolean).join(' · '))}</p>${names.length?`<p>${esc(names.join(' · '))}</p>`:''}
      ${errors.length?`<p class="warn">${esc(errors.join(' · '))}</p>`:''}</div>
      <button data-edit="${n}">${skip?'Include':errors.length?'Fix':'Edit'}</button></article>`
  }).join('')||'<p>All issues resolved. Show all rows to review the draft.</p>'}
  ${visible.length>size?`<div class="row"><button id="prev" ${page?'':'disabled'}>Previous</button>Page ${page+1} of ${Math.ceil(visible.length/size)}<button id="next" ${(page+1)*size>=visible.length?'disabled':''}>Next</button></div>`:''}</section>
  <section class="panel"><h3>Save a local copy</h3><p>Only included rows will be saved. No messages, invites or team updates will be sent.</p><hr>
  ${ready?`<label class="check"><input type="checkbox" id="confirmed">I reviewed the ${included.length} included ${included.length===1?'row':'rows'} and confirmed the details.</label>`:'<p class="warn">Fix or skip flagged rows and include at least one record.</p>'}
  <div class="buttons"><button id="restart">Start over</button><button disabled class="primary" id="save">Save draft (.json)</button></div></section>`)
  $('#back').onclick=()=>confirmDiscard(mappingView)
  $('#restart').onclick=()=>confirmDiscard(home)
  $('#filter').onclick=()=>{filter=!filter;page=0;review()}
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
      const data=draft(rows,kind,$('#confirmed').checked)
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
      link.download='TenAceIQ-'+kind+'-draft.json'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }
  }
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
  const keys=fields[kind].filter(k=>!['first','last'].includes(k))
  const type=k=>k==='date'||k==='time'?k:'text'
  modal.innerHTML=`<div class="row"><h2>Edit row ${row.number}</h2><button class="plain" id="cancel">Cancel</button></div>
    <p class="warn">${esc(row.errors.join(' · '))}</p>
    <details><summary>Original values</summary>${Object.entries(row.original).map(([k,v])=>`<p>${label(k)} · ${esc(v)}</p>`).join('')}</details>
    <div class="grid">${keys.map(k=>`<label>${label(k)}<input type="${type(k)}" autocomplete="off" id="field-${k}" maxlength="4000" value="${esc(row.data[k])}"></label>`).join('')}</div>
    ${schedule?'<hr><p class="hint">Check the location in a map. Only the venue, address and city are sent when you open a link.</p><div id="maps" class="buttons"></div>':''}
    ${matches.length?`<hr><label class="check"><input type="checkbox" id="repeat">Use this location for ${matches.length} other ${matches.length===1?'row':'rows'} at ${esc(venueText(row.data))}. Keep each court number.</label>`:''}
    <p class="warn" role="alert" id="edit-error"></p>
    <hr><div class="buttons"><button id="skip">Skip row</button><button id="apply" class="primary">Apply changes</button></div>`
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
  $('#skip').onclick=()=>{row.skip=true;modal.close();review(row.number)}
  $('#apply').onclick=()=>{
    const data=values()
    if($('#repeat')?.checked){
      try{correctPlace(matches,data)}catch(e){$('#edit-error').textContent=e.message;return}
    }
    row.data=data;row.issue='';modal.close();review(row.number)
  }
  modal.showModal();modal.scrollTop=0
}
home()
