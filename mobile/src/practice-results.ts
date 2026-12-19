import type {PracticeCourt} from './practice-rotations'
import {html} from './html'
export type Score={a:number;b:number}
export type ScoreEdit={round:number;court:number}&(Score|{clear:true})
export type Results={scores:Record<string,Score>;attendance:{present:number;absent:number;unmarked:number}}
export function summarize(rounds:PracticeCourt[][],scores:Results['scores']){
 const people=new Map<string,{name:string;wins:number;losses:number;ties:number;points:number;diff:number}>()
 const pairs=new Map<string,{names:string;played:number;wins:number}>()
 let played=0
 rounds.forEach((group,r)=>group.forEach(c=>{
  const score=scores[(r+1)+'-'+c.number]
  if(!score||![2,4].includes(c.players.length))return
  played++
  const half=c.players.length/2
  for(const i of [0,1]){
   const diff=(score.a-score.b)*(i?-1:1)
   const side=c.players.slice(i*half,(i+1)*half)
   for(const p of side){
    const row=people.get(p.id)??{name:p.name,wins:0,losses:0,ties:0,points:0,diff:0}
    if(diff>0){row.wins++;row.points+=2}else if(diff===0){row.ties++;row.points++}else row.losses++
    row.diff+=diff
    people.set(p.id,row)
   }
   if(half===2){
    const key=side.map(p=>p.id).sort().join(':')
    const pair=pairs.get(key)??{names:side.map(p=>p.name).join(' & '),played:0,wins:0}
    pair.played++;if(diff>0)pair.wins++
    pairs.set(key,pair)
   }
  }
 }))
 return {played,pairs:[...pairs.values()],rows:[...people.values()].sort((a,b)=>b.points-a.points||b.diff-a.diff||a.name.localeCompare(b.name))}
}
export function recap(rounds:PracticeCourt[][],results:Results,finished:boolean){
 const {scores,attendance}=results
 const {played,rows,pairs}=summarize(rounds,scores)
 const total=attendance.present+attendance.absent
 const eligible=rounds.flat().filter(c=>[2,4].includes(c.players.length)).length
 const tight=rounds.flatMap((group,r)=>group.map(c=>scores[(r+1)+'-'+c.number])).filter(s=>s&&Math.abs(s.a-s.b)<=1).length
 return `<section class="practice-recap ${finished?'tiq-team-report':''}">
  <div class="${finished?'tiq-record-art':''}"><p class="stat-eyebrow">Captain only · Practice</p>
  <h2>${finished?'Practice recap':'Round scores'}</h2></div>
  <div class="recap-stats"><div><b>${rounds.length}</b>Rounds</div><div><b>${played}</b>Scored</div><div><b>${total?attendance.present:'—'}</b>Present</div></div>
  ${finished&&eligible?`<div class="tiq-score-coverage"><div class="tiq-games"><b>Scores logged</b><span>${played} of ${eligible}</span></div>
   <progress aria-label="Scores logged" max="${eligible}" value="${played}"></progress>
   <small>${played<eligible?'Open a round below to add missing scores.':tight?tight+' decided by one game or tied.':'Every scoring court is complete.'}</small></div>`:''}
  <p>${total?attendance.absent+' absent · '+attendance.unmarked+' unmarked':'Attendance not marked'} · Scores don’t affect TiQ.</p>
  ${played?`<details data-standings><summary>Standings</summary>
   <p>Win 2 pts · Tie 1 pt · Loss 0 pts. Game difference breaks ties.</p>
   ${rows.map(row=>`<div class="recap-row"><strong>${html(row.name)}</strong><b>${row.points} pts</b><small>${row.wins}W · ${row.losses}L · ${row.ties}T · Games ${row.diff>0?'+':''}${row.diff}</small></div>`).join('')}
  </details>`:''}
  ${pairs.length?`<details><summary>Doubles partnerships</summary>${pairs.map(pair=>`<div class="recap-row"><strong>${html(pair.names)}</strong><small>${pair.wins} won · ${pair.played} played</small></div>`).join('')}</details>`:''}
  ${rounds.map((group,r)=>`<details ${r===rounds.length-1?'open':''}><summary>Round ${r+1}</summary>
   ${group.map(c=>{
    const key=(r+1)+'-'+c.number,score=scores[key],names=c.players.map(p=>html(p.name))
    if(![2,4].includes(names.length))return '<p>Court '+c.number+' · Rotation · Unscored</p>'
    const n=names.length/2
    return `<div class="practice-result"><strong>Court ${c.number}</strong>
     <div class="recap-row"><span>${names.slice(0,n).join(' &amp; ')}</span><b>${score?.a??'–'}</b></div>
     <div class="recap-row"><span>${names.slice(n).join(' &amp; ')}</span><b>${score?.b??'–'}</b></div>
     <button class="secondary" data-game="${key}">${score?'Edit':'Add'} score</button></div>`
   }).join('')}</details>`).join('')}
 </section>`
}
export function gameEditor(c:PracticeCourt,round:number,score?:Score){
 const n=c.players.length/2
 return `<form class="practice-recap" data-game-form><p class="stat-eyebrow">Round ${round} · Court ${c.number}</p>
 <h2>Games won</h2><p>Enter games for each side. Ties are allowed.</p>
 ${(['a','b'] as const).map((field,i)=>`<label>${c.players.slice(i*n,(i+1)*n).map(p=>html(p.name)).join(' &amp; ')}
 <input required name="${field}" inputmode="numeric" pattern="[0-9]{1,2}" maxlength="2" value="${score?.[field]??''}" placeholder="–"></label>`).join('')}
 <output></output><button type="submit">Save score</button>
 ${score?'<button type="button" class="secondary" data-clear-score>Remove score</button>':''}</form>`
}
