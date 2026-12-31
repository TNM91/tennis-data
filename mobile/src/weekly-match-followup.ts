import {getWeeklyLevelUpPlanWeekStart} from '../../lib/level-up/weekly-plan'
import {trainingContextLabel} from '../../lib/level-up/training-context'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {fullSessionScores} from './drill-progress'
import {html} from './html'
import type {TrainingSession} from './level-up-data'
import type {ReviewCard} from './tiq-match-review'
import {countedPractices,progressMatches} from './tiq-practice-progress'
import {scorecardPractices,type ScorecardPracticeCheck} from './tiq-practice-impact'
import {matchAdjustment} from './weekly-match-adjustment'
import {adjustmentReviews,adjustmentSource} from './weekly-adjustment-review'

type Log={matches:readonly ReviewCard[];more:boolean}
export type WeekMatchSource={weeklyReport?:()=>void;compose?:import('./tiq-coach-draft').CoachDraftAction;review:(match:ReviewCard)=>boolean;posted:()=>readonly ReviewCard[]}
const date=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})

// Resolve the latest practice per skill on the original scorecard first. Picking
// just the improved sessions beforehand would skip an intervening lower score.
export function weeklyMatchFollowups(owner:string,history:TrainingSession[],log:Log|null,now:Date,posted:readonly ReviewCard[]=[]){
 const today=localCalendarDate(now),start=getWeeklyLevelUpPlanWeekStart(now)
 const since=shiftCalendarDay(start,-28)
 const practices=countedPractices(owner,history,now).filter(p=>p.day>=since)
 const scores=fullSessionScores(owner,history,now).filter(s=>s.day>=since)
 const scored=(p:typeof practices[number])=>scores.find(s=>s.time===p.time&&s.card.id===p.skill.drill.id&&
  s.context===p.context&&s.version===p.result.version&&s.after===p.result.clean&&s.attempts===p.result.attempts)
 const improved=(s:ReturnType<typeof scored>)=>s?.before!==undefined&&s.after>s.before
 // The last calendar date of a partial page might have more matches.
 const cutoff=log?.more?log.matches.at(-1)?.match_date??today:''
 const matches=log?progressMatches([...posted,...log.matches],today):[]
 const {origins,pending}=adjustmentReviews(owner,practices,matches,today,cutoff)
 const checks=matches.filter(card=>card.match_date>=start&&card.match_date>cutoff).flatMap(card=>{
  return scorecardPractices(owner,matches,practices,card,today).flatMap(({practice,before,after})=>{
   if(practice.day<cutoff)return []
   const gain=scored(practice)
   const origin=origins.get(practice.sessionId)
   const adjusted=origin?.card.format===card.format
   // A new difficulty can have no comparable score. A lower score is just
   // as useful as a gain when checking the outcome of a completed adjustment.
   if(!gain||(!adjusted&&!improved(gain)))return []
   // Don't retain the opponent, venue or private notes in the view model.
   const {id,format,match_date,outcome,score,calendar_match_id}=card
   const prior=adjusted?origin.review:before&&before.date>cutoff?before:undefined
   const eligible=adjusted||(prior?.state==='Needs work'&&after.state==='Needs work')
   const suggestion=eligible&&matches.find(m=>m.format===format)===card
    ?matchAdjustment(owner,history,practices,practice,gain.card,format,match_date,adjusted?after.state:undefined):undefined
   const adjustment=suggestion?{...suggestion,adjustedFrom:adjustmentSource(card,practice.skill.id,after.state)}:undefined
   return [{match:{id,format,match_date,outcome,score,calendar_match_id},
    drill:practice.skill.drill.title,skill:practice.skill.skill,day:practice.day,
    mode:gain.mode,setting:trainingContextLabel(gain.context),from:gain.before,to:gain.after,attempts:gain.attempts,
    before:prior,after,adjustment,adjusted}]
  })
 })
 const recent=practices.some(p=>p.day>=start&&p.context!=='coach'&&improved(scored(p)))
 return {checks,recent,missing:!log,partial:!!cutoff,pending}
}

type Followup=ReturnType<typeof weeklyMatchFollowups>['checks'][number]
type Result=ScorecardPracticeCheck['after']
function matchResult(label:string,result:Result){
 return `<div><small>${label} · ${date(result.date)}</small><strong>${result.outcome}</strong>
  <span>Set 1 · ${html(result.opener)}</span></div>`
}
const verdict=(s:Result['state'])=>s==='Held up'||s==='Needs work'||s==='Mixed'?s:undefined
function nextPractice({adjustment:a,drill}:Followup){
 if(!a)return ''
 return `<div class="followup-adjustment">
  <strong>Next practice · ${html(a.mode)}</strong>
  <p>${html(a.cue)}</p>
  <button type="button" data-progress-control="${html(a.key)}" data-card="${html(a.cardId)}" data-adjusted-from="${html(a.adjustedFrom)}"
   data-history-version="${a.version}" data-repeat-setting="${html(a.context)}" data-skill-cue="${html(a.cue)}">Try ${html(drill)}</button>
 </div>`
}
function comparison(check:Followup,canOpen:boolean){
 const {before,after,day,from,to,attempts,skill,mode,setting,drill}=check
 const previous=before&&verdict(before.state),latest=verdict(after.state)
 const otherSkills=check.adjusted&&after.state==='Other skills'
 const review=check.adjustment&&!check.adjusted?'Needs work in both '+check.match.format+' matches':
  otherSkills?'You reviewed other skills in this match.':(previous?previous+' → ':'')+(latest??'Not rated')
 return `<div class="followup-gain"><strong>${html(drill)}</strong>
   <span>${from===undefined?'':from+'/'+attempts+' → '}${to}/${attempts}</span></div>
  <small>${date(day)} · ${html(mode)} · ${html(setting)}</small>
  <div class="followup-scores">${before?matchResult('Before',before):''}${matchResult('Next match',after)}</div>
  <p class="followup-review"><strong>${check.adjusted?'After practice':'Your review'} · ${html(skill)}</strong> <span>${html(review)}</span></p>
  ${check.adjusted&&!latest&&!otherSkills?`<p>How did your ${html(skill.toLowerCase())} hold up? Rate it on your scorecard to get your next drill.</p>`:''}
  ${nextPractice(check)}
  ${canOpen?`<button type="button" data-match-followup>${latest||otherSkills?'View':'Review'} ${date(after.date)} scorecard</button>
    <p role="status"></p>`:!latest&&!otherSkills?'<p>Open Quick match review in My Lab’s match log to rate this skill.</p>':''}`
}

// The leaderboard is private. The weekly share card and coach draft use their
// existing allowlists. Opening a comparison never saves or changes a review.
export function bindMatchFollowups(root:HTMLElement,owner:string,history:TrainingSession[],log:Log|null,now:Date,
 current:()=>boolean,bindCards:(root:HTMLElement)=>void,returnToResult:string,source?:WeekMatchSource){
 const board=root.querySelector<HTMLDetailsElement>('.week-leaderboard')
 const host=board?.querySelector<HTMLElement>('[data-week-matches]')
 if(!board||!host)return
 let restore=returnToResult.startsWith('week-pick-rank-adjust-')?returnToResult:''
 board.ontoggle=()=>{
  host.replaceChildren()
  host.hidden=true
  if(!board.open||!current()||!board.isConnected)return
  const {checks,recent,missing,partial,pending}=weeklyMatchFollowups(owner,history,log,now,source?.posted())
  const returning=checks.findIndex(c=>c.adjustment?.key===restore)
  restore=''
  const waiting=pending.map(p=>`<p class="followup-waiting"><strong>${html(p.skill)} · Practiced ${date(p.day)}</strong>
   Rate this skill after your next ${p.format} match.</p>`).join('')
  if(!checks.length){
   if(waiting){
    host.innerHTML=waiting
    host.hidden=false
    return
   }
   if(!recent)return
   const info=document.createElement('p')
   info.textContent=missing?'Match log unavailable. Reopen My week to try again.':
    partial?'No clear follow-up in your recent scorecards.':
    'No match comparison yet. We look for the first completed match on a later day within 28 days and skip dates with two matches in the same format.'
   host.append(info)
   host.hidden=false
   return
  }
  const option=(check:Followup)=>(check.match.format==='singles'?'Singles':'Doubles')+' · '+date(check.after.date)+' · '+check.skill
  host.innerHTML=`${waiting}<details class="rank-followup">
   <summary><span>Match follow-up<small></small></span></summary>
   ${checks.length>1?`<div class="followup-picker"><span aria-hidden="true"></span>
    <select aria-label="Match and skill">${checks.map(c=>`<option>${html(option(c))}</option>`).join('')}</select></div>`:''}
   <div data-match-comparison aria-live="polite"></div>
   <p>First completed match in this format 1–28 days after practice. You rate the skill separately.${partial?' Based on recent scorecards.':''}</p>
  </details>`
  const selector=host.querySelector('select')
  const outcome=checks.findIndex(c=>c.adjusted)
  const suggested=outcome>=0?outcome:checks.findIndex(c=>c.adjustment)
  if(selector)selector.selectedIndex=returning>=0?returning:Math.max(0,suggested)
  const panel=host.querySelector<HTMLElement>('[data-match-comparison]')!
  const render=()=>{
   const check=checks[selector?.selectedIndex??0]
   if(!check||!current())return
   host.querySelector('summary small')!.textContent=option(check)+(check.adjusted?' · After practice':check.adjustment?' · Practice tip':'')
   if(selector)host.querySelector('.followup-picker span')!.textContent=option(check)
   panel.innerHTML=comparison(check,!!source)
   if(check.adjustment)bindCards(panel)
   const action=panel.querySelector<HTMLButtonElement>('[data-match-followup]')
   if(action&&source)action.onclick=()=>{
    if(!current()||!action.isConnected||!board.open)return
    if(!source.review(check.match))panel.querySelector('[role=status]')!.textContent='Scorecard unavailable. Reopen My week to check your match log.'
   }
  }
  if(selector)selector.onchange=render
  render()
  host.hidden=false
  if(returning>=0){
   host.querySelector('details')!.open=true
   const action=panel.querySelector<HTMLButtonElement>('[data-card]')!
   action.focus({preventScroll:true})
   action.scrollIntoView({block:'center'})
  }
 }
}
