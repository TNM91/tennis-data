import type {OfficeDetail} from '../../lib/native-league-office-contract'
import {Clipboard} from '@capacitor/clipboard'
import {leagueFixtureHtml,leagueResultHtml} from './league-match-finder'
import {html} from './match-details'
import {openLeagueEvidenceDialog,restoreLeagueEvidenceFocus} from './league-evidence-dialog'
import {competitionHistoryNavigationHtml,competitionHistorySectionHtml} from './competition-history'

export type LeagueTeamSelection={name:string;source:'standings'|'participants'}
export function leagueTeamAvailable(d:OfficeDetail,team:LeagueTeamSelection){
 if(d.league.format!=='team'||!team.name)return false
 return team.source==='standings'?d.standingsAvailable&&!d.moreResults&&d.standings.filter(s=>s.teamName===team.name).length===1:d.participants.filter(p=>p.name===team.name&&p.status==='active').length===1
}
export function leagueTeamActionAttributes(d:OfficeDetail,name:string,source:LeagueTeamSelection['source']){
 return leagueTeamAvailable(d,{name,source})?`data-league-team-name="${html(name)}" data-league-team-source="${source}"`:''
}
export function leagueTeamOpenHtml(d:OfficeDetail,name:string,source:LeagueTeamSelection['source']){
 const attributes=leagueTeamActionAttributes(d,name,source)
 return attributes?`<button type="button" class="secondary league-team-open" ${attributes}>View matches<span class="sr-only"> for ${html(name)}</span><span aria-hidden="true">↗</span></button>`:''
}
export function leagueTeamRecords(d:OfficeDetail,name:string){
 return {fixtures:d.fixtures.filter(r=>r.a===name||r.b===name).sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.id.localeCompare(b.id)),results:d.results.filter(r=>r.a===name||r.b===name).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id))}
}
export function leagueTeamDetailHtml(d:OfficeDetail,team:LeagueTeamSelection){
 if(!leagueTeamAvailable(d,team))return '<h3 tabindex="-1">Team unavailable</h3><p>This team entry is no longer available in the loaded '+(team.source==='standings'?'standings':'approved entries')+'. Return to the league to review current records.</p>'
 const standings=d.standingsAvailable&&!d.moreResults?d.standings.filter(s=>s.teamName===team.name):[],standing=standings.length===1?standings[0]:null,records=leagueTeamRecords(d,team.name)
 const schedule=competitionHistorySectionHtml('schedule','Scheduled dates',records.fixtures.length,records.fixtures.map(f=>leagueFixtureHtml(f)).join(''),'No scheduled dates for this exact team name in the loaded records.')
 const results=competitionHistorySectionHtml('results','Recorded team results',records.results.length,records.results.map(r=>leagueResultHtml(r,true)).join(''),'No results for this exact team name in the loaded records.')
 return '<div class="league-team-heading"><small>Team season</small><h3 tabindex="-1">'+html(team.name)+'</h3>'+(standing?'<dl class="competition-season-summary" aria-label="Saved team standings">'+[[standing.wins+'–'+standing.losses+'–'+standing.ties,'Team W–L–T'],[standing.lineWins+'–'+standing.lineLosses,'Courts W–L'],[String(Number(standing.points.toFixed(2))),'Points']].map(([value,label],index)=>'<div'+(index===0?' class="season-summary-record"':'')+'><dt>'+html(label)+'</dt><dd>'+html(value)+'</dd></div>').join('')+'</dl><p>Season record from the league standings.</p>':'<p>A complete standings record is not available for this team.</p>')+'</div><p class="league-team-context">Matches recorded under this exact team name. Individual court scores stay inside each team result.</p><p class="league-team-context">Schedule times · '+html(d.league.timeZone)+'. Proposed and cancelled dates keep their recorded status.</p>'+(d.moreFixtures||d.moreResults?'<p class="league-team-context">'+(d.moreFixtures?'Schedule is limited to the latest 100 saved dates. ':'')+(d.moreResults?'Results and courts are a limited sample. ':'')+'Some matches may be missing.</p>':'')+competitionHistoryNavigationHtml('league',records.fixtures.length,records.results.length)+schedule+results
}
export function bindLeagueTeamActions(host:HTMLElement,d:OfficeDetail,active:()=>boolean,open:(team:LeagueTeamSelection,trigger:HTMLButtonElement)=>void){
 host.querySelectorAll<HTMLButtonElement>('[data-league-team-name]').forEach(button=>{button.onclick=()=>{
  if(!active())return;const source=button.dataset.leagueTeamSource;if(source!=='standings'&&source!=='participants')return
  const team:LeagueTeamSelection={name:button.dataset.leagueTeamName||'',source};if(leagueTeamAvailable(d,team))open(team,button)
 }})
}
export function restoreLeagueTeamFocus(host:HTMLElement,team:LeagueTeamSelection,scroll:number){
 const button=[...host.querySelectorAll<HTMLElement>('[data-league-team-name]')].find(b=>b.dataset.leagueTeamName===team.name&&b.dataset.leagueTeamSource===team.source)
 const target=button||host.querySelector<HTMLElement>('h3,h2');restoreLeagueEvidenceFocus(host,target,scroll)
}
export function openLeagueTeamEvidence(initial:OfficeDetail,selection:LeagueTeamSelection,current:()=>boolean,refresh:(valid:()=>boolean)=>Promise<OfficeDetail>,onClose:()=>void,backLabel:string){
 const team={...selection}
 return openLeagueEvidenceDialog(initial,current,refresh,onClose,backLabel,{
  label:'Team season',noun:'team',format:'team',content:detail=>leagueTeamDetailHtml(detail,team),
  bind:(dialog,detail,active)=>{
   const heading=dialog.querySelector('.league-team-heading')
   const rows=detail.standings,index=rows.findIndex(row=>row.teamName===team.name)
   if(!heading||!leagueTeamAvailable(detail,{...team,source:'standings'})||index<0)return
   const row=rows[index]
   const panel=document.createElement('details')
   panel.className='season-scenario'
   panel.innerHTML=`<summary>Season snapshot</summary>
    <strong>Position ${index+1} of ${rows.length}</strong>
    ${rows.length>1?`<label>What if the top teams advance?
     <select aria-label="Teams advancing"><option value="">Choose a cutoff</option>
      ${rows.slice(1).map((_,i)=>'<option value="'+(i+1)+'">Top '+(i+1)+'</option>').join('')}
     </select></label><p aria-live="polite" data-projection></p>`:''}
    <button type="button" class="secondary">Copy season recap</button><p role="status"></p>`
   heading.after(panel)
   const select=panel.querySelector('select')
   if(select)select.onchange=()=>{
    const cutoff=Number(select.value),position=index+1,distance=Math.abs(position-cutoff)
    const outlook=position===cutoff?'At the cutoff':position<cutoff?'Inside the top '+cutoff:
     distance+' place'+(distance===1?'':'s')+' below the cutoff'
    panel.querySelector('[data-projection]')!.textContent=cutoff?outlook+' · Based on current standings only. League rules determine qualification.':''
   }
   const copy=panel.querySelector('button')!
   copy.onclick=async()=>{
    if(!active()||!panel.isConnected||copy.disabled)return
    copy.disabled=true
    const status=panel.querySelector('[role=status]')!
    const text=[(detail.league.testMode?'Sample · ':'')+detail.league.name,team.name+' · #'+(index+1)+' of '+rows.length,
     row.wins+'W '+row.losses+'L '+row.ties+'T · Courts '+row.lineWins+'–'+row.lineLosses,
     Number(row.points.toFixed(2))+' points · TenAceIQ'].join('\n')
    try{await Clipboard.write({string:text});status.textContent='Season recap copied.'}
    catch{status.textContent='Couldn’t copy the recap. Try again.'}
    finally{copy.disabled=false}
   }
  }
 })
}
