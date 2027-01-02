import {distinctMentionMembers,readChatMentions,type ChatMention} from '../../lib/team-chat-mentions'
import {readTeamCourtScore,type TeamResultScore} from '../../lib/team-results-contract'
import {courtStory} from './court-recap'
import {html} from './html'
import {practicePlans,type PlanKey} from './team-practice-plans'
import type {NativeTeamRoom} from './team-room-data'

// Keep the real court numbers even with a default between played courts.
export function playedCourts(score:TeamResultScore){
 return (score.courtScores??[]).flatMap((value,i)=>{
  const court=readTeamCourtScore(value)
  if(!court||court.defaulted)return []
  const story=courtStory(court.score,court.won?'Won':'Lost')
  return story?[{number:i+1,story,players:score.courtPlayers?.[i]??[]}]:[]
 })
}
type Court=ReturnType<typeof playedCourts>[number]

// Scores establish the situation, not the stroke that caused it.
export function nextTeamPractice(courts:Court[]):{key:PlanKey;reason:string}|undefined{
 const breakers=courts.filter(c=>c.story.sets[2]?.breaker)
 if(breakers.length){
  const won=breakers.filter(c=>c.story.won).length
  return {key:won===breakers.length?'finish':'decider',reason:`Match tiebreaks went ${won}–${breakers.length-won}. Rehearse the last few points.`}
 }
 const tight=courts.filter(c=>c.story.tight||c.story.sets.length===3)
 if(tight.length)return {key:'pressure',reason:tight.length===1?
  `Court ${tight[0].number} played ${tight[0].story.tight?'a tight set':'three sets'}. Practice starting under pressure.`:
  `${tight.length} courts played a tight set or a decider. Practice starting under pressure.`}
 if(courts.some(c=>c.players.length===2))return {key:'pairs',reason:'Build on this doubles match with a plan for the first two shots.'}
 if(courts.length)return {key:'returns',reason:'Give each player a turn returning with a break point on the line.'}
}

export type CaptainPraise={message:string;mentions:ChatMention[]}
export function recognition(court:Court,room:Pick<NativeTeamRoom,'members'|'blockedMembers'>,owner:string){
 const {story,number,players}=court
 const text=story.comeback?'What a comeback after dropping the first set!':
  story.won&&story.sets[2]?.breaker?'Great finish in the match tiebreak!':
  story.won&&story.sets.length===3?'Way to close out the deciding set!':
  story.won?'Well played in straight sets!':story.sets.length===3?
   'Thanks for pushing it to a decider!':'Thanks for representing the team today!'
 const message=`Shout-out to Court ${number}! ${text}`
 const eligible=distinctMentionMembers(room.members)
 const tags=players.flatMap(player=>{
  if(!player.id||player.id===owner||room.blockedMembers.some(b=>b.id===player.id))return []
  const member=eligible.find(m=>m.id===player.id)
  return member?[{profileId:player.id,label:member.name}]:[]
 })
 const named=tags.map(tag=>'@'+tag.label).join(' ')+' '+message
 // No partial pairs. The captain can still recognize the court without tagging anyone.
 const mentions=readChatMentions(tags,named)
 return {message,tagged:mentions.length&&mentions.length===players.length?{message:named,mentions}:undefined}
}

export function captainFollowUp(score:TeamResultScore,room:NativeTeamRoom,owner:string,allowPractice:boolean){
 const courts=playedCourts(score)
 const choices=room.chatReady&&!room.chatRoom&&room.canScheduleMatch?courts.map(court=>({
  number:court.number,players:court.players.filter(p=>p.id).map(p=>p.name).join(' & '),...recognition(court,room,owner)
 })):[]
 const pick=allowPractice?nextTeamPractice(courts):undefined
 if(!choices.length&&!pick)return
 const plan=pick&&practicePlans[pick.key]
 const label=choices.length?(plan?'Recognition & practice':'Recognize a court'):'Next practice'
 const markup=`<details class="captain-follow-up">
  <summary>${label}</summary>
  ${choices.length?`<div class="follow-action">
   <label>Team shout-out<span class="follow-pick"><select data-praise-court>${choices.map((c,i)=>`<option value="${i}">Court ${c.number}${c.players?' · '+html(c.players):''}</option>`).join('')}</select></span></label>
   <label data-tag-choice hidden><input type="checkbox" data-praise-tags> Tag players in team chat</label>
   <p data-praise-preview aria-live="polite"></p>
   <button type="button" class="secondary" data-draft-praise>Draft shout-out in chat</button>
  </div>`:''}
  ${pick&&plan?`<div class="follow-action">
   <div class="md-art"><img src="./brand/tennis/practice-v3.webp" alt=""><small>Next practice<strong>${plan.minutes} min</strong></small></div>
   <strong>${html(plan.title)}</strong>
   <p>${html(pick.reason)}</p>
   <details><summary>Drill instructions</summary><p>${html(plan.drill)}</p></details>
   <button type="button" data-plan-follow-up aria-haspopup="dialog">Plan practice</button>
  </div>`:''}
  <p aria-live="polite" tabindex="-1" data-follow-status></p>
 </details>`
 return {markup,label,choices,pick}
}

export function bindCaptainFollowUp(panel:HTMLDetailsElement,model:NonNullable<ReturnType<typeof captainFollowUp>>,
 run:(button:HTMLButtonElement,praise?:{court:number;draft:CaptainPraise})=>Promise<string|undefined>){
 const status=panel.querySelector<HTMLElement>('[data-follow-status]')!
 const controls=panel.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLSelectElement>('button,input,select')
 async function check(button:HTMLButtonElement,praise?:{court:number;draft:CaptainPraise}){
  if(button.disabled)return
  controls.forEach(control=>control.disabled=true)
  status.textContent='Checking the latest result…'
  try{
   const reason=await run(button,praise)
   status.textContent=reason??''
  }catch{status.textContent='Couldn’t check the result. Try again.'}
  finally{
   controls.forEach(control=>control.disabled=false)
   if(panel.isConnected&&status.textContent)status.focus()
  }
 }
 const pick=panel.querySelector<HTMLSelectElement>('[data-praise-court]')
 if(pick){
  const box=panel.querySelector<HTMLInputElement>('[data-praise-tags]')!
  const button=panel.querySelector<HTMLButtonElement>('[data-draft-praise]')!
  const choice=()=>model.choices[pick.selectedIndex]
  const draft=():CaptainPraise=>{
   const {message,tagged}=choice()
   return box.checked&&tagged?tagged:{message,mentions:[]}
  }
  const preview=()=>{
   panel.querySelector<HTMLElement>('[data-tag-choice]')!.hidden=!choice().tagged
   panel.querySelector('[data-praise-preview]')!.textContent=draft().message
   status.textContent=''
  }
  pick.onchange=()=>{box.checked=false;preview()}
  box.onchange=preview
  preview()
  button.onclick=()=>void check(button,{court:choice().number,draft:draft()})
 }
 const practice=panel.querySelector<HTMLButtonElement>('[data-plan-follow-up]')
 if(practice)practice.onclick=()=>void check(practice)
}
