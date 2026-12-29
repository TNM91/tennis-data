import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import {getWeeklyLevelUpPlanWeekStart} from '../../lib/level-up/weekly-plan'
import {trainingContextLabel} from '../../lib/level-up/training-context'
import {fullSessionScores} from './drill-progress'
import type {TrainingSession} from './level-up-data'
import {trainingContexts} from './level-up-model'
import {html} from './match-details'

type Score=ReturnType<typeof fullSessionScores>[number]
const gain=(s:Score)=>s.before===undefined?0:(s.after-s.before)/s.attempts
const label=(s:Score)=>new Date(s.time).toLocaleDateString('en-US',{month:'short',day:'numeric'})

// Use the same chronological comparisons as the weekly highlight. Rank a setup
// once, by its largest improvement in accuracy. A first score never earns a rank.
export function weeklyLeaderboard(owner:string,history:TrainingSession[],now:Date){
 const monday=getWeeklyLevelUpPlanWeekStart(now)
 const groups=new Map<string,Score[]>()
 for(const score of fullSessionScores(owner,history,now)){
  const group=groups.get(score.key)
  if(group)group.push(score)
  else groups.set(score.key,[score])
 }
 const entries=Array.from(groups.values()).flatMap(scores=>{
  const latest=scores[scores.length-1]
  if(latest.day<monday)return []
  const week=scores.filter(s=>s.day>=monday)
  const peak=week.reduce((a,b)=>gain(a)>gain(b)?a:b)
  const improvement=Math.max(0,gain(peak))
  const best=Math.max(...scores.map(s=>s.after))
  const record=week.some(s=>s.best)
  return [{latest,peak,improvement,best,record,recent:scores.slice(-3)}]
 }).sort((a,b)=>b.improvement-a.improvement||b.peak.time-a.peak.time||a.latest.key.localeCompare(b.latest.key))
 let rank=0
 const rows=entries.map((item,index)=>{
  if(item.improvement>0&&item.improvement!==entries[index-1]?.improvement)rank=index+1
  return {...item,rank:item.improvement>0?rank:null}
 })
 return {rows,limited:history.length>=80}
}

type Entry=ReturnType<typeof weeklyLeaderboard>['rows'][number]
function leaderboardRow(entry:Entry,open:boolean,limited:boolean){
 const {latest,peak,best,rank,record,recent}=entry
 const {card,attempts,context,version,after}=latest
 const action='week-pick-rank-'+card.id+'-'+version+'-'+context
 const target=after===attempts?'Repeat a perfect '+attempts+'/'+attempts+'.':'Aim for '+(after+1)+'/'+attempts+'. '+card.cue
 const canRepeat=trainingContexts(card).some(c=>c===context)&&
  !(context==='alone'&&card.playbook?.versions.find(v=>v.id===version)?.requiresPartner)
 const badge=limited?'Best in last 80':record?'Personal best':recent.length===1?'First score':after===best?'Best matched':'Best so far'
 const sameDay=recent.some((s,i)=>s.day===recent[i-1]?.day)
 const results=recent.map(s=>{
  const stamp=label(s)+(sameDay?' · '+new Date(s.time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):'')
  return `<div class="rank-reading"><time datetime="${new Date(s.time).toISOString()}">${html(stamp)}</time>
    <progress aria-hidden="true" max="${attempts}" value="${s.after}"></progress><b>${s.after}/${attempts}</b></div>`
 }).join('')
 return `<details class="rank-entry" ${open?'open':''}>
  <summary>
   ${rank?`<b class="rank-place" data-rank="${rank}">#${rank}</b>`:''}
   <span class="rank-name"><strong>${html(card.title)}</strong>
   <small>${html(latest.mode)} · ${html(trainingContextLabel(context))}</small>
   <span class="rank-value">${rank&&peak.before!==undefined?`${peak.before}/${attempts} → ${peak.after}/${attempts} <b>+${peak.after-peak.before}</b>`:`${after}/${attempts}`}</span>
   ${rank&&peak!==latest?`<small>Biggest gain · ${html(label(peak))}</small>`:''}</span>
  </summary>
  <div class="rank-body">
   <small>${html(card.playbook!.countLabel)} · ${recent.length===1?'First session':'Recent scores'}</small>
   ${results}
   <p class="rank-best">${badge} · ${best}/${attempts}</p>
   ${canRepeat?`<p>${html(target)}</p>
    <button type="button" data-progress-control="${html(action)}" data-card="${html(card.id)}" data-history-version="${version}"
     data-repeat-setting="${html(context)}" data-skill-cue="${html(target)}">Repeat ${html(card.title)}</button>`:''}
  </div>
 </details>`
}

export function weeklyLeaderboardHtml(owner:string,history:TrainingSession[],now:Date){
 const {rows,limited}=weeklyLeaderboard(owner,history,now)
 const starter=LEVEL_UP_CARDS.find(c=>c.id==='wall-rally-rhythm')
 const ranked=rows.some(item=>item.rank)
 return `<details class="week-leaderboard">
  <summary>
   <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
    <path d="M4 26V15h8v11m8 0V19h8v7M2 26h28"/><path d="M12 26V7h8v19" fill="currentColor"/>
   </svg>
   <span>My leaderboard<small>Private · This week</small></span>
  </summary>
  <div data-week-matches hidden></div>
  ${rows.length?`<p>${ranked?'Biggest gains in accuracy come first.':'Beat your last full score to earn a rank.'} Each score compares with your previous full session on the same setup.</p>
   ${limited?'<p>All bests and ranks use your latest 80 saved sessions.</p>':''}
   ${rows.map((entry,i)=>leaderboardRow(entry,i===0,limited)).join('')}`:
   `<p>Log every round of a drill to set a score. Repeat it with the same setup to see your progress.</p>
   ${starter?`<button type="button" data-progress-control="week-pick-rank-start" data-card="${starter.id}" data-history-version="control" data-repeat-setting="alone">Try ${html(starter.title)}</button>`:''}`}
 </details>`
}

// Restore the original setup even if a new score reordered the leaderboard.
export function reopenLeaderboard(root:HTMLElement,key:string){
 const panel=root.querySelector<HTMLDetailsElement>('.week-leaderboard')
 if(!panel)return
 panel.open=true
 const button=Array.from(panel.querySelectorAll<HTMLButtonElement>('button')).find(b=>b.dataset.progressControl===key)
 for(const entry of panel.querySelectorAll<HTMLDetailsElement>('.rank-entry'))entry.open=!!button&&entry.contains(button)
 const focus=button??panel.querySelector('summary')!
 focus.focus({preventScroll:true})
 focus.scrollIntoView({block:'center'})
}
