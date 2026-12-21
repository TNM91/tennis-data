import type {OfficeDetail} from '../../lib/native-league-office-contract'
import {bindCompetitionHistory,captureCompetitionHistory,createCompetitionHistoryState,restoreCompetitionHistory} from './competition-history'
import {html} from './match-details'
import {competitionLoadNoticeHtml} from './competition-feedback'
export function restoreLeagueEvidenceFocus(host:HTMLElement,target:HTMLElement|null,scroll:number){
 host.scrollTop=scroll;if(!target)return;target.focus({preventScroll:true})
 const frame=host.getBoundingClientRect(),rect=target.getBoundingClientRect(),top=frame.top+host.clientTop,bottom=top+host.clientHeight
 if(rect.top<top||rect.height>bottom-top)host.scrollTop+=rect.top-top-16
 else if(rect.bottom>bottom)host.scrollTop+=rect.bottom-bottom+16
}
type Presentation={label:string;noun:'team'|'player';format:'team'|'individual';content:(detail:OfficeDetail)=>string
 bind?:(dialog:HTMLDialogElement,detail:OfficeDetail,active:()=>boolean)=>void}
export function openLeagueEvidenceDialog(initial:OfficeDetail,current:()=>boolean,refresh:(valid:()=>boolean)=>Promise<OfficeDetail>,onClose:()=>void,backLabel:string,presentation:Presentation){
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog competitions-dialog league-team-dialog';dialog.setAttribute('aria-label',presentation.label)
 const leagueId=initial.league.id;let detail:OfficeDetail|null=initial,disposed=false,busy=false,version=0,notice=''
 const history=createCompetitionHistoryState()
 const active=()=>!disposed&&current(),dispose=()=>{if(disposed)return;disposed=true;version++;detail=null;document.removeEventListener('visibilitychange',hidden);dialog.remove();if(current())onClose()},hidden=()=>{if(document.visibilityState==='hidden')dispose()}
 const focus=()=>dialog.querySelector<HTMLElement>('[data-league-evidence-content] h3,[data-league-evidence-notice]')?.focus({preventScroll:true})
 const render=()=>{
  if(!active())return
  dialog.innerHTML='<header class="competition-header competition-history-toolbar"><button type="button" class="secondary" data-league-evidence-back>'+html(backLabel)+'</button><button type="button" class="secondary" data-league-evidence-refresh '+(busy?'disabled':'')+'>Refresh '+presentation.noun+'</button></header>'+(detail?'<p class="league-team-context">'+html(detail.league.name)+'</p><div data-league-evidence-content>'+presentation.content(detail)+'</div>':'')+competitionLoadNoticeHtml('league',notice,busy,'league-evidence')
  dialog.querySelector('[data-league-evidence-back]')?.addEventListener('click',dispose)
  dialog.querySelectorAll<HTMLButtonElement>('[data-league-evidence-refresh],[data-league-evidence-retry]').forEach(button=>button.addEventListener('click',()=>{if(active()&&!busy&&button.isConnected&&dialog.contains(button)&&!button.disabled)void load()}))
  bindCompetitionHistory(dialog,()=>active()&&!busy,focus,history)
  if(detail&&!busy)presentation.bind?.(dialog,detail,()=>active()&&!busy)
 }
 const load=async()=>{if(!active()||busy)return;captureCompetitionHistory(dialog,history);const attempt=++version,valid=()=>active()&&version===attempt;busy=true;detail=null;notice='Checking '+presentation.noun+' records…';render();try{const result=await refresh(valid);if(valid()){if(result.league.id!==leagueId||result.league.format!==presentation.format)throw Error('League changed');detail=result;notice=''}}catch{if(valid())notice='Couldn’t refresh this '+presentation.noun+'. Try again, or return to the league.'}finally{if(valid()){busy=false;render();if(!restoreCompetitionHistory(dialog,history,focus)){dialog.scrollTop=0;focus()}}}}
 dialog.oncancel=event=>{event.preventDefault();dispose()};document.addEventListener('visibilitychange',hidden);document.body.append(dialog);dialog.showModal();render();focus();return {dispose,isOpen:()=>!disposed,back:()=>{dispose();return true}}
}
