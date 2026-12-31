import type {SupabaseClient} from '@supabase/supabase-js'
import type {CourtCheckInSnapshot} from '../../lib/native-team-court-check-in'
import {todayDateKey} from '../../lib/team-room-match-flow'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {loadCaptainScorecards} from './captain-court-data'
import {readTakeaway} from './daily-focus'
import {html} from './html'
import {loadTrainingHistory} from './level-up-data'
import {loadPersonalMatches} from './personal-match-data'
import {matchDayPlan,type GamePlan} from './tiq-game-plan'
import {practiceProofHtml} from './match-practice-proof'
import {countedPractices} from './tiq-practice-progress'
import './court-focus.css'
import {bindMatchTools,matchToolsHtml} from './match-warmup-view'

type Fixture=Pick<CourtCheckInSnapshot['match'],'date'|'timeZone'>
type Lineup=CourtCheckInSnapshot['lineup']

function privatePlay(plan:GamePlan){
 const {skill,format,weeklyResult,priorities}=plan
 const [first,second,reset]=priorities
 const proof=plan.proof?practiceProofHtml(plan.proof,false,!!plan.replay):weeklyResult?`<div class="court-proof">My Week · ${html(plan.drillTitle)} <b>${weeklyResult.clean}/${weeklyResult.attempts}</b></div>`:''
 return `<section class="court-focus" aria-label="Your private match focus">
  <small>Private · ${format}</small>
  <h4>${html(skill.skill)}</h4>
  ${proof||`<div class="court-proof">${html(plan.reason)}</div>`}
  <div class="court-play"><b>${first.label}</b>${html(first.cue)}</div>
  <div class="court-play"><b>${second.label}</b>${html(second.cue)}</div>
  ${matchToolsHtml}
  <details><summary>Warm-up &amp; pressure points</summary>
   <div class="court-play"><b>Warm-up</b>${html(plan.warm)}</div>
   <div class="court-play"><b>${reset.label}</b>${html(reset.cue)}</div>
  </details>
 </section>`
}

// Reuse the player's private sources only when they open their own plan.
// Keep each preview inside this dialog. Never write it to the team or calendar.
export function bindCourtFocus(root:HTMLElement,client:SupabaseClient,owner:string,current:()=>boolean,
 match:Fixture,lineup:Lineup){
 const panel=root.querySelector<HTMLDetailsElement>('.md-plan')
 const tasks=panel?.querySelector<HTMLElement>('.md-warmup')
 const courts=lineup.courts.filter(c=>c.players.includes(owner))
 if(!panel||!tasks||courts.length!==1)return
 const {date,timeZone}=match,{format}=courts[0]
 const valid=()=>panel.isConnected&&current()&&date>=todayDateKey(new Date(),timeZone)
 const host=document.createElement('div')
 host.setAttribute('aria-live','polite')
 tasks.before(host)
 let loading=false,resolved=false
 panel.addEventListener('toggle',async()=>{
  if(!panel.open||loading||resolved||!valid())return
  loading=true
  host.textContent='Checking your match focus…'
  try{
   const [personal,posted,history]=await Promise.all([
    loadPersonalMatches(client,owner,valid),
    loadCaptainScorecards(client,owner,valid),
    loadTrainingHistory(client,owner,valid)
   ])
   if(!valid())return
   const now=new Date(),today=localCalendarDate(now)
   // A partial page cannot prove what happened between the drill and today.
   resolved=true
   if(personal.more&&(personal.matches.at(-1)?.match_date??today)>=shiftCalendarDay(today,-6)){
    host.replaceChildren()
    return
   }
   const plan=matchDayPlan({owner,today,matchDate:date,cards:[...posted.scorecards,...personal.matches],
    practices:countedPractices(owner,history,now).filter(p=>!personal.more||p.day>(personal.matches.at(-1)?.match_date??today)),takeaway:id=>readTakeaway(owner,id)},format)
   if(!plan.personalized){
    host.replaceChildren()
    return
   }
   host.innerHTML=privatePlay(plan)
   bindMatchTools(host,plan.routine,valid)
   tasks.querySelector('p')?.remove()
  }catch{
   resolved=false
   if(valid())host.textContent='Your private plan couldn’t load. Use the warm-up below or reopen to retry.'
  }finally{loading=false}
 })
}
