import type {SupabaseClient} from '@supabase/supabase-js'
import type {ScenarioSend} from './captain-scenarios-data'
import type {DecisionReview,DecisionEntry,LeagueDecision} from '../../lib/native-league-decisions-contract'
import {leagueDecisionRequest} from './league-decisions-data'
import {html} from './match-details'
import {firstPartyBuild} from './build-scope'
import {nativeLeaguePublicationId} from '../../lib/native-league-publication'
function decisionStatusHtml(e:DecisionEntry){
 const label=e.actionRequired?'Waiting for player':e.eligibility==='ineligible'?'Eligibility does not match':e.eligibility==='verified'?'Ready for review':'Confirm eligibility'
 return `<span class="entry-review-status" data-state="${e.actionRequired?'waiting':e.eligibility==='ineligible'?'blocked':'review'}">${label}</span>`
}
export function decisionEntryHtml(e:DecisionEntry,team:boolean){
 return `<section class="entry-review-card"><div class="entry-review-heading"><small>${team?'Team entry':'Player entry'}</small>${decisionStatusHtml(e)}</div><h3 class="entry-review-name" tabindex="-1">${html(e.name)}</h3><p class="entry-note entry-review-note">${html(e.detail)}</p>${!team?`<dl class="decision-evidence entry-review-facts"><div><dt>Submitted rating</dt><dd>${html(e.rating===null?'Not supplied':e.rating.toFixed(1)+' · '+e.ratingSource)}</dd></div><div><dt>Age division</dt><dd>${html(e.age?e.age+' · '+e.ageSource:'Not supplied')}</dd></div><div><dt>Division</dt><dd>${html(e.division==='unknown'?'Not supplied':e.division+' · '+e.divisionSource)}</dd></div></dl>`:''}${e.actionRequired?`<p class="entry-note entry-review-question">Waiting for the player: ${html(e.requestNote)}</p>`:''}</section>`
}
export function decisionRequestsHtml(review:DecisionReview){
 return `<ul class="team-members decision-list entry-review-list">${review.entries.map((e,i)=>`<li class="entry-review-card"><div class="entry-review-heading"><small>${review.format==='team'?'Team entry':'Player entry'}</small>${decisionStatusHtml(e)}</div><strong class="entry-review-name">${html(e.name)}</strong><div class="entry-review-actions"><button type="button" class="secondary entry-review-primary" data-decision-entry="${i}">Review ${html(e.name)}</button></div></li>`).join('')}</ul>`
}
function decisionReceiptHtml(e:DecisionEntry){
 return `<section class="entry-receipts"><article class="entry-review-card"><div class="entry-review-heading"><small>Saved decision</small><span class="entry-review-status" data-state="${html(e.status)}">${e.status==='active'?'Approved':e.status==='rejected'?'Not approved':'Information requested'}</span></div><strong class="entry-review-name">${html(e.name)}</strong></article></section>`
}
export function openLeagueDecisions(client:SupabaseClient,owner:string,current:()=>boolean,leagueId:string,onClose:()=>void,send?:ScenarioSend,backLabel='← League Office'){
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog competitions-dialog league-entry-dialog entry-review-dialog league-decisions-dialog';dialog.setAttribute('aria-label','Entry requests')
 let disposed=false,busy=false,version=0,uncertain=false,review:DecisionReview|null=null,selected:DecisionEntry|null=null,receipt:DecisionEntry|null=null,note='',confirmed=false,notice=''
 const active=()=>!disposed&&current(),dispose=()=>{if(disposed)return;disposed=true;version++;review=null;selected=null;document.removeEventListener('visibilitychange',hidden);dialog.remove();onClose()},hidden=()=>{if(document.visibilityState==='hidden')dispose()}
 const focus=()=>dialog.querySelector<HTMLElement>('[data-decision-notice]')?.focus({preventScroll:true})
 const render=()=>{if(!active())return;const team=review?.format==='team',editable=!!review?.open&&!busy&&!uncertain
 dialog.innerHTML='<header class="competition-header"><button type="button" class="secondary" data-decision-close>'+html(backLabel)+'</button><button type="button" class="secondary" data-decision-refresh '+(busy?'disabled':'')+'>Refresh requests</button></header><h2>Entry requests</h2>'+(review?'<p class="entry-review-league">'+html(review.leagueName)+'</p>'+(!review.open?'<p class="entry-note">This season is closed for entry decisions.</p>':''):'')+(receipt?decisionReceiptHtml(receipt):selected?decisionEntryHtml(selected,team===true)+'<form data-decision-form><label for="decision-note">'+(selected.eligibility==='needs_confirmation'?'Review note / question':'Review note (optional)')+'</label><textarea id="decision-note" name="note" maxlength="600" rows="3" '+(!editable?'disabled':'')+'>'+html(note)+'</textarea><label class="entry-check"><input name="confirmed" type="checkbox" '+(confirmed?'checked':'')+' '+(!editable?'disabled':'')+'><span>I reviewed this entry and confirmed eligibility for this division.</span></label><div class="decision-actions"><button type="button" data-decision="active">Approve entry</button><button type="button" class="secondary" data-decision="rejected">Decline entry</button>'+(!team?'<button type="button" class="secondary" data-decision="information">Ask for information</button>':'')+'</div></form><button type="button" class="secondary" data-decision-list '+(busy?'disabled':'')+'>All requests</button>':review?'<p>'+ (review.more?'Oldest 100 pending requests. Refresh after decisions to see the next requests.':'Pending requests · oldest update first.')+'</p>'+(review.entries.length?decisionRequestsHtml(review):'<p>No pending requests.</p>'):'')+'<p role="'+(notice&&!busy?'alert':'status')+'" tabindex="-1" data-decision-notice>'+html(notice)+'</p>'+(uncertain?'<p class="entry-note">Refresh requests before another decision. Your last change may already be saved.</p>':'')
 dialog.querySelector('[data-decision-close]')?.addEventListener('click',dispose);dialog.querySelector('[data-decision-refresh]')?.addEventListener('click',()=>{void load()});dialog.querySelector('[data-decision-list]')?.addEventListener('click',()=>{if(busy)return;selected=null;note='';confirmed=false;render()})
 dialog.querySelectorAll<HTMLButtonElement>('[data-decision-entry]').forEach(b=>{b.onclick=()=>{if(busy||!review)return;selected=review.entries[Number(b.dataset.decisionEntry)]||null;note='';confirmed=false;notice='';render();dialog.querySelector<HTMLElement>('h3')?.focus()}})
 const update=()=>{dialog.querySelectorAll<HTMLButtonElement>('[data-decision]').forEach(b=>{const decision=b.dataset.decision;b.disabled=!editable||!selected||decision==='active'&&(!confirmed||selected.eligibility==='ineligible'||selected.actionRequired||selected.eligibility==='needs_confirmation'&&!note.trim())||decision==='information'&&!note.trim()})}
 dialog.querySelector<HTMLTextAreaElement>('[name="note"]')?.addEventListener('input',e=>{note=(e.target as HTMLTextAreaElement).value;update()});dialog.querySelector<HTMLInputElement>('[name="confirmed"]')?.addEventListener('change',e=>{confirmed=(e.target as HTMLInputElement).checked;update()});dialog.querySelector('form')?.addEventListener('submit',e=>e.preventDefault());dialog.querySelectorAll<HTMLButtonElement>('[data-decision]').forEach(b=>{b.onclick=()=>{void decide(b.dataset.decision as LeagueDecision)}});update()
 }
 const load=async()=>{if(!active()||busy)return;const attempt=++version;busy=true;review=null;selected=null;receipt=null;confirmed=false;note='';notice='Checking pending requests…';render();try{const r=await leagueDecisionRequest(client,owner,()=>active()&&attempt===version,leagueId,undefined,send);if(active()&&attempt===version){review=r.review;uncertain=false;notice=''}}catch(e){if(active()&&attempt===version)notice=e instanceof Error?e.message:'Requests unavailable.'}finally{if(active()&&attempt===version){busy=false;render();focus()}}}
 const decide=async(decision:LeagueDecision)=>{
  if(!active()||busy||uncertain||!selected||!review?.open)return
  const entry=selected,attempt=++version
  busy=true;notice='Saving your decision…';render()
  try{
   const r=await leagueDecisionRequest(client,owner,()=>active()&&attempt===version,leagueId,
    {entryId:entry.id,review:entry.review,decision,note,confirmed},send)
   if(!active()||attempt!==version)return
   receipt=r.receipt;selected=null
   const notified=r.notified&&(!firstPartyBuild||nativeLeaguePublicationId(leagueId))
   notice=notified?'Decision saved. The entrant was notified.':'Decision saved. The entrant can check their entry status.'
  }catch(e){if(active()&&attempt===version){uncertain=true;notice=e instanceof Error?e.message:'Your decision could not be confirmed. Refresh requests.'}}
  finally{if(active()&&attempt===version){busy=false;render();focus()}}
 }
 dialog.oncancel=e=>{e.preventDefault();dispose()};document.addEventListener('visibilitychange',hidden);document.body.append(dialog);render();dialog.showModal();void load();return {dispose,isOpen:()=>!disposed,back:()=>{dispose();return true}}
}
