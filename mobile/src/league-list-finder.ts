import type {OfficeDetail,OfficeParticipant} from '../../lib/native-league-office-contract'
import type {TiqTeamStandingRow} from '../../lib/tiq-team-standings'
import {html} from './match-details'
import {leagueTeamActionAttributes,leagueTeamOpenHtml} from './league-team-evidence'
import {leaguePlayerOpenHtml} from './league-player-evidence'
import {competitionFiltersHtml} from './competition-filters'
import {competitionStandingHtml} from './competition-standing'
import {competitionEmptyHtml} from './competition-feedback'
import type {Outcome} from './match-form'

export function leagueForm(results:OfficeDetail['results'],name:string):Outcome[]{
 return results.filter(r=>r.date&&(r.a===name||r.b===name)&&r.a!==r.b)
 .sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id))
 .flatMap((r):Outcome[]=>{
  if(r.winner===r.a||r.winner===r.b)return [r.winner===name?'W':'L']
  const a=r.courts.filter(c=>c.winner==='Side A').length
  return !r.winner&&a&&a===r.courts.filter(c=>c.winner==='Side B').length?['T']:[]
 }).slice(0,5)
}

export type LeagueListFilters={query:string;status:string}
export const emptyLeagueListFilters=():LeagueListFilters=>({query:'',status:''})
export const emptyLeagueListFinder=()=>({participants:emptyLeagueListFilters(),standings:emptyLeagueListFilters()})
const normalized=(name:string)=>name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()
const statuses:Record<string,string>={active:'Approved',pending:'Pending',rejected:'Rejected',removed:'Removed'}
export function filterLeagueParticipants(rows:OfficeParticipant[],filters:LeagueListFilters,organizer:boolean){
 const query=normalized(filters.query)
 return rows.filter(p=>(organizer||p.status==='active')&&(!query||normalized(p.name).includes(query))&&(!organizer||!filters.status||p.status===filters.status))
}
export function filterLeagueStandings(rows:TiqTeamStandingRow[],filters:LeagueListFilters){const query=normalized(filters.query);return rows.map((row,index)=>({row,position:index+1})).filter(({row})=>!query||normalized(row.teamName).includes(query))}
function finderHtml(team:boolean,filters:LeagueListFilters,organizer:boolean){
 return '<form class="league-match-finder" data-league-list-finder aria-label="Find league entries"><label>'+ (team?'Team name':'Player name')+'<input type="search" name="query" maxlength="160" value="'+html(filters.query)+'" placeholder="Find a '+(team?'team':'player')+'"></label>'+(organizer?'<label>Entry status<select name="status"><option value="">All statuses</option>'+Object.entries(statuses).map(([value,label])=>'<option value="'+value+'"'+(filters.status===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label>':'')+'<div class="league-finder-actions"><button type="submit">Find entries</button>'+((normalized(filters.query)||(organizer&&filters.status))?'<button type="button" class="secondary" data-league-list-clear>Clear entry filters</button>':'')+'</div></form>'
}
const summaryHtml=(shown:number,total:number,noun:string,limited:boolean)=>'<p class="league-finder-summary" tabindex="-1" role="status" data-league-list-summary>Showing '+shown+' of '+total+' loaded '+noun+'.'+(limited?' Filters search this sample only; more entries may be missing.':'')+'</p>'
const clearAction=(label:string)=>`<button type="button" class="secondary" data-league-list-clear>${html(label)}</button>`
const emptyHtml=(total:number,noun:string,filtered=false)=>competitionEmptyHtml({icon:total?'explore':'leagues',
 title:total?'No '+noun+' fit these filters':'No '+noun+' in this list',
 detail:total?'Try another name or show all entries in this list.':'Refresh to check for current entries.',
 actions:total?clearAction('Show all '+noun):filtered?clearAction('Clear filters'):'',
})
export function leagueParticipantsViewHtml(d:OfficeDetail,filters:LeagueListFilters=emptyLeagueListFilters(),organizer=false){
 const team=d.league.format==='team',all=filterLeagueParticipants(d.participants,emptyLeagueListFilters(),organizer),rows=filterLeagueParticipants(d.participants,filters,organizer),noun=organizer?'entry records':team?'teams':'players'
 return '<h3 tabindex="-1">'+(organizer?'Participants':team?'Teams':'Players')+'</h3><p class="league-finder-context">'+(organizer?'Entry records · approved, pending, rejected and removed entries stay separate.':'Approved entries. Pending and declined entries are not listed.')+(d.moreParticipants?' Showing the first 100 saved entries; more exist.':'')+'</p>'+finderHtml(team,filters,organizer)+summaryHtml(rows.length,all.length,noun,d.moreParticipants)+(rows.length?'<ul class="'+(organizer?'team-members':'competition-participants')+'">'+rows.map(p=>'<li><strong>'+html(p.name)+'</strong>'+(organizer?'<span>'+html(statuses[p.status]||p.status)+'</span>':'')+(p.status==='active'?(team?leagueTeamOpenHtml(d,p.name,'participants'):leaguePlayerOpenHtml(d,p.name)):'')+'</li>').join('')+'</ul>':emptyHtml(all.length,organizer?'entries':noun,Boolean(normalized(filters.query)||(organizer&&filters.status))))
}
export function leagueStandingsViewHtml(d:OfficeDetail,filters:LeagueListFilters=emptyLeagueListFilters()){
 if(d.playerStandings){
  const heading='<h3 class="md-podium" tabindex="-1">Player standings</h3>'
  const query=normalized(filters.query)
  const rows=d.playerStandings.map((row,index)=>({row,position:index+1})).filter(({row})=>!query||normalized(row.name).includes(query))
  const finder=competitionFiltersHtml('standings',finderHtml(false,filters,false),Number(Boolean(query)))
  const standings=rows.map(({row,position})=>{const played=row.wins+row.losses;return competitionStandingHtml({
   kind:'league',position,results:[row.wins,row.losses,0],name:row.name,record:`${row.wins} W · ${row.losses} L`,
   stats:`${played} ${played===1?'match':'matches'} recorded`,
   form:d.moreResults?undefined:leagueForm(d.results,row.name),
   metric:{value:played?`${Math.round(100*row.wins/played)}%`:'—',label:'win rate'},
  })}).join('')
  return heading+'<p class="league-finder-context">Ranked by wins, then fewest losses. Only approved results count.</p>'+
   (d.playerStandings.length?finder+summaryHtml(rows.length,d.playerStandings.length,'players',false):
    competitionEmptyHtml({icon:'leagues',title:'No approved results yet',detail:'Standings appear after the first result is approved.',actions:query?clearAction('Clear filters'):''}))+
   (standings?'<ol class="competition-standings league-standings" role="list">'+standings+'</ol>':
    d.playerStandings.length?emptyHtml(d.playerStandings.length,'players'):'')
 }
 const heading='<h3 class="md-podium" tabindex="-1">'+(d.league.format==='individual'?'Player standings':'Team standings')+'</h3>'
 if(d.league.format==='individual')return heading+competitionEmptyHtml({icon:'leagues',title:'Review player results',detail:'This is an individual league. Open Results to review recorded player matches.'})
 if(!d.standingsAvailable||d.moreResults)return heading+competitionEmptyHtml({icon:'leagues',title:'Standings unavailable',detail:'Complete results are needed to show standings. Refresh or check with your league coordinator.'})
 const rows=filterLeagueStandings(d.standings,filters)
 const finder=competitionFiltersHtml('standings',finderHtml(true,filters,false),Number(Boolean(normalized(filters.query))))
 const standings=rows.map(({row:p,position})=>competitionStandingHtml({
  kind:'league',position,results:[p.wins,p.losses,p.ties],name:p.teamName,record:`${p.wins} W · ${p.losses} L · ${p.ties} T`,
  stats:`Courts ${p.lineWins}–${p.lineLosses}`,
  form:leagueForm(d.results,p.teamName),
  metric:{value:String(Number(p.points.toFixed(2))),label:'points'},
  actionAttributes:leagueTeamActionAttributes(d,p.teamName,'standings'),
 })).join('')
 return heading+'<p class="league-finder-context">League scoring applies to played matches. Tap a team to see its matches.</p>'+finder+summaryHtml(rows.length,d.standings.length,'teams',false)+(standings?'<ol class="competition-standings league-standings" role="list">'+standings+'</ol>':emptyHtml(d.standings.length,'teams',Boolean(normalized(filters.query))))
}
export function bindLeagueListFinder(host:HTMLElement,active:()=>boolean,apply:(filters:LeagueListFilters)=>void){
 host.querySelector<HTMLFormElement>('[data-league-list-finder]')?.addEventListener('submit',event=>{event.preventDefault();if(!active())return;const form=new FormData(event.currentTarget as HTMLFormElement),status=String(form.get('status')||'');apply({query:String(form.get('query')||'').slice(0,160).trim(),status:Object.hasOwn(statuses,status)?status:''})})
 host.querySelectorAll<HTMLButtonElement>('[data-league-list-clear]').forEach(button=>button.addEventListener('click',()=>{if(active()&&button.isConnected&&host.contains(button)&&!button.disabled)apply(emptyLeagueListFilters())}))
}
