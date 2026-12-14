import type {SupabaseClient} from '@supabase/supabase-js'
import type {ScenarioSend} from './captain-scenarios-data'
import type {TournamentSnapshot,TournamentSummary,TournamentDetail,TournamentMatch,TournamentStanding} from '../../lib/native-tournaments-contract'
import {formatTournamentEventDate,formatTournamentEventTime} from '../../lib/tournament-event-presentation'
import {tennisMatchScoreText} from '../../lib/tennis-match-result'
import {loadTournaments} from './tournaments-data'
import {firstPartyBuild} from './build-scope'
import {bindCompetitionSearch,competitionDirectoryHtml,focusCompetitionSearchResults} from './competition-directory'
import {competitionEntryActionHtml} from './competition-entry-action'
import {competitionMatchFilterEmptyHtml} from './competition-filters'
import {bindCompetitionHistory,captureCompetitionHistory,competitionHistoryNavigationHtml,competitionHistorySectionHtml,createCompetitionHistoryState,restoreCompetitionHistory} from './competition-history'
import {competitionScheduleReturnButton,bindCompetitionScheduleJumps,competitionMatchGroupsHtml,competitionOpponentsHtml,competitionOutcomeHtml,competitionScheduleClock,competitionScheduleHtml,competitionScheduleJumpButton,competitionScheduleJumpHtml,focusCalendarCompetitionMatch,focusCompetitionMatch} from './competition-match-card'
import {openTournamentEntry} from './tournament-entry-view'
import {openTournamentDraft} from './tournament-draft'
import {html} from './match-details'
import {bindTournamentStandingsFinder,emptyTournamentStandingFilters,tournamentStandingsHtml,type TournamentStandingFilters} from './tournament-standings-finder'
import {restoreLeagueEvidenceFocus as restoreListFocus} from './league-evidence-dialog'
import {tournamentDrawRoundsHtml,emptyTournamentMatchFilters,filterTournamentMatches,tournamentMatchFiltersHtml,tournamentViewMatches,tournamentEntrantMatches,tournamentCourtLabel,tournamentDrawRoundLabel,tournamentScheduleDay,tournamentScheduleTime,type TournamentMatchFilters,type TournamentMatchView} from './tournament-match-filters'
import {competitionEmptyHtml,competitionLoadNoticeHtml} from './competition-feedback'
import {knockoutMatchConnections,tournamentKnockoutFocusHtml,tournamentKnockoutMatchRenderer} from './tournament-knockout-draw'
import {tournamentStageDrawHtml} from './tournament-stage-draw'
import {competitionProgressHtml} from './competition-progress'
type View='home'|'draw'|'schedule'|'results'|'standings'
type Entrant=Pick<TournamentStanding,'name'|'group'>
const status=(t:TournamentSummary)=>t.status==='open'&&t.registrationClosed?'Registration closed':({open:'Registration open',scheduled:'Scheduled',completed:'Completed'})[t.status]
export function tournamentCardsHtml(tournaments:TournamentSummary[],event?:TournamentSummary){
 const division=Boolean(event)
 if(!tournaments.length)return competitionEmptyHtml({icon:'tournaments',heading:'h3',title:'No public '+(division?'divisions':'tournaments')+' found',detail:division?'The organizer has not published a division yet. Refresh to check for updates.':'Published tournaments will appear here. Search by name or refresh to check again.'})
 return '<div class="competition-cards">'+tournaments.map((t,i)=>{
  const deadline=!division&&t.status==='open'&&!t.registrationClosed?t.details.registrationClosesOn:undefined
  const date=event&&(!t.date||t.date===event.date)?'':formatTournamentEventDate(t.date,true)
  const venue=event?(t.location===event.location?'':t.location):(t.location||'Venue to be confirmed')
  return `<article class="competition-card${division?' tournament-division-card':''}">
   <div class="competition-card-meta"><span>${html(t.isEvent?'Tournament event':t.formatLabel)}</span><span class="competition-state" data-state="${t.registrationClosed?'closed':html(t.status)}">${html(status(t))}</span></div>
   <h3>${html(t.name)}</h3>
   <div class="competition-card-details">
    ${deadline?`<p class="tournament-card-deadline">Enter by <time datetime="${html(deadline)}">${html(formatTournamentEventDate(deadline,true))}</time></p>`:''}
    ${division?`<p class="tournament-division-entry">${t.entrantType==='teams'?'Team entry':'Individual entry'}</p>`:''}
    ${date?`<p>${html(date)}</p>`:''}${venue?`<p>${html(venue)}</p>`:''}
   </div>
   <button type="button" class="secondary" data-tournament-${division?'division':'open'}="${i}">${division?'Open division':'Open tournament'}<span class="sr-only"> ${html(t.name)}</span><span class="app-tool-arrow" aria-hidden="true">›</span></button>
  </article>`
 }).join('')+'</div>'
}
function matchHtml(m:TournamentMatch,view:TournamentMatchView|'preview'='results') {
 const court=tournamentCourtLabel(m.court)
 const outcome=m.winner?competitionOutcomeHtml('Winner',m.winner,tennisMatchScoreText(m.score,m.outcome)||undefined,m.outcome):''
 if(view==='schedule')return `<article class="competition-fixture tournament-match-card competition-schedule-match" data-competition-schedule-match="${html(m.id)}">
  ${competitionScheduleHtml('',formatTournamentEventTime(m.time),court||'Court not published','Court')}
  <div class="fixture-heading">
   <p class="competition-date">${html(tournamentDrawRoundLabel(m))}</p>
   ${m.winner?'':'<span class="competition-status">Awaiting result</span>'}
  </div>
  ${competitionOpponentsHtml(m.a,m.b,'h5')}${outcome}
 </article>`
 const schedule=competitionScheduleHtml(m.date?formatTournamentEventDate(m.date,true):'',m.time?formatTournamentEventTime(m.time):'',court||(view==='draw'||view==='preview'?'Court not published':''),'Court')
 if(view==='draw')return `<article class="competition-fixture tournament-match-card tournament-draw-match" data-competition-draw-match="${html(m.id)}">
  ${competitionOpponentsHtml(m.a,m.b,'h5')}${schedule}${outcome}${tournamentViewMatches([m],'schedule').length?competitionScheduleJumpHtml(m.id,`${m.a} vs ${m.b} · ${tournamentDrawRoundLabel(m)}`,'View match'):''}
 </article>`
 if(view==='results'&&m.winner)return `<article class="competition-fixture tournament-match-card tournament-result-card" data-result-outcome="${html(m.outcome||'played')}" data-competition-history-result="${html(m.id)}">
  <div class="tournament-result-heading"><span>${html(tournamentDrawRoundLabel(m))}</span><span class="tournament-result-state">${m.outcome==='walkover'?'Walkover':m.outcome==='retirement'?'Retirement':'Played'}</span></div>
  ${competitionOpponentsHtml(m.a,m.b)}
  ${outcome}${schedule}
 </article>`
 return `<article class="competition-fixture tournament-match-card">
  <div class="fixture-heading">
   <p class="competition-date">${html(m.label)}</p>
   ${m.winner?'':'<span class="competition-status">Awaiting result</span>'}
  </div>
  ${schedule}
  ${outcome}
  ${competitionOpponentsHtml(m.a,m.b)}
  ${view==='preview'?competitionScheduleJumpHtml(m.id,`${m.a} vs ${m.b}, ${formatTournamentEventDate(m.date,true)}`):''}
 </article>`
}
export function tournamentEntrantDetailHtml(d:TournamentDetail,entrant:Entrant){
 const s=d.active&&!d.drawNotice?d.standings.find(s=>s.name===entrant.name&&s.group===entrant.group):null
 if(!s)return '<h3 tabindex="-1">Entry unavailable</h3><p>This standings entry is no longer published. Return to standings to see the current draw.</p>'
 const rows=tournamentEntrantMatches(d.matches,s.name),pending=rows.filter(m=>!m.winner),results=rows.filter(m=>m.winner)
 const schedule=competitionHistorySectionHtml('schedule','Awaiting results',pending.length,pending.map(match=>matchHtml(match)).join(''),'No outstanding matches are published for this entrant.')
 const recorded=competitionHistorySectionHtml('results','Recorded results',results.length,results.map(match=>matchHtml(match)).join(''),'No results have been recorded for this entrant.')
 return '<div class="tournament-entrant-heading"><small>'+html(s.group?'Standings · '+s.group:'Standings record')+'</small><h3 tabindex="-1">'+html(s.name)+'</h3><dl class="competition-season-summary" aria-label="Published entrant standings">'+[[s.wins+'–'+s.losses,'Match W–L'],[s.played?s.winPct+'%':'—','Win rate'],[(s.gameDiff>0?'+':'')+s.gameDiff,'Game difference']].map(([value,label],index)=>'<div'+(index===0?' class="season-summary-record"':'')+'><dt>'+html(String(label))+'</dt><dd>'+html(String(value))+'</dd></div>').join('')+'</dl><p>'+s.gamesWon+'–'+s.gamesLost+' ordinary set games. Match-tiebreak points are excluded.</p></div>'+competitionHistoryNavigationHtml('tournament',pending.length,results.length)+'<p class="league-finder-context">'+html(s.group?'Group record above. Published matches below include later rounds in this division.':'Published matches in this division.')+'</p><p class="tournament-entrant-timezone">Published times · '+html(d.active?.details.timeZone||'Time zone not published')+'</p>'+schedule+recorded
}
export function tournamentDetailHtml(d:TournamentDetail,view:View,filters:TournamentMatchFilters=emptyTournamentMatchFilters(),standingFilters:TournamentStandingFilters=emptyTournamentStandingFilters(),drawFocusId=''){
 const t=d.active||d.root,e=t.details
 if(!d.active)return '<h3 tabindex="-1">Divisions</h3>'+tournamentCardsHtml(d.divisions,d.root)+(d.moreDivisions?'<p class="rating-context">Showing the first 20 public divisions.</p>':'')
 if(view==='draw'&&drawFocusId)return tournamentKnockoutFocusHtml(d,drawFocusId)
 if(view==='home'&&d.drawNotice)return '<h3 tabindex="-1">'+html(t.formatLabel)+'</h3>'+competitionEmptyHtml({icon:'tournaments',title:'Draw details unavailable',detail:d.drawNotice})
 if(view==='home'){
  const zone=e.timeZone||d.root.details.timeZone
  const now=competitionScheduleClock(zone||'UTC')
  const next=t.status==='completed'?undefined:tournamentViewMatches(d.matches,'schedule')
   .find(match=>{
    const day=tournamentScheduleDay(match),time=tournamentScheduleTime(match.time)
    return !match.winner&&Boolean(time||match.court)&&(day>now.day||day===now.day&&(!zone||!time||time>=now.time))
   })
  const preview=next?`<h4>Coming up</h4><p class="league-finder-context">${zone?`Times use ${html(zone)}.`:'Time zone not published.'}</p>${matchHtml(next,'preview')}`:''
  return '<h3 tabindex="-1">'+html(t.formatLabel)+'</h3><div class="competition-metrics">'+[[d.entrants,'Entrants'],[d.matches.length,'Matches'],[d.matches.filter(m=>m.winner).length,'Results']].map(([n,label])=>'<div><strong>'+n+'</strong><span>'+label+'</span></div>').join('')+'</div>'+preview+'<p>'+html(e.formatSummary||'Follow the published draw, scheduled courts and recorded results.')+'</p>'+(t.registrationClosed?'<p>Registration has closed.</p>':'')+(e.registrationClosesOn?'<p>Registration deadline: '+html(formatTournamentEventDate(e.registrationClosesOn,true))+'</p>':'')+(e.venueName?'<p>'+html(e.venueName)+'</p>':'')+(e.venueAddress?'<p>'+html(e.venueAddress)+'</p>':'')+(e.directorName?'<p>Tournament director: '+html(e.directorName)+'</p>':'')
 }
 if(d.drawNotice)return '<h3 tabindex="-1">Draw details</h3>'+competitionEmptyHtml({icon:'tournaments',title:'Draw details unavailable',detail:d.drawNotice})
 if(view==='standings')return tournamentStandingsHtml(d,standingFilters)
 const matches=filterTournamentMatches(d.matches,view,filters),total=tournamentViewMatches(d.matches,view).length
 const knockout=view==='draw'&&t.format==='single_elimination'
 const stages=view==='draw'&&['round_robin','group_playoffs'].includes(t.format)
 const renderMatch=knockout?tournamentKnockoutMatchRenderer(d.matches,e.timeZone||d.root.details.timeZone||''):(match:TournamentMatch)=>matchHtml(match,view)
 const cards=stages?tournamentStageDrawHtml(d,matches):view==='results'?matches.map(match=>matchHtml(match)).join(''):competitionMatchGroupsHtml(matches,
  view==='schedule'?tournamentScheduleDay:tournamentDrawRoundLabel,
  view==='schedule'?formatTournamentEventDate:label=>label,
  renderMatch,
 )
 const empty=total?competitionMatchFilterEmptyHtml(view)
  : competitionEmptyHtml({icon:view==='schedule'?'calendar':'tournaments',title:{draw:'The draw has not been published.',schedule:'Court assignments have not been published.',results:'No results have been recorded.'}[view],detail:view==='results'?'Recorded results will appear here after matches are completed. Check Schedule for published matches.':'The organizer will publish these details when they are ready. Check Overview for event information.',actions:`<button type="button" class="secondary" data-tournament-view="${view==='results'?'schedule':'home'}">${view==='results'?'View schedule':'Event overview'}</button>`})
 return '<h3 tabindex="-1">'+({draw:'Draw',schedule:'Schedule',results:'Results'})[view]+'</h3>'+(view==='schedule'?'<p class="league-finder-context">Published court assignments · '+html(e.timeZone||'Time zone not published')+'. Check the desk for live court calls.</p>':'')+(stages?competitionProgressHtml(t.format==='round_robin'?'Round-robin progress':'Groups & playoffs',d.matches.filter(match=>!!match.winner).length,d.matches.length):'')+(total?(view==='draw'?tournamentDrawRoundsHtml(d.matches,filters.round,knockout||stages):'')+tournamentMatchFiltersHtml(d.matches,view,filters,matches.length>0)+'<p class="tournament-filter-status" tabindex="-1" role="status" data-tournament-filter-status>'+matches.length+' of '+total+' '+(total===1?'match':'matches')+' · selected division</p>':'')+(matches.length?cards:empty)

}
export function openTournaments(client:SupabaseClient,owner:string,current:()=>boolean,onClose:()=>void,send?:ScenarioSend,trigger?:HTMLElement,backLabel='← Competitions',initialTournament='',calendarEntry?:{divisionId?:string;matchId?:string}){
 const previous=trigger||(document.activeElement instanceof HTMLElement?document.activeElement:null),dialog=document.createElement('dialog')
 dialog.className='captain-lineup-dialog competitions-dialog tournaments-dialog';dialog.setAttribute('aria-label','Tournaments')
 let child:ReturnType<typeof openTournamentEntry>|ReturnType<typeof openTournamentDraft>|null=null
 let disposed=false,version=0,busy=false,query='',selected=/^[a-zA-Z0-9_-]{1,80}$/.test(initialTournament)?initialTournament:'',division=calendarEntry?.divisionId??'',view:View=calendarEntry?'draw':'home',snapshot:TournamentSnapshot|null=null,notice='',filters=emptyTournamentMatchFilters(),entrant:Entrant|null=null,standingsScroll=0,standingFilters=emptyTournamentStandingFilters()
 let tournamentListScroll:number|null=null,divisionListScroll=0
 let calendarMatchId=calendarEntry?.matchId
 let showFullSchedule=false
 let drawFiltersOpen:boolean|null=null
 let matchReturn:{id:string;view:'home'|'draw';scroll:number}|null=null
 let entrantHistory=createCompetitionHistoryState()
 const expandedDrawMatches=new Set<string>()
 const drawTrail:{sourceId:string;targetId:string;scroll:number;expanded:string[]}[]=[]
 const rememberDrawDetails=()=>{if(view==='draw')dialog.querySelectorAll<HTMLDetailsElement>('[data-bracket-details]').forEach(details=>{const id=details.dataset.bracketDetails!;if(details.open)expandedDrawMatches.add(id);else expandedDrawMatches.delete(id)})}
 const active=()=>!disposed&&current()
 const dispose=()=>{if(disposed)return;disposed=true;version++;child?.dispose();child=null;snapshot=null;document.removeEventListener('visibilitychange',hidden);dialog.remove();onClose();if(current()&&previous?.isConnected)previous.focus({preventScroll:true})}
 const hidden=()=>{if(document.visibilityState==='hidden')dispose()}
 const focus=()=>(dialog.querySelector<HTMLElement>('[data-tournament-content] h3')||dialog.querySelector<HTMLElement>('h2'))?.focus({preventScroll:true})
 const returnToStandings=()=>{const previousEntrant=entrant;entrant=null;view='standings';render();const i=snapshot?.detail?.standings.findIndex(s=>s.name===previousEntrant?.name&&s.group===previousEntrant?.group)??-1,target=dialog.querySelector<HTMLElement>('[data-tournament-entrant="'+i+'"]')||dialog.querySelector<HTMLElement>('[data-tournament-content] h3');restoreListFocus(dialog,target,standingsScroll)}
 const back=()=>{
  if(!active()){dispose();return true}
  if(child?.isOpen())return child.back()
  if(entrant){returnToStandings();return true}
  if(matchReturn&&view==='schedule')return returnToMatchSource()
  if(view==='draw'&&drawTrail.length)return returnToDrawSource()
  if(calendarEntry){dispose();return true}
  if(!selected){dispose();return true}
  const returning=division?{id:division,scroll:divisionListScroll}:tournamentListScroll===null?undefined:{id:selected,scroll:tournamentListScroll}
  if(division)division=''
  else{selected='';tournamentListScroll=null}
  view='home';filters=emptyTournamentMatchFilters();standingFilters=emptyTournamentStandingFilters();showFullSchedule=false;matchReturn=null;drawFiltersOpen=null
  expandedDrawMatches.clear()
  drawTrail.length=0
  void load(returning)
  return true
 }
 function returnToDrawSource(root=false){
  if(!active()||child?.isOpen()||view!=='draw'||!drawTrail.length)return false
  const returning=root?drawTrail[0]:drawTrail[drawTrail.length-1]
  if(busy){version++;busy=false;snapshot=null;notice='Refresh to load the current tournament details.'}
  if(root)drawTrail.length=0;else drawTrail.pop()
  expandedDrawMatches.clear()
  const detail=snapshot?.detail,ids=detail?.active&&!detail.drawNotice?new Set(detail.active.format==='single_elimination'?detail.matches.map(match=>match.id):[]):null
  for(const id of returning.expanded)if(!ids||ids.has(id))expandedDrawMatches.add(id)
  view='draw';render()
  const opener=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-bracket-jump-target]')).find(button=>button.dataset.bracketJumpSource===returning.sourceId&&button.dataset.bracketJumpTarget===returning.targetId)
  const target=opener??dialog.querySelector<HTMLElement>('[data-bracket-path-heading],[data-tournament-content] h3,[data-tournament-notice]')
  restoreListFocus(dialog,target,returning.scroll)
  return true
 }
 function focusDrawTarget(){
  const target=dialog.querySelector<HTMLElement>('[data-bracket-focused] .competition-opponents')??dialog.querySelector<HTMLElement>('[data-bracket-path-heading],[data-tournament-notice]')
  if(target){target.tabIndex=-1;restoreListFocus(dialog,target,0)}else focus()
 }
 function returnToMatchSource(){
  if(!active()||child?.isOpen()||!matchReturn)return false
  const returning=matchReturn
  if(busy){version++;busy=false;snapshot=null;notice='Refresh to load the current tournament details.'}
  matchReturn=null;showFullSchedule=false;view=returning.view;render()
  const opener=competitionScheduleJumpButton(dialog,returning.id)??dialog.querySelector<HTMLElement>('[data-tournament-content] h3,[data-tournament-notice]')
  restoreListFocus(dialog,opener,returning.scroll)
  return true
 }
 function focusOpenedMatch(){
  if(!active()||!matchReturn||view!=='schedule')return false
  const label=matchReturn.view==='draw'?'Back to draw':'Back to overview'
  if(focusCompetitionMatch(dialog,matchReturn.id,()=>{returnToMatchSource()},label))return true
  const host=dialog.querySelector('[data-tournament-content]')
  if(!host)return false
  const notice=document.createElement('p');notice.tabIndex=-1;notice.setAttribute('role','status');notice.dataset.tournamentMatchMissing='';notice.textContent='This match is no longer in the published schedule.'
  const back=competitionScheduleReturnButton(label,()=>{returnToMatchSource()})
  host.prepend(notice,back);notice.focus({preventScroll:true});notice.scrollIntoView({block:'nearest'})
  return true
 }
 const render=()=>{
  if(!active())return
  const d=snapshot?.detail,t=d?.active||d?.root
  const entryAvailable=!!d?.active&&(!firstPartyBuild||d.entryAvailable===true)
  const noMatches=Boolean(query)&&snapshot?.tournaments.length===0
  const compactDetail=!!selected&&view!=='home'&&!entrant
  const drawFocused=view==='draw'&&drawTrail.length>0&&!entrant
  const stageDraw=view==='draw'&&!entrant&&!!d?.active&&['round_robin','group_playoffs'].includes(d.active.format)
  const drawContext=d?.root.name&&d.root.name!==t?.name?[d.root.name,t?.name].filter(Boolean).join(' · '):t?.name||'Tournament'
  const stageContext=stageDraw?'<div class="tournament-entrant-context tournament-bracket-context tournament-stage-context">'+(d?.root.name&&d.root.name!==t?.name?'<p>'+html(d.root.name)+'</p>':'')+'<h2 tabindex="-1">'+html(t?.name||'Tournament')+'</h2></div>':''
  if(d&&matchReturn&&view==='schedule')showFullSchedule=!filterTournamentMatches(d.matches,'schedule',filters).some(match=>match.id===matchReturn!.id)
  const matchFilters=view==='schedule'&&showFullSchedule?emptyTournamentMatchFilters():filters
  const toolbar=`<header class="competition-header${entrant?' competition-history-toolbar':compactDetail?' competition-header-compact':''}">
   <button type="button" class="secondary" data-tournament-back>${html(entrant?'← Standings':view==='draw'&&drawTrail.length?(drawTrail.length===1?'← Draw':'← Previous match'):calendarEntry?'Back to calendar':division?'← Event':selected?'← Tournaments':backLabel)}</button>
   ${entryAvailable&&compactDetail?competitionEntryActionHtml('tournament',true):''}
   <button type="button" class="secondary" data-tournament-refresh aria-label="Refresh tournaments" ${busy?'disabled':''}>Refresh</button>
  </header>`
  dialog.innerHTML=toolbar+(stageDraw?stageContext:entrant||drawFocused?'<p class="tournament-entrant-context'+(drawFocused?' tournament-bracket-context':'')+'">'+html(drawFocused?drawContext:t?.name||'Tournament')+'</p>':selected?'<div class="competition-hero'+(compactDetail?' competition-hero-compact':'')+'"><small>'+html(t?(t.isEvent?'TiQ tournament event':t.entrantType==='teams'?'TiQ team tournament':'TiQ player tournament'):'TiQ tournaments')+'</small><h2 tabindex="-1">'+html(t?.name||'Tournaments')+'</h2>'+(t?'<p>'+html([formatTournamentEventDate(t.date,true),t.location,status(t)].filter(Boolean).join(' · '))+'</p>':'')+'</div>':'')+
   (!selected?competitionDirectoryHtml('tournament',query,busy,{count:snapshot?.tournaments.length,controls:firstPartyBuild?'<button type="button" class="secondary competition-entry-open" data-tournament-draft-open '+(busy?'disabled':'')+'>Tournament Desk</button>':''})+(snapshot&&!noMatches?tournamentCardsHtml(snapshot.tournaments)+(snapshot.more?'<p>Showing up to 20 recently updated tournaments. Search by name to narrow the list.</p>':''):''):
   d?(d.active&&!entrant?'<nav class="competition-tabs" aria-label="Tournament views">'+(['home','draw','schedule','results',...(d.standings.length?['standings']:[])] as View[]).map(v=>'<button type="button" class="secondary" data-tournament-view="'+v+'" aria-pressed="'+(view===v)+'">'+({home:'Overview',draw:'Draw',schedule:'Schedule',results:'Results',standings:'Standings'})[v]+'</button>').join('')+'</nav>'+(entryAvailable&&!compactDetail?competitionEntryActionHtml('tournament'):''):'')+'<div data-tournament-content>'+(entrant?tournamentEntrantDetailHtml(d,entrant):tournamentDetailHtml(d,view,matchFilters,standingFilters,view==='draw'?drawTrail.at(-1)?.targetId:''))+'</div>':'')+
   competitionLoadNoticeHtml('tournament',notice,busy)+(snapshot?'<p class="competition-checked">Checked '+html(new Date(snapshot.checkedAt).toLocaleString())+' · refresh for changes.</p>':'')
  dialog.querySelector('[data-tournament-entry]')?.addEventListener('click',e=>{if(!active()||busy||entrant||!snapshot?.detail?.active||child?.isOpen())return;const detail=snapshot.detail;child=openTournamentEntry(client,owner,active,detail.root.isEvent?detail.root.id:'',detail.active!.id,()=>{child=null},send,e.currentTarget instanceof HTMLElement?e.currentTarget:undefined,{allowCalendar:!calendarEntry})})
  const draftOpener=dialog.querySelector<HTMLButtonElement>('[data-tournament-draft-open]')
  if(draftOpener)draftOpener.onclick=()=>{
   if(!active()||busy||child?.isOpen())return
   child=openTournamentDraft(client,owner,active,()=>{child=null},draftOpener,send,id=>{
    tournamentListScroll=dialog.scrollTop
    selected=id;view='home';drawTrail.length=0;expandedDrawMatches.clear();dialog.scrollTop=0
    void load()
   })
  }
  dialog.querySelector('[data-tournament-back]')?.addEventListener('click',back)
  dialog.querySelectorAll<HTMLButtonElement>('[data-tournament-refresh],[data-tournament-retry]').forEach(button=>button.addEventListener('click',()=>{if(active()&&!busy&&!child?.isOpen()&&button.isConnected&&dialog.contains(button)&&!button.disabled)void load()}))
  bindCompetitionSearch(dialog,value=>{query=value;void load(undefined,true)})
  dialog.querySelectorAll<HTMLButtonElement>('[data-tournament-open]').forEach(b=>{b.onclick=()=>{
   const tournament=snapshot?.tournaments[Number(b.dataset.tournamentOpen)]
   if(!tournament)return
   tournamentListScroll=dialog.scrollTop
   selected=tournament.id;view='home';filters=emptyTournamentMatchFilters();standingFilters=emptyTournamentStandingFilters();drawFiltersOpen=null
   expandedDrawMatches.clear()
   drawTrail.length=0
   dialog.scrollTop=0
   void load()
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-tournament-division]').forEach(b=>{b.onclick=()=>{
   const entry=snapshot?.detail?.divisions[Number(b.dataset.tournamentDivision)]
   if(!entry)return
   divisionListScroll=dialog.scrollTop
   division=entry.id;view='home';filters=emptyTournamentMatchFilters();standingFilters=emptyTournamentStandingFilters();drawFiltersOpen=null
   expandedDrawMatches.clear()
   drawTrail.length=0
   dialog.scrollTop=0
   void load()
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-tournament-entrant]').forEach(b=>{b.onclick=()=>{if(!active()||busy)return;const s=snapshot?.detail?.standings[Number(b.dataset.tournamentEntrant)];if(!s||snapshot?.detail?.drawNotice)return;standingsScroll=dialog.scrollTop;entrant={name:s.name,group:s.group};entrantHistory=createCompetitionHistoryState();render();dialog.scrollTop=0;focus()}})
  bindTournamentStandingsFinder(dialog,()=>active()&&!busy&&!entrant&&view==='standings'&&!!snapshot?.detail?.active,next=>{standingFilters=next;render();dialog.querySelector<HTMLElement>('[data-tournament-standings-status]')?.focus()})
  bindCompetitionHistory(dialog,()=>active()&&!busy&&!!entrant,focus,entrantHistory)
  const applyMatchFilters=(form?:FormData)=>{
   if(!active()||busy||!snapshot?.detail?.active)return
   rememberDrawDetails()
   drawTrail.length=0
   showFullSchedule=false;matchReturn=null
   if(!form&&view==='draw')drawFiltersOpen=null
   filters={...filters,query:String(form?.get('player')||'').slice(0,160).trim()}
   if(view==='schedule'){
    filters.day=String(form?.get('day')||'')
    filters.court=String(form?.get('court')||'')
   }
   if(view==='draw')filters.round=String(form?.get('round')||'').slice(0,500)
   render()
   dialog.querySelector<HTMLElement>('[data-tournament-filter-status]')?.focus()
  }
  dialog.querySelector<HTMLFormElement>('.tournament-match-filters')?.addEventListener('submit',e=>{e.preventDefault();applyMatchFilters(new FormData(e.currentTarget as HTMLFormElement))})
  dialog.querySelector('[data-competition-clear-match-filters]')?.addEventListener('click',()=>applyMatchFilters())
  const drawFilters=view==='draw'?dialog.querySelector<HTMLDetailsElement>('.draw-filters'):null
  if(drawFilters){
   if(drawFiltersOpen!==null)drawFilters.open=drawFiltersOpen
   drawFilters.addEventListener('toggle',()=>{if(active()&&view==='draw'&&drawFilters.isConnected&&dialog.contains(drawFilters))drawFiltersOpen=drawFilters.open})
  }
  dialog.querySelectorAll<HTMLDetailsElement>('[data-bracket-details]').forEach(details=>{
   details.open=expandedDrawMatches.has(details.dataset.bracketDetails!)
   details.addEventListener('toggle',()=>{if(active()&&!busy&&view==='draw'&&details.isConnected&&dialog.contains(details))rememberDrawDetails()})
  })
  dialog.querySelector('[data-bracket-path-root]')?.addEventListener('click',event=>{if(!busy&&dialog.contains(event.currentTarget as Node))returnToDrawSource(true)})
  dialog.querySelectorAll<HTMLButtonElement>('[data-bracket-jump-target]').forEach(button=>{button.onclick=()=>{
   if(!active()||busy||child?.isOpen()||entrant||view!=='draw'||!button.isConnected||!dialog.contains(button)||button.disabled||d!==snapshot?.detail||d?.active?.format!=='single_elimination'||d.drawNotice)return
   const source=d.matches.find(match=>match.id===button.dataset.bracketJumpSource),targetId=button.dataset.bracketJumpTarget!
   if(!source)return
   const path=knockoutMatchConnections(source,d.matches)
   if(path.next?.match.id!==targetId&&!path.feeders.some(row=>row.match.id===targetId))return
   if(drawTrail.at(-1)?.sourceId===targetId){returnToDrawSource();return}
   rememberDrawDetails();drawTrail.push({sourceId:source.id,targetId,scroll:dialog.scrollTop,expanded:[...expandedDrawMatches]});expandedDrawMatches.add(targetId)
   render();focusDrawTarget()
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-tournament-round]').forEach(button=>{button.onclick=()=>{
   if(!active()||busy||child?.isOpen()||entrant||view!=='draw'||!dialog.contains(button)||!d?.active)return
   const round=button.dataset.tournamentRound!
   if(round&&!d.matches.some(match=>tournamentDrawRoundLabel(match)===round))return
   const scroll=dialog.scrollTop,form=dialog.querySelector<HTMLFormElement>('.tournament-match-filters')
   drawFiltersOpen=false
   const values=form?new FormData(form):new FormData();values.set('round',round)
   applyMatchFilters(values)
   const selected=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-tournament-round]')).find(item=>item.dataset.tournamentRound===round)
   restoreListFocus(dialog,selected??dialog.querySelector('[data-tournament-filter-status]'),scroll)
   selected?.scrollIntoView({block:'nearest',inline:'nearest'})
  }})
  dialog.querySelectorAll<HTMLButtonElement>('[data-tournament-view]').forEach(b=>{b.onclick=()=>{
   if(view==='draw'&&drawTrail.length&&b.dataset.tournamentView==='draw'){returnToDrawSource(true);return}
   rememberDrawDetails()
   drawTrail.length=0
   showFullSchedule=false;matchReturn=null
   view=b.dataset.tournamentView as View
   render();focus()
  }})
  if(d)bindCompetitionScheduleJumps(dialog,(id,trigger)=>{
   if(!active()||busy||child?.isOpen()||(view!=='home'&&view!=='draw')||entrant||!dialog.contains(trigger)||trigger.disabled||!tournamentViewMatches(d.matches,'schedule').some(match=>match.id===id))return
   rememberDrawDetails()
   matchReturn={id,view,scroll:dialog.scrollTop}
   showFullSchedule=!filterTournamentMatches(d.matches,'schedule',filters).some(match=>match.id===id)
   view='schedule'
   render()
   if(!focusOpenedMatch())focus()
  })
 }
 const load=async(returning?:{id:string;scroll:number},fromSearch=false)=>{if(!active())return;rememberDrawDetails();if(entrant)captureCompetitionHistory(dialog,entrantHistory);const attempt=++version;busy=true;snapshot=null;notice='Loading published tournaments…';render()
  try{const result=await loadTournaments(client,owner,()=>active()&&version===attempt,query,selected,division,send);if(active()&&version===attempt){snapshot=result;notice='';if(result.detail?.active&&!result.detail.drawNotice){const ids=new Set(['single_elimination','round_robin','group_playoffs'].includes(result.detail.active.format)?result.detail.matches.map(match=>match.id):[]);for(const id of expandedDrawMatches)if(!ids.has(id))expandedDrawMatches.delete(id)}}}
  catch{if(active()&&version===attempt)notice='Couldn’t load these tournaments. Refresh to try again.'}
  finally{if(active()&&version===attempt){
   busy=false;render()
   const cards=selected?snapshot?.detail?.divisions:snapshot?.tournaments
   const index=returning?cards?.findIndex(card=>card.id===returning.id)??-1:-1
   const action=selected?'data-tournament-division':'data-tournament-open'
   const opener=index>=0?dialog.querySelector<HTMLElement>('['+action+'="'+index+'"]'):null
   if(notice)dialog.querySelector<HTMLElement>('[data-tournament-notice]')?.focus()
   else if(entrant&&restoreCompetitionHistory(dialog,entrantHistory,focus)){/* Restore the current entrant's successful history view. */}
   else if(matchReturn&&view==='schedule')focusOpenedMatch()
   else if(view==='draw'&&drawTrail.length)focusDrawTarget()
   else if(opener&&returning)restoreListFocus(dialog,opener,returning.scroll)
   else if(calendarMatchId&&view==='draw'){
    focusCalendarCompetitionMatch(dialog,calendarMatchId,dialog.querySelector('[data-tournament-content] h3'),back)
    calendarMatchId=undefined
   }
   else if(!fromSearch||!focusCompetitionSearchResults(dialog))focus()
  }}
 }
 dialog.oncancel=e=>{e.preventDefault();back()};document.addEventListener('visibilitychange',hidden);document.body.append(dialog);dialog.showModal();void load()
 return {dispose,isOpen:()=>!disposed,back}
}
