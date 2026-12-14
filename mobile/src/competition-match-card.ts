import {html} from './match-details'
import type {TennisMatchOutcome} from '../../lib/tennis-match-result'
import {nativeActionIcon} from './native-action-icons'

export function competitionScheduleClock(timeZone:string) {
 const parts=new Intl.DateTimeFormat('en-US',{
  timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
 }).formatToParts(new Date())
 const value=(type:Intl.DateTimeFormatPartTypes)=>parts.find(part=>part.type===type)?.value
 return {day:`${value('year')}-${value('month')}-${value('day')}`,time:`${value('hour')}:${value('minute')}`}
}

export function competitionScheduleJumpHtml(id:string,matchup:string,label='View in schedule',detail='') {
 return id?`<button type="button" class="secondary competition-schedule-jump" data-competition-schedule-jump="${html(id)}">
  <span>${html(label)}${detail?` <small class="competition-schedule-jump-detail">${html(detail)}</small>`:''}<span class="sr-only"> for ${html(matchup)}</span></span><span class="app-tool-arrow" aria-hidden="true">›</span>
 </button>`:''
}

export function bindCompetitionScheduleJumps(host:HTMLElement,open:(id:string,trigger:HTMLButtonElement)=>void) {
 host.querySelectorAll<HTMLButtonElement>('[data-competition-schedule-jump]').forEach(button=>{
  button.onclick=()=>open(button.dataset.competitionScheduleJump!,button)
 })
}

export function competitionScheduleJumpButton(host:HTMLElement,id:string) {
 return host.querySelector<HTMLButtonElement>(`[data-competition-schedule-jump="${CSS.escape(id)}"]`)
}

export function competitionScheduleReturnButton(label:string,onBack:()=>void){
 const button=document.createElement('button')
 button.type='button';button.className='secondary competition-schedule-return'
 button.innerHTML=nativeActionIcon('back')+'<span>'+html(label)+'</span>'
 button.onclick=()=>{if(button.isConnected)onBack()}
 return button
}

export function focusCompetitionMatch(host:HTMLElement,id:string,onBack:()=>void,backLabel='Back to overview') {
 const key=CSS.escape(id)
 const match=host.querySelector<HTMLElement>(`[data-competition-schedule-match="${key}"],[data-competition-draw-match="${key}"]`)
 const heading=match?.querySelector<HTMLElement>('.competition-opponents')
 if(!match||!heading)return false
 match.querySelector('.competition-schedule-return')?.remove()
 match.append(competitionScheduleReturnButton(backLabel,onBack))
 heading.tabIndex=-1
 heading.focus({preventScroll:true})
 match.scrollIntoView({block:'start'})
 return true
}

export function focusCalendarCompetitionMatch(host:HTMLElement,id:string,heading:HTMLElement|null,onBack:()=>void) {
 if(focusCompetitionMatch(host,id,onBack,'Back to calendar')||!heading)return
 const notice=document.createElement('p')
 notice.className='rating-context'
 notice.textContent='The match from Calendar isn’t in this published view.'
 notice.tabIndex=-1
 heading.after(notice)
 notice.focus()
}

export function competitionMatchGroupsHtml<T>(rows:T[],groupBy:(row:T)=>string,labelFor:(key:string)=>string,renderMatch:(row:T)=>string,summary?:(key:string,rows:T[])=>string) {
 const groups=new Map<string,T[]>()
 for(const row of rows){
  const key=groupBy(row),group=groups.get(key)||[]
  group.push(row)
  groups.set(key,group)
 }
 return `<div class="competition-match-groups">${[...groups].map(([key,group])=>`<section class="competition-match-group">
  <div class="competition-match-group-heading"><h4>${html(labelFor(key))}</h4><small>${group.length} ${group.length===1?'match':'matches'}</small></div>
  ${summary?.(key,group)||''}
  ${group.map(renderMatch).join('')}
 </section>`).join('')}</div>`
}

export function competitionScheduleHtml(date:string,time:string,location:string,locationLabel:'Venue'|'Court'='Venue') {
 if(!date&&!time&&!location)return ''
 return `<div class="fixture-schedule">
  ${date?`<p class="fixture-schedule-date"><span class="fixture-schedule-label">Date</span><span>${html(date)}</span></p>`:''}
  ${time?`<p class="fixture-schedule-time"><span class="fixture-schedule-label">Time</span><span>${html(time)}</span></p>`:''}
  ${location?`<p class="fixture-location"><span class="fixture-schedule-label">${locationLabel}</span><span>${html(location)}</span></p>`:''}
 </div>`
}

export function competitionOpponentsHtml(a:string,b:string,heading:'h3'|'h4'|'h5'|'h6'='h4') {
 return `<${heading} class="competition-opponents"><span class="competition-contender">${html(a)}</span> <span class="fixture-versus">vs</span> <span class="competition-contender">${html(b)}</span></${heading}>`
}

export function competitionOutcomeHtml(label:string,winner:string,score?:string,outcome:TennisMatchOutcome|'tie'='played') {
 return `<dl class="competition-outcome" data-outcome-kind="${html(outcome)}">
  <div><dt>${html(label)}</dt><dd${winner?outcome==='tie'?' data-recorded-tie':' data-recorded-winner':''}>${html(winner||'Not recorded')}</dd></div>
  ${score===undefined?'':`<div class="competition-outcome-score"><dt>${outcome==='walkover'||outcome==='retirement'?'Outcome':'Score'}</dt><dd>${html(score||'Not recorded')}</dd></div>`}
 </dl>`
}
