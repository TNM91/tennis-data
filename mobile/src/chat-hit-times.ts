import type { ChatHit } from '../../lib/chat-hit-contract'
import { listedHittingClub } from '../../lib/hitting-clubs'
import { hittingPlanStart, hittingPlanTimeZone } from '../../lib/hitting-plan'
import { todayDateKey } from '../../lib/team-room-match-flow'
import { addDaysToDateString } from '../../lib/tiq-league-calendar'
import { html } from './html'

type Slot = Pick<ChatHit,'date'|'time'>
export type HitPick = Slot & {start:Date}
type Selection = Slot & Pick<ChatHit,'clubId'>
const yearMs = 365 * 86400000
const halfHour = 30 * 60000
const clubTime = { timeZone:hittingPlanTimeZone }
const clock = new Intl.DateTimeFormat('en-US',{...clubTime,hourCycle:'h23',hour:'2-digit',minute:'2-digit'})
const weekday = new Intl.DateTimeFormat('en-US',{...clubTime,weekday:'short'})
const timeLabel = new Intl.DateTimeFormat('en-US',{...clubTime,hour:'numeric',minute:'2-digit'})
const fullLabel = new Intl.DateTimeFormat('en-US',{...clubTime,weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})

// These are editable suggestions, never a claim of court or player availability.
export function quickHitTimes(original?: ChatHit, now = new Date()) {
  const options: HitPick[] = []
  const add = (slot:Slot, expected?:number) => {
    const start=hittingPlanStart(slot)
    if (!start || (expected!==undefined && start.getTime()!==expected)) return
    const lead=start.getTime()-now.getTime()
    if (lead>0 && lead<=yearMs && (original || lead>=halfHour)) options.push({...slot,start})
  }
  if (original) {
    // Add elapsed minutes, but keep the local clock time across day/week changes.
    const later=new Date(Date.parse(original.startsAt)+halfHour)
    add({date:todayDateKey(later,hittingPlanTimeZone),time:clock.format(later)},later.getTime())
    for (const days of [1,7]) add({date:addDaysToDateString(original.date,days),time:original.time})
  } else {
    const today=todayDateKey(now,hittingPlanTimeZone)
    for (let day=0;day<4 && options.length<3;day++) {
      const date=addDaysToDateString(today,day)
      const weekend=[0,6].includes(new Date(date+'T12:00:00Z').getUTCDay())
      add({date,time:weekend?'09:00':'18:00'})
    }
  }
  return options
}

export function hitDraftIssue(next:Selection, original?:ChatHit, confirmed?:ChatHit, now=Date.now()) {
  const start=hittingPlanStart(next)
  if (!start || start.getTime()<=now) return 'Choose a future start time (Central).'
  if (start.getTime()-now>yearMs) return 'Choose a time within the next 365 days.'
  if (!listedHittingClub(next.clubId)) return 'Choose a listed club.'
  const same=(hit?:ChatHit)=>hit && next.date===hit.date && next.time===hit.time && next.clubId===hit.clubId
  if (same(confirmed)) return 'That hit is already confirmed. Go back to keep it.'
  if (same(original)) return 'Change the date, time or club before sending a suggestion.'
  return ''
}

export function quickHitMarkup(original?:ChatHit,added:readonly string[]=[],calendarPicks?:HitPick[]) {
  const choices=calendarPicks?.filter(p=>p.start.getTime()>Date.now())??quickHitTimes(original)
  if (!choices.length) return original?`<small>Confirmed · ${html(chatHitWhen(original))}</small>`:''
  const caption=original?(original.status==='accepted'?'Confirmed':'Proposed')+' · '+chatHitWhen(original):calendarPicks?'From your calendar · CT':'Quick picks · CT'
  return `<div class="hit-time-picks" role="group" aria-label="Quick times in Central time">
    <small>${html(caption)}</small>
    ${choices.map(({date,time,start})=>{
      const saved=added.includes(start.toISOString())
      return `<button class="secondary" type="button" data-hit-date="${date}" data-hit-time="${time}"
        ${saved?'disabled':''} aria-pressed="false" aria-label="${html(fullLabel.format(start))}${saved?', already added':''}">
        <span>${html(weekday.format(start))} ${Number(date.slice(-2))}</span><strong>${saved?'✓ Added':html(timeLabel.format(start))}</strong>
      </button>`
    }).join('')}
  </div>`
}

export const chatHitWhen = (hit:Pick<ChatHit,'startsAt'>) => new Intl.DateTimeFormat(undefined,{
  ...clubTime,weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short',
}).format(new Date(hit.startsAt))

export function bindHitTimes(form:HTMLFormElement) {
  const date=form.querySelector<HTMLInputElement>('input[name="date"]')!
  const time=form.querySelector<HTMLInputElement>('input[name="time"]')!
  const club=form.querySelector<HTMLSelectElement>('select[name="clubId"]')!
  const picks=form.querySelectorAll<HTMLButtonElement>('[data-hit-date]')
  const address=form.querySelector<HTMLElement>('[data-hit-address]')!
  const issue=form.querySelector<HTMLElement>('[data-hit-issue]')!
  const update=()=>{
    for(const button of picks)button.setAttribute('aria-pressed',String(button.dataset.hitDate===date.value && button.dataset.hitTime===time.value))
    const venue=listedHittingClub(club.value)
    const destination=venue&&form.hasAttribute('data-shared-hit')&&venue.name.length>16?
      venue.name+' · '+venue.destination:venue?.destination??''
    if(address.textContent!==destination) address.textContent=destination
    issue.textContent=''
  }
  for(const button of picks)button.onclick=()=>{
    date.value=button.dataset.hitDate!
    time.value=button.dataset.hitTime!
    form.dispatchEvent(new Event('input',{bubbles:true}))
  }
  form.addEventListener('input',update)
  update()
}
