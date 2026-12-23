import {banner,esc,signPaper} from './ui.js'
import {coachOnly,panel,select,action} from './program-shell.js'
import {playerSessions,playerMedals,squadMedals} from './courtside.js'
import {playerInsights} from './player-insights.mjs'
import {recordLabel,seasonStats} from './season-stats.mjs'
import {seasonView} from './match-season.mjs'

export function honors(d,id){
 if(!coachOnly(d)&&!(d.me.role==='athlete'&&d.me.id===id))return []
 return [
  ...playerSessions(d,id).flatMap((session,i)=>session.filter(r=>r.honor).map(r=>({honor:r.honor,body:'Practice award',practice:i+1}))),
  ...playerMedals(d,id).filter(m=>m.practice).sort((a,b)=>b.practice-a.practice),
  ...d.records.filter(r=>r.kind==='Award'&&r.student===id),
  ...d.championships.filter(r=>r.student===id),
  ...d.letters.rows.filter(r=>r.student===id&&r.at).map(r=>({honor:'Varsity letter',body:d.season,at:r.at}))
 ]
}
const emblems={
 target:'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l9-9m-4 1v3h3',
 progress:'M3 19h18M4 15l5-6 4 4 7-9m-6 0h6v6',
 regular:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4m-8 8 3 3 5-6'
}
function medalIcon(key){
 return '<span class="medalEmblem" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+emblems[key]+'"/></svg></span>'
}
export function medalRow(m,readonly=false){
 const content=medalIcon(m.key)+'<span><b>'+esc(m.honor)+'</b><span>'+esc(m.player?m.player.display:m.body)+'</span></span>'
 if(m.player&&!readonly)return '<button type="button" data-medalist="'+esc(m.player.id)+'" data-medal="'+m.key+'" class="medalRow earnedMedal">'+content+'</button>'
 return '<div class="medalRow'+(m.practice?' earnedMedal':'')+'">'+content+'<small>'+(m.practice?'Earned':'Next up')+'</small></div>'
}
export function trophyCase(d){
 const coach=coachOnly(d)
 if(!coach&&d.me.role!=='athlete')return ''
 const medals=coach?squadMedals(d):playerMedals(d,d.me.id)
 const count=medals.filter(m=>m.practice).length
 const label=coach?count+(count===1?' medal earned':' medals earned'):count+' of '+medals.length+' earned'
 const rows=medals.map(m=>medalRow(m))
 return '<section class="practiceMedals" aria-label="Practice medals"><div class="medalHero"><small>'+(coach?'Team':'My')+' trophy case</small>'+
  '<h3>Practice medals</h3><b>'+label+'</b></div>'+
  (rows.slice(0,3).join('')||'<p>Finish practice to recognize goals reached, improvement and consistent practice.</p>')+
  (rows.length>3?'<details><summary>More medals · '+(rows.length-3)+'</summary>'+rows.slice(3).join('')+'</details>':'')+'</section>'
}
export function formStrip(stats){
 if(!stats.recent.length)return '<p>No final results yet.</p>'
 return '<div class="playerForm"><span>Recent form</span>'+[...stats.recent].reverse().map(r=>'<span class="'+(r.win?'formWin':'formLoss')+'" aria-label="'+esc(r.dual+' · '+r.format+(r.win?' won':' lost'))+'">'+(r.win?'W':'L')+'</span>').join('')+'</div>'
}
function seasonLine(label,stats){
 const n=stats.won+stats.lost+stats.tied
 return '<div class="seasonLine"><b>'+label+'</b><strong>'+(n?stats.won+'W · '+stats.lost+'L · '+stats.tied+'T':'No finals')+'</strong></div>'+
  (n?'<p>'+stats.for+' / '+(stats.for+stats.against)+' courts won</p><progress value="'+stats.for+'" max="'+(stats.for+stats.against)+'" aria-label="'+label+' courts won"></progress>':'')
}
function playerPage(d,m){
 const stats=seasonStats(d,m.id)
 const {trends}=playerInsights(d,m.id,playerSessions(d,m.id))
 const gains=trends.filter(t=>t.direction==='Improved')
 const earned=honors(d,m.id)
 return '<small>Player season</small><h2>'+esc(m.display)+'</h2><div class="seasonLine"><b>Singles</b><strong>'+recordLabel(stats.singles)+'</strong></div>'+
  '<div class="seasonLine"><b>Doubles</b><strong>'+recordLabel(stats.doubles)+'</strong></div>'+formStrip(stats)+
  (gains.length?'<h3>Skills improved</h3>'+gains.slice(0,4).map(t=>'<p>'+esc(t.title)+' · '+esc(t.levels[t.now])+'</p>').join(''):'')+
  (earned.length?'<h3>Recognition</h3><p>'+esc(earned.map(a=>a.honor).join(' · '))+'</p>':'')
}
export function celebrate(d,jv=[]){
 if(!coachOnly(d))return
 const host=panel('Season celebration')
 const junior=seasonView({...d,roster:jv},1)
 const roster=[...d.roster,...jv]
 const letters=d.letters.rows.filter(r=>r.at).length
 const view=m=>jv.includes(m)?junior:d
 const awards=[...d.trophies.map(t=>({name:d.me.squad,honor:t.honor})),
  ...roster.flatMap(m=>honors(d,m.id).map(a=>({name:m.display,honor:a.honor})))]
 const tabs={team:'Team report',player:'Player summary',...(awards.length?{award:'Award certificate'}:{}),...(d.trophies.length?{banner:'Team honors banner'}:{})}
 host.innerHTML=select('keepsake','Season collection',tabs,'team')+
  '<div class="reportPlayer">'+select('recipient','Player',roster.map(m=>m.display),0)+'</div>'+
  '<div class="reportAward">'+select('honorIndex','Award',awards.map(a=>a.name+' · '+a.honor),0)+'</div>'+
  '<div class="reportHonor">'+select('teamHonor','Team achievement',d.trophies.map(t=>t.honor),0)+'</div>'+
  '<div class="sheetStack"></div>'+(window.parent===window?action('print','Print / Save PDF'):'<p>Take a screenshot or print from the standalone demo.</p>')
 const find=q=>host.querySelector(q)
 function draw(){
  const type=find('[name=keepsake]').value
  const player=roster[+find('[name=recipient]').value]
  const award=awards[+find('[name=honorIndex]').value]
  find('.reportPlayer').hidden=type!=='player'
  find('.reportAward').hidden=type!=='award'
  find('.reportHonor').hidden=type!=='banner'||d.trophies.length<2
  const content=type==='banner'?'<div class="honorsPennant"><small>'+esc(d.profile.mascot||d.school)+'</small><h2>'+esc(d.trophies[+find('[name=teamHonor]').value].honor)+'</h2><span>'+esc(d.season)+' · '+esc(d.me.squad)+'</span></div>':
   type==='award'?'<small>Presented to</small><h2>'+esc(award.name)+'</h2><h3>'+esc(award.honor)+'</h3><p>'+esc(d.season)+'</p>':
   type==='player'?playerPage(view(player),player):
   '<small>Season in review</small><h2>'+esc(d.profile.mascot||'Team tennis')+'</h2>'+seasonLine('Varsity',d.matchDay.stats)+seasonLine('JV',junior.matchDay.stats)+
    '<h3>Team honors</h3><p>'+esc(d.trophies.map(t=>t.honor).join(' · ')||'No team awards yet')+'</p><p>'+awards.length+' total award'+(awards.length===1?'':'s')+' · '+letters+' varsity letter'+(letters===1?'':'s')+'</p>'
  const artwork=type==='award'?'<div class="seasonArtwork"><b>Season<br>honors</b></div>':''
  find('.sheetStack').innerHTML='<section class="seasonPaper paper-'+type+'"><div></div>'+artwork+'<div class="seasonContent">'+content+'</div><footer>'+esc(d.school)+' · '+esc(d.season)+'</footer></section>'
  banner(find('.seasonPaper').firstChild,d,d.profile)
  signPaper(find('.seasonPaper'))
  find('.school small').textContent='School tennis'
  find('.school p').textContent=d.season
 }
 host.onchange=draw
 if(find('button'))find('button').onclick=()=>{
  host.closest('dialog').classList.add('printSheets')
  window.print()
 }
 draw()
}
