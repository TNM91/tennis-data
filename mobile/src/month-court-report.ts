import {getCoachAssignmentReview} from '../../lib/coach-storage'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {html} from './html'
import {matchPatterns,periodTotals} from './player-performance'
import type {TrainingCoachWork} from './training-inbox-data'

type Matches=Parameters<typeof matchPatterns>[0]
type Sessions=Parameters<typeof periodTotals>[0]
const label=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})

// Use the review time, not the date the assignment was created or last edited.
export function latestMonthReview(work:TrainingCoachWork|null,now:Date){
 if(!work)return
 const month=localCalendarDate(now).slice(0,7)
 const active=new Set(work.links.filter(link=>link.status==='active').map(link=>link.id))
 return work.assignments.flatMap(assignment=>{
  if(!active.has(assignment.studentLinkId)||assignment.status!=='completed')return []
  const review=getCoachAssignmentReview(assignment.assignment)
  if(!review)return []
  const time=Date.parse(review.reviewedAt)
  if(!Number.isFinite(time)||time>now.getTime())return []
  const date=localCalendarDate(new Date(time))
  if(date.slice(0,7)!==month)return []
  return [{id:assignment.id,link:assignment.studentLinkId,date,time}]
 }).sort((a,b)=>b.time-a.time||a.id.localeCompare(b.id))[0]
}

export function monthCourtReport(sessions:Sessions,matches:Matches|null,now:Date,matchCutoff:string,trainingCutoff:string,work:TrainingCoachWork|null){
 const today=localCalendarDate(now),start=today.slice(0,8)+'01'
 const played=(matches??[]).filter(m=>m.match_date>=start&&m.match_date<=today)
 const totals=periodTotals(sessions,played,start,today)
 const form=matchPatterns(played)
 const limited=!matches||trainingCutoff>=start||matchCutoff>=start
 const previousEnd=shiftCalendarDay(start,-1),from=previousEnd.slice(0,8)+'01'
 const to=from.slice(0,8)+today.slice(8)
 // Compare only equal periods covered by both feeds. A missing log isn't a losing record.
 const previous=!limited&&to<=previousEnd&&matchCutoff<from&&trainingCutoff<from?
  periodTotals(sessions,matches,from,to):null
 const comparison=previous&&previous.days?{from,to,delta:totals.days-previous.days}:null
 const outcomes=played.slice().sort((a,b)=>b.match_date.localeCompare(a.match_date)).slice(0,8).reverse().map(m=>m.outcome)
 return {totals,form,limited,comparison,outcomes,missingMatches:matches===null,missingCoach:work===null,
  partialMatches:matchCutoff>=start,feedback:latestMonthReview(work,now)}
}
export type MonthCourtReport=ReturnType<typeof monthCourtReport>

export function monthActivityHtml(data:MonthCourtReport){
 const {totals:m,comparison:prev,limited,missingMatches}=data
 if(!m.days&&!missingMatches)return ''
 const activity=prev?(prev.delta===0?'Same number of active days':Math.abs(prev.delta)+' '+(prev.delta>0?'more':'fewer')+' active '+(Math.abs(prev.delta)===1?'day':'days'))+
  ' vs '+label(prev.from)+(prev.from===prev.to?'':'–'+Number(prev.to.slice(8))):''
 return `${limited?'<small>Loaded activity only</small>':''}<div class="month-totals">
  <div><small>Active days</small><b>${m.days||'–'}</b></div>
  <div><small>Drills</small><b>${m.sessions}</b><span>${m.minutes} min</span></div>
  <div><small>Matches</small><b>${missingMatches?'–':m.matches}</b>${m.matches?`<span>${m.record}</span>`:''}</div>
 </div>${missingMatches?'<span>Match log unavailable. Reopen to retry.</span>':activity?`<span class="month-compare">${activity}</span>`:''}`
}

export function monthMatchHtml({totals,form,outcomes,partialMatches}:MonthCourtReport){
 if(!totals.matches)return ''
 const stat=(title:string,record:string)=>`<div><span>${title}</span><b>${record}</b></div>`
 return `<details class="month-insight month-matches">
  <summary><span><small>${partialMatches?'Loaded matches':outcomes.length===totals.matches?'Match form':'Last 8 matches'}</small>
   <span class="month-strip" role="list" aria-label="Results, oldest first">${outcomes.map(outcome=>outcome==='Won'?'<b role="listitem" aria-label="Win">W</b>':'<b role="listitem" class="loss" aria-label="Loss">L</b>').join('')}</span></span></summary>
  <div class="month-lines">
   ${totals.matches>outcomes.length?`<small>${partialMatches?'Loaded': 'Full month'} · ${totals.matches} matches</small>`:''}
   ${form.formats.map(row=>stat(row.format==='singles'?'Singles':'Doubles',row.record)).join('')}
   ${form.scored?stat('Opening sets won',form.starts+' / '+form.scored):''}
   ${form.deciders?stat('Deciders won',form.closed+' / '+form.deciders):''}
  </div>
  ${form.scored<totals.matches?'<span>Set counts use complete best-of-three scores only.</span>':''}
 </details>`
}

export function monthFeedbackHtml({feedback,missingCoach}:MonthCourtReport){
 if(!feedback)return missingCoach?'<span>Coach feedback unavailable. Reopen to retry.</span>':''
 return `<details class="month-insight month-feedback">
  <summary><span><small>Latest coach feedback</small>${label(feedback.date)} · Private</span></summary>
  <div role="status"></div><div data-month-review></div>
 </details>`
}

// Discard the on-screen text when closed. Only an explicit open reads current feedback.
export function bindMonthFeedback(body:HTMLElement,expected:MonthCourtReport['feedback'],current:()=>boolean,read:()=>Promise<TrainingCoachWork>,open:(id:string,work:TrainingCoachWork)=>void){
 const panel=body.querySelector<HTMLDetailsElement>('.month-feedback')
 if(!panel||!expected)return
 const status=panel.querySelector<HTMLElement>('[role=status]')!
 const slot=panel.querySelector<HTMLElement>('[data-month-review]')!
 let generation=0
 panel.ontoggle=async()=>{
  const token=++generation
  const visible=()=>token===generation&&panel.open&&current()&&panel.isConnected
  slot.replaceChildren()
  status.textContent=''
  if(!visible())return
  status.textContent='Checking feedback…'
  try{
   const fresh=await read()
   if(!visible())return
   const latest=latestMonthReview(fresh,new Date())
   const assignment=fresh.assignments.find(a=>a.id===expected.id&&a.studentLinkId===expected.link)
   const review=assignment&&getCoachAssignmentReview(assignment.assignment)
   if(!assignment||!review||latest?.id!==expected.id||latest.link!==expected.link||latest.date!==expected.date){
    status.textContent='Feedback changed. Reopen My Week to refresh.'
    return
   }
   status.textContent=''
   slot.innerHTML=`<b>${html(assignment.title)}</b>
    ${review.note&&review.note!==review.nextFocus?`<p>${html(review.note)}</p>`:''}
    ${review.nextFocus?`<small>Next practice</small><p>${html(review.nextFocus)}</p>`:''}
    <button type="button" class="secondary">Open assignment</button>`
   slot.querySelector('button')!.onclick=()=>{if(visible())open(assignment.id,fresh)}
  }catch{if(visible())status.textContent='Couldn’t load feedback. Close and reopen to retry.'}
 }
}
