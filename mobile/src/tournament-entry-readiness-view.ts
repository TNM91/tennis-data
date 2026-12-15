import type {SupabaseClient} from '@supabase/supabase-js'
import {Clipboard} from '@capacitor/clipboard'
import {Share} from '@capacitor/share'
import {scenarioOwner} from './captain-scenarios-data'
import type {TournamentOverview} from '../../lib/native-tournament-overview'
import type {TournamentOverviewTarget} from '../../lib/native-tournament-attention'
import {tournamentEntryIssues,type TournamentEntryReadyRow,type TournamentEntryIssue} from '../../lib/native-tournament-entry-readiness'
import {html} from './html'
import {entryContactRequestHtml} from './entry-contact-request'

export function tournamentEntryFollowup(overview:TournamentOverview,entry:TournamentEntryReadyRow){
 const division=overview.divisions.find(d=>d.id===entry.division)
 if(!division||!overview.entryReadiness?.entries.some(e=>JSON.stringify(e)===JSON.stringify(entry)))throw Error('Entry changed')
 return `${overview.name} · ${division.name}\n${entry.name}\n\n`+(entry.contact==='entry-account'
  ? `Please sign in to TenAceIQ with the account used to submit this entry and open Compete → My entries to check the current entry and match details.`
  : `Please contact the tournament organizer to confirm which app account or other contact method should receive your entry and match details. ${entry.contact==='unknown'?'The app contact could not be checked.':'No reachable entry account is recorded.'}`)+
  (entry.paired?`\n\nPlease confirm how ${entry.two||'your doubles partner'} will receive schedule changes. A named partner is not a separate app connection; the entry account should pass on updates until the organizer confirms another contact route.`:'')+
  '\n\nReply to the organizer to confirm your contact plan. Copying or sharing this request does not connect an account, change the draw or confirm eligibility.'
}
const issues={placement:'Draw placement',waitlist:'Waitlist',contacts:'Player & partner contacts'}
export function tournamentEntryReadinessCardHtml(overview:TournamentOverview,e:TournamentEntryReadyRow,busy=false){
 const division=overview.divisions.find(d=>d.id===e.division)!,flags=tournamentEntryIssues(e)
 const actions=[
  ...(flags.includes('placement')?[['placement','Review draw placement']]:[]),
  ...(flags.includes('waitlist')?[['waitlist','Review waitlist entry']]:[]),
  ...(flags.includes('contacts')?[['contact',`Review player${e.paired?' & partner':''} contacts`]]:[]),
 ]
 return `<li class="entry-review-card" tabindex="-1" data-entry-ready-row="${html(e.id)}"><div class="entry-review-heading"><small>${html(division.name)}</small><span class="entry-review-status" data-state="${e.status}">${e.status==='confirmed'?'Approved':e.status==='waitlisted'?'Waitlisted':e.status==='withdrawn'?'Withdrawn':'Pending'}</span></div><strong class="entry-review-name">${html(e.name)}</strong><dl class="entry-review-facts"><div><dt>Draw</dt><dd>${e.inDraw?'In the field':'Not in the field'}</dd></div><div><dt>App contact</dt><dd>${e.contact==='entry-account'?'Entry account available':e.contact==='missing'?'No reachable entry account':'App contact not checked'}</dd></div></dl>${e.paired?'<p class="entry-review-note">Partner contact needs follow-up.</p>':''}<div class="entry-review-actions">${actions.map(([action,label],index)=>`<button type="button" class="secondary${index===0?' entry-review-primary':''}" data-entry-ready-${action}="${html(e.id)}" ${busy?'disabled':''}>${label}</button>`).join('')}</div>${division.status!=='open'&&flags.some(f=>f==='placement'||f==='waitlist')?'<p class="entry-review-note">The published field is locked. Review this entry and contact the organizer before changing the draw.</p>':''}</li>`
}
export function openTournamentEntryReadiness(client:SupabaseClient,owner:string,current:()=>boolean,initial:TournamentOverview,fetchSnapshot:()=>Promise<TournamentOverview>,trigger:HTMLElement,closed:(target?:TournamentOverviewTarget)=>void,initialFilter:TournamentEntryIssue|'all'='all',initialDivision='all'){
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog competitions-dialog league-entry-dialog entry-review-dialog tournament-entry-readiness-dialog';dialog.setAttribute('aria-label','Tournament entry readiness')
 let filtersOpen=false
 let disposed=false,busy=false,snapshot:TournamentOverview|null=initial,notice='',failed=false,filter:TournamentEntryIssue|'all'=initialFilter,division=initialDivision,selected='',limit=25,version=0,contactReturnScroll=0
 const active=()=>!disposed&&current(),live=(b:HTMLButtonElement)=>active()&&!busy&&b.isConnected&&dialog.contains(b)&&!b.disabled
 const dispose=(target?:TournamentOverviewTarget)=>{if(disposed)return;disposed=true;version++;snapshot=null;dialog.remove();document.removeEventListener('visibilitychange',hidden);closed(target);if(!target&&current()&&trigger.isConnected)trigger.focus({preventScroll:true})}
 const hidden=()=>{if(document.visibilityState==='hidden')dispose()}
 const focus=()=>{dialog.scrollTop=0;dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})}
 const identity=(e:TournamentEntryReadyRow)=>JSON.stringify(e)
 const fetchFresh=async()=>{
  const fresh=await fetchSnapshot()
  if(!active()||fresh.owner!==owner||fresh.event!==initial.event||!fresh.entryReadiness)throw Error('Entry readiness unavailable. Refresh to check access.')
  return fresh
 }
 async function load(){
  if(!active()||busy)return
  const attempt=++version;busy=true;failed=false;snapshot=null;selected='';notice='Checking all entry records…';render()
  try{const fresh=await fetchFresh();if(active()&&version===attempt){snapshot=fresh;notice='';if(division!=='all'&&!fresh.divisions.some(d=>d.id===division&&d.status!=='completed'))division='all'}}catch{if(active()&&version===attempt){failed=true;notice='Entry readiness could not be checked. Refresh before following up.'}}
  finally{if(active()&&version===attempt){busy=false;render();focus()}}
 }
 async function act(id:string,kind:'placement'|'waitlist'|'contacts'|'copy'|'share'){
  const expected=snapshot,entry=expected?.entryReadiness?.entries.find(e=>e.id===id)
  if(!active()||busy||!expected||!entry)return
  if(kind==='contacts')contactReturnScroll=dialog.scrollTop
  const attempt=++version;busy=true;failed=false;notice='Checking the current entry…';render()
  try{
   const fresh=await fetchFresh(),next=fresh.entryReadiness!.entries.find(e=>e.id===id)
   if(!active()||version!==attempt)return
   snapshot=fresh
   if(!next||identity(next)!==identity(entry)||fresh.revision!==expected.revision){selected='';notice='The entry or event changed. Review the current list before continuing.';return}
   if(kind==='placement'||kind==='waitlist'){
    if(!tournamentEntryIssues(next).includes(kind))throw Error('This follow-up is no longer needed.')
    dispose({kind:'entry',division:next.division,revision:fresh.revision,entry:next.id,entryVersion:next.version,name:next.name,issue:kind});return
   }
   if(kind==='contacts'){selected=next.id;notice='';return}
   await scenarioOwner(client,owner,active)
   if(!active()||version!==attempt)return
   const text=tournamentEntryFollowup(fresh,next)
   if(kind==='copy'){await Clipboard.write({string:text});notice='Contact request copied. No account connection has changed.'}
   else{await Share.share({title:'Tournament entry contacts',text,dialogTitle:'Share entry follow-up'});notice='Share sheet closed. Refresh after the contact plan is confirmed.'}
  }catch{if(active()&&version===attempt){snapshot=null;selected='';failed=true;notice='The entry could not be verified or the action did not finish. Refresh before continuing.'}}
  finally{if(active()&&version===attempt){busy=false;render();focus()}}
 }
 function back(){
  if(busy)return true
  if(selected){
   const id=selected;selected='';notice='';render();dialog.scrollTop=contactReturnScroll
   const button=dialog.querySelector<HTMLElement>(`[data-entry-ready-contact="${id}"]`)
   button?.focus({preventScroll:true});button?.scrollIntoView({block:'nearest',behavior:'instant'})
  }else dispose()
  return true
 }
 function render(){
  if(!active())return
  filtersOpen=dialog.querySelector<HTMLDetailsElement>('[data-entry-ready-filters]')?.open??filtersOpen
  const readiness=snapshot?.entryReadiness,entry=readiness?.entries.find(e=>e.id===selected)
  const all=readiness?.entries.filter(e=>tournamentEntryIssues(e).length)??[],rows=all.filter(e=>(division==='all'||e.division===division)&&(filter==='all'||tournamentEntryIssues(e).includes(filter)))
  dialog.innerHTML=`<header class="competition-header competition-header-compact"><button type="button" class="secondary" data-entry-ready-back aria-label="${entry?'Back to entry readiness':'Back to all divisions'}" ${busy?'disabled':''}>← ${entry?'Entries':'All divisions'}</button><button type="button" class="secondary" data-entry-ready-refresh aria-label="Refresh entries" ${busy?'disabled':''}>Refresh</button></header><div class="entry-hero"><small>Tournament setup</small><h2 tabindex="-1">${entry?html(entry.name):'Entry readiness'}</h2>${snapshot?`<p>${html(snapshot.name)}</p>`:''}</div><p role="${failed?'alert':'status'}" data-entry-ready-notice>${html(notice)}</p>${entry&&snapshot?`<p>${html(snapshot.divisions.find(d=>d.id===entry.division)?.name??'')}</p>${entryContactRequestHtml(tournamentEntryFollowup(snapshot,entry))}<div class="schedule-followup-actions"><button type="button" class="secondary" data-entry-ready-copy ${busy?'disabled':''}>Copy contact request</button><button type="button" class="secondary" data-entry-ready-share ${busy?'disabled':''}>Share contact request</button></div>`:readiness&&snapshot?`<p>Review draw placement, waitlists and player contacts.</p>${!readiness.contactsAvailable?'<p role="status">App contacts could not be checked. Unknown contacts are not counted as connected.</p>':''}<details class="competition-filter-disclosure" data-entry-ready-filters ${filtersOpen?'open':''}><summary>Filter entries <small>${html(division==='all'?'All divisions':snapshot.divisions.find(d=>d.id===division)?.name??'Division')} · ${html(filter==='all'?'All follow-ups':issues[filter])}</small></summary><label for="entry-ready-division">Division</label><select id="entry-ready-division" data-entry-ready-division ${busy?'disabled':''}><option value="all">All divisions</option>${snapshot.divisions.filter(d=>d.status!=='completed').map(d=>`<option value="${html(d.id)}" ${division===d.id?'selected':''}>${html(d.name)}</option>`).join('')}</select><label for="entry-ready-filter">Entry follow-up</label><select id="entry-ready-filter" data-entry-ready-filter ${busy?'disabled':''}><option value="all">All follow-ups</option>${Object.entries(issues).map(([key,label])=>`<option value="${key}" ${filter===key?'selected':''}>${label} (${all.filter(e=>tournamentEntryIssues(e).includes(key as TournamentEntryIssue)).length})</option>`).join('')}</select></details><p aria-live="polite">${Math.min(rows.length,limit)} of ${rows.length} entries shown · ${readiness.entries.length} checked across all divisions.</p><ul class="event-day-list entry-review-list">${rows.slice(0,limit).map(e=>tournamentEntryReadinessCardHtml(snapshot!,e,busy)).join('')}</ul>${rows.length>limit?`<button type="button" class="secondary" data-entry-ready-more ${busy?'disabled':''}>Show next 25 entries</button>`:''}${!rows.length?'<p>No entry follow-ups match this view.</p>':''}<p class="rating-context">Checked ${html(new Date(readiness.checkedAt).toLocaleString())}. Copying or sharing never marks a contact as connected.</p>`:''}`
  const disclosure=dialog.querySelector<HTMLDetailsElement>('[data-entry-ready-filters]');if(disclosure)disclosure.ontoggle=()=>{if(disclosure.isConnected&&dialog.contains(disclosure))filtersOpen=disclosure.open}
  const bind=(selector:string,fn:(b:HTMLButtonElement)=>void)=>dialog.querySelectorAll<HTMLButtonElement>(selector).forEach(b=>b.onclick=()=>{if(live(b))fn(b)})
  bind('[data-entry-ready-back]',()=>{back()});bind('[data-entry-ready-refresh]',()=>{void load()})
  bind('[data-entry-ready-contact]',b=>{void act(b.dataset.entryReadyContact!,'contacts')})
  bind('[data-entry-ready-placement]',b=>{void act(b.dataset.entryReadyPlacement!,'placement')});bind('[data-entry-ready-waitlist]',b=>{void act(b.dataset.entryReadyWaitlist!,'waitlist')})
  bind('[data-entry-ready-copy]',()=>{void act(selected,'copy')});bind('[data-entry-ready-share]',()=>{void act(selected,'share')})
  bind('[data-entry-ready-more]',()=>{const count=limit;limit+=25;render();dialog.querySelectorAll<HTMLElement>('[data-entry-ready-row]')[count]?.focus({preventScroll:true})})
  for(const [selector,fn] of [['[data-entry-ready-filter]',(v:string)=>{filter=v as typeof filter}],['[data-entry-ready-division]',(v:string)=>{division=v}]] as const){
   const control=dialog.querySelector<HTMLSelectElement>(selector)
   if(control)control.onchange=()=>{if(!active()||busy||!control.isConnected||!dialog.contains(control))return;fn(control.value);limit=25;render();dialog.querySelector<HTMLElement>(selector)?.focus({preventScroll:true})}
  }
 }
 dialog.oncancel=e=>{e.preventDefault();back()};document.body.append(dialog);document.addEventListener('visibilitychange',hidden);dialog.showModal();render();focus()
 if(!initial.entryReadiness)void load()
 return {dispose:()=>dispose(),back,isOpen:()=>!disposed}
}
