import type {OfficeDetail} from '../../lib/native-league-office-contract'
import type {LeagueAttentionRow} from '../../lib/native-league-attention-contract'
import {leagueRoundReadiness} from './league-round-readiness'
import {missingLeagueEntryContacts,type LeagueEntryReadiness} from '../../lib/native-league-entry-readiness-contract'
import type {RoundAcknowledgements} from '../../lib/native-schedule-acknowledgement'
import {emptyLeagueConfirmationView,leagueConfirmationsHtml,type LeagueConfirmationView} from './league-confirmations'

export function leaguePrioritiesHtml(detail:OfficeDetail,today:string,{reviews,attention,canSchedule,canConfirm=false,canReviewEntries=false,entryReadiness,confirmations,confirmationView=emptyLeagueConfirmationView()}:{reviews?:number;attention?:LeagueAttentionRow[];canSchedule:boolean;canConfirm?:boolean;canReviewEntries?:boolean;entryReadiness?:LeagueEntryReadiness;confirmations?:RoundAcknowledgements|null;confirmationView?:LeagueConfirmationView}){
 const corrections=attention?.filter(row=>row.revision!==null).length??0,missing=(attention?.length??0)-corrections
 const scheduling=canSchedule?leagueRoundReadiness(detail.fixtures,today).length:0
 const entries=canReviewEntries?entryReadiness:undefined,contacts=entries?missingLeagueEntryContacts(entries):[]
 const priorities=[
  ...(entries?.pending?[[`${entries.morePending?'At least ':''}${entries.pending} entr${entries.pending===1?'y':'ies'} awaiting approval`,'entries']]:[]),
  ...(contacts.length?[[`${entries?.moreContacts?'At least ':''}${contacts.length} ${entries?.format==='team'?(contacts.length===1?'team needs':'teams need')+' a captain link':(contacts.length===1?'entry needs':'entries need')+' a contact link'}`,'entry-contacts']]:[]),
  ...(canReviewEntries&&!entries?[[`Check entry approvals`,'entries'],['Check captain / contact links','entry-contacts']]:[]),
  ...(reviews?[[String(reviews)+' scorecard'+(reviews===1?'':'s')+' awaiting approval','reviews']]:[]),
  ...(corrections?[[String(corrections)+' outstanding correction'+(corrections===1?'':'s'),'corrections']]:[]),
  ...(missing?[[String(missing)+' missing score'+(missing===1?'':'s'),'missing']]:[]),
  ...(scheduling?[[String(scheduling)+' match'+(scheduling===1?'':'es')+' needing a schedule update','schedule']]:[]),
  ...(canConfirm?[['Review schedule change requests','schedule-requests']]:[]),
 ]
 return `<section class="competition-round-readiness" aria-label="League priorities"><h3 tabindex="-1">Your priorities</h3><p>${priorities.length?'Approve entries and connect contacts, then review scores and match details.':reviews!==undefined&&attention!==undefined?'No score or scheduling issues in the records checked.':'Check score follow-ups and upcoming match details below.'}${canReviewEntries&&!entries?' Entry readiness could not be checked. Refresh or open the tools below.':entries?`${entries.moreContacts?' Contact checks cover the first 100 approved entries.':''}${entries.morePending?' More entry requests are available in the approval queue.':''}`:''}${detail.moreFixtures?' More matches are available in Schedule.':''}</p>${priorities.length?`<ol class="competition-attention-list">${priorities.map(([label,target])=>`<li><button type="button" class="secondary" data-league-priority="${target}">${label}<span aria-hidden="true"> ›</span></button></li>`).join('')}</ol>`:''}${canConfirm?leagueConfirmationsHtml(confirmations,confirmationView,new Set(detail.fixtures.map(match=>match.id)))+'<button type="button" class="secondary" data-competition-round-ack>Review round readiness</button><p class="rating-context">Check schedule confirmations separately from player availability.</p>':''}</section>`
}

export function bindLeaguePriorities(host:HTMLElement,current:()=>boolean){
 host.querySelectorAll<HTMLButtonElement>('[data-league-priority]').forEach(button=>{button.onclick=()=>{
  if(!current()||!button.isConnected||!host.contains(button)||button.disabled)return
  const target=button.dataset.leaguePriority
  if(target==='corrections'||target==='missing'){
   const select=host.querySelector<HTMLSelectElement>('[data-league-attention-filter]'),search=host.querySelector<HTMLInputElement>('[data-league-attention-search]')
   if(search){search.value='';search.dispatchEvent(new Event('input'))}
   if(select){select.value=target;select.dispatchEvent(new Event('change'));select.focus({preventScroll:true});select.scrollIntoView({block:'center'})}
   return
  }
  if(target==='schedule-requests')return // Bound by the authorized league owner view.
  const selector=({reviews:'[data-competition-score-queue]',schedule:'[data-readiness-schedule]',confirmations:'[data-competition-round-ack]',entries:'[data-competition-decisions]','entry-contacts':'[data-competition-entry-contacts]'} as Record<string,string>)[target??'']
  const control=selector?host.querySelector<HTMLButtonElement>(selector):null
  if(control&&!control.disabled){control.focus({preventScroll:true});control.click()}
 }})
}
