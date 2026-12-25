import type {Format} from '../../lib/tiq-performance'
import {practiceImpact,type Outing} from './tiq-practice-impact'
import type {ReviewCard} from './tiq-match-review'

const dateLabel=(day:string,year=false)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{
 month:'short',day:'numeric',...(year?{year:'numeric'}:{})
})
export type ImpactActions={
 drill:(id:string)=>void
 review?:(card:ReviewCard,button:HTMLButtonElement)=>void
 log?:()=>void
}

export function mountImpact(host:HTMLElement,outings:Outing[],selected:Outing,today:string,format:Format,
 actions:ImpactActions,weekly=false){
 const {match,practice,state}=selected
 const {skill}=practice
 const {history,held,work,other}=practiceImpact(outings,selected,today)
 const resolved=state==='Held up'||state==='Needs work'
 const ask=!!match&&(state==='To review'||state==='Mixed')&&!!actions.review
 const title={
  'Held up':'Held up','Needs work':'Needs work','Mixed':'Mixed review','Other skills':'Other skills stood out',
  'To review':'Ready to review','Waiting':'Awaiting a match','No match':'No match in 28 days','Same day':'Multiple matches'
 }[state]
 const copy={
  'Held up':`You picked ${skill.skill.toLowerCase()} as a strength in your first ${format} match after practice.`,
  'Needs work':skill.target,
  'Mixed':'You picked this skill both ways. Check the review before drawing a conclusion.',
  'Other skills':'You named other skills in this review. There’s no clear signal for this one.',
  'To review':`How did your ${skill.skill.toLowerCase()} hold up in this match?`,
  'Waiting':`Log your next ${format} match within 28 days of practice to check this skill.`,
  'No match':'No completed match in this window. Load older matches or pick a different session.',
  'Same day':`Several ${format} matches share the next date. We can’t tell which came first.`
 }[state]
 const label=match?`${dateLabel(practice.day)} drill → ${dateLabel(match.match_date)} ${format}`:`${dateLabel(practice.day)} drill · ${format}`
 const body=`<div class="impact-card" data-signal="${state}">
   <small>${label}</small>
   <strong>${skill.skill} · ${title}</strong>
   <p>${copy}</p>
   ${ask?`<button type="button" data-impact-review>Review ${dateLabel(match.match_date,true)} ${format} match</button>`:
     state==='Waiting'&&actions.log?'<button type="button" class="secondary" data-impact-log>Open match log</button>':
     resolved?`<button type="button" class="secondary" data-impact-drill>Repeat ${skill.drill.title}</button>`:''}
  </div>
  ${history.length>1?`<details class="impact-history"><summary>
   <span>${skill.skill} · Last 90 days</span><strong>${history.length} follow-up matches</strong>
   <svg aria-hidden="true" viewBox="0 0 100 5" preserveAspectRatio="none">
    <rect width="100" height="5" fill="#557293"/>
    <rect width="${100*(held+work)/history.length}" height="5" fill="#81d3ff"/>
    <rect width="${100*held/history.length}" height="5" fill="#bdfa55"/>
   </svg>
   <span>Held up · ${held} &nbsp; Needs work · ${work}${other?' &nbsp; Unclear · '+other:''}</span>
  </summary>
  <p>Only the first ${format} match within 28 days of each drill counts. Several drills before one match count once. Unclear means you skipped the question, picked other skills or gave mixed answers.</p>
  ${history.map((item,i)=>`<button type="button" class="secondary" data-impact-row="${i}" ${actions.review?'':'disabled'}>
    <span>${dateLabel(item.match!.match_date,true)}</span><b>${item.state} ${actions.review?'›':''}</b></button>`).join('')}
  </details>`:''}`
 host.innerHTML=weekly?`<details class="impact-week"><summary><small>Practice Impact</small>
  <strong>${skill.skill} · ${title}</strong></summary>${body}</details>`:body
 const review=host.querySelector<HTMLButtonElement>('[data-impact-review]')
 if(review&&match)review.onclick=()=>{if(review.isConnected)actions.review?.(match,review)}
 const drill=host.querySelector<HTMLButtonElement>('[data-impact-drill]')
 if(drill)drill.onclick=()=>{if(drill.isConnected)actions.drill(skill.drill.id)}
 const log=host.querySelector<HTMLButtonElement>('[data-impact-log]')
 if(log)log.onclick=()=>{if(log.isConnected)actions.log?.()}
 for(const row of host.querySelectorAll<HTMLButtonElement>('[data-impact-row]')){
  row.onclick=()=>{
   const card=history[Number(row.dataset.impactRow)]?.match
   if(card&&row.isConnected)actions.review?.(card,row)
  }
 }
 return ask?match:undefined
}
