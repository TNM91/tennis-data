import {esc} from './ui.js'
import {fromCourt,goalFor} from './player-insights.mjs'

function tripCard(trip,preview){
 if(!trip)return ''
 if(trip.unavailable)return '<p class="recapTrip">Team travel · No current checklist available.</p>'
 const title=preview?'Trip preview · Saved roster':'Team travel · Return'
 const count=trip.remaining?trip.remaining+' to check':trip.total?'Roster checked':'No return riders'
 const detail=trip.bus+' on bus · '+trip.pickup+' picked up'
 const link=preview?'View trip sheet':'Open return checks'
 return '<button type="button" class="recapTrip" data-dual="trip"><small>'+title+'</small><b>'+count+'</b>'+
  '<span>'+detail+'</span>'+(trip.unverified?'<span>'+trip.unverified+' need a departure check</span>':'')+
  (trip.review?'<span>Review lineup and travel roster</span>':'')+'<strong>'+link+' ›</strong></button>'
}

function resultRows(d,event,report){
 const stages={assigned:'Drill assigned',practiced:'Review practice',reviewed:'Reviewed'}
 return report.players.map((player,i)=>{
  const goal=report.preview?null:goalFor(d,player.id)
  const items=player.lines.map(({line,partner},j)=>{
   const text=line.format+' '+line.number+(partner?' with '+partner:'')
   const score=line.result+(line.games?' · '+line.games:'')
   const link=fromCourt(goal,event,line)?stages[goal.stage]:'Player follow-up'
   const label='<span>'+esc(text)+'</span><b>'+esc(score)+'</b>'
   return report.preview?'<div class="recapLine">'+label+'</div>':
    '<button type="button" class="recapLine" data-dual="player" data-person="'+i+'" data-result="'+j+'">'+
    label+'<strong>'+link+' ›</strong></button>'
  }).join('')
  return '<details class="recapPerson"><summary><b>'+esc(player.name)+'</b><span>'+player.won+'W · '+player.lost+'L</span></summary>'+items+'</details>'
 }).join('')
}

export function recapMarkup(d,event,report,selected,blocked){
 const {total,side,preview,formats,players,checked,season,trip,priorities}=report
 const stat=(label,value)=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>'
 const title=(side?'JV':'Varsity')+(preview?' · Rehearsal':' · Final')
 const hero='<div class="resultHero"><small>'+title+'</small><h3 role="status">'+total.label+' · '+total.score+'</h3>'+
  '<p>'+esc(event.title)+'</p>'+(season?'<p class="seasonResult">Season · '+season.won+'W · '+season.lost+'L · '+season.tied+'T</p>':'')+
  '<dl>'+formats.map(f=>stat(f.format,f.score)).join('')+stat('Check-ins',checked+' / '+players.length)+'</dl></div>'
 const results='<div class="recapPlayers"><h4>Player results</h4>'+resultRows(d,event,report)+'</div>'
 let practice=''
 if(selected){
  const {pick,drill}=selected
  const choices=priorities.length<2?'':'<div class="planSettings">'+priorities.map((option,i)=>
   '<button type="button" data-dual="priority" data-index="'+i+'" aria-pressed="'+(selected===option)+'">'+
   (i?'Singles':'Doubles')+'</button>').join('')+'</div>'
  practice='<section class="practiceFocus recapPractice"><small>Next practice · '+drill.minutes+' min</small>'+choices+
   '<h3>'+esc(drill.title)+'</h3><p>'+esc(pick.reason)+'</p><p>'+esc(pick.players.map(m=>m.display).join(' · '))+'</p>'+
   (preview?'':blocked?'<p>'+esc(blocked)+'</p>':'<button type="button" data-dual="practice">Review practice plan</button>')+'</section>'
 }
 return '<section class="dualRecap coachRecap" tabindex="-1" aria-label="Coach recap">'+hero+tripCard(trip,preview)+results+'</section>'+practice
}
