import {esc,schoolTime,drillGuide} from './ui.js'
import {playerSessions} from './courtside.js'
import {goalFor} from './player-insights.mjs'
import {assignmentAction,checkIns,checkInChanged,conferenceFor,conferenceState,conferenceSummary,conferenceTargets,updateConference} from './player-conference.mjs'

export const conferenceLabels={new:'Start a conversation',proposed:'Waiting for player',requested:'Player suggested a change',
 reschedule:'Check-in changed',agreed:'Goal agreed',assigned:'Drill assigned',practiced:'Ready for review',reviewed:'Reviewed'}
const button=(action,title,primary=false)=>'<button type="button" data-conference="'+action+'"'+(primary?' class="conferencePrimary"':'')+'>'+title+'</button>'
const option=(value,label,selected)=>'<option value="'+esc(value)+'"'+(selected===value?' selected':'')+'>'+esc(label)+'</option>'
const prompt=(label,text)=>'<div><small>'+label+'</small><p>'+esc(text)+'</p></div>'

export function showConference(host,d,id,onChange){
 const summary=conferenceSummary(d,id,playerSessions(d,id))
 if(!summary){host.replaceChildren();return}
 const coach=d.me.role==='coach'
 const old=conferenceFor(d,id),state=conferenceState(d,id)
 const choices=conferenceTargets(d)
 const current=goalFor(d,id)
 const dates=checkIns(d)
 const changed=checkInChanged(d,old)
 const date=old?.practice?d.events.find(e=>e.id===old.practice):null
 const skill=station=>choices.find(t=>t[1]===station)?.[0]
 const options=(selected,omit)=>choices.filter(([,s])=>s!==omit).map(([title,s])=>option(s,title,selected)).join('')
 const guide=station=>{
  const goal=choices.find(t=>t[1]===station)
  if(!goal)return ''
  const drill=d.drills.find(r=>r.id===station)
  return '<div class="conferenceGuide"><div><strong>'+goal[3]+'/'+goal[4]+'</strong><b>'+esc(goal[5])+'</b></div>'+
   '<p>'+esc(goal[2])+'</p>'+drillGuide(drill)+'</div>'
 }
 const review=changed?prompt('Check-in','Practice changed. A new check-in is needed.'):
  date?'<div><small>Check-in</small><p>'+esc(date.title)+'<br>'+esc(schoolTime(date.starts))+'</p></div>':prompt('Check-in','End of season')
 const datePicker=point=>'<label>Review together<select name="checkIn">'+option('season','End of season',point)+dates.map(e=>{
  const repeated=dates.some(other=>other.id!==e.id&&other.title===e.title)
  return option(e.id,repeated?schoolTime(e.starts)+' · '+e.title:e.title,point)
 }).join('')+'</select></label><p class="conferenceTime" aria-live="polite"></p>'
 const insights='<div class="conferenceInsights">'+
  prompt(summary.strength?'What’s working':'Find a strength',summary.strength||'Which shot feels most reliable in a close game?')+
  prompt(summary.focus?'Next step':'Discuss together',summary.focus||'Which shot would you like to trust at 30–30?')+'</div>'
 const composer=()=>{
  const suggested=old?.request||old?.station||summary.suggested
  const point=old&&!changed?old.practice||'season':'season'
  return '<label>Focus for the rest of the season<select name="focus">'+option('','Choose a skill',suggested)+options(suggested)+'</select></label>'+
   '<div class="conferencePreview" aria-live="polite">'+guide(suggested)+'</div>'+
   datePicker(point)+
   button('propose',old?'Propose revised goal':'Propose goal',true)
 }
 function actions(){
  if(!old)return coach?composer():'<p>Talk through these questions with your coach. Your proposed goal will appear here.</p>'
  if(old.stage!=='agreed'&&coach){
   const update=state==='requested'||changed
   return (old.request?'<p class="conferenceReply">Player’s choice · '+esc(skill(old.request))+'</p>':'')+
    (update?composer():'<details class="conferenceEdit"><summary>Revise proposal</summary>'+composer()+'</details>')+
    button('withdraw','Withdraw proposal')
  }
  if(state==='reschedule')return '<p>Wait for your coach to update the check-in before agreeing.</p>'
  if(state==='requested')return '<p>You suggested '+esc(skill(old.request))+'. Your coach can now revise the proposal.</p>'
  if(state==='proposed')return button('agree','I agree to this goal',true)+
   '<details class="conferenceEdit"><summary>Suggest a different focus</summary><label>My choice<select name="alternative">'+
   options('',old.station)+'</select></label>'+button('request','Suggest this focus')+'</details>'
  if(state==='agreed'){
   if(!coach)return '<p>Your goal is agreed. Your coach can add the drill to your plan.</p>'
   const step=assignmentAction(current,old.station)
   if(step==='review')
    return '<p>Your agreed goal is saved. Review the existing assignment before starting this drill.</p>'+button('overview','Review existing goal')
   return button('assign',step==='use'?'Use current goal':'Assign agreed drill',true)
  }
  return current&&current===old.link?button('overview',coach&&state==='practiced'?'Review practice':'Open goal &amp; drill',true):''
 }
 const status=state==='proposed'&&!coach?'Your coach proposed a goal':state==='requested'&&!coach?'Change requested':conferenceLabels[state]
 const schedule=coach&&changed&&old?.stage==='agreed'?datePicker('season')+button('reschedule','Update check-in'):''
 host.innerHTML='<section class="conferencePlan"><small>Midseason conference</small><h3 tabindex="-1">'+esc(status)+'</h3>'+
  (old?guide(old.station)+review+schedule:insights)+actions()+
  (old?'<details class="conferenceEdit"><summary>Progress &amp; next steps</summary>'+insights+'</details>':'')+
  '<output role="status"></output></section><p class="conferenceNote">School demo · No messages sent. Reloading clears the plan.</p>'
 const find=s=>host.querySelector(s)
 const checkIn=find('[name=checkIn]')
 if(checkIn){
  const showTime=()=>{
   const selected=dates.find(e=>e.id===checkIn.value)
   find('.conferenceTime').textContent=selected?schoolTime(selected.starts):''
  }
  checkIn.onchange=showTime
  showTime()
 }
 const focus=find('[name=focus]')
 if(focus){
  const refresh=()=>{
   find('.conferencePreview').innerHTML=guide(focus.value)
   find('[data-conference=propose]').disabled=!focus.value
  }
  focus.onchange=refresh
  refresh()
 }
 host.onclick=e=>{
  const action=e.target.closest('[data-conference]')?.dataset.conference
  if(!action)return
  if(action==='overview')return onChange('overview')
  const station=action==='request'?find('[name=alternative]').value:focus?.value
  if(!updateConference(d,id,old,action,station,checkIn?.value)){
   find('output').textContent='The plan changed. Reopen the conference to review it.'
   return
  }
  onChange(action)
 }
}
