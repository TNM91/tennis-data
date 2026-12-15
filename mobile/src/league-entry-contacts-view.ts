import type {SupabaseClient} from '@supabase/supabase-js'
import {Clipboard} from '@capacitor/clipboard'
import {Share} from '@capacitor/share'
import {Browser} from './native-browser'
import {scenarioOwner,type ScenarioSend} from './captain-scenarios-data'
import {loadCompetitions} from './competitions-data'
import type {CompetitionScope,CompetitionSnapshot} from '../../lib/native-competitions-contract'
import {missingLeagueEntryContacts,type LeagueEntryContact} from '../../lib/native-league-entry-readiness-contract'
import {html} from './html'
import {entryContactRequestHtml} from './entry-contact-request'

const setupUrl='https://www.tenaceiq.com/team-connections'
const setupLink=(snapshot:CompetitionSnapshot,contact:LeagueEntryContact)=>setupUrl+'?'+new URLSearchParams({team:contact.name,league:snapshot.detail!.league.name,flight:snapshot.detail!.league.flight})
export function leagueContactSetupText(snapshot:CompetitionSnapshot,contact:LeagueEntryContact){
 const league=snapshot.detail?.league
 if(!league||!snapshot.entryReadiness?.contacts.some(c=>c.id===contact.id&&c.name===contact.name&&c.link===contact.link))throw Error('Entry contact changed')
 return `${contact.name} · ${league.name}${league.flight?' · '+league.flight:''}\n\n`+(snapshot.entryReadiness.format==='team'&&contact.link==='entrant'
  ? `Please sign in to TenAceIQ with the account that submitted this team entry, then open Team connections and refresh your teams. Check the team, league and flight, and confirm your captain role.\n${setupLink(snapshot,contact)}`
  : 'Please contact your league coordinator to check the account attached to this approved entry. If it was entered on your behalf, agree who will be the team captain or player contact before updating the entry.')+
  '\n\nThe coordinator will refresh entry contacts to verify the connection. A copied or shared message does not confirm a link.'
}
export function leagueEntryContactCardHtml(c:LeagueEntryContact,team:boolean){
 return `<li class="entry-review-card"><div class="entry-review-heading"><small>${team?'Approved team':'Approved entry'}</small><span class="entry-review-status" data-state="waiting">${team?'Captain link needed':'Contact link needed'}</span></div><strong class="entry-review-name">${html(c.name)}</strong><p class="entry-review-note">${c.link==='entrant'?'Entry account connected · captain link missing':'No reachable entry account'}</p><div class="entry-review-actions"><button type="button" class="secondary entry-review-primary" data-entry-contact="${html(c.id)}">Review ${c.self&&c.link==='entrant'?'my team setup':'contact follow-up'}<span class="sr-only"> for ${html(c.name)}</span></button></div></li>`
}
export function leagueEntryContactsHtml(snapshot:CompetitionSnapshot){
 const r=snapshot.entryReadiness
 if(!r)return '<p role="alert">Entry contacts could not be checked. Refresh to try again.</p>'
 const missing=missingLeagueEntryContacts(r)
 const countLabel=r.format==='team'?(missing.length===1?'approved team needs':'approved teams need')+' a captain link':(missing.length===1?'approved entry needs':'approved entries need')+' a contact link'
 return `<p>${html(snapshot.detail!.league.name)}</p><p>${missing.length?`${missing.length} ${countLabel}.`:'No missing links in the approved entries checked.'} ${r.moreContacts?'Showing the first 100 approved entries by name; more may need attention.':''}</p><p class="rating-context">${r.format==='team'?'An entry account can receive schedule updates before a captain is connected. It does not establish captain access.':'Only accounts attached to these entries can receive app updates.'}</p><ul class="event-day-list entry-review-list">${missing.map(c=>leagueEntryContactCardHtml(c,r.format==='team')).join('')}</ul><p class="rating-context">Checked ${html(new Date(r.checkedAt).toLocaleString())}. Refresh after a contact confirms setup.</p>`
}
export function openLeagueEntryContacts(client:SupabaseClient,owner:string,current:()=>boolean,scope:CompetitionScope,initial:CompetitionSnapshot,onClose:()=>void,send?:ScenarioSend){
 if(!current()||initial.owner!==owner||!initial.detail||initial.canReviewEntries!==true||initial.scoreReviewDemo)throw Error('Entry contact access changed')
 const leagueId=initial.detail!.league.id,dialog=document.createElement('dialog')
 dialog.className='captain-lineup-dialog competitions-dialog league-entry-dialog entry-review-dialog';dialog.setAttribute('aria-label','Entry contacts')
 let disposed=false,busy=false,version=0,snapshot:CompetitionSnapshot|null=initial,selected='',notice='',failed=false,returnScroll=0,confirmedCaptain=false
 const active=()=>!disposed&&current(),live=(b:HTMLButtonElement)=>active()&&!busy&&!b.disabled&&b.isConnected&&dialog.contains(b)
 const dispose=()=>{if(disposed)return;disposed=true;version++;snapshot=null;document.removeEventListener('visibilitychange',hidden);dialog.remove();onClose()}
 const hidden=()=>{if(document.visibilityState==='hidden')dispose()}
 const focus=()=>{dialog.scrollTop=0;dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})}
 const fetchSnapshot=async()=>{
  const fresh=await loadCompetitions(client,owner,active,scope,'',leagueId,send)
  if(!active()||fresh.canReviewEntries!==true||!fresh.entryReadiness||fresh.detail?.league.id!==leagueId)throw Error('Entry contacts are unavailable. Refresh to check your coordinator access.')
  return fresh
 }
 const load=async()=>{
  if(!active()||busy)return
  const attempt=++version;busy=true;failed=false;selected='';snapshot=null;notice='Checking entry contacts…';render()
  try{const fresh=await fetchSnapshot();if(active()&&version===attempt){snapshot=fresh;notice=''}}catch{if(active()&&version===attempt){failed=true;notice='Entry contacts could not be checked. Refresh to verify current links and access.'}}
  finally{if(active()&&version===attempt){busy=false;render();focus()}}
 }
 const act=async(kind:'copy'|'share'|'web')=>{
  const expected=snapshot,contact=expected?.entryReadiness?.contacts.find(c=>c.id===selected)
  if(!active()||busy||!expected||!contact||kind==='web'&&!confirmedCaptain)return
  const attempt=++version;busy=true;failed=false;notice='Checking the latest entry contact…';render()
  try{
   const fresh=await fetchSnapshot(),next=fresh.entryReadiness!.contacts.find(c=>c.id===contact.id)
   if(!active()||version!==attempt)return
   snapshot=fresh
   if(!next||!missingLeagueEntryContacts(fresh.entryReadiness!).some(c=>c.id===contact.id)||fresh.entryReadiness!.format!==expected.entryReadiness?.format||next.name!==contact.name||next.link!==contact.link||next.self!==contact.self||fresh.detail!.league.name!==expected.detail!.league.name||fresh.detail!.league.flight!==expected.detail!.league.flight){selected='';notice='Entry contacts changed. Review the current list before following up.';return}
   await scenarioOwner(client,owner,active)
   if(!active()||version!==attempt)return
   if(kind==='web'){
    if(!next.self||next.link!=='entrant'||fresh.entryReadiness!.format!=='team')throw Error('Review the current contact before opening setup.')
    await Browser.open({url:setupLink(fresh,next)});notice='Team connections opened. Return and refresh contacts after checking your team.'
   }else{
    const text=leagueContactSetupText(fresh,next)
    if(kind==='copy'){await Clipboard.write({string:text});notice='Setup request copied. Refresh contacts after the connection is confirmed.'}
    else{await Share.share({title:'League entry setup',text,dialogTitle:'Share contact follow-up'});notice='Share sheet closed. Refresh contacts to check the link.'}
   }
  }catch{if(active()&&version===attempt){snapshot=null;selected='';failed=true;notice='The contact could not be verified or the action did not finish. Refresh before trying again.'}}
  finally{if(active()&&version===attempt){busy=false;render();focus()}}
 }
 const back=()=>{
  if(!active()){dispose();return true}
  if(busy)return true
  if(!selected){dispose();return true}
  const id=selected;selected='';notice='';render()
  const button=dialog.querySelector<HTMLElement>(`[data-entry-contact="${id}"]`);dialog.scrollTop=returnScroll;button?.focus({preventScroll:true});return true
 }
 const render=()=>{
  if(!active())return
  const contact=snapshot?.entryReadiness?.contacts.find(c=>c.id===selected)
  dialog.innerHTML=`<header class="competition-header"><button type="button" class="secondary" data-entry-contacts-back ${busy?'disabled':''}>${contact?'Back to entry contacts':'← League'}</button><button type="button" class="secondary" data-entry-contacts-refresh ${busy?'disabled':''}>Refresh contacts</button></header><div class="entry-hero"><small>League setup</small><h2 tabindex="-1">${contact?html(contact.name):'Entry contacts'}</h2></div><p role="${failed?'alert':'status'}" tabindex="-1" data-entry-contacts-notice>${html(notice)}</p>${contact&&snapshot?`${entryContactRequestHtml(leagueContactSetupText(snapshot,contact))}<div class="schedule-followup-actions"><button type="button" class="secondary" data-contact-copy ${busy?'disabled':''}>Copy setup request</button><button type="button" class="secondary" data-contact-share ${busy?'disabled':''}>Share setup request</button>${contact.self&&contact.link==='entrant'&&snapshot.entryReadiness?.format==='team'?`<label class="entry-check"><input type="checkbox" data-contact-captain ${confirmedCaptain?'checked':''} ${busy?'disabled':''}><span>I’m this team’s captain or co-captain.</span></label><button type="button" class="secondary" data-contact-web ${busy||!confirmedCaptain?'disabled':''}>Open my team connections</button>`:''}</div>`:snapshot?leagueEntryContactsHtml(snapshot):''}`
  const bind=(selector:string,fn:()=>void)=>{const b=dialog.querySelector<HTMLButtonElement>(selector);if(b)b.onclick=()=>{if(live(b))fn()}}
  bind('[data-entry-contacts-back]',()=>{back()});bind('[data-entry-contacts-refresh]',()=>{void load()})
  bind('[data-contact-copy]',()=>{void act('copy')});bind('[data-contact-share]',()=>{void act('share')});bind('[data-contact-web]',()=>{void act('web')})
  const captain=dialog.querySelector<HTMLInputElement>('[data-contact-captain]')
  if(captain)captain.onchange=()=>{if(!active()||busy||!captain.isConnected||!dialog.contains(captain))return;confirmedCaptain=captain.checked;const web=dialog.querySelector<HTMLButtonElement>('[data-contact-web]');if(web)web.disabled=!confirmedCaptain}
  dialog.querySelectorAll<HTMLButtonElement>('[data-entry-contact]').forEach(b=>{b.disabled=busy;b.onclick=()=>{
   if(!live(b)||!snapshot?.entryReadiness||!missingLeagueEntryContacts(snapshot.entryReadiness).some(c=>c.id===b.dataset.entryContact))return
   returnScroll=dialog.scrollTop;selected=b.dataset.entryContact!;confirmedCaptain=false;notice='';render();focus()
  }})
 }
 dialog.oncancel=e=>{e.preventDefault();back()};document.addEventListener('visibilitychange',hidden);document.body.append(dialog);dialog.showModal();render();focus()
 if(!initial.entryReadiness)void load()
 return {dispose,isOpen:()=>!disposed,back}
}
