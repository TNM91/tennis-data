import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {weekTarget} from './week-dates'
import {getWeeklyLevelUpPlanWeekStart} from '../../lib/level-up/weekly-plan'
import {readScorecardPractice} from '../../lib/level-up/scorecard-practice'
import {goalChoices,practiceGoals,type GoalChoice} from './practice-goal'
import {LEVEL_UP_CARDS} from '../../lib/level-up/level-up-cards'
import type {LevelUpCard} from '../../lib/level-up/level-up-types'
import type {TrainingSession} from './level-up-data'
import {drillEvidence,newDrillPractice} from './drill-playbook'
import {html} from './match-details'
import {trainingContextLabel} from '../../lib/level-up/training-context'

export const drillHistoryKey=(row:TrainingSession)=>row.cardId||row.focusId
export function drillHistoryChoices(rows:TrainingSession[],selected=''){
 return LEVEL_UP_CARDS.filter(card=>card.id===selected||rows.some(row=>drillHistoryKey(row)===card.id))
  .map(card=>({card,count:rows.filter(row=>drillHistoryKey(row)===card.id).length}))
  .sort((a,b)=>a.card.title.localeCompare(b.card.title))
}
export function selectDrillHistory(rows:TrainingSession[],id:string){return id?rows.filter(row=>drillHistoryKey(row)===id):rows}

// Decode only the exact count block written by drillSessionNote. Keep unknown
// or inconsistent text in the original note rather than guessing its meaning.
export function readDrillEvidence(card:LevelUpCard,row:TrainingSession){
 return drillHistoryKey(row)===card.id?decodeDrillCounts(card,row.note):null
}
export function decodeDrillCounts(card:LevelUpCard,note:string){
 if(!card.playbook)return null
 const paragraphs=note.split('\n\n')
 const line=paragraphs[0].startsWith('Practice target: ')?paragraphs[1]:paragraphs[0]
 if(!line)return null
 const mode=card.playbook.versions.find(mode=>line.startsWith(`${mode.label} · ${card.playbook!.countLabel}: `))
 if(!mode)return null
 const practice=newDrillPractice(card,mode.id)!,prefix=`${mode.label} · ${card.playbook.countLabel}: `
 const counts=line.slice(prefix.length).split('. Total ')[0].split('; ')
 let clean=0,previous=0
 for(const token of counts){
  const match=/^R([1-9]\d*) (0|[1-9]\d*)\/([1-9]\d*)$/.exec(token)
  if(!match)return null
  const round=Number(match[1]),count=Number(match[2]),reps=Number(match[3])
  if(!Number.isSafeInteger(round)||!Number.isSafeInteger(count)||round<=previous||round>mode.rounds||count>mode.reps||reps!==mode.reps)return null
  practice.results[round-1]=String(count);clean+=count;previous=round
 }
 if(drillEvidence(card,practice)!==line)return null
 const attempts=counts.length*mode.reps
 return {counts:practice.results.map(value=>value===''?null:Number(value)),version:mode.id,label:mode.label,clean,attempts,recorded:counts.length,rounds:mode.rounds,percent:Math.round(clean/attempts*100)}
}
export function matchingDrillResults(rows:TrainingSession[],card:LevelUpCard){
 const sessions=selectDrillHistory(rows,card.id).slice().sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))
 const latest=sessions[0],reference=latest&&readDrillEvidence(card,latest)
 if(!reference)return []
 return sessions.flatMap(row=>{const result=readDrillEvidence(card,row);return result&&row.playerUserId===latest.playerUserId&&result.version===reference.version&&row.context===latest.context?[{row,result}]:[]})
}
export function recentDrillResults(rows:TrainingSession[],card:LevelUpCard){
 return matchingDrillResults(rows,card).slice(0,3)
}
function drillTrendHtml(card:LevelUpCard,results:ReturnType<typeof matchingDrillResults>,limited:boolean){
 const full=results.filter(({result})=>result.recorded===result.rounds)
 if(!full.length)return ''
 const best=full.reduce((a,b)=>a.result.clean>=b.result.clean?a:b)
 const acrossYears=new Date(full[0].row.completedAt).getFullYear()!==new Date(full[full.length-1].row.completedAt).getFullYear()
 const date=(row:TrainingSession)=>new Date(row.completedAt).toLocaleDateString('en-US',{month:'short',day:'numeric',...(acrossYears?{year:'2-digit'}:{})})
 const stamp=(row:TrainingSession)=>full.some(item=>item.row!==row&&localCalendarDate(new Date(item.row.completedAt))===localCalendarDate(new Date(row.completedAt)))
  ?date(row)+' · '+new Date(row.completedAt).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):date(row)
 const record=`<div class="drill-best"><span>${limited?'Best in loaded history':'Personal best'}</span><strong>${best.result.clean}/${best.result.attempts}</strong><span>${html(stamp(best.row))}</span></div>`
 const shown=full.slice(0,8).reverse()
 const version=full[0].result.version
 const focus=weekTarget(card.id,version==='pressure')
 const review=`<details class="drill-review"><summary>Session details</summary>
  <div aria-live="polite" aria-atomic="true">${shown.map(({row,result},i)=>{
   const blocks=row.note.split('\n\n')
   const target=blocks[0].startsWith('Practice target: ')?blocks.shift():null
   const note=blocks.slice(1).join('\n\n').trim()
   const reps=result.attempts/result.rounds
   return `<div data-round-review ${i===shown.length-1?'':'hidden'}>
    <strong>${html(stamp(row))} · ${html(card.playbook!.countLabel)}</strong>
    ${result.counts.map((count,j)=>`<div class="drill-split"><span>Round ${j+1}</span><meter min="0" max="${reps}" value="${count}" aria-hidden="true"></meter><b>${count}/${reps}</b></div>`).join('')}
    ${target?`<p>${html(target)}</p>`:''}
    ${note?`<strong>Your note</strong><p class="training-note">${html(note)}</p>`:''}
   </div>`
  }).join('')}</div>
  <button type="button" class="secondary" data-card="${html(card.id)}" data-history-version="${version}">Repeat drill</button>
  ${focus?`<div data-trend-book="${html(focus.target)}"><button type="button" class="secondary" data-recap-book aria-haspopup="dialog">Schedule drill</button><p role="status" data-week-receipt></p></div>`:''}
 </details>`
 if(full.length===1)return `<div class="drill-curve">${record}<p>Log another full session in this setting and mode to see your trend.</p>${review}</div>`
 const points=full.slice(0,8).reverse().map(({row,result},i,all)=>({
  x:8+284*i/(all.length-1),y:98-88*result.clean/result.attempts,row,result,
 }))
 const line=points.map(({x,y})=>x+','+y).join(' ')
 const last=points.length-1
 return `<div class="drill-curve" role="group" aria-label="Full session trend">
  ${record}
  <div class="drill-chart-title">Last ${points.length} full sessions</div>
  <svg viewBox="0 0 300 108" aria-hidden="true" focusable="false">
   <defs><linearGradient id="drill-chart-blue" x2="0" y2="1"><stop stop-color="#54bcff" stop-opacity=".52"/><stop offset="1" stop-color="#1255bb" stop-opacity=".07"/></linearGradient></defs>
   <path d="M8 10H292M8 54H292M8 98H292" stroke="#42638b" stroke-dasharray="4 4"/>
   <polygon points="8,98 ${line} 292,98" fill="url(#drill-chart-blue)"/>
   <polyline points="${line}" fill="none" stroke="#91d9ff" stroke-width="3" stroke-linejoin="round"/>
   ${points.map(({x,y},i)=>`<circle data-trend-dot cx="${x}" cy="${y}" r="5" class="${i===last?'current':''}"/>`).join('')}
  </svg>
  <div class="drill-axis"><span>${html(date(points[0].row))}</span><span>${html(date(points[last].row))}</span></div>
  <div class="drill-inspect">
   <button type="button" class="secondary" data-step="-1" aria-label="Previous session">‹</button>
   <div aria-live="polite" aria-atomic="true">${points.map(({row,result},i)=>{
    const diff=i?result.clean-points[i-1].result.clean:0
    const change=!i?'First shown':diff===0?'Same total':Math.abs(diff)+(diff>0?' more':' fewer')+' on target'
    return `<div data-trend-session ${i===last?'':'hidden'}><span>${html(stamp(row))}</span><strong>${result.clean}/${result.attempts}<b>${result.percent}%</b></strong><span>${change}</span></div>`
   }).join('')}</div>
   <button type="button" class="secondary" data-step="1" aria-label="Next session" aria-disabled="true">›</button>
  </div>
  ${review}
 </div>`
}

export function bindDrillTrend(host:HTMLElement){
 const chart=host.querySelector<HTMLElement>('.drill-curve[role=group]')
 if(!chart)return
 const dots=chart.querySelectorAll('[data-trend-dot]')
 const sessions=chart.querySelectorAll<HTMLElement>('[data-trend-session]')
 const reviews=chart.querySelectorAll<HTMLElement>('[data-round-review]')
 const steps=chart.querySelectorAll<HTMLButtonElement>('button[data-step]')
 let index=sessions.length-1
 const select=(next:number)=>{
  if(!chart.isConnected||next<0||next>=sessions.length||next===index)return
  reviews[index].hidden=true
  sessions[index].hidden=true
  dots[index].classList.remove('current')
  index=next
  reviews[index].hidden=false
  sessions[index].hidden=false
  dots[index].classList.add('current')
  steps.forEach(button=>button.setAttribute('aria-disabled',String(index+Number(button.dataset.step)<0||index+Number(button.dataset.step)>=sessions.length)))
 }
 steps.forEach(button=>button.onclick=()=>select(index+Number(button.dataset.step)))
 const plot=chart.querySelector('svg')!
 plot.onclick=event=>{
  const bounds=plot.getBoundingClientRect()
  if(!bounds.width)return
  select(Math.round(((event.clientX-bounds.left)*300/bounds.width-8)*(sessions.length-1)/284))
 }
}

export function drillHistoryControlsHtml(rows:TrainingSession[],selected:string){
 const choices=drillHistoryChoices(rows,selected)
 if(!choices.length)return ''
 return `<div class="training-history-filter"><label for="training-history-drill">Drill</label>
  <select id="training-history-drill" data-history-drill data-progress-control="history-drill" aria-describedby="training-history-filter-help">
   <option value="" ${selected?'':'selected'}>All drills</option>
   ${choices.map(({card,count})=>`<option value="${html(card.id)}" ${selected===card.id?'selected':''}>${html(card.title)} (${count})</option>`).join('')}
  </select><p id="training-history-filter-help">Choose a drill to compare your logged round results.</p>${selected&&rows.length===80?'<p>Filtered from your latest 80 saved sessions across all drills.</p>':''}</div>`
}
export function drillComparisonHtml(rows:TrainingSession[],selected:string){
 const card=LEVEL_UP_CARDS.find(card=>card.id===selected)
 if(!card||!selectDrillHistory(rows,selected).length)return ''
 const results=matchingDrillResults(rows,card)
 return `<section class="training-drill-comparison" aria-label="Recent round results">
  <h2>Recent round results</h2>
  ${results.length?`<p>${html(results[0].result.label)} · ${html(trainingContextLabel(results[0].row.context))}</p>
   ${drillTrendHtml(card,results,rows.length>=80)}
   <ol role="list">${results.slice(0,3).map(({row,result},index)=>`<li>
    <div class="training-round-result-head"><strong>${result.clean} / ${result.attempts} ${html(card.playbook!.countLabel.toLowerCase())}</strong><span>${result.percent}%</span></div>
    <svg class="training-round-result-track" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect width="100" height="6" rx="3"/><rect class="training-round-result-fill" width="${result.percent}" height="6" rx="3"/></svg>
    <p>${index===0?'Latest · ':''}<time datetime="${html(row.completedAt)}">${html(new Date(row.completedAt).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}))}</time> · ${result.recorded} of ${result.rounds} rounds logged</p>
   </li>`).join('')}</ol>
   <p>Up to three loaded sessions with the same version and training context. Conditions may differ; these counts do not change your TiQ rating.</p>`
  :`<p>${card.playbook?'Round results are not available for the latest session.':'This drill uses notes and self-rated proof.'} Your saved notes are below.</p>`}
 </section>`
}


const targets = new Map<string,[string,string]>([
 ['serve-target-call',['Keep the same bounce routine and call your target before the toss.','If your routine stayed steady, call wide, body or T at 30–40.']],
 ['return-depth-lane',['Choose one deep lane and recover after every return.','If you recovered on balance, keep your lane and vary the serve pace.']],
 ['crosscourt-consistency',['Stay on one diagonal and leave room inside the sideline.','If you held your lane, have your partner vary the depth.']],
 ['volley-ready-split',['Split as the feeder hits and keep the volley compact.','If your contact stayed compact, ask for feeds to either side.']],
 ['doubles-return-first-move',['Call the lane and recover together after the return.','If you covered the next ball together, vary serve pace but keep the same receiver.']],
])

function recentForm(current:TrainingSession,history:TrainingSession[],card:LevelUpCard,latest:DrillCounts){
 if(latest.recorded!==latest.rounds)return null
 const scores=[latest],seen=new Set([current.id])
 const earlier=history.filter(row=>Date.parse(row.completedAt)<Date.parse(current.completedAt)&&drillHistoryKey(row)===card.id)
  .sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))
 for(const row of earlier){
  if(seen.has(row.id))continue
  const score=comparableCounts(row,current,card,latest)
  if(!score)continue
  seen.add(row.id)
  scores.push(score)
  if(scores.length===3)break
 }
 if(scores.length<3)return null
 const passes=scores.filter(score=>qualifyingRounds(score)>=2).length
 const weak=latest.counts.findIndex((_,i)=>scores.every(score=>Number(score.counts[i])<7))
 return {passes,weak,totals:scores.reverse().map(score=>score.clean)}
}

const qualifyingRounds=(score:DrillCounts)=>score.counts.filter(n=>n!==null&&n>=7).length
export function drillDifficulty(card:LevelUpCard,latest:DrillCounts,current:TrainingSession,history:TrainingSession[]){
 if(latest.attempts!==10*latest.recorded)return null
 const met=qualifyingRounds(latest)
 const form=recentForm(current,history,card,latest)
 const advance=met>=2&&latest.version==='control'&&(!form||form.passes>=2)
 // Two very low full sessions warrant a reset before a third pressure attempt.
 const prior=latest.version==='pressure'&&latest.recorded===latest.rounds&&latest.percent<50
  ?history.filter(r=>Date.parse(r.completedAt)<Date.parse(current.completedAt)&&r.id!==current.id)
    .sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))
    .map(r=>comparableCounts(r,current,card,latest)).find(Boolean):null
 const earlyReset=!!prior&&prior.percent<50
 const reset=latest.version==='pressure'&&(form?.passes===0||earlyReset)
 const pressure=advance||(latest.version==='pressure'&&!reset)
 return {met,advance,form,reset,pressure,earlyReset}
}

export function drillStep(card:LevelUpCard,latest:DrillCounts,current:TrainingSession,history:TrainingSession[]){
 const cues=targets.get(card.id)
 if(!cues)return null
 const difficulty=drillDifficulty(card,latest,current,history)
 if(!difficulty)return null
 const {met,advance,form,reset}=difficulty
 const focus=form&&form.weak>=0?'Aim for 7/10 in round '+(form.weak+1)+'. ':''
 const direction=advance?cues[1]:
  reset?'Return to control for one session. '+focus+cues[0]:
  met>=2&&latest.version==='control'?'Hit 7/10 in two rounds again before adding pressure. '+cues[0]:
  met>=2?'Repeat at the same pace and aim to match or beat this total.':focus+cues[0]
 return {...difficulty,direction}
}

export function savedDrillChallenge(rows:TrainingSession[],card:LevelUpCard,goal?:GoalChoice){
 if(!card.playbook)return null
 const current=rows[0],latest=current&&readDrillEvidence(card,current)
 const step=latest&&drillStep(card,latest,current,rows)
 if(!latest||!step)return null
 const retry=goal==='close'||goal==='retry'
 const advance=step.advance&&!retry
 const direction=retry?(goal==='retry'?'Slow down and reset between reps. ':'Keep the same target for one more round. ')+card.cue:step.direction
 const prior=previousComparable(rows,card,latest)
 const version=!retry&&step.pressure?'pressure':'control'
 return {latest,prior,met:step.met,advance,direction,version,form:step.form,reset:step.reset&&!retry}
}

function followUpFocus(saved:TrainingSession,pressure:boolean,retry:boolean){
 const id=drillHistoryKey(saved)
 const original=retry?practiceRetryTarget(saved):null
 // Retries start in control mode, without the previous pressure marker.
 return original&&original.target!==weekTarget(id,true)?.target?original:weekTarget(id,pressure)
}

export function timelineChallenge(owner:string,rows:TrainingSession[],saved:TrainingSession){
 if(saved.playerUserId!==owner)return null
 const card=LEVEL_UP_CARDS.find(item=>item.id===drillHistoryKey(saved))
 if(!card?.playbook)return null
 const goal=practiceGoals(owner).get(saved.id)
 const result=savedDrillChallenge([saved,...rows.filter(row=>row.id!==saved.id)],card,goal)
 if(!result)return null
 const {latest,prior,met,direction,version,advance}=result
 const delta=prior?latest.clean-prior.clean:0
 const comparison=prior?(delta===0?'Same total':Math.abs(delta)+(delta>0?' more':' fewer')+' on target')+' · previously '+prior.clean+'/'+prior.attempts:''
 const label=advance?'Add pressure':version==='pressure'?'Repeat pressure drill':'Build control'
 const pressure=version==='pressure'
 const retry=goal==='retry'||goal==='close'
 const focus=followUpFocus(saved,pressure,retry)
 const markup=`<div class="journey-challenge" role="group" aria-label="Your next challenge">
   <small>${html(latest.label)} · ${html(trainingContextLabel(saved.context))}</small>
   <div><b>${latest.clean}/${latest.attempts}</b> ${html(card.playbook.countLabel.toLowerCase())}</div>
   ${comparison?`<small data-gain="${delta>0}">${comparison}</small>`:''}
   <strong>${met>=2?'Benchmark met · '+met+' rounds at 7/10 or better':'Aim for 7/10 in two rounds'}</strong>
   <p>${html(direction)}</p>
   <button type="button" class="secondary" data-progress-key="challenge" data-progress-challenge>${label}</button>
   ${focus?`<button type="button" class="secondary" data-recap-book aria-haspopup="dialog" data-progress-key="schedule-challenge">${retry?'Schedule retry':pressure?'Schedule pressure drill':'Schedule drill'}</button><p data-week-receipt role="status"></p>`:''}
 </div>`
 return {cardId:card.id,title:card.title,pressure,focus,markup}
}

function sessionComparison(latest:DrillCounts,prior?:DrillCounts){
 if(!prior)return '<p class="recap-baseline">Repeat these rounds in the same setting and mode to compare scores.</p>'
 const change=latest.clean-prior.clean
 const delta=change===0?'Same total':Math.abs(change)+(change>0?' more':' fewer')+' on target'
 const gains=latest.counts.flatMap((n,i)=>{
  const before=prior.counts[i]
  return n!==null&&before!==null&&n>before?[{round:i+1,before,n}]:[]
 }).sort((a,b)=>(b.n-b.before)-(a.n-a.before))
 const best=gains[0]
 return `<div class="recap-comparison" data-gain="${change>0}">
   <b>${delta}</b><span>Last time · ${prior.clean}/${prior.attempts}</span>
   ${best?`<span>Round ${best.round} improved from ${best.before}/10 to ${best.n}/10.</span>`:''}
 </div>`
}

function recapHighlight(rows:TrainingSession[],card:LevelUpCard,latest:DrillCounts,prior:DrillCounts|undefined,complete:boolean){
 const current=rows[0]
 const full=latest.recorded===latest.rounds
 const best=full&&prior&&complete?rows.reduce((high,row)=>{
  if(row.id===current.id||!(Date.parse(row.completedAt)<Date.parse(current.completedAt)))return high
  return Math.max(high,comparableCounts(row,current,card,latest)?.clean??-1)
 },-1):-1
 const record=best>=0&&latest.clean>best
 const title=rows.length>=80?'Best in last 80 sessions':'New personal best'
 const label=full?latest.label:latest.label+' · '+latest.recorded+' of '+latest.rounds+' rounds'
 return `<div class="recap-highlight" data-record="${record}">
  <div class="recap-score">
   <div><small>${html(label)} · ${html(trainingContextLabel(current.context))}</small>
    <strong>${latest.clean} / ${latest.attempts}</strong>
    <span>${html(card.playbook!.countLabel.toLowerCase())}</span>
   </div>
   <div class="recap-ring"><svg viewBox="0 0 80 80" aria-hidden="true" focusable="false">
    <circle cx="40" cy="40" r="35" fill="none" stroke="#27486e" stroke-width="6"/>
    <circle cx="40" cy="40" r="35" fill="none" stroke="currentColor" stroke-width="6" pathLength="100" stroke-dasharray="${latest.percent} 100" transform="rotate(-90 40 40)"/>
   </svg><b>${latest.percent}%</b></div>
  </div>
  ${record?`<div class="recap-record"><strong>${title}</strong><span>Previous best · ${best}/${latest.attempts}</span></div>`:''}
  ${sessionComparison(latest,prior)}
 </div>`
}

export function practiceRecommendationHtml(rows:TrainingSession[],card:LevelUpCard,goal?:GoalChoice,recap=false,schedule=false,complete=true){
 const result=savedDrillChallenge(rows,card,goal)
 if(!result||!card.playbook)return ''
 const current=rows[0],{latest,prior,met,advance,direction,version}=result
 const retry=goal==='retry'||goal==='close'
 const focus=recap&&schedule?followUpFocus(current,version==='pressure',retry):null
 const change=prior?latest.clean-prior.clean:0
 const comparison=prior?(change===0?'Same total':Math.abs(change)+(change>0?' more':' fewer')+' on target')+' · previously '+prior.clean+'/'+prior.attempts:''
 return `<section class="practice-next" aria-label="Next practice">
  ${recap?recapHighlight(rows,card,latest,prior,complete):`<small>${html(latest.label)} · ${html(trainingContextLabel(current.context))}</small>
  <strong>${latest.clean} / ${latest.attempts} <span>${html(card.playbook.countLabel.toLowerCase())}</span></strong>
  ${comparison?`<p class="practice-change">${comparison}</p>`:''}` }
  <div class="practice-splits">${latest.counts.map((n,i)=>`<div><span>Round ${i+1}</span><b>${n===null?'—':n+'/10'}</b>${n===null?'<small>Not logged</small>':`<meter min="0" max="10" value="${n}" aria-label="Round ${i+1}">${n}/10</meter>`}</div>`).join('')}</div>
  <strong class="practice-benchmark">${met>=2?'Benchmark met · '+met+' rounds at 7/10 or better':'Aim for 7/10 in two rounds'}</strong>
  ${recap?`<h3 class="recap-next-title">Next drill · ${version==='pressure'?'Pressure':'Control'}</h3>`:''}
  ${result.form?`<div class="practice-form"><span>Last 3 · out of ${latest.attempts}</span><b>${result.form.totals.join(' → ')}</b><span>Target hit · ${result.form.passes} of 3</span></div>`:''}
  <p>${html(direction)}</p>
  <button type="button" class="training-history-action" data-progress-control="next-drill" data-card="${html(card.id)}" data-history-version="${version}">${advance?'Add pressure':result.reset?'Build control':'Practice this drill again'}</button>
  ${focus?`<div class="recap-booking" data-follow-up="${html(focus.target)}">
   <button type="button" class="secondary" data-recap-book aria-haspopup="dialog">${retry?'Schedule retry':version==='pressure'?'Schedule pressure drill':'Schedule control drill'}</button>
   <p data-week-receipt role="status"></p>
   <button type="button" class="secondary" data-recap-reminder hidden>Export 30-min reminder</button>
   <p role="status" data-reminder-message></p>
  </div>`:''}
 </section>`
}

type DrillCounts=NonNullable<ReturnType<typeof readDrillEvidence>>
function comparableCounts(row:TrainingSession,current:TrainingSession,card:LevelUpCard,latest:DrillCounts){
 if(row.playerUserId!==current.playerUserId||row.context!==current.context)return null
 const result=readDrillEvidence(card,row)
 return result?.version===latest.version&&result.counts.every((value,i)=>(value===null)===(latest.counts[i]===null))?result:null
}

function previousComparable(rows:TrainingSession[],card:LevelUpCard,latest:DrillCounts){
 const current=rows[0]
 return rows.slice(1).filter(row=>Date.parse(row.completedAt)<Date.parse(current.completedAt))
  .sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))
  .map(row=>comparableCounts(row,current,card,latest)).find(result=>result!==null)
}

function fourWeekHtml(history:TrainingSession[],current:TrainingSession,card:LevelUpCard,latest:DrillCounts){
 const monday=new Date(getWeeklyLevelUpPlanWeekStart(new Date(current.completedAt))+'T00:00:00')
 const weeks=Array.from({length:4},(_,i)=>{
  const start=new Date(monday)
  start.setDate(start.getDate()-7*(3-i))
  return {start,score:null as DrillCounts|null}
 })
 for(const row of history.filter(row=>drillHistoryKey(row)===card.id).sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))){
  const time=Date.parse(row.completedAt)
  if(time>=monday.getTime()||time<weeks[0].start.getTime())continue
  const week=weeks.slice(0,3).find((w,i)=>time>=w.start.getTime()&&time<weeks[i+1].start.getTime())
  if(week&&!week.score)week.score=comparableCounts(row,current,card,latest)
 }
 weeks[3].score=latest
 return `<details class="drill-trend"><summary>4-week progress</summary>
  <small>Latest score each week · Same rounds, setting and drill version</small>
  ${weeks.map(({start,score},i)=>{
   const label=i===3?'This week':start.toLocaleDateString('en-US',{month:'short',day:'numeric'})
   return `<div><span>${label}</span>${score?`<progress aria-hidden="true" max="${score.attempts}" value="${score.clean}"></progress><b>${score.clean}/${score.attempts}</b>`:'<span class="no-score">No score</span>'}</div>`
  }).join('')}
  ${history.length>=80?'<small>Based on your latest 80 sessions.</small>':''}
 </details>`
}

export function practiceRetryTarget(row:TrainingSession){
 const first=row.note.split('\n\n',1)[0]
 if(!first.startsWith('Practice target: '))return null
 try{return readScorecardPractice({cardId:drillHistoryKey(row),target:first.slice('Practice target: '.length)})}
 catch{return null}
}

export function breakthroughHtml(current:TrainingSession,history:TrainingSession[],goals:ReadonlyMap<string,GoalChoice>){
 if(goals.get(current.id)!=='met')return ''
 const focus=practiceRetryTarget(current)
 if(!focus)return ''
 const now=Date.parse(current.completedAt)
 const previous=history.filter(row=>row.playerUserId===current.playerUserId&&row.id!==current.id&&
  drillHistoryKey(row)===focus.cardId&&Date.parse(row.completedAt)<now&&practiceRetryTarget(row)?.target===focus.target)
  .sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))[0]
 const prior=previous&&goals.get(previous.id)
 if(prior!=='close'&&prior!=='retry')return ''
 const date=new Date(previous.completedAt).toLocaleDateString('en-US',{month:'short',day:'numeric'})
 return `<div class="goal-breakthrough" role="status">
  <svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor">
   <circle cx="24" cy="24" r="22" stroke-opacity=".42"/><circle cx="24" cy="24" r="17" stroke-width="2"/>
   <path d="m16 24 5 5 11-11" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
  <div><b>Target reached!</b><span>${goalChoices[prior]} on ${html(date)} &rarr; Met it</span></div>
 </div>`
}

// Use the same Monday boundaries and comparable rounds as the private chart.
export function weeklyPracticePick(owner:string,history:TrainingSession[],now:Date){
 const monday=new Date(getWeeklyLevelUpPlanWeekStart(now)+'T00:00:00')
 const lastWeek=new Date(monday)
 lastWeek.setDate(lastWeek.getDate()-7)
 const start=new Date(monday)
 start.setDate(start.getDate()-21)
 const rows=history.filter(row=>row.playerUserId===owner&&Date.parse(row.completedAt)>=start.getTime()&&Date.parse(row.completedAt)<=now.getTime())
  .sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))
 const goals=practiceGoals(owner)
 const seen=new Set<string>()
 const picks=rows.flatMap(row=>{
  const id=drillHistoryKey(row)
  if(seen.has(id)||!targets.has(id))return []
  seen.add(id)
  const card=LEVEL_UP_CARDS.find(item=>item.id===id)
  if(!card)return []
  const score=readDrillEvidence(card,row)
  if(!score)return []
  const step=drillStep(card,score,row,history)
  if(!step)return []
  const goal=goals.get(row.id)
  const retry=goal==='close'||goal==='retry'
  const completed=rows.filter(item=>drillHistoryKey(item)===id&&Date.parse(item.completedAt)>=monday.getTime()).length
  const sessionWeek=new Date(getWeeklyLevelUpPlanWeekStart(new Date(row.completedAt))+'T00:00:00').getTime()
  // In descending time order, the last comparable session and the last one
  // before Monday can be different results. Keep both comparisons explicit.
  const currentTime=Date.parse(row.completedAt)
  let recent:DrillCounts|null=null,before:DrillCounts|null=null
  for(const item of rows){
   const time=Date.parse(item.completedAt)
   if(time>=currentTime||(recent&&time>=sessionWeek))continue
   const previous=comparableCounts(item,row,card,score)
   if(!previous)continue
   recent??=previous
   if(time<sessionWeek){before=previous;break}
  }
  const revisit=!completed
  const advance=!retry&&!revisit&&step.advance
  const version=retry||step.reset?'control':advance?'pressure':score.version
  const reason=retry?'Retry your target':step.reset?'Build control':revisit?'Revisit this drill':advance?'Ready for pressure':'Repeat this drill'
  const action=retry?'Retry drill':step.reset?'Build control':revisit?'Revisit drill':advance?'Add pressure':'Repeat drill'
  const date=new Date(row.completedAt).toLocaleDateString('en-US',{month:'short',day:'numeric'})
  const total=score.clean+'/'+score.attempts
  const context=retry?'You marked your target “'+goalChoices[goal]+'” on '+date+'.':
   step.earlyReset?'Two pressure sessions below 50%. Rebuild your rhythm in control.':
   step.reset?'Try control after three pressure sessions below target.':
   revisit?'You scored '+total+' on '+date+'. Try it again to see what changed.':
   advance?'You hit 7/10 or better in '+step.met+' rounds.':
   step.met>=2&&score.version==='control'?'Meet the benchmark again to add pressure.':
   step.met>=2?'You hit the benchmark under pressure.':
   'Aim for 7/10 in two rounds.'
  const target=(retry&&practiceRetryTarget(row)?.target)||(revisit||retry?card.cue:step.direction)
  const evidence=before?before.clean+'/'+before.attempts+' → '+total:total
  const recentEvidence=recent?recent.clean+'/'+recent.attempts+' → '+total:total
  const slipping=before&&score.clean<before.clean&&!advance
  // Keep deliberate retries first. An older drill is a fallback, even after a dip.
  const older=currentTime<lastWeek.getTime()
  const priority=retry?0:older?5:slipping?1:advance?2:revisit?3:4
  const trend=step.form?{
   totals:step.form.totals,attempts:score.attempts,mode:score.label,weak:step.form.weak,
   goal:step.form.weak>=0?'Round '+(step.form.weak+1)+' stayed below 7/10. Aim for seven clean reps.':
    !retry&&!revisit&&version===score.version?'Aim for '+Math.min(score.clean+1,score.attempts)+'/'+score.attempts+' next time.':context
  }:null
  return [{id,completed,reason,context,target,version,action,evidence,comparesWeeks:!!before,recentEvidence,priority,trend}]
 })
 return picks.sort((a,b)=>a.priority-b.priority)[0]
}

// Compare complete sessions in the same drill, difficulty and playing setting.
// Equal timestamps share one baseline so their input order cannot earn a medal.
export function fullSessionScores(owner:string,history:TrainingSession[],now:Date){
 const scored=history.flatMap(row=>{
  const time=Date.parse(row.completedAt)
  if(row.playerUserId!==owner||!Number.isFinite(time)||time>now.getTime())return []
  const card=LEVEL_UP_CARDS.find(item=>item.id===drillHistoryKey(row))
  if(!card)return []
  const result=readDrillEvidence(card,row)
  if(!result||result.recorded!==result.rounds)return []
  return [{time,card,result,context:row.context}]
 }).sort((a,b)=>a.time-b.time||b.result.clean-a.result.clean)
 const groups=new Map<string,{time:number;last:number;best:number}>()
 return scored.flatMap(({card,result,time,context})=>{
  const key=JSON.stringify([card.id,result.version,context,result.attempts])
  const prior=groups.get(key)
  if(prior?.time===time)return []
  groups.set(key,{time,last:result.clean,best:Math.max(result.clean,prior?.best??0)})
  // Keep personal notes, goals and session IDs out of derived scores.
  return [{key,day:localCalendarDate(new Date(time)),time,card,version:result.version,mode:result.label,context,
   before:prior?.last,after:result.clean,attempts:result.attempts,best:!!prior&&result.clean>prior.best}]
 })
}

export function fullSessionGains(owner:string,history:TrainingSession[],now:Date){
 return fullSessionScores(owner,history,now).flatMap(({day,time,card,mode,context,before,after,attempts,best})=>{
  if(before===undefined||before>=after)return []
  return [{day,time,title:card.title,mode,setting:trainingContextLabel(context),
   before,after,attempts,gain:(after-before)/attempts,best}]
 })
}

export function weeklyHighlights(owner:string,history:TrainingSession[],now=new Date()){
 const monday=getWeeklyLevelUpPlanWeekStart(now)
 const rows=history.filter(row=>row.playerUserId===owner&&Date.parse(row.completedAt)<=now.getTime())
  .sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))
 const week=rows.filter(row=>localCalendarDate(new Date(row.completedAt))>=monday)
 const days=new Set(week.map(row=>localCalendarDate(new Date(row.completedAt))))
 const played=Array.from({length:7},(_,i)=>days.has(shiftCalendarDay(monday,i)))
 let streak=0,run=0
 for(const day of played){
  run=day?run+1:0
  streak=Math.max(streak,run)
 }
 const gains=fullSessionGains(owner,rows,now).filter(item=>item.day>=monday).sort((a,b)=>b.gain-a.gain||b.time-a.time)
 return {played,days:days.size,streak,top:gains[0],best:gains.find(item=>item.best),limited:rows.length>=80}
}

export function weeklyHighlightsHtml(owner:string,history:TrainingSession[],now:Date){
 const {played,days,streak,top,best,limited}=weeklyHighlights(owner,history,now)
 if(!days)return ''
 const bestLabel=limited?'Best in loaded history':'Personal best'
 return `<section class="week-highlights" aria-label="Practice highlights">
   <div class="week-rhythm"><strong>${days} practice day${days===1?'':'s'}</strong>
    ${streak>1?`<small>Best streak · ${streak} days</small>`:''}</div>
   <ol aria-label="Practice days this week">${played.map((active,i)=>`<li data-active="${active}" aria-label="${['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][i]}${active?', practiced':''}">${'MTWTFSS'[i]}</li>`).join('')}</ol>
   ${top?`<div class="week-gain"><small>Biggest gain${top===best?' · '+bestLabel:''}</small>
    <strong>${html(top.title)}</strong>
    <b>${top.before}/${top.attempts} → ${top.after}/${top.attempts}</b>
    <small>${html(top.mode)} · ${html(top.setting)} · vs. previous full session</small>
    ${best&&best!==top?`<small>${bestLabel} · ${html(best.title)} · ${best.after}/${best.attempts} · ${html(best.mode)} · ${html(best.setting)}</small>`:''}</div>`:''}
 </section>`
}

export function weeklyResultsHtml(owner:string,sessions:TrainingSession[],history=sessions){
 const goals=practiceGoals(owner)
 const rows=sessions.filter(row=>row.playerUserId===owner).sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))
 const seen=new Set<string>()
 const cards=rows.flatMap(row=>{
  const id=drillHistoryKey(row)
  if(seen.has(id))return []
  const card=LEVEL_UP_CARDS.find(item=>item.id===id)
  if(!card)return []
  const result=readDrillEvidence(card,row),goal=goals.get(row.id)
  if(!result&&!goal)return []
  seen.add(id)
  const previous=result&&previousComparable([row,...rows],card,result)
  const step=result&&drillStep(card,result,row,history)
  const change=previous&&result?result.clean-previous.clean:null
  const retry=goal==='retry'||goal==='close'
  const breakthrough=breakthroughHtml(row,history,goals)
  const schedule=retry&&practiceRetryTarget(row)
  const pressure=!retry&&(step?.pressure??(result?.version==='pressure'))
  const direction=retry?(goal==='retry'?'Slow down and reset between reps. ':'Keep the same target for another round. ')+card.cue:step?.direction??card.cue
  const delta=change===null?'':change===0?'Same total':Math.abs(change)+(change>0?' more':' fewer')
  const day=new Date(row.completedAt).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})
  return [{priority:retry?0:change!==null&&change<0?1:2,markup:`<li>
   <strong>${html(card.title)}</strong>
   <small>${html(day)} · ${html(trainingContextLabel(row.context))}${result?' · '+html(result.label):''}</small>
   ${result?`<div class="week-score"><b>${previous?previous.clean+'/'+previous.attempts+' → ':''}${result.clean}/${result.attempts}</b>
    ${delta?`<span>${delta}</span>`:''}</div>
    ${previous?`<div class="week-bars" aria-hidden="true"><progress max="100" value="${previous.percent}"></progress><progress max="100" value="${result.percent}"></progress></div>`:''}
    <small>${html(card.playbook!.countLabel)}${previous?' · Same rounds and setting':''}${result.recorded<result.rounds?' · Partial session':''}</small>`:''}
   ${breakthrough||(goal?`<div class="week-personal">Personal target · ${goalChoices[goal]}</div>`:'')}
   ${result?fourWeekHtml(history,row,card,result):''}
   <p>${html(direction)}</p>
   <button type="button" class="secondary" data-progress-control="week-pick-result-${html(id)}" data-card="${html(id)}" data-history-version="${pressure?'pressure':'control'}">${pressure&&step?.advance?'Add pressure':step?.reset&&!retry?'Build control':'Repeat drill'}</button>
   ${schedule?`<div class="result-retry" data-retry-session="${html(row.id)}">
    <button type="button" class="secondary" data-recap-book aria-haspopup="dialog">Schedule retry</button>
    <div data-week-receipt role="status"></div>
   </div>`:''}
  </li>`}]
 })
 if(!cards.length)return ''
 return `<details class="week-results"><summary>Drill results · ${cards.length}</summary>
  <small>Private · Latest results this week</small>
  <ul role="list">${cards.sort((a,b)=>a.priority-b.priority).map(item=>item.markup).join('')}</ul></details>`
}

export function practicePulseHtml(history:TrainingSession[],now=new Date()){
 const days=Array.from({length:7},(_,i)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()-6+i))
 const rows=history.filter(row=>Date.parse(row.completedAt)>=days[0].getTime()&&Date.parse(row.completedAt)<=now.getTime())
  .sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))
 if(!rows.length)return ''
 const counts=days.map(day=>rows.filter(row=>new Date(row.completedAt).toDateString()===day.toDateString()).length)
 const active=counts.filter(Boolean).length
 const minutes=Math.round(rows.reduce((total,row)=>total+row.elapsedSeconds,0)/60)
 let trend='',pick=''
 const seen=new Set<string>()
 for(const row of rows){
  const card=LEVEL_UP_CARDS.find(item=>item.id===drillHistoryKey(row))
  const result=card&&readDrillEvidence(card,row)
  if(!card||!result||seen.has(card.id))continue
  seen.add(card.id)
  const step=drillStep(card,result,row,history)
  if(!step)continue
  const goal=practiceGoals(row.playerUserId).get(row.id)
  const retry=goal==='retry'||goal==='close'
  const action=`<button type="button" class="secondary" data-progress-control="pulse-drill" data-card="${html(card.id)}" data-history-version="${!retry&&step.pressure?'pressure':'control'}">${step.advance&&!retry?'Add pressure':step.reset&&!retry?'Build control':'Repeat'} · ${html(card.title)}</button>`
  const prior=previousComparable([row,...history],card,result)
  if(!pick)pick=action
  if(!prior)continue
  pick=action
  const delta=result.clean-prior.clean
  trend=`<p><strong>${html(card.title)}</strong> ${prior.clean}/${prior.attempts} → ${result.clean}/${result.attempts} · ${delta===0?'Steady':Math.abs(delta)+(delta>0?' more':' fewer')+' on target'}</p>`
  break
 }
 return `<section class="practice-pulse" aria-label="Last 7 days">
  <small>Last 7 days</small>
  <h2>${active} practice ${active===1?'day':'days'}</h2>
  <span>${rows.length} ${rows.length===1?'session':'sessions'} · ${minutes||'&lt;1'} min</span>
  <ol>${days.map((day,i)=>`<li class="${counts[i]?'played':''}" aria-label="${day.toLocaleDateString('en-US',{month:'short',day:'numeric'})}, ${counts[i]} sessions">${day.toLocaleDateString('en-US',{weekday:'short'}).slice(0,2)}<b aria-hidden="true">${counts[i]||'·'}</b></li>`).join('')}</ol>
  ${trend}${pick}
 </section>`
}
