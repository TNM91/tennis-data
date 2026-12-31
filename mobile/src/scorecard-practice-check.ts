import {trainingContextLabel} from '../../lib/level-up/training-context'
import {html} from './html'
import type {ScorecardPracticeCheck} from './tiq-practice-impact'
import type {GameFormat} from './tiq-match-focus'

type Skill=ScorecardPracticeCheck['practice']['skill']
type Result=ScorecardPracticeCheck['after']
const date=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})

function matchColumn(label:string,result:Result){
 return `<div><span>${label} · <time datetime="${result.date}">${date(result.date)}</time></span>
  <b>${html(result.outcome)}</b><span>Set 1 · ${result.opener}</span></div>`
}

function comparison({practice,before,after}:ScorecardPracticeCheck){
 const {result}=practice
 return `<span>${date(practice.day)} · ${html(result.label)}<span class="drill-context">${html(trainingContextLabel(practice.context))}</span></span>
 ${before?`<div class="drill-check-results">
  ${matchColumn('Before',before)}${matchColumn('After',after)}
 </div>`:''}`
}

const rated=(result?:Result)=>result?.state==='Held up'||result?.state==='Needs work'||result?.state==='Mixed'?result.state:undefined

// Use the scorecard's existing private review fields, including their edit
// and sync behavior. Switching drills must never change a saved answer.
export function mountPracticeCheck(nextSection:HTMLElement,format:GameFormat,refresh:()=>void,
 answer:(check:ScorecardPracticeCheck,field:'best'|'work')=>void){
 const panel=document.createElement('section')
 panel.className='drill-check'
 panel.setAttribute('aria-label','Practice follow-up')
 panel.hidden=true
 panel.innerHTML=`<div class="drill-check-heading"><small>Practice<span class="drill-context">${format}</span></small><strong></strong></div>
  <div class="drill-check-title"><b></b><select aria-label="Practiced skill" hidden></select></div>
  <div data-comparison></div>
  <div data-verdict role="status" tabindex="-1"></div>
  <div class="drill-check-actions" role="group" aria-label="How did this skill hold up?">
   <button type="button" class="secondary">Held up</button>
   <button type="button" class="secondary">Needs work</button>
  </div>`
 nextSection.before(panel)
 const picker=panel.querySelector('select')!
 const score=panel.querySelector('strong')!
 const title=panel.querySelector('b')!
 const verdict=panel.querySelector<HTMLElement>('[data-verdict]')!
 const actions=panel.querySelector<HTMLElement>('.drill-check-actions')!
 const [held,work]=Array.from(actions.querySelectorAll('button'))
 let choice=''
 picker.onchange=()=>{choice=picker.value;refresh()}
 return (checks:ScorecardPracticeCheck[],preferred:Skill|undefined,hasAnswer:boolean)=>{
  const check=checks.find(c=>c.practice.skill.id===choice)??checks.find(c=>c.practice.skill===preferred)??checks[0]
  panel.hidden=!check
  if(!check){choice='';return}
  const {practice:{skill,result},before,after}=check
  score.textContent=result.clean+'/'+result.attempts
  title.textContent=skill.drill.title
  picker.hidden=checks.length<2
  title.setAttribute('aria-hidden',String(!picker.hidden))
  if(!picker.hidden){
   const ids=checks.map(c=>c.practice.skill.id).join(',')
   if(picker.dataset.ids!==ids){
    picker.replaceChildren(...checks.map(({practice:{skill}})=>new Option(skill.drill.title,skill.id)))
    picker.dataset.ids=ids
   }
   picker.value=skill.id
  }
  panel.querySelector('[data-comparison]')!.innerHTML=comparison(check)
  const current=rated(after),prior=rated(before)
  verdict.textContent=current?skill.skill+' · '+(prior?prior+' → ':'')+current:
   hasAnswer?skill.skill+' · Not rated': 'How did your '+skill.skill.toLowerCase()+' hold up?'
  verdict.dataset.state=current??''
  actions.hidden=hasAnswer
  const record=(field:'best'|'work')=>{
   answer(check,field)
   if(panel.isConnected&&actions.hidden)verdict.focus({preventScroll:true})
  }
  held.onclick=()=>record('best')
  work.onclick=()=>record('work')
  return skill
 }
}
