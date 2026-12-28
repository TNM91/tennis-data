import {prompts,shots,type CenterAction} from '../../lib/family-center'
import type {SchoolBoard} from '../../lib/school-dashboard'
import {nativeActionIcon} from './native-action-icons'
import {html} from './html'
import './family-center.css'

const date=(value:string)=>html(new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))
const heading=(label:string)=>`<small class="fc-heading"><span aria-hidden="true">${nativeActionIcon('members')}</span>${label}</small>`
const choice=(active:boolean)=>active?'On':'Off'

export function familyCenter(b:SchoolBoard,page:string,quiet:boolean){
 const center=b.center
 if(!center)return ''
 const {lesson,question:q,feedback,permission,canAnswer}=center
 const guardian=b.role==='guardian',staff=b.role==='staff'
 if(page==='access'&&guardian){
  return `<section class="fc-center">${heading('Family safety')}<h2>Who can see what?</h2>
   <p>${lesson?'Only your family and this instructor can see lesson updates.':'Team updates go to every linked family. Replies to practice questions are counted without names.'} Private chat stays off.</p>
   <dl>${[['Practice records',choice(b.coaching.shared)],['Athlete RSVPs',choice(b.athleteReplies)],['Feedback badges',choice(!quiet)]]
    .map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
   ${lesson?'':`<h3>Practice questions</h3><p>${permission&&!canAnswer?'Waiting for all linked guardians.':canAnswer?'Your athlete can answer.':'Only guardians can answer.'} One response per family. Turning this off removes the athlete’s current vote.</p>
    <button type="button" class="secondary" data-team-permission aria-pressed="${permission}">${permission?'Stop athlete voting':'Allow athlete voting'}</button>`}
   <button type="button" class="secondary" data-center-safety>Review activity or report a concern</button></section>`
 }
 if(page!=='schedule'&&page!=='updates')return ''
 const alerts=guardian&&feedback.length?`<section class="fc-center" aria-label="Coach feedback">
  ${heading('Coach feedback'+(quiet?'':' · '+feedback.length+' new'))}
  ${feedback.map((f,i)=>`<article data-feedback-item="${i}">
    <h3>${f.reply?'Your coach replied':'Practice update'}</h3><p>${date(f.starts)}</p>
    <div class="fc-actions"><button type="button" data-practice="${f.post}" class="secondary">View practice</button>
    <button type="button" data-seen="${i}" class="secondary" aria-label="Mark update for ${date(f.starts)} as read">Mark read</button></div>
   </article>`).join('')}</section>`:''
 if(lesson)return alerts
 if(!q){
  return alerts+(page==='updates'&&staff&&b.announce?`<details class="fc-center"><summary>Ask the team</summary>
   <p>Every linked family sees the same question for 72 hours. You see totals only.</p>
   ${Object.entries(prompts).map(([key,label])=>`<button type="button" data-question="${key}" class="secondary">${label}</button>`).join('')}</details>`:'')
 }
 const totals=q.counts
 const total=totals?totals.serve+totals.return+totals.net:0
 const responses=totals?`<dl>${(Object.keys(shots) as (keyof typeof shots)[]).map(k=>
  `<div><dt>${shots[k]}</dt><dd>${totals[k]}</dd><meter aria-label="${shots[k]}" value="${totals[k]}" min="0" max="${total||1}"></meter></div>`).join('')}</dl>
  <button type="button" class="secondary" data-end-question>Close question</button>`:
  q.choice?`<p>Your family chose <strong>${shots[q.choice]}</strong>.</p>`:
  guardian||canAnswer?`<p>One vote per family. Your guardians and athlete see the choice. Coaches see totals only.</p>
   <div class="fc-actions fc-vote">${Object.entries(shots).map(([k,name])=>`<button type="button" class="secondary" data-vote="${k}">${name}</button>`).join('')}</div>`:
  '<p>Your guardian can vote for your family or enable voting in Access.</p>'
 return `${alerts}<section class="fc-center">${heading('Team question')}<h2>${prompts[q.topic]}</h2><p>Closes ${date(q.closes)}</p>${responses}</section>`
}
export function bindFamilyCenter(root:HTMLElement,b:SchoolBoard,submit:(value:CenterAction)=>void,safety:()=>void){
 const c=b.center
 if(!c)return
 const bind=(selector:string,fn:(button:HTMLButtonElement)=>void)=>root.querySelectorAll<HTMLButtonElement>(selector).forEach(btn=>btn.onclick=()=>fn(btn))
 bind('[data-center-safety]',safety)
 bind('[data-seen]',button=>{
  const {post,revision}=c.feedback[Number(button.dataset.seen)]
  submit({intent:'feedbackSeen',post,revision})
 })
 bind('[data-team-permission]',()=>{
  if(confirm(c.permission?'Stop athlete voting and remove their current vote?':'Allow your athlete to respond to team questions? All linked guardians must agree.'))
    submit({intent:'teamPermission',enabled:!c.permission})
 })
 bind('[data-question]',button=>{
  const topic=button.dataset.question as keyof typeof prompts
  if(Object.hasOwn(prompts,topic)&&confirm(prompts[topic]+' Share this question with every linked family?'))submit({intent:'openQuestion',topic})
 })
 const q=c.question
 if(!q)return
 bind('[data-end-question]',()=>{if(confirm('Close voting and clear the results?'))submit({intent:'closeQuestion',ticket:q.ticket})})
 bind('[data-vote]',button=>{
  const answer=button.dataset.vote as keyof typeof shots
  if(Object.hasOwn(shots,answer)&&confirm('Choose '+shots[answer]+' for your family? You can vote once.'))submit({intent:'teamAnswer',ticket:q.ticket,choice:answer})
 })
}
