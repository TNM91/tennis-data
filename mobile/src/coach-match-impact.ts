import type {SupabaseClient} from '@supabase/supabase-js'
import {html} from './html'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import {loadTiqAccount} from './tiq-account-data'
import {loadTrainingCoachWork} from './training-inbox-data'
import {loadPersonalMatches} from './personal-match-data'
import {loadCoachChatConnections} from './coach-chats-data'
import {progressMatches} from './tiq-practice-progress'
import {coachMatchDraft,coachMatchProgress,linkedDrills,sameDrill,type LinkedDrill} from './tiq-coach-loop'
import type {ReviewCard} from './tiq-match-review'
import type {WeekMatchSource} from './weekly-match-followup'
import './coach-match-impact.css'

type Source={owner:string;today:string;cards:readonly ReviewCard[]}
type Format=ReviewCard['format']
type Compose=(trigger:HTMLButtonElement,id:string,name:string,body:string)=>void
const date=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})

export async function readCoachDrills(client:SupabaseClient,owner:string,today:string,current:()=>boolean){
 const [work,account]=await Promise.all([loadTrainingCoachWork(client,owner,current),loadTiqAccount(client,owner,current)])
 return linkedDrills(work,account.coaches,today)
}

function count({hits,total}:{hits:number;total:number},when:'before'|'after'){
 if(!total)return `<span class="impact-count">No answers ${when}</span>`
 const marks=Array.from({length:total},(_,i)=>i<hits?'<i class="hit"></i>':'<i></i>').join('')
 return `<span class="impact-count">${hits} of ${total} ${when}<span aria-hidden="true">${marks}</span></span>`
}

// Both surfaces use the same answered questions. Keep the interpretation,
// match context and the unselected measure out of the editable draft.
export function mountDrillReport(panel:HTMLElement,client:SupabaseClient,source:Source,drill:LinkedDrill,format:Format,
 active:()=>boolean,compose?:Compose,week?:WeekMatchSource,notice?:(message:string)=>void){
 const {owner,today,cards}=source,{skill,coach}=drill
 const progress=coachMatchProgress(owner,cards,today,format,drill)
 if(!progress)return
 const {before,after,highlights}=progress
 const missing=week&&after.missing
 panel.innerHTML=`<div role="group" class="coach-impact" aria-label="Match reviews after practice">
  <small>${html(skill.skill)} · ${format}</small>
  <strong>${progress.summary}</strong><p>${html(progress.note)}</p>
  <div class="impact-sample">Matches · ${before.played} before · ${after.played} after</div>
  ${missing?`<button class="secondary" type="button" data-impact-review>Review ${date(missing.match_date)} match</button>`:''}
  ${highlights.length?`<fieldset><legend>${compose?'Choose what to share':'Your reviews'}</legend>
  ${highlights.map(h=>`<label class="impact-row" data-metric="${h.key}">${compose?`<input type="checkbox" value="${h.key}">`:''}
   <span>${h.label}<span class="impact-sr"> · </span><span class="impact-pair">${count(before.counts[h.key],'before')}<span class="impact-sr">, </span>${count(after.counts[h.key],'after')}</span></span></label>`).join('')}
  </fieldset>
  <p class="impact-help">Only answered questions count. Up to five matches in the four weeks on either side of check-in.</p>
  ${compose?`<p data-coach-preview hidden></p>
   <p class="impact-help">Review your message to ${html(coach.name)} before sending.</p>
   <button type="button" class="secondary" data-coach-update disabled>Open coach draft</button>`:''}`:''}
  <div role="status"></div>
 </div>`
 const report=panel.querySelector<HTMLElement>('.coach-impact')!
 const current=()=>active()&&report.isConnected
 const status=report.querySelector<HTMLElement>('[role=status]')!
 const review=report.querySelector<HTMLButtonElement>('[data-impact-review]')
 if(missing&&week&&review)review.onclick=()=>{
  if(current()&&!week.review(missing))status.textContent='Close My Week and refresh the match log to check the latest score.'
 }
 const send=report.querySelector<HTMLButtonElement>('[data-coach-update]')
 if(!compose||!send)return
 const checks=Array.from(report.querySelectorAll('input'))
 const preview=report.querySelector<HTMLElement>('[data-coach-preview]')!
 const selected=()=>checks.filter(c=>c.checked).map(c=>c.value)
 const text=()=>coachMatchDraft(format,drill,progress,selected())
 for(const check of checks)check.onchange=()=>{
  const body=text()
  preview.textContent=body
  preview.hidden=send.disabled=!body
 }
 send.onclick=async()=>{
  const draft=text()
  if(!current()||send.disabled||!draft)return
  for(const field of [...checks,send])field.disabled=true
  send.textContent='Checking connection…'
  status.textContent=''
  try{
   const [latest,chat,log]=await Promise.all([
    readCoachDrills(client,owner,today,current),loadCoachChatConnections(client,owner,current),
    week?loadPersonalMatches(client,owner,current):undefined
   ])
   if(!current())return
   const fresh=week&&log?[...week.posted(),...log.matches]:cards
   const recent=coachMatchProgress(owner,fresh,today,format,drill)
   if(localCalendarDate()!==today||!latest.some(item=>sameDrill(item,drill))||
    !chat.connections.some(link=>link.id===coach.id&&link.role==='player')||
    draft!==coachMatchDraft(format,drill,recent,selected())){
    const message='Your connection, assignment or reviews changed. Nothing was sent.'
    if(notice)notice(message)
    else report.innerHTML='<p role="status">'+message+' Reopen My Week to refresh.</p>'
    return
   }
   compose(send,coach.id,coach.name,draft)
  }catch{if(current())status.textContent='Couldn’t confirm this update. Nothing was sent. Try again.'}
  finally{if(current()){for(const field of [...checks,send])field.disabled=false;send.textContent='Open coach draft'}}
 }
}

// Keep My Week to one recent check-in. Don't present an apparent baseline
// from a truncated log, or combine singles with doubles.
export function mountWeekImpact(area:HTMLElement,client:SupabaseClient,source:Source,drills:LinkedDrill[],cutoff:string,
 current:()=>boolean,week:WeekMatchSource){
 const {cards,today}=source
 const matches=progressMatches(cards,today)
 const drill=drills.find(d=>d.day&&d.day>=shiftCalendarDay(today,-28)&&cutoff<shiftCalendarDay(d.day,-28)&&
  matches.some(m=>m.match_date>d.day))
 if(!drill)return
 const formats=Array.from(new Set(matches.filter(m=>m.match_date>drill.day).map(m=>m.format)))
 area.innerHTML=`<details class="week-impact">
  <summary><span><small>After practice · ${date(drill.day)}</small>
   <strong>${html(drill.skill.drill.title)}</strong>
   <span>See how it held up in matches</span></span></summary>
  <div data-impact-content></div>
 </details>`
 const details=area.querySelector('details')!
 const content=area.querySelector<HTMLElement>('[data-impact-content]')!
 const valid=()=>current()&&details.isConnected&&details.open&&!area.closest('[hidden]')
 const compose=week.compose
 details.ontoggle=()=>{
  content.replaceChildren()
  if(!valid())return
  content.innerHTML=`<p>Checked in with ${html(drill.coach.name)} on ${date(drill.day)}</p>
   ${formats.length>1?`<div role="group" aria-label="Match format">${formats.map(f=>
    `<button type="button" class="secondary" data-impact-format="${f}">${f==='singles'?'Singles':'Doubles'}</button>`).join('')}</div>`:''}
   <div class="prep-follow"></div>`
  const panel=content.querySelector<HTMLElement>('.prep-follow')!
  const switches=Array.from(content.querySelectorAll<HTMLButtonElement>('[data-impact-format]'))
  function paint(format:Format){
   for(const button of switches)button.setAttribute('aria-pressed',String(button.dataset.impactFormat===format))
   mountDrillReport(panel,client,source,drill!,format,valid,compose?(_,id,name,body)=>compose(id,name,body):undefined,week)
  }
  switches.forEach((button,i)=>button.onclick=()=>{
   if(valid()&&button.isConnected&&button.getAttribute('aria-pressed')!=='true')paint(formats[i])
  })
  paint(formats[0])
 }
}
