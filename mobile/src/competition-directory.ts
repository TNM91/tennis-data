import websiteUi from '../generated/website-ui.json'
import {html} from './match-details'
import {showExploreSearchEmpty} from './explore-search-empty'
import type {TournamentSummary} from '../../lib/native-tournaments-contract'

export const leagueStatus=(v:string)=>(({draft:'Draft',registration_open:'Registration open',active:'In season',completed:'Completed',archived:'Past season'} as Record<string,string>)[v]||v.replaceAll('_',' '))
export const tournamentStatus=(t:TournamentSummary)=>t.status==='open'&&t.registrationClosed?'Registration closed':({open:'Registration open',scheduled:'Scheduled',completed:'Completed'})[t.status]

// Counts link to the same published lists as the tabs. Keep partial counts marked with “+”.
type OverviewTotal = [number|string, string, 'participants'|'fixtures'|'results'|'draw'|'schedule', string]
export function competitionTotals(label:string, totals:OverviewTotal[]){
 return '<div class="competition-metrics" role="group" aria-label="'+html(label)+'">'+totals.map(([count,plural,view,destination])=>{
  const noun=String(count)==='1'?plural.replace(/Matches$/,'Match').replace(/s$/,''):plural
  return `<button type="button" class="secondary" data-total-view="${view}" aria-label="${html(count+' '+noun+' · Open '+destination)}">
   <strong>${html(String(count))}</strong><span>${html(noun)} <b aria-hidden="true">›</b></span>
  </button>`
 }).join('')+'</div>'
}

export function competitionDirectoryHtml(kind:'league'|'tournament',query:string,busy:boolean,{controls='',count,resetLabel}: {
 controls?:string;count?:number;resetLabel?:string
} = {}) {
 const leagues=kind==='league'
 const label=leagues?'Find a TiQ league':'Find a tournament'
 const title=leagues?'Leagues':'Tournaments'
 const id=`${kind}-directory-search`
 const disabled=busy?' disabled':''
 const emptySearch=Boolean(query)&&count===0
 return `<div class="competition-directory">
  <div class="competition-directory-heading">
   <span aria-hidden="true">${websiteUi.icons[leagues?'leagues':'tournaments']}</span>
   <h2 tabindex="-1">${title}</h2>
  </div>
  ${controls}
  <form class="competition-search" role="search" aria-label="${leagues?'League search':'Tournament search'}">
   <label class="sr-only" for="${id}">${label}</label>
   <div class="competition-search-fields">
    <input id="${id}" type="search" name="q" maxlength="80" autocomplete="off" enterkeyhint="search" placeholder="Find by name" value="${html(query)}"${disabled}>
    <button type="submit" aria-label="Search"${disabled}>${websiteUi.actionIcons.search}</button>
   </div>
   ${query&&!emptySearch?`<button class="secondary competition-search-clear" type="reset"${disabled}>Clear search</button>`:''}
  </form>
  ${emptySearch?`<div data-competition-search-empty="${kind}" data-reset-label="${html(resetLabel||`Show all ${kind}s`)}"></div>`:
   count?`<p class="competition-search-results" role="status" tabindex="-1" data-competition-search-results>${count} ${kind}${count===1?'':'s'} shown</p>`:''}
 </div>`
}

export function bindCompetitionSearch(dialog:HTMLElement,onSearch:(query:string)=>void) {
 const form=dialog.querySelector<HTMLFormElement>('.competition-search')
 if(!form)return
 const input=form.querySelector<HTMLInputElement>('input')!
 form.addEventListener('submit',event=>{
  event.preventDefault()
  if(!input.disabled)onSearch(input.value.trim())
 })
 form.addEventListener('reset',event=>{
  event.preventDefault()
  if(!input.disabled)onSearch('')
 })
 const empty=dialog.querySelector<HTMLElement>('[data-competition-search-empty]')
 if(empty){
  const noun=empty.dataset.competitionSearchEmpty==='league'?'league':'tournament'
  showExploreSearchEmpty(empty,input,empty,{
   title:`No ${noun}s found`,
   detail:'Try a shorter name.',
   heading:'h3',
   reset:{label:empty.dataset.resetLabel!,search:()=>onSearch('')},
  })
 }
}

export function focusCompetitionSearchResults(dialog:HTMLElement) {
 const target=dialog.querySelector<HTMLElement>('[data-competition-search-results],[data-competition-search-empty] h3,.competition-empty h3')
 if(!target)return false
 target.tabIndex=-1
 target.focus()
 return true
}
