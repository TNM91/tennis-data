import {esc,schoolTime,locationLabel} from './ui.js'
import {numbers,panel,select} from './program-shell.js'
import {matchPrep,packingList,courtLimit,waveEstimate} from './match-prep.mjs'

export const prepCount=view=>view.done+'/'+view.checks.length+' ready'
const icon={
 roster:'M6 5H3v16h18V5h-3M8 3h8v4H8ZM7 14l3 3 7-7',
 travel:'M3 16V7q0-4 4-4h10q4 0 4 4v9q0 2-2 2H5q-2 0-2-2ZM3 11h18M7 15h1m8 0h1M6 18v3m12-3v3',
 replies:'M3 5h18v13H8l-5 3ZM8 11l3 3 5-6',
 lineup:'M8 15H4a2 2 0 0 0-2 2v3h12v-3a2 2 0 0 0-2-2ZM8 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8 1a4 4 0 0 1 0 7m1 3h2a3 3 0 0 1 3 3v2',
 courts:'M2 5h20v14H2ZM2 8h20M2 16h20M12 4v16M6 8v8m12-8v8M6 12h12',
 gear:'M3 9h18l1 11H2ZM8 9V6a4 4 0 0 1 8 0v3m-9 4h10',
 done:'M5 12l4 4L19 6'
}
const symbol=path=>'<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
export const prepSymbol=key=>symbol(icon[key])
const button=(key,label)=>'<button type="button" data-prep-action="'+key+'">'+esc(label)+'</button>'
const toggle=(field,value,label,on)=>'<label class="check"><input type="checkbox" data-prep-field="'+field+'" value="'+esc(value)+'" '+(on?'checked':'')+'>'+esc(label)+'</label>'

function content(id,v,e){
 if(id==='travel'&&v.bus)return button('travel','Travel roster')+(e.travelReplies?.length?
  '<div class="prepTripLegs">'+button('departure','Departure checks')+button('return','Return checks')+'</div>':'')+
  button('bus',e.departure?'Edit trip times':'Set trip times')
 if(id==='travel')return (v.awaiting.length?'<p>Guardian review pending for '+esc(v.awaiting.join(' · '))+'.</p>':
  '<p>'+(v.travel?'No outstanding guardian reviews.':'No team transportation planned.')+'</p>')
 if(id==='replies')return (v.pending.length?'<p>Check off players you followed up with through school channels. Their RSVP stays open until they reply.</p>'+
   v.pending.map(m=>toggle('followed',m.id,m.display,v.followed.has(m.id))).join(''):'<p>All invited players replied.</p>')+
   (v.out.length?'<p>Unavailable · '+esc(v.out.map(m=>m.display).join(' · '))+'</p>':'')+
   '<p>Set JV availability in Lineups.</p>'
 if(id==='lineup')return '<p>Use player replies for varsity and check JV availability before assigning courts.</p>'+button('lineup','Review both lineups')
 if(id==='courts'){
  const max=courtLimit(e)
  return select('availableCourts','Courts available',numbers(max,1),v.courts||Math.min(6,max))+
   '<p class="prepWaves"></p><p>Confirm with the host. Rehearsals use this count before play starts. Players on two lines may need an extra wave.</p>'+
   button('courts',v.courts?'Update courts':'Confirm courts')+(v.courts?button('reset','Clear confirmation'):'')
 }
 return packingList.map(item=>toggle('gear',item,item,v.gear.has(item))).join('')
}

export function openMatchPrep(d,e,tools,refresh,initialCheck){
 const read=()=>matchPrep.read(d,e,tools)
 if(!read())return
 const host=panel('Match prep'),dialog=host.closest('dialog')
 host.classList.add('matchPrep')
 const find=q=>host.querySelector(q)
 const getCount=()=>Number(find('[name=availableCourts]').value)
 function estimate(v){
  find('.prepWaves').textContent=waveEstimate(v.lines,getCount())
  find('[data-prep-action=courts]').disabled=getCount()===v.courts
 }
 function update(v){
  find('.prepResult').textContent=prepCount(v)
  find('[data-prep-action=sheets]').hidden=!tools.sheets(e)
  const trip=find('[data-prep-action=travel]')
  if(trip)trip.textContent=v.tripChanges?'Review travel changes':'Travel roster'
  for(const item of v.checks){
   const row=find('[data-prep="'+item.id+'"]')
   row.classList.toggle('isReady',item.ready)
   row.querySelector('i').innerHTML=prepSymbol(item.ready?'done':item.id)
   row.querySelector('summary span small').textContent=item.detail
   row.querySelector('summary').setAttribute('aria-label',item.label+' · '+(item.ready?'Ready':'Needs attention')+' · '+item.detail)
   find('[data-segment="'+item.id+'"]').classList.toggle('isReady',item.ready)
  }
  estimate(v)
 }
 function draw(){
  const v=read()
  if(!v)return dialog.close()
  host.innerHTML='<div class="prepHero"><small>Match Day · Varsity + JV</small><h2>'+esc(e.title)+'</h2><p>'+esc(schoolTime(e.starts))+'</p><p>'+esc(locationLabel(e))+'</p>'+
   '<strong class="prepResult" role="status"></strong><div class="prepMeter" aria-hidden="true">'+v.checks.map(c=>'<i data-segment="'+c.id+'"></i>').join('')+'</div></div>'+
   '<div class="prepList">'+v.checks.map(c=>'<details data-prep="'+c.id+'"><summary><i></i><span><b>'+c.label+'</b><small></small></span></summary>'+
    '<div class="prepBody">'+content(c.id,v,e)+'</div></details>').join('')+'</div>'+
   button('sheets','Match Day sheets')+'<p class="prepFoot">Coach only · Checks reset when you reload this demo.</p>'
  update(v)
 }
 function save(field,value,checked){
  if(!matchPrep.change(d,e,field,value,checked))return
  const v=read()
  if(field==='courts'){
   find('[data-prep=courts] .prepBody').innerHTML=content('courts',v,e)
   find('[data-prep=courts] summary').focus({preventScroll:true})
  }
  update(v)
  refresh()
 }
 host.onchange=ev=>{
  const input=ev.target
  if(input.name==='availableCourts')estimate(read())
  if(input.dataset.prepField)save(input.dataset.prepField,input.value,input.checked)
 }
 host.onclick=ev=>{
  const key=ev.target.closest('button')?.dataset.prepAction
  if(key==='courts')save('courts',getCount())
  if(key==='reset')save('courts',0)
  if(key==='lineup')tools.lineup(e,()=>update(read()))
  if(key==='sheets')tools.sheets(e)?.()
  if(['travel','departure','return'].includes(key))tools.travel(e,()=>update(read()),()=>dialog.close(),key)
  if(key==='bus')tools.update(e,'bus',()=>dialog.close())
 }
 draw()
 if(initialCheck){
  const row=[...host.querySelectorAll('[data-prep]')].find(el=>el.dataset.prep===initialCheck)
  if(row){
   row.open=true
   row.querySelector('summary').focus({preventScroll:true})
   row.scrollIntoView({block:'center'})
  }
 }
}
