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
  const open=plan.capacity-plan.inCount-(plan.queue?.held??0)
  return open?open+' open':'Full'
}

export function practiceDatePicker(selected:GroupPractice,weekly?:WeeklyPractice) {
  if(!weekly?.later.length)return ''
  return `<label class="practice-date-choice">Practice date<select data-practice-date>
    ${[selected,...weekly.later].sort(byStart).map(plan=>`<option value="${html(plan.id)}"${plan.id===selected.id?' selected':''}>${html(shortDate(plan.startsAt))} · ${dateStatus(plan)}</option>`).join('')}
  </select></label>`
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
