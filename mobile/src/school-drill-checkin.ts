import {drillReplies,drillReports,drills,type Participant,type PracticeAction} from '../../lib/school-practice'
import {html} from './html'

const lessonReplies={...drillReplies,
 demo:'Let’s review this drill at your next lesson.',
 repeat:'Repeat this drill at your next lesson.',
}
export const repliesFor=(lesson=false)=>lesson?lessonReplies:drillReplies

type Role='athlete'|'guardian'|'staff'
type Save=(action:PracticeAction)=>void
const stamp=(value:string)=>html(new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))
export const needsDemo=(m:Participant)=>m.followUp?.report==='help'&&!m.followUp.response
export const needsReply=(m:Participant)=>Boolean(m.followUp?.report&&!m.followUp.response)

export function drillCheckIn(m:Participant,role:Role,steps='',lesson=false){
 const replies=repliesFor(lesson)
 const u=m.followUp
 if(!u||role==='staff'&&!u.report)return ''
 const family=role==='guardian'
 let actions=''
 if(family)actions=`<button class="secondary" type="button" data-drill-consent>${u.consent?'Turn off check-in':'Allow this check-in'}</button>`
 if(role==='athlete'&&u.allowed&&!u.report)actions=`<div class="drill-options">
  <button type="button" data-report="done">Completed</button>
  <button type="button" class="secondary" data-report="help">Need help</button></div>`
 if(role==='staff'&&u.report&&!u.response){
  actions=u.report==='help'?'':`<label>Choose feedback<select data-feedback>
    <option value="demo">${lesson?'Lesson demo':'Team demo'}</option><option value="repeat">Repeat drill</option><option value="credit">Great work</option>
   </select></label>`
  actions+=`<p class="drill-preview" data-response-preview>${replies.demo}</p><button type="button" data-send-feedback>${u.report==='help'?(lesson?'Plan a lesson demo':'Plan a team demo'):'Share feedback'}</button>`
 }
 const pending=family&&!u.consent?'Allow one check-in and one coach reply for this drill.':
   'All linked guardians must allow this check-in first.'
 const status=u.report?`<div class="drill-event"><small>Athlete · ${stamp(u.reportedAt!)}</small><strong>${drillReports[u.report]}</strong></div>
  ${u.response?`<div class="drill-event"><small>Coach · ${stamp(u.respondedAt!)}</small><strong>${replies[u.response]}</strong></div>`:
    role==='staff'?'':'<p>Waiting for coach feedback.</p>'}`:
   `<p>${u.allowed?(family?'Ready for the athlete to check in.':'How did the drill go?'):pending}</p>`
 return `<div class="school-drill-card" data-drill-card data-help="${needsDemo(m)}">
    <small>Drill check-in${role==='staff'?' · '+html(m.code):''}</small><h3 tabindex="-1">${html(drills[m.drill])}</h3>
    ${steps}${status}
    <p class="drill-audience">Shared only with the athlete, linked guardians and coach.</p>
    ${actions}</div>`
}

export function bindDrillCheckIn(host:HTMLElement,m:Participant,post:string,save:Save,lesson=false){
 const replies=repliesFor(lesson)
 const card=host.querySelector<HTMLElement>('[data-drill-card]'),u=m.followUp
 if(!card||!u)return
 const revision=m.revision
 const consent=card.querySelector<HTMLButtonElement>('[data-drill-consent]')
 if(consent)consent.onclick=()=>{
  if(confirm(u.consent?'Hide the check-in from everyone and stop further replies? Existing updates will return if all linked guardians agree again.':
   'Allow one athlete check-in and one coach response for this drill? The athlete, all linked guardians and the coach can see both.'))
   save({intent:'drillConsent',post,revision,enabled:!u.consent})
 }
 card.querySelectorAll<HTMLButtonElement>('[data-report]').forEach(button=>button.onclick=()=>{
  const report=button.dataset.report==='done'?'done':'help'
  if(confirm(`Share “${drillReports[report]}” with your coach and linked guardians? You can check in once for this drill.`))
   save({intent:'drillReport',post,revision,report})
 })
 const feedback=card.querySelector<HTMLSelectElement>('[data-feedback]')
 const selected=()=>feedback?.value==='credit'?'credit':feedback?.value==='repeat'?'repeat':'demo'
 if(feedback)feedback.onchange=()=>{card.querySelector('[data-response-preview]')!.textContent=replies[selected()]}
 const send=card.querySelector<HTMLButtonElement>('[data-send-feedback]')
 if(send)send.onclick=()=>{
  const response=selected()
  if(m.handle&&confirm(`Share with athlete ${m.code} and their linked guardians?\n\n${replies[response]}`))
   save({intent:'drillReply',post,revision,handle:m.handle,response})
 }
}
