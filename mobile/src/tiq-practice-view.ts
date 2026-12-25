import {trainingContextLabel} from '../../lib/level-up/training-context'
import {html} from './match-details'
import {comparePractice,type CountedPractice} from './tiq-practice-progress'
import type {ReviewCard} from './tiq-match-review'

const dateLabel=(time:number)=>new Date(time).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
function cell(n:number,total:number){
 if(!total)return '<td><span aria-label="No data">—</span></td>'
 return `<td>${n} of ${total}<progress aria-hidden="true" max="${total}" value="${n}"></progress></td>`
}
type ReviewAction=(card:ReviewCard,button:HTMLButtonElement)=>void
export function renderProgress(host:HTMLElement,owner:string,practices:CountedPractice[],matches:ReviewCard[],
 format:ReviewCard['format']|undefined,index:number,select:(i:number)=>void,review?:ReviewAction){
 if(!practices.length)return
 const options=practices.map(({day,time,skill},i)=>{
  const stamp=day===practices[i+1]?.day||day===practices[i-1]?.day
   ?' · '+new Date(time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):''
  return `<option value="${i}">${html(dateLabel(time)+' · '+skill.skill+stamp)}</option>`
 })
 host.innerHTML=`<small>Practice progress · ${format??'All formats'}</small>
  <h3>Before &amp; after</h3><span class="tiq-window">Up to 5 matches in each 4-week window</span>
  ${practices.length>1?`<label class="tiq-session"><select aria-label="Practice session">${options.join('')}</select></label>`:
   `<p>${dateLabel(practices[0].time)}</p>`}
  <div data-comparison aria-live="polite"></div>
  <details><summary>How to read this</summary>
   <p>Up to five completed matches closest to practice on each side, within four weeks. Same-day matches are left out. Load older scorecards in your match log for more history.</p>
   <p>“Held up” and “Needs work” count how often you picked this skill in your private reviews. Skips don’t count. Opponents and partners can change, so the results alone can’t tell you what caused a change.</p>
  </details>`
 const area=host.querySelector<HTMLElement>('[data-comparison]')!
 function paint(i:number){
  const entry=practices[i]
  if(!entry||!host.isConnected)return
  const {skill,result,context}=entry
  const {before:b,after:a,insight,missing}=comparePractice(owner,matches,entry,format)
  area.innerHTML=`<div class="tiq-workout">
   <div><strong>${html(skill.drill.title)}</strong><span>${html(result.label)} · ${html(trainingContextLabel(context))}</span></div>
   <b>${result.clean}/${result.attempts}</b></div>
   <table aria-label="${html(skill.skill)} before and after practice">
    <thead><tr><th scope="col">${html(skill.skill)}</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
    <tbody><tr><th scope="row">Matches won</th>${cell(b.won,b.played)}${cell(a.won,a.played)}</tr>
     <tr><th scope="row">First sets won</th>${cell(b.starts,b.played)}${cell(a.starts,a.played)}</tr>
     <tr><th scope="row">Held up</th>${cell(b.held.hits,b.held.total)}${cell(a.held.hits,a.held.total)}</tr>
     <tr><th scope="row">Needs work</th>${cell(b.work.hits,b.work.total)}${cell(a.work.hits,a.work.total)}</tr></tbody>
   </table><p>${html(insight)}</p>
   ${review&&missing?`<button type="button" class="secondary">Review ${dateLabel(new Date(missing.match_date+'T12:00:00').getTime())} ${missing.format} match</button>`:''}`
  const button=area.querySelector('button')
  if(review&&button&&missing)button.onclick=()=>review(missing,button)
 }
 const picker=host.querySelector('select')
 if(picker){
  picker.selectedIndex=index
  picker.onchange=()=>{
   if(!picker.isConnected||picker.selectedIndex<0)return
   select(picker.selectedIndex)
   paint(picker.selectedIndex)
  }
 }
 paint(index)
 host.hidden=false
}
