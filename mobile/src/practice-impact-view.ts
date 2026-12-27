import type {SupabaseClient} from '@supabase/supabase-js'
import {extractCaptainPracticeFocus,formatCaptainPracticeDate,formatCaptainPracticeTime} from '../../lib/captain-practice-invite'
import {privateTeamRoomId} from '../../lib/private-team-contract'
import type {TeamResults} from '../../lib/team-results-contract'
import {localCalendarDate} from './calendar-data'
import {loadPractices,type NativePractice} from './captain-practices-data'
import {html} from './html'
import {countPracticeAttendance} from './practice-attendance-view'
import {pastPractices,practiceImpact,practiceMetric,practiceMetrics,type PracticeMetric} from './practice-impact'
import {practicePlans,teamPracticeFocus} from './team-practice-plans'
import type {TeamScope} from './team-room-data'

function when(p:NativePractice){
 return [formatCaptainPracticeDate(p.date)+', '+p.date.slice(0,4),formatCaptainPracticeTime(p.time)].filter(Boolean).join(' · ')
}

function record(label:string,result:ReturnType<typeof practiceImpact>['before']){
 const {won,played,percent}=result
 return `<div class="impact-record">
  <span>${label}</span><b>${played?won+' of '+played+' won':'No scores'}</b>
  ${percent===null?'':`<strong>${percent}%</strong><svg aria-hidden="true" width="100%" height="6"><rect width="${percent}%" height="6" rx="3" fill="currentColor"/></svg>`}
 </div>`
}

function comparison({before,after,suggestion}:ReturnType<typeof practiceImpact>,metric:PracticeMetric){
 const context=metric==='pairs'?'Counts doubles courts with two linked teammates. ':
  metric==='decider'?'Includes third sets and match tiebreaks. ':
  metric==='pressure'?'Counts courts with a 7–5 set or a tiebreak. ':''
 const advice=!before.played&&!after.played?'No matching courts yet. Try another view or add court scores.':
  !before.played?'No earlier courts to compare yet.':
  !after.played?'Check back after the next matching court score.':
  Math.min(before.played,after.played)<3?'Early results. A few more courts will give a clearer picture.':
  'The whole team is included. Lineups and opponents can change.'
 return `<div class="impact-chart" role="group" aria-label="Team court wins">
  ${record('Before',before)}${record('After',after)}
 </div>
 ${suggestion?'':`<p>${advice}</p>`}
 <p class="impact-method">${context}Up to five team matches each way. Excludes defaults and practice day.</p>`
}

type MarkAttendance=(p:NativePractice,current:()=>boolean,onReturn:()=>void)=>void
type PlanPractice=(trigger:HTMLButtonElement,focus:string)=>void
export function bindPracticeImpact(panel:HTMLElement,client:SupabaseClient,owner:string,scope:TeamScope,
 data:TeamResults,valid:()=>boolean,mark:MarkAttendance,planPractice:PlanPractice){
 const toggle=panel.querySelector<HTMLButtonElement>('[data-impact-toggle]')!
 const body=panel.querySelector<HTMLElement>('[data-impact-body]')!
 const canMark=Boolean(privateTeamRoomId(scope.leagueName))
 let request=0
 const current=(id:number)=>id===request&&!body.hidden&&valid()
 const retry=(node:HTMLElement,p?:NativePractice)=>{
  node.innerHTML='<p role="status">Couldn’t verify this practice. Refresh to check again.</p><button class="secondary" type="button">Refresh practices</button>'
  node.querySelector('button')!.onclick=()=>void load(p?.id)
 }
 const select=async(p:NativePractice)=>{
  const id=++request
  const active=()=>current(id)
  if(!active())return
  const detail=body.querySelector<HTMLElement>('[data-impact-detail]')!
  const output=body.querySelector<HTMLElement>('[data-impact-output]')!
  const focus=extractCaptainPracticeFocus(p.focus)
  const title=focus.split('\n')[0]||p.title
  detail.innerHTML=`<strong>${html(title)}</strong><p>${html(when(p))}</p>`
  output.innerHTML='<p role="status">Checking attendance…</p>'
  try{
   const here=canMark&&p.roster.length?await countPracticeAttendance(client,owner,scope,p,active):0
   if(!active())return
   if(!here&&p.status!=='completed'){
    output.innerHTML='<p role="status">No one marked present. An RSVP alone doesn’t confirm attendance.</p>'
    if(canMark&&p.roster.length){
     const button=document.createElement('button')
     button.className='secondary'
     button.type='button'
     button.textContent='Take attendance'
     button.onclick=()=>{if(active())mark(p,active,()=>{
      if(!active())return
      detail.focus({preventScroll:true})
      void select(p)
     })}
     output.append(button)
    }
    return
   }
   const initial=practiceMetric(p.focus)
   output.innerHTML=`<small>${here?here+' marked present':'Completed practice'}</small>
    <label class="sp-filter">Compare court wins
     <span><select>${Object.entries(practiceMetrics).map(([key,label])=>
      `<option value="${key}"${initial===key?' selected':''}>${label}</option>`).join('')}</select>
     </span>
    </label><div class="impact-report" role="status" aria-atomic="true"></div>
    <div data-next-drill></div>`
   const picker=output.querySelector('select')!
   const report=output.querySelector<HTMLElement>('.impact-report')!
   const next=output.querySelector<HTMLElement>('[data-next-drill]')!
   const update=()=>{
    if(!active()||!Object.hasOwn(practiceMetrics,picker.value))return
    const metric=picker.value as PracticeMetric
    const result=practiceImpact(data.entries,p.date,localCalendarDate(),metric,{notes:p.focus,more:data.more})
    report.innerHTML=comparison(result,metric)
    next.replaceChildren()
    const suggestion=result.suggestion
    if(!suggestion)return
    const drill=practicePlans[suggestion.key]
    const instructions=teamPracticeFocus(suggestion.key)
    if(!instructions)return
    next.innerHTML=`<div class="impact-next" role="region" aria-label="Next practice">
     <div><b>${suggestion.label}</b><span>${drill.minutes} min</span></div>
     <h4>${html(drill.title)}</h4>
     <p>${html(suggestion.reason)}</p>
     <p>${html(drill.drill)}</p>
     <button type="button" aria-haspopup="dialog">Plan next practice</button>
    </div>`
    const trigger=next.querySelector('button')!
    trigger.onclick=()=>{if(active()&&trigger.isConnected)planPractice(trigger,instructions)}
   }
   picker.onchange=update
   update()
  }catch{if(active())retry(output,p)}
 }
 async function load(preferred=''){
  const id=++request
  if(!current(id))return
  body.innerHTML='<p role="status">Finding past practices…</p>'
  try{
   const snapshot=await loadPractices(client,owner,()=>current(id),scope)
   if(!current(id))return
   const practices=pastPractices(snapshot.practices,localCalendarDate())
   const limit=snapshot.more?'<p>Recent practices only.</p>':''
   if(!practices.length){
    body.innerHTML=`<p role="status">No past practices here yet. Check back the day after a team practice.</p>${limit}`
    return
   }
   const p=practices.find(row=>row.id===preferred)??practices[0]
   body.innerHTML=`${practices.length>1?`<label class="sp-filter">Team practice
    <span><select data-impact-event>${practices.map(row=>
     `<option value="${html(row.id)}"${row===p?' selected':''}>${html(when(row)+' · '+row.title)}</option>`
    ).join('')}</select></span>
    </label>`:''}${limit}<div data-impact-detail tabindex="-1"></div>
    <div data-impact-output></div>
    ${data.more?'<p>Loaded matches only. Select “Include earlier results” for the full season.</p>':''}`
   const picker=body.querySelector('select')
   if(picker)picker.onchange=()=>{
    const next=practices.find(row=>row.id===picker.value)
    if(next&&valid())void select(next)
   }
   await select(p)
  }catch{if(current(id))retry(body)}
 }
 panel.hidden=false
 toggle.onclick=()=>{
  if(!valid())return
  body.hidden=!body.hidden
  toggle.setAttribute('aria-expanded',String(!body.hidden))
  if(body.hidden){request++;body.replaceChildren()}
  else void load()
 }
}
