import {competitionEmptyHtml} from './competition-feedback'

export function competitionFiltersHtml(view:'draw'|'schedule'|'results'|'standings',form:string,activeCount:number) {
 return `<details class="competition-filter-disclosure ${view}-filters"${activeCount?' open':''}>
  <summary><span>Filter ${view}</span>${activeCount?`<small>${activeCount} active</small>`:''}</summary>
  ${form}
 </details>`
}

export function competitionMatchFilterEmptyHtml(view:'draw'|'schedule'|'results') {
 const label={draw:'Show full draw',schedule:'Show all matches',results:'Show all results'}[view]
 return competitionEmptyHtml({icon:'explore',title:'No matches fit these filters',detail:'Clear your filters to return to the published matches.',
  actions:`<button type="button" class="secondary" data-competition-clear-match-filters>${label}</button>`})
}
