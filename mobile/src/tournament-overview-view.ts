import type {SupabaseClient} from '@supabase/supabase-js'
import {scenarioOwner,type ScenarioSend} from './captain-scenarios-data'
import {readTournamentOverview,tournamentPhases,type TournamentOverview,type TournamentPhase} from '../../lib/native-tournament-overview'
import {formatCalendarDay} from '../../lib/calendar-date'
import {formatTournamentEventTime,tournamentCourtLabel} from '../../lib/tournament-event-presentation'
import {html} from './html'
import {tournamentAttention,type TournamentOverviewTarget} from '../../lib/native-tournament-attention'
import {openTournamentEntryReadiness} from './tournament-entry-readiness-view'
import type {TournamentEntryIssue} from '../../lib/native-tournament-entry-readiness'
import type {TournamentCourtReturn,TournamentCourtState} from '../../lib/native-tournament-courts'
import {mountTournamentCourts,newTournamentCourtState,restoreTournamentCourt} from './tournament-courts-view'
import {openScheduleAcknowledgement} from './schedule-acknowledgement-view'
import {tournamentConfirmationStates} from '../../lib/native-tournament-confirmations'
import {openScheduleRequests} from './schedule-requests-view'

function checkedAtLabel(snapshot:TournamentOverview){
 try{return new Intl.DateTimeFormat('en-US',{timeZone:snapshot.zone,month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(snapshot.checkedAt))}catch{return snapshot.checkedAt}
}

export function openTournamentOverview(client:SupabaseClient,owner:string,event:string,current:()=>boolean,send:ScenarioSend,trigger:HTMLElement,closed:(target?:TournamentOverviewTarget)=>void,initialCourt?:TournamentCourtReturn){
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog competitions-dialog event-day-dialog tournament-overview-dialog';dialog.setAttribute('aria-label','All divisions')
 let disposed=false,busy=false,snapshot:TournamentOverview|null=null,notice='',phase='all',query='',division='all',visibleLimit=50,attentionLimit=6,filtersOpen=false
 let readiness:ReturnType<typeof openTournamentEntryReadiness>|null=null
 let confirmation:ReturnType<typeof openScheduleAcknowledgement>|null=null
 let requests:ReturnType<typeof openScheduleRequests>|null=null
 let mode:'matches'|'courts'=initialCourt?'courts':'matches',restoreCourt=initialCourt??null
 const courtState:TournamentCourtState=initialCourt?{...initialCourt,expanded:{...initialCourt.expanded}}:newTournamentCourtState()
 const active=()=>!disposed&&current()
 const dispose=(target?:TournamentOverviewTarget)=>{if(disposed)return;disposed=true;requests?.dispose();requests=null;confirmation?.dispose();confirmation=null;readiness?.dispose();readiness=null;snapshot=null;dialog.remove();closed(target);if(!target&&current()&&trigger.isConnected)trigger.focus({preventScroll:true})}
 const live=(button:HTMLElement)=>active()&&!readiness?.isOpen()&&!confirmation?.isOpen()&&!requests?.isOpen()&&!busy&&button.isConnected&&dialog.contains(button)&&!(button as HTMLButtonElement).disabled&&!button.closest<HTMLElement>('[data-overview-row]')?.hidden
 const back=()=>{if(requests?.isOpen())return requests.back();if(confirmation?.isOpen())return confirmation.back();if(readiness?.isOpen())return readiness.back();dispose();return true}
 async function fetchSnapshot(includeEntries=true){
  const session=await scenarioOwner(client,owner,active)
  const response=await send({url:'https://www.tenaceiq.com/api/mobile/first-party/tournaments/operations?'+new URLSearchParams({event,overview:'1'}),method:'GET',headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store',...(includeEntries?{'X-TenAceIQ-Tournament-Entries':'1','X-TenAceIQ-Tournament-Confirmations':'1'}:{})},responseType:'json',disableRedirects:true,webFetchExtra:{cache:'no-store'},connectTimeout:12000,readTimeout:30000})
  await scenarioOwner(client,owner,active)
  if(!active()||response.status!==200||response.data?.ok!==true||response.data.scope!=='first-party')throw Error('Couldn’t check all divisions. Refresh to try again.')
  return readTournamentOverview(response.data.overview,owner,event)
 }
 function openEntries(button:HTMLElement,filter:TournamentEntryIssue|'all'='all',selectedDivision='all'){
  if(!live(button)||!snapshot)return
  readiness=openTournamentEntryReadiness(client,owner,active,snapshot,fetchSnapshot,button,target=>{readiness=null;if(!active())return;if(target)dispose(target);else void load()},filter,selectedDivision)
 }
 function openConfirmation(button:HTMLElement,target:Extract<TournamentOverviewTarget,{kind:'schedule'|'check-in'|'match'|'confirmation'}>,key:string){
  if(!live(button)||!snapshot)return
  let openingMatch=false
  confirmation=openScheduleAcknowledgement(client,owner,'tournament',target.division+':'+target.match,active,send,button,()=>{
   openingMatch=true;dispose({...target,kind:'match'})
  },{returnLabel:'Back to all divisions',onClose:()=>{confirmation=null;queueMicrotask(()=>{if(active()&&!openingMatch)void load(key)})}})
 }
 function filter(){
  const needle=query.trim().toLocaleLowerCase(),order=['on_court','called','ready','waiting','finished']
  const all=snapshot?.divisions.flatMap(d=>d.matches.map(match=>({division:d,match})))??[]
  const rows=all.filter(({division:d,match:m})=>(phase==='all'||phase===m.phase)&&(division==='all'||division===d.id)&&(d.name+' '+m.a+' '+m.b+' '+m.court).toLocaleLowerCase().includes(needle))
   .sort((a,b)=>order.indexOf(a.match.phase)-order.indexOf(b.match.phase)||a.match.date.localeCompare(b.match.date)||a.match.time.localeCompare(b.match.time)||a.division.name.localeCompare(b.division.name)||a.match.id.localeCompare(b.match.id))
  const list=dialog.querySelector('[data-overview-list]')
  if(list)list.innerHTML=rows.slice(0,visibleLimit).map(({division:d,match:m})=>`<li data-overview-row><small>${html(d.name)} · ${html(m.label)}</small><strong class="overview-matchup"><span>${html(m.a)}</span> <span class="fixture-versus">vs</span> <span>${html(m.b)}</span></strong><span class="competition-phase" data-phase="${m.phase}">${tournamentPhases[m.phase]}</span><p>${html([m.date?formatCalendarDay(m.date):'Date needed',m.time?formatTournamentEventTime(m.time):'Time needed',tournamentCourtLabel(m.court)||'Court needed'].join(' · '))}</p>${m.phase==='waiting'?m.missing.map(reason=>`<p>${html(reason)}</p>`).join(''):''}<button type="button" class="secondary" data-overview-open="${html(m.id)}" data-division="${html(d.id)}" ${busy?'disabled':''}>Open match<span class="sr-only"> ${html(d.name+' · '+m.a+' vs '+m.b)}</span></button></li>`).join('')
  dialog.querySelectorAll<HTMLButtonElement>('[data-overview-open]').forEach(button=>{button.onclick=()=>{if(!live(button))return;const d=snapshot?.divisions.find(d=>d.id===button.dataset.division),match=d?.matches.find(m=>m.id===button.dataset.overviewOpen);if(d&&match&&snapshot)dispose({kind:'match',division:d.id,match:match.id,revision:snapshot.revision})}})
  const status=dialog.querySelector('[data-overview-summary]');if(status)status.textContent=`${Math.min(rows.length,visibleLimit)} of ${rows.length} matching matches shown · ${all.length} total.`
  const activeFilters=Number(phase!=='all')+Number(division!=='all')+Number(Boolean(needle)),badge=dialog.querySelector<HTMLElement>('[data-overview-active]');if(badge){badge.hidden=!activeFilters;badge.textContent=activeFilters+' active'}
  const empty=dialog.querySelector<HTMLElement>('[data-overview-empty]');if(empty){empty.hidden=rows.length>0;empty.textContent=all.length?'No matches match these filters. Choose All matches or clear your search.':'No published matches yet. Review the divisions in Draw & courts.'}
  const more=dialog.querySelector<HTMLButtonElement>('[data-overview-more]');if(more){more.hidden=rows.length<=visibleLimit;more.disabled=busy;more.onclick=()=>{if(live(more)){const next=visibleLimit;visibleLimit+=50;filter();const target=dialog.querySelectorAll<HTMLButtonElement>('[data-overview-open]')[next];target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'})}}}
 }
 function render(){
  if(!active())return
  dialog.dataset.overviewView=mode
  const rows=snapshot?.divisions.flatMap(d=>d.matches.map(match=>({division:d,match})))??[]
  const order=['on_court','called','ready','waiting','finished']
  rows.sort((a,b)=>order.indexOf(a.match.phase)-order.indexOf(b.match.phase)||a.match.date.localeCompare(b.match.date)||a.match.time.localeCompare(b.match.time)||a.division.name.localeCompare(b.division.name)||a.match.id.localeCompare(b.match.id))
  const count=(key:TournamentPhase)=>rows.filter(row=>row.match.phase===key).length
  dialog.innerHTML=`<header class="competition-header competition-header-compact"><button type="button" class="secondary" data-overview-back>Back to event day</button><button type="button" class="secondary" data-overview-refresh ${busy?'disabled':''}>Refresh</button></header><div class="competition-hero competition-hero-compact"><small>Tournament operations</small><h2 tabindex="-1">All divisions</h2>${snapshot?`<p>${html(snapshot.name)}</p><p>${html(snapshot.zone)} · Checked ${html(checkedAtLabel(snapshot))}</p>`:''}</div><p role="status">${html(notice)}</p>${snapshot?`<div class="competition-metrics overview-totals" role="group" aria-label="Event totals">${(['ready','called','on_court','finished'] as const).map(phase=>`<div data-metric="${phase}"><strong>${count(phase)}</strong><span>${tournamentPhases[phase]}</span></div>`).join('')}</div><details class="competition-filter-disclosure" data-overview-filters><summary><span>Filter matches</span><small data-overview-active hidden></small></summary><div class="tournament-match-filters"><label>Division<select data-overview-division ${busy?'disabled':''}><option value="all">All divisions</option>${snapshot.divisions.map(d=>`<option value="${html(d.id)}" ${division===d.id?'selected':''}>${html(d.name)}</option>`).join('')}</select></label><label>Match status<select data-overview-phase ${busy?'disabled':''}><option value="all">All matches</option>${Object.entries(tournamentPhases).map(([key,label])=>`<option value="${key}" ${phase===key?'selected':''}>${label} (${count(key as TournamentPhase)})</option>`).join('')}</select></label><label>Find a player or court<input type="search" maxlength="120" data-overview-search value="${html(query)}" ${busy?'disabled':''}></label></div></details><p class="rating-context" aria-live="polite" data-overview-summary></p><p data-overview-empty hidden>No matches match these filters. Choose All matches or clear your search.</p><ul class="event-day-list" data-overview-list></ul><button type="button" class="secondary" data-overview-more hidden>Show next 50 matches</button>${snapshot.divisions.filter(d=>!d.matches.length).map(d=>`<p><strong>${html(d.name)}</strong><br>${html(d.notice||(d.status==='open'?'Draw not published yet.':'No matches posted.'))}</p>`).join('')}`:''}`
  dialog.querySelector<HTMLButtonElement>('[data-overview-back]')?.addEventListener('click',e=>{if(live(e.currentTarget as HTMLElement))back()})
  dialog.querySelector('[data-overview-refresh]')?.addEventListener('click',event=>{if(live(event.currentTarget as HTMLElement))void load()})
  const filters=dialog.querySelector<HTMLDetailsElement>('[data-overview-filters]')
  if(filters){filters.open=filtersOpen;filters.addEventListener('toggle',()=>{if(filters.isConnected&&active()&&!busy)filtersOpen=filters.open})}

  dialog.querySelector<HTMLSelectElement>('[data-overview-division]')?.addEventListener('change',event=>{const input=event.currentTarget as HTMLSelectElement;if(live(input)&&(input.value==='all'||snapshot?.divisions.some(d=>d.id===input.value))){division=input.value;visibleLimit=50;filter()}})
  dialog.querySelector<HTMLSelectElement>('[data-overview-phase]')?.addEventListener('change',event=>{const input=event.currentTarget as HTMLSelectElement;if(live(input)&&(input.value==='all'||Object.hasOwn(tournamentPhases,input.value))){phase=input.value;visibleLimit=50;filter()}})
  dialog.querySelector<HTMLInputElement>('[data-overview-search]')?.addEventListener('input',event=>{const input=event.currentTarget as HTMLInputElement;if(live(input)){query=input.value;visibleLimit=50;filter()}})
  const navigation=document.createElement('div');navigation.className='competition-switch tournament-overview-switch';navigation.setAttribute('role','group');navigation.setAttribute('aria-label','Tournament view')
  navigation.innerHTML=`<button type="button" class="secondary" data-overview-mode="matches" aria-pressed="${mode==='matches'}" ${busy?'disabled':''}>Matches</button><button type="button" class="secondary" data-overview-mode="courts" aria-pressed="${mode==='courts'}" ${busy?'disabled':''}>Courts</button>`
  dialog.querySelector('.competition-hero')?.insertAdjacentElement('afterend',navigation)
  navigation.querySelectorAll<HTMLButtonElement>('[data-overview-mode]').forEach(button=>{button.onclick=()=>{if(!live(button)||button.dataset.overviewMode===mode)return;mode=button.dataset.overviewMode as typeof mode;if(mode==='matches'&&snapshot&&!snapshot.entryReadiness)void load();else{render();dialog.querySelector<HTMLElement>(`[data-overview-mode="${mode}"]`)?.focus({preventScroll:true})}}})
  if(mode==='courts'){
   for(const child of Array.from(dialog.children))if(!child.matches('header,.competition-hero,[role="status"],.tournament-overview-switch'))child.remove()
   if(snapshot){
    const root=document.createElement('section');root.className='tournament-courts native-section-group';root.dataset.tournamentCourts='';root.setAttribute('aria-label','Courts across all divisions');dialog.append(root)
    const checked=snapshot
    mountTournamentCourts(root,checked,courtState,()=>active()&&!busy&&snapshot===checked&&!readiness?.isOpen()&&!confirmation?.isOpen(),(row,action,returnTo)=>{
     if(!active()||busy||snapshot!==checked||!root.isConnected)return
     const m=row.match;dispose({kind:'court-match',division:row.division.id,revision:checked.revision,match:m.id,action,expected:{a:m.a,b:m.b,date:m.date,time:m.time,court:m.court,phase:m.phase},returnTo})
    })
   }
  }else{
   renderAttention();filter()
   if(snapshot){const button=document.createElement('button');button.type='button';button.className='secondary';button.dataset.overviewEntries='';button.textContent='Entry readiness';button.disabled=busy;dialog.querySelector('.overview-totals')?.insertAdjacentElement('afterend',button);button.onclick=()=>openEntries(button)}
  }
 }
 function renderAttention(){
  dialog.querySelector('[data-tournament-attention]')?.remove()
  if(!snapshot)return
  const items=tournamentAttention(snapshot),unknown=snapshot.divisions.some(d=>d.pendingEntries===null),section=document.createElement('section')
  section.className='tournament-attention';section.dataset.tournamentAttention='';section.setAttribute('aria-label','Tournament needs attention')
  section.innerHTML=`<h3 tabindex="-1">Needs attention</h3><p class="rating-context">Across all divisions · ${items.length} ${items.length===1?'item':'items'}</p>${unknown?'<p>Entry review counts unavailable. Refresh to check pending registrations.</p>':''}${items.length?`<ul class="competition-attention-list">${items.slice(0,attentionLimit).map(item=>`<li><button type="button" class="secondary" data-tournament-attention-open="${html(item.key)}" ${busy?'disabled':''}><span><strong>${html(item.label)}</strong><small>${html(item.context)}</small></span><span aria-hidden="true">›</span></button></li>`).join('')}</ul>${items.length>attentionLimit?'<button type="button" class="secondary" data-attention-more>Show more priorities</button>':''}`:`<p>${unknown?'No draw, scheduling or check-in issues in the records checked.':'No items need attention in the records checked.'}</p>`}`
  dialog.querySelector('.overview-totals')?.insertAdjacentElement('afterend',section)
  const progress=document.createElement('div');progress.className='tournament-confirmation-progress';progress.dataset.tournamentConfirmations='';progress.setAttribute('role','group');progress.setAttribute('aria-label','Schedule confirmation summary')
  const confirmations=snapshot.confirmations
  if(!confirmations?.available)progress.innerHTML='<h4>Schedule confirmations</h4><p>Confirmations unavailable. Refresh to check who has seen the current schedule.</p>'
  else{
   const groups=confirmations.matches.flatMap(m=>m.groups)
   progress.innerHTML=`<h4>Schedule confirmations</h4><p class="rating-context">Scheduled matches awaiting play · per player or pair</p>${groups.length?`<dl>${Object.entries(tournamentConfirmationStates).map(([state,label])=>`<div><dt>${html(label)}</dt><dd>${groups.filter(g=>g.state===state).length}</dd></div>`).join('')}</dl><p class="rating-context">A confirmation means the schedule was seen. Availability and check-in are separate.</p>`:'<p>No complete, resolved schedules awaiting play. Matches already called or on court are excluded.</p>'}`
  }
  section.querySelector('h3')?.insertAdjacentElement('afterend',progress)
  const requestButton=document.createElement('button');requestButton.type='button';requestButton.className='secondary';requestButton.dataset.overviewRequests='';requestButton.textContent='Review schedule change requests';requestButton.disabled=busy
  progress.insertAdjacentElement('afterend',requestButton)
  requestButton.onclick=()=>{
   if(!live(requestButton)||!snapshot)return
   requests=openScheduleRequests(client,owner,'tournament',event,active,send,requestButton,{queue:true,returnLabel:'Back to all divisions',onClose:()=>{requests=null},onSchedule:resource=>{
    requests=null;if(!active()||!snapshot)return;const [division,match]=resource.split(':');const selected=snapshot.divisions.find(d=>d.id===division)?.matches.find(m=>m.id===match)
    if(selected)dispose({kind:'schedule',division,match,revision:snapshot.revision})
   }})
  }
  section.querySelectorAll<HTMLButtonElement>('[data-tournament-attention-open]').forEach(button=>{button.onclick=()=>{if(!live(button)||!snapshot)return;const item=tournamentAttention(snapshot).find(item=>item.key===button.dataset.tournamentAttentionOpen);if(item?.target.kind==='entry-readiness')openEntries(button,item.target.issue,item.target.division);else if(item?.target.kind==='confirmation')openConfirmation(button,item.target,item.key);else if(item)dispose(item.target)}})
  section.querySelector<HTMLButtonElement>('[data-attention-more]')?.addEventListener('click',event=>{if(!live(event.currentTarget as HTMLElement))return;const next=attentionLimit;attentionLimit+=10;renderAttention();const control=dialog.querySelectorAll<HTMLElement>('[data-tournament-attention-open]')[next];control?.focus({preventScroll:true});control?.scrollIntoView({block:'nearest'})})
 }
 async function load(returnKey?:string){
  if(!active()||busy||readiness?.isOpen()||confirmation?.isOpen()||requests?.isOpen())return
  const filters=dialog.querySelector<HTMLDetailsElement>('[data-overview-filters]');if(filters)filtersOpen=filters.open
  busy=true;snapshot=null;notice='Checking all divisions…';render()
  try{
   snapshot=await fetchSnapshot(mode==='matches');if(!active())return;visibleLimit=50;if(!returnKey)attentionLimit=6;notice=''
   if(division!=='all'&&!snapshot.divisions.some(d=>d.id===division))division='all'
  }catch(error){if(active()){snapshot=null;notice=error instanceof Error?error.message:'Tournament overview unavailable.'}}
  finally{if(active()){busy=false;render();const courts=dialog.querySelector<HTMLElement>('[data-tournament-courts]');if(courts&&snapshot&&restoreCourt){restoreTournamentCourt(courts,restoreCourt);restoreCourt=null}else{const returned=returnKey?Array.from(dialog.querySelectorAll<HTMLElement>('[data-tournament-attention-open]')).find(button=>button.dataset.tournamentAttentionOpen===returnKey):null;const target=returned||dialog.querySelector<HTMLElement>(returnKey?'[data-tournament-attention] h3':'h2');target?.focus({preventScroll:true});if(returnKey)target?.scrollIntoView({block:'nearest'})}}}
 }
 dialog.oncancel=event=>{event.preventDefault();back()};document.body.append(dialog);dialog.showModal();void load()
 return {dispose:()=>dispose(),back,isOpen:()=>!disposed}
}
