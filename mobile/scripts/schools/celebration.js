import {banner,esc} from './ui.js'
import {coachOnly,panel,select,action} from './program-shell.js'
import {playerSessions} from './courtside.js'
import {playerInsights} from './player-insights.mjs'
import {recordLabel,seasonStats} from './season-stats.mjs'
import {seasonView} from './match-season.mjs'

export function honors(d,id){
 if(!coachOnly(d)&&!(d.me.role==='athlete'&&d.me.id===id))return []
 return [
  ...playerSessions(d,id).flat().filter(r=>r.honor).map(r=>({honor:r.honor,body:'Practice award'})),
  ...d.records.filter(r=>r.kind==='Award'&&r.student===id),
  ...d.championships.filter(r=>r.student===id),
  ...d.letters.rows.filter(r=>r.student===id&&r.at).map(()=>({honor:'Varsity letter',body:d.season}))
 ]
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
 const tabs={team:'Team report',player:'Player summary',...(awards.length?{award:'Award certificate'}:{})}
 host.innerHTML=select('keepsake','Season collection',tabs,'team')+
  '<div class="reportPlayer">'+select('recipient','Player',roster.map(m=>m.display),0)+'</div>'+
  '<div class="reportAward">'+select('honorIndex','Award',awards.map(a=>a.name+' · '+a.honor),0)+'</div>'+
  '<div class="sheetStack"></div>'+(window.parent===window?action('print','Print / Save PDF'):'<p>Take a screenshot or print from the standalone demo.</p>')
 const find=q=>host.querySelector(q)
 function draw(){
  const type=find('[name=keepsake]').value
  const player=roster[+find('[name=recipient]').value]
  const award=awards[+find('[name=honorIndex]').value]
  find('.reportPlayer').hidden=type!=='player'
  find('.reportAward').hidden=type!=='award'
  const content=type==='award'?'<small>Presented to</small><h2>'+esc(award.name)+'</h2><h3>'+esc(award.honor)+'</h3><p>'+esc(d.season)+'</p>':
   type==='player'?playerPage(view(player),player):
   '<small>Season in review</small><h2>'+esc(d.profile.mascot||'Team tennis')+'</h2>'+seasonLine('Varsity',d.matchDay.stats)+seasonLine('JV',junior.matchDay.stats)+
    '<h3>Team honors</h3><p>'+esc(d.trophies.map(t=>t.honor).join(' · ')||'No team awards yet')+'</p><p>'+awards.length+' total award'+(awards.length===1?'':'s')+' · '+letters+' varsity letter'+(letters===1?'':'s')+'</p>'
  const artwork=type==='award'?'<div class="seasonArtwork"><b>Season<br>honors</b></div>':''
  find('.sheetStack').innerHTML='<section class="seasonPaper paper-'+type+'"><div></div>'+artwork+'<div class="seasonContent">'+content+'</div><footer>'+esc(d.school)+' · '+esc(d.season)+'</footer></section>'
  banner(find('.seasonPaper').firstChild,d,d.profile)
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
