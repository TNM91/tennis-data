import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {weeklyHighlights} from './drill-progress'
import {html} from './html'
import type {TrainingSession} from './level-up-data'
import type {ReviewCard} from './tiq-match-review'
import {drillWeek} from './weekly-drill-goal'

// Monday is a catch-up window. Neither Monday's session nor its gains belong to Sunday.
export function recapTraining(owner:string,history:TrainingSession[],now:Date,
 sessions:TrainingSession[],gain:ReturnType<typeof weeklyHighlights>['top']|undefined){
 if(now.getDay()===1){
  const end=new Date(now)
  end.setHours(-1,59,59,999)
  sessions=drillWeek(owner,history,end).sessions
  gain=sessions.length?weeklyHighlights(owner,history,end).top:undefined
 }else if(now.getDay()!==0)return
 if(!sessions.length)return
 const minutes=Math.round(sessions.reduce((sum,row)=>sum+row.elapsedSeconds,0)/60)
 return {count:sessions.length,minutes,gain,limited:sessions.length>=80,
  days:new Set(sessions.map(row=>localCalendarDate(new Date(row.completedAt)))).size}
}

const stamp=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})

export function sundayRecap(today:string,training:ReturnType<typeof recapTraining>,cards:readonly ReviewCard[]){
 const day=new Date(today+'T12:00:00Z').getUTCDay()
 if(day!==0&&day!==1)return ''
 const sunday=day===1?shiftCalendarDay(today,-1):today
 const monday=shiftCalendarDay(sunday,-6)
 const matches=cards.filter(row=>row.match_date>=monday&&row.match_date<=sunday)
 if(!training&&!matches.length)return ''
 const wins=matches.filter(row=>row.outcome==='Won').length
 const facts:string[]=[]
 if(training){
  facts.push(training.count+(training.limited?'+':'')+(training.count===1?' drill':' drills'))
  facts.push((training.minutes||'<1')+(training.limited?'+':'')+' min')
 }
 if(matches.length)facts.push(wins+'W · '+(matches.length-wins)+'L')
 const gain=training?.gain
 const headline=gain?gain.title+' · +'+(gain.after-gain.before)+(gain.after-gain.before===1?' clean rep':' clean reps'):
  training?training.days+(training.days===1?' practice day':' practice days'):
  matches.length+(matches.length===1?' match logged':' matches logged')
 const detail=gain?gain.mode+' · '+gain.setting+' · '+gain.before+'/'+gain.attempts+' → '+gain.after+'/'+gain.attempts:''
 return `<span class="sunday-kicker"><b>Sunday recap</b><span>${stamp(monday)} – ${stamp(sunday)}</span></span>
  <strong>${html(headline)}</strong>
  ${detail?`<span>${html(detail)}</span>`:''}
  <span class="sunday-facts">${facts.map(fact=>'<b>'+html(fact)+'</b>').join('')}</span>
  <span class="sunday-action">${day===0?'Plan next week':'Review this week’s plan'}<span aria-hidden="true">→</span></span>`
}
