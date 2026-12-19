import type {PracticeSeason} from '../../lib/practice-season'
import {html} from './html'

export function captainWeek(today:string,previous:boolean){
 const day=new Date(today+'T12:00:00Z')
 const offset=(day.getUTCDay()+6)%7
 const shift=(n:number)=>new Date(day.getTime()+n*86400000).toISOString().slice(0,10)
 return {start:shift(-offset-(previous?7:0)),end:previous?shift(-offset-1):today}
}

export function captainWeeklyReport(r:PracticeSeason,controls=''){
 if(!r.count)return '<p role="status">No practice records this week. Mark attendance or save a score to start your report.</p>'
 const present=r.players.filter(p=>p.present>0)
 const repeat=present.filter(p=>p.present>1).length
 const mix=r.mix?.find(p=>p.played===0)
 const emerging=r.pairs.filter(p=>p.played===1)
 const repeated=r.pairs.filter(p=>p.played>=2&&p.total>0)
 const best=[...repeated].sort((a,b)=>b.won/b.total-a.won/a.total||b.played-a.played)[0]
 const priority=r.suggested?
  `Pair ${html(r.suggested.name)} for round 1. ${r.suggested.met?'They faced each other but didn’t partner in these rounds.':'They played one round together.'}`:
  !r.marked?'Mark attendance at your next practice to see how many players return.':
  !r.rounds?'Save one score per court to track how each pairing plays.':
  mix?`Pair ${html(mix.name)} for one round. They played ${mix.met===1?'one round':mix.met+' rounds'} as opponents and none as partners.`:
  emerging.length?`Give ${html(emerging[0].name)} another round together against different opponents.`:
  r.pairs.length?'Rotate one partner per court and compare the next round’s games won.':
  'Play a singles round starting each game at 30-all. Track how many close games each player wins.'
 return `<section class="tiq-form captain-week">
  <div class="tiq-form-label">Team participation</div>
  ${r.marked?`<div class="tiq-games"><strong>${present.length} player${present.length===1?'':'s'} attended</strong><b>${Math.round(100*r.present/r.marked)}%</b></div>
   <progress aria-label="Marked attendance" value="${r.present}" max="${r.marked}"></progress>
   <small>${r.present} present · ${r.marked-r.present} absent${r.count>1?' · '+repeat+' attended more than once':''}</small>`:'<small>Attendance hasn’t been marked.</small>'}
  <div class="tiq-games"><span>${r.count} practice${r.count===1?'':'s'}</span><span>${r.rounds} court score${r.rounds===1?'':'s'}</span></div>
  <small>Only marked attendance for linked players counts.</small>
  <div class="tiq-form-label">Next practice</div><div>${priority}</div>${controls}
 </section>
 ${r.pairs.length?`<h2>Partnerships</h2>
 ${best?`<aside class="lab-insight"><small>Pair to revisit</small><strong>${html(best.name)}</strong>
  <span>${Math.round(100*best.won/best.total)}% of games won across ${best.played} rounds. Try a new opponent to see how the pairing holds up.</span></aside>`:
  '<p>Play a second scored round together to compare returning pairs.</p>'}
 <p>Games won together</p>
 ${r.pairs.map(p=>`<div class="recap-row"><strong>${html(p.name)}</strong><b>${p.won}/${p.total}</b>
  ${p.total?`<progress aria-label="${html(p.name)} games won together" max="${p.total}" value="${p.won}"></progress>`:''}
  <small>${p.played===1?'One round together':p.played+' rounds together'} · ${p.wins}W ${p.losses}L ${p.ties}T</small></div>`).join('')}`:''}
 ${r.marked?`<details><summary>Attendance by player</summary>${r.players.filter(p=>p.marked).map(p=>`<div class="recap-row"><strong>${html(p.name)}</strong><b>${p.present}/${p.marked}</b></div>`).join('')}</details>`:''}`
}
