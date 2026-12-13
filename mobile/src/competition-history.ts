import {html} from './match-details'

type HistorySection='summary'|'schedule'|'results'
export type CompetitionHistoryState={section:HistorySection;expandedResults:string[];resultId:string}
export const createCompetitionHistoryState=():CompetitionHistoryState=>({section:'summary',expandedResults:[],resultId:''})

function contentTop(dialog:HTMLDialogElement){
 const top=dialog.getBoundingClientRect().top+dialog.clientTop
 return Math.max(top,dialog.querySelector<HTMLElement>('.competition-history-toolbar')?.getBoundingClientRect().bottom??top)+16
}

function markSection(dialog:HTMLDialogElement,section:HistorySection){
 dialog.querySelectorAll<HTMLButtonElement>('.competition-history-jumps button').forEach(button=>{
  if(button.dataset.competitionHistoryJump===section)button.setAttribute('aria-current','location')
  else button.removeAttribute('aria-current')
 })
}

export function captureCompetitionHistory(dialog:HTMLDialogElement,state:CompetitionHistoryState){
 // A failed read has no history to capture. Retain the last successful choice for retry.
 if(!dialog.querySelector('.competition-history-jumps'))return
 state.expandedResults=Array.from(dialog.querySelectorAll<HTMLElement>('.league-result-card[data-league-result-id]'))
  .filter(card=>card.querySelector('details[open]')).map(card=>card.dataset.leagueResultId!)
 state.resultId=''
 const section=dialog.querySelector<HTMLElement>('[data-competition-history-section="results"]'),heading=section?.querySelector('h4')
 const top=contentTop(dialog),bottom=dialog.getBoundingClientRect().top+dialog.clientTop+dialog.clientHeight
 if(!section||!heading||heading.getBoundingClientRect().bottom>=top)return
 const visible=Array.from(section.querySelectorAll<HTMLElement>('[data-competition-history-result]')).find(card=>{
  const rect=card.getBoundingClientRect();return rect.bottom>top&&rect.top<bottom
 })
 state.resultId=visible?.dataset.competitionHistoryResult||''
 if(state.resultId)state.section='results'
}

function jumpToSection(dialog:HTMLDialogElement,section:HistorySection,focusSummary:()=>void,state:CompetitionHistoryState){
 if(section==='summary'){
  dialog.scrollTop=0
  focusSummary()
 }else{
  const heading=dialog.querySelector<HTMLElement>(`[data-competition-history-section="${section}"] > h4`)
  if(!heading)return false
  heading.focus({preventScroll:true})
  dialog.scrollTop+=heading.getBoundingClientRect().top-contentTop(dialog)
 }
 state.section=section
 markSection(dialog,section)
 return true
}

export function restoreCompetitionHistory(dialog:HTMLDialogElement,state:CompetitionHistoryState,focusSummary:()=>void){
 if(!dialog.querySelector('.competition-history-jumps'))return false
 const retained:string[]=[]
 dialog.querySelectorAll<HTMLElement>('.league-result-card[data-league-result-id]').forEach(card=>{
  const details=card.querySelector<HTMLDetailsElement>('details'),id=card.dataset.leagueResultId!
  if(details&&state.expandedResults.includes(id)){details.open=true;retained.push(id)}
 })
 state.expandedResults=retained
 if(state.section==='results'&&state.resultId){
  const card=Array.from(dialog.querySelectorAll<HTMLElement>('[data-competition-history-section="results"] [data-competition-history-result]'))
   .find(card=>card.dataset.competitionHistoryResult===state.resultId)
  if(card){
   const heading=card.querySelector<HTMLElement>('.competition-opponents')||card
   heading.tabIndex=-1;heading.focus({preventScroll:true})
   dialog.scrollTop+=card.getBoundingClientRect().top-contentTop(dialog)
   markSection(dialog,'results');return true
  }
  state.resultId=''
 }
 return jumpToSection(dialog,state.section,focusSummary,state)
}

export function competitionHistoryNavigationHtml(kind:'league'|'tournament',pending:number,results:number){
 const tournament=kind==='tournament'
 return `<nav class="competition-history-jumps" aria-label="${tournament?'Tournament match history':'Season history'}">
  <button type="button" class="secondary" data-competition-history-jump="schedule">${tournament?'Awaiting results':'Schedule'} <span>${pending}</span></button>
  <button type="button" class="secondary" data-competition-history-jump="results">Results <span>${results}</span></button>
 </nav>`
}

export function competitionHistorySectionHtml(section:'schedule'|'results',title:string,count:number,cards:string,empty:string){
 return `<section class="competition-history-section" data-competition-history-section="${section}">
  <h4 tabindex="-1">${html(title)} · ${count}</h4>
  ${cards||`<p>${html(empty)}</p>`}
  <button type="button" class="secondary competition-history-summary" data-competition-history-jump="summary">Back to summary ↑</button>
 </section>`
}

export function bindCompetitionHistory(dialog:HTMLDialogElement,active:()=>boolean,focusSummary:()=>void,state=createCompetitionHistoryState()){
 markSection(dialog,state.section)
 dialog.querySelectorAll<HTMLButtonElement>('[data-competition-history-jump]').forEach(button=>{
  button.onclick=()=>{
   if(!active()||!button.isConnected||!dialog.contains(button))return
   const section=button.dataset.competitionHistoryJump
   if(section==='summary'||section==='schedule'||section==='results'){state.resultId='';jumpToSection(dialog,section,focusSummary,state)}
  }
 })
}
