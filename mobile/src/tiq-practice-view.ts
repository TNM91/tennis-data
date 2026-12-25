import {trainingContextLabel} from '../../lib/level-up/training-context'
import {html} from './match-details'
import {comparePractice,type CountedPractice} from './tiq-practice-progress'
import {mountImpact,type ImpactActions} from './tiq-practice-impact-view'
import {practiceOutings} from './tiq-practice-impact'
import type {ReviewCard} from './tiq-match-review'

const dateLabel=(time:number)=>new Date(time).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
function cell(n:number,total:number){
 if(!total)return '<td><span aria-label="No data">—</span></td>'
 return `<td>${n} of ${total}<progress aria-hidden="true" max="${total}" value="${n}"></progress></td>`
}
export function renderProgress(host:HTMLElement,owner:string,practices:CountedPractice[],matches:ReviewCard[],
 format:ReviewCard['format']|undefined,index:number,select:(i:number)=>void,today:string,
 actions:ImpactActions,scope:(f:ReviewCard['format'])=>void){
 if(!practices.length){host.hidden=true;host.replaceChildren();return}
 const {review}=actions
 const options=practices.map(({day,time,skill},i)=>{
  const stamp=day===practices[i+1]?.day||day===practices[i-1]?.day
   ?' · '+new Date(time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):''
  return `<option value="${i}">${html(dateLabel(time)+' · '+skill.skill+stamp)}</option>`
 })
 host.innerHTML=`<small>${format??'All formats'} · Private</small>
  <h3>Practice Impact</h3>
  ${practices.length>1?`<label class="tiq-session"><select aria-label="Practice session">${options.join('')}</select></label>`:
   `<p>${dateLabel(practices[0].time)}</p>`}
  <div data-comparison aria-live="polite"></div>
  <details><summary>How to read this</summary>
   <p>The first completed match after practice gives you a skill check. If multiple matches share the first date, no single match gets picked. Solo and partner drills can count in either format.</p>
   <p>The table includes up to five completed matches closest to practice on each side, within four weeks. Same-day matches are left out. Load older scorecards in your match log for more history.</p>
   <p>“Held up” and “Needs work” count how often you picked this skill in your private reviews. Skips don’t count. Opponents and partners can change, so the results alone can’t tell you what caused a change.</p>
  </details>`
 const area=host.querySelector<HTMLElement>('[data-comparison]')!
 function paint(i:number){
  const entry=practices[i]
  if(!entry||!host.isConnected)return
  const {skill,result,context}=entry
  const specific=context==='singles'||context==='doubles'?context:format
  const {before:b,after:a,insight,missing}=comparePractice(owner,matches,entry,specific)
  area.innerHTML=`<div class="tiq-workout">
   <div><strong>${html(skill.drill.title)}</strong><span>${html(result.label)} · ${html(trainingContextLabel(context))}</span></div>
   <b>${result.clean}/${result.attempts}</b></div>
   <div data-impact></div>
   <h4>Before &amp; after</h4><span class="tiq-window">Up to 5 matches in the 4 weeks before and after this drill</span>
   <table aria-label="${html(skill.skill)} before and after practice">
    <thead><tr><th scope="col">${html(skill.skill)}</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
    <tbody><tr><th scope="row">Matches won</th>${cell(b.won,b.played)}${cell(a.won,a.played)}</tr>
     <tr><th scope="row">First sets won</th>${cell(b.starts,b.played)}${cell(a.starts,a.played)}</tr>
     <tr><th scope="row">Held up</th>${cell(b.held.hits,b.held.total)}${cell(a.held.hits,a.held.total)}</tr>
     <tr><th scope="row">Needs work</th>${cell(b.work.hits,b.work.total)}${cell(a.work.hits,a.work.total)}</tr></tbody>
   </table><p>${html(insight)}</p>`
  const impact=area.querySelector<HTMLElement>('[data-impact]')!
  let prompted:ReviewCard|undefined
  if(specific){
   const outings=practiceOutings(owner,matches,practices,today,specific)
   const selected=outings.find(o=>o.practice===entry)
   if(selected)prompted=mountImpact(impact,outings,selected,today,specific,actions)
  }else if(matches.length){
   impact.innerHTML='<div class="impact-choice"><button type="button" class="secondary">Check singles</button><button type="button" class="secondary">Check doubles</button></div>'
   impact.querySelectorAll('button').forEach((button,i)=>button.onclick=()=>scope(i?'doubles':'singles'))
  }
  if(review&&missing&&missing!==prompted){
   const button=document.createElement('button')
   button.type='button';button.className='secondary'
   button.textContent=`Review ${dateLabel(new Date(missing.match_date+'T12:00:00').getTime())} ${missing.format} match`
   button.onclick=()=>review(missing,button)
   area.append(button)
  }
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
