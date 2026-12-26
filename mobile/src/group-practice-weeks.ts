import {maxPracticeWeeks,weeklyStarts,type GroupPractice,type PracticeAttendance,type WeeklyPractice} from '../../lib/group-practice-contract'
import type {PlayerChatRoom} from '../../lib/player-chats-contract'
import {html} from './html'

const shortDate=(start:string)=>new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',weekday:'short'}).format(new Date(start))
const byStart=(a:GroupPractice,b:GroupPractice)=>Date.parse(a.startsAt)-Date.parse(b.startsAt)

export function repeatOptions(weeks=1) {
  return `<label>Repeat<select name="weeks">
    <option value="1">Doesn’t repeat</option>
    ${Array.from({length:maxPracticeWeeks-1},(_,i)=>`<option value="${i+2}"${weeks===i+2?' selected':''}>Weekly · ${i+2} dates</option>`).join('')}
  </select></label><div class="practice-dates" data-week-preview role="status" hidden></div>`
}

export function previewWeeks(form:HTMLFormElement,{date,time,weeks=1}:{date:string;time:string;weeks?:number}) {
  const preview=form.querySelector<HTMLElement>('[data-week-preview]')
  if(!preview)return
  preview.hidden=weeks===1
  form.querySelector('button[type=submit]')!.textContent=weeks===1?'Post practice':`Post ${weeks} practices`
  if(preview.hidden)return
  if(!date||!time){preview.textContent='Pick the first date and start time to preview your schedule.';return}
  try {
    const starts=weeklyStarts(date,time,weeks)
    preview.innerHTML=`<ol>${starts.map(start=>`<li><time datetime="${start}">${html(shortDate(start))}</time></li>`).join('')}</ol>
      Each date has its own sign-up and waitlist.`
  } catch(error) {
    preview.textContent=error instanceof Error?error.message:'Check the dates and start time.'
  }
}

function dateStatus(plan:GroupPractice) {
  if(plan.mine==='in')return 'Joined'
  if(plan.queue?.mine)return plan.queue.mine.until?'Held for you':'Waitlisted'
  if(plan.mine==='out')return 'Declined'
  const open=openSpots(plan)
  return open?open+' open':'Full'
}

const openSpots=(plan:GroupPractice)=>plan.capacity-plan.inCount-(plan.queue?.held??0)
const orderedDates=(selected:GroupPractice,weekly:WeeklyPractice)=>[selected,...weekly.later].sort(byStart)
function openDates(plans:GroupPractice[]){
  return plans.filter((p):p is GroupPractice & {revision:string}=>
    !!p.revision&&p.mine===null&&!p.queue?.mine&&openSpots(p)>0)
}

export function practiceDatePicker(selected:GroupPractice,weekly?:WeeklyPractice) {
  if(!weekly?.later.length)return ''
  return `<label class="practice-date-choice">Practice date<select data-practice-date>
    ${orderedDates(selected,weekly).map(plan=>`<option value="${html(plan.id)}"${plan.id===selected.id?' selected':''}>${html(shortDate(plan.startsAt))} · ${dateStatus(plan)}</option>`).join('')}
  </select></label>`
}

// Count dates, not distinct people. The same player can join several weeks.
export function practiceOverview(selected:GroupPractice,weekly:WeeklyPractice,manage:boolean) {
  const plans=orderedDates(selected,weekly)
  const records=manage?weekly.attendance:[]
  if(plans.length===1&&!records.length)return ''
  const {counts}=practiceParticipation(records)
  const showNames=plans.some(plan=>plan.players.length>0)
  const multiple=openDates(plans).length>1
  const joined=plans.filter(plan=>plan.mine==='in').length
  const held=plans.filter(plan=>plan.queue?.mine?.until).length
  const available=plans.filter(plan=>openSpots(plan)>0).length
  const hint=held?held+(held===1?' spot':' spots')+' held for you'
    :manage&&counts.unmarked?counts.unmarked+' unmarked'
    :manage?available?available+' with openings':'All dates full'
    :joined?joined+' joined':available?available+' with openings':'All dates full'
  const time=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',timeZoneName:'short'})
  const day=new Intl.DateTimeFormat(undefined,{day:'numeric'})
  const month=new Intl.DateTimeFormat(undefined,{month:'short'})
  const weekday=new Intl.DateTimeFormat(undefined,{weekday:'short'})
  return `<details class="practice-overview" data-week-roll="overview">
    <summary>
      <span><strong>Practice overview</strong><small>${plans.length} upcoming · ${hint}</small></span>
      <span class="practice-overview-arrow" aria-hidden="true"></span>
    </summary>
    ${showNames||multiple?`<div class="practice-agenda-tools">
      ${multiple?'<button type="button" class="secondary" data-pick-dates>Join multiple dates</button>':''}
      ${showNames?'<button type="button" class="secondary" data-overview-players aria-expanded="false" aria-controls="practice-agenda">Show players</button>':''}
    </div>`:''}
    <div id="practice-agenda" class="practice-agenda" role="group" aria-label="Upcoming dates">
      ${plans.map(plan=>{
        const start=new Date(plan.startsAt)
        const open=openSpots(plan)
        const reserved=plan.queue?.held??0
        // Reserved players are still in the queue until they claim a place.
        const waiting=(plan.queue?.waiting??0)-reserved
        const more=plan.inCount-plan.players.length
        const status=plan.queue?.mine?.until?'Held for you':plan.queue?.mine?'Waitlist #'+plan.queue.mine.position:dateStatus(plan)
        const counts=[plan.inCount+' of '+plan.capacity+' in',reserved?reserved+' held':'',waiting?waiting+' waiting':'']
        if(open&&(plan.mine||plan.queue?.mine))counts.push(open+' open')
        const current=plan.id===selected.id
        return `<button type="button" class="secondary" data-overview-date="${html(plan.id)}"${current?' aria-current="true"':''}>
          <time datetime="${html(plan.startsAt)}"><span>${html(month.format(start))}</span>${html(day.format(start))}</time>
          <span class="practice-agenda-copy">
            <strong>${html(weekday.format(start))} · ${html(time.format(start))}</strong>
            <span class="practice-agenda-place">${html(plan.court)}</span>
            <span class="practice-agenda-count">${counts.filter(Boolean).join(' · ')}</span>
            ${plan.players.length?`<span class="practice-agenda-players" hidden>Playing · ${plan.players.map(p=>html(p.name)).join(', ')}${more>0?' +'+more+' more':''}</span>`:''}
            <span class="practice-agenda-status"${plan.mine==='in'||plan.queue?.mine?.until?' data-accent':''}>${status}</span>
          </span>
          <span class="practice-overview-arrow" aria-hidden="true"></span>
        </button>`
      }).join('')}
    </div>
    ${records.length?`<button type="button" data-overview-attendance class="secondary">
      <span><strong>${counts.unmarked?'Finish attendance':'Review attendance'}</strong>
        <small>${counts.here} here · ${counts.missed} missed · ${counts.unmarked} unmarked</small></span>
      <span class="practice-overview-arrow" aria-hidden="true"></span></button>`:''}
  </details>`
}

// Keep choices local to this room view. A refresh, role change or navigation
// discards the draft instead of carrying selections into a different schedule.
export function bindPracticeJoin(overview:HTMLDetailsElement,selected:GroupPractice,weekly:WeeklyPractice,
  submit:(dates:{id:string;revision:string}[])=>void){
  const launch=overview.querySelector<HTMLButtonElement>('[data-pick-dates]')
  if(!launch)return
  const dates=openDates(orderedDates(selected,weekly))
  const when=new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric'})
  const time=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',timeZoneName:'short'})
  const description=(date:GroupPractice)=>{
    const start=new Date(date.startsAt)
    return `<span><strong>${html(when.format(start))} <span class="practice-join-time">${html(time.format(start))}</span></strong><small>${html(date.court)}</small></span>`
  }
  launch.onclick=()=>{
    if(overview.hasAttribute('data-picking'))return
    const panel=document.createElement('section')
    panel.className='practice-join'
    panel.setAttribute('aria-labelledby','join-dates-title')
    const picked=new Set<string>()
    overview.setAttribute('data-picking','')
    overview.append(panel)
    const close=()=>{
      panel.remove()
      overview.removeAttribute('data-picking')
      launch.focus({preventScroll:true})
      overview.scrollIntoView({block:'start'})
    }
    const display=(review:boolean)=>{
      const chosen=dates.filter(date=>picked.has(date.id))
      const count=chosen.length
      panel.innerHTML=`<div class="practice-join-heading">
        <strong id="join-dates-title" tabindex="-1">${review?'Review dates':'Choose dates'}</strong>
        <button type="button" class="secondary" data-cancel-dates>Cancel</button>
      </div>
      ${review?`<ul>${chosen.map(date=>`<li>${description(date)}</li>`).join('')}</ul>
        <small>Your other replies and waitlists won’t change.</small>
        <button type="button" data-confirm-dates>Join ${count===1?'1 date':count+' dates'}</button>
        <button type="button" class="secondary" data-change-dates>Edit dates</button>`:
        `<small>Open practices you haven’t replied to yet.</small>
        <div class="practice-join-heading"><span aria-live="polite" data-picked-count></span>
          <button type="button" class="secondary" data-all-dates></button>
        </div>
        ${dates.map(date=>`<button type="button" class="secondary" data-join-date="${html(date.id)}">
          ${description(date)}<span class="practice-join-space">${openSpots(date)} open</span></button>`).join('')}
        <button type="button" data-review-dates>Review dates</button>`}`
      const button=(attr:string)=>panel.querySelector<HTMLButtonElement>('['+attr+']')!
      button('data-cancel-dates').onclick=close
      if(review){
        button('data-change-dates').onclick=()=>display(false)
        button('data-confirm-dates').onclick=()=>submit(chosen.map(({id,revision})=>({id,revision})))
      }else{
        const all=button('data-all-dates'),next=button('data-review-dates')
        const options=panel.querySelectorAll<HTMLButtonElement>('[data-join-date]')
        const update=()=>{
          panel.querySelector('[data-picked-count]')!.textContent=picked.size+' of '+dates.length+' selected'
          all.textContent=picked.size===dates.length?'Clear all':'Select all'
          next.disabled=picked.size===0
          options.forEach(item=>item.setAttribute('aria-pressed',String(picked.has(item.dataset.joinDate!))))
        }
        all.onclick=()=>{
          if(picked.size===dates.length)picked.clear()
          else dates.forEach(date=>picked.add(date.id))
          update()
        }
        options.forEach(item=>item.onclick=()=>{
          const id=item.dataset.joinDate!
          if(picked.has(id))picked.delete(id)
          else picked.add(id)
          update()
        })
        next.onclick=()=>display(true)
        update()
      }
      panel.querySelector<HTMLElement>('#join-dates-title')?.focus({preventScroll:true})
      overview.scrollIntoView({block:'start'})
    }
    display(false)
  }
}

// The wire format always leads with the next date. Only the displayed room
// follows the player’s selection across updates and reminder links.
export function selectPracticeDate(room:PlayerChatRoom,id?:string) {
  const current=room.practice,weekly=room.weekly
  if(!id||!current||!weekly||current.id===id)return
  const target=weekly.later.find(item=>item.id===id)
  if(!target)return
  weekly.later=[current,...weekly.later.filter(item=>item.id!==id)].sort(byStart)
  room.practice=target
}

type Appearance={practice:string;startsAt:string;attended:boolean|null}
export function practiceParticipation(records:PracticeAttendance[]) {
  const players=new Map<string,{id:string;name:string;dates:Appearance[]}>()
  const counts={here:0,missed:0,unmarked:0}
  for(const day of records){
    for(const {id,name,attended} of day.players){
      const player=players.get(id)??{id,name,dates:[] as Appearance[]}
      player.dates.push({practice:day.id,startsAt:day.startsAt,attended})
      players.set(id,player)
      counts[attended===null?'unmarked':attended?'here':'missed']++
    }
  }
  return {counts,players:Array.from(players.values()).sort((a,b)=>a.name.localeCompare(b.name))}
}

function playerHistory(records:PracticeAttendance[]){
  const {counts,players}=practiceParticipation(records)
  const date=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'})
  return `<details data-week-roll="players" class="practice-participation">
    <summary>Player history · ${players.length}</summary>
    <p>Up to 6 weekly practices in the last 30 days. Tap a date to review a sign-up.</p>
    <dl class="practice-totals">
      <div><dt>Here</dt><dd>${counts.here}</dd></div>
      <div><dt>Missed</dt><dd>${counts.missed}</dd></div>
      <div><dt>Unmarked</dt><dd>${counts.unmarked}</dd></div>
    </dl>
    ${players.map(person=>`<section class="practice-player-history" aria-label="${html(person.name)}">
      <strong>${html(person.name)}</strong>
      <div>${person.dates.map(item=>{
        const status=item.attended===null?'Unmarked':item.attended?'Here':'Missed'
        return `<button class="secondary" type="button" data-review-practice="${html(item.practice)}"
          data-review-player="${html(person.id)}" data-mark="${status}"
          aria-label="${html(person.name+', '+shortDate(item.startsAt)+', '+status+'. Review attendance')}">
          <time datetime="${html(item.startsAt)}">${html(date.format(new Date(item.startsAt)))}</time>
          <span>${status}</span>
        </button>`
      }).join('')}</div>
    </section>`).join('')}
  </details>`
}

export function weeklyAttendance(records:PracticeAttendance[]) {
  if(!records.length)return ''
  return `<details class="weekly-attendance" data-week-roll="history"><summary>Practice attendance</summary>
    <p>Only you can see these marks. Tap again to clear.</p>
    ${playerHistory(records)}
    ${records.map(day=>`<details data-week-roll="${html(day.id)}">
      <summary>${html(shortDate(day.startsAt))} · ${day.players.filter(p=>p.attended).length} of ${day.players.length} here</summary>
      <p>${html(day.court)}</p>
      ${day.players.map(player=>`<div role="group" aria-label="${html(player.name)}">
        <strong>${html(player.name)}</strong>
        ${[true,false].map(value=>`<button type="button" class="secondary" data-attendance-player="${html(player.id)}"
          data-attendance-state="${value}" aria-pressed="${player.attended===value}">${value?'Here':'Missed'}</button>`).join('')}
      </div>`).join('')}
    </details>`).join('')}
  </details>`
}
