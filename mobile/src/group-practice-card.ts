import {practiceLeads,type GroupPractice,type PracticeLead,type PracticeReminder,type WeeklyPractice} from '../../lib/group-practice-contract'
import {practiceDatePicker,repeatOptions} from './group-practice-weeks'
import { hitVenue,type ChatHit } from '../../lib/chat-hit-contract'
import {hittingPlanTimeZone} from '../../lib/hitting-plan'
import { listedHittingClub } from '../../lib/hitting-clubs'
import { chatHitEvent,hasPracticeEditor,practiceClub,practiceEvent,practiceMinutes,samePracticeSlot,type PracticeCalendarCopy } from './group-practice-calendar'
import { clubBookingPhone } from './explore-court-catalog'
import { hittingClubOptions } from './hitting-club-picker'
import { chatHitWhen, quickHitMarkup, type HitPick } from './chat-hit-times'
import { hitCalendarMarkup } from './chat-hit-calendar'
import type { SavedCourts } from './explore-saved-courts'
import { html } from './html'
import {meetupAdvice} from './chat-safety-copy'
import websiteUi from '../generated/website-ui.json'

export type GroupPracticeDraft = {
  date:string;time:string;court:string;capacity:string;revision?:string;id?:string;startsAt?:string;weeks?:number
  polling?:boolean;poll?:{starts:string[];clubId:string;date:string;time:string}
}
export type ChatHitDraft = {date:string;time:string;clubId:string;replaces?:string;options?:{startsAt:string;warning:boolean}[];calendarPicks?:HitPick[]
  shared?:{player:string;start:string;court:string}}
const pad = (value:number) => String(value).padStart(2,'0')
export const planHeading=(title:string,id:string,topic:'calendar'|'matchup')=>`<header class="chat-plan-heading"><span class="chat-plan-symbol" aria-hidden="true">${websiteUi.icons[topic]}</span><h3 id="${html(id)}" tabindex="-1">${html(title)}</h3></header>`
export const practiceMode=(poll:boolean,weekly=false)=>`<div class="practice-mode" role="group" aria-label="Scheduling method">
  <button class="secondary" type="button" data-practice-mode="single" aria-pressed="${!poll}">${weekly?'Set dates':'One time'}</button>
  <button class="secondary" type="button" data-practice-mode="poll" aria-pressed="${poll}">Poll group</button>
</div>`
const planFacts=(startsAt:string,when:string,court:string)=>`<dl class="chat-plan-facts"><div><dt>When</dt><dd><time datetime="${html(startsAt)}">${html(when)}</time></dd></div><div><dt>Where</dt><dd>${html(court)}</dd></div></dl>`
export const practiceDateTime = (draft: Pick<GroupPracticeDraft,'date'|'time'>,central=false) => `<div class="group-practice-fields">
  <label>Date<input type="date" name="date" value="${html(draft.date)}" required></label>
  <label>${central?'Start time (CT)':'Start time'}<input type="time" name="time" value="${html(draft.time)}" required></label>
</div>`
export function newGroupPracticeDraft(practice?:GroupPractice):GroupPracticeDraft {
  if (!practice?.revision) return {date:'',time:'',court:'',capacity:'4'}
  const starts = new Date(practice.startsAt)
  return {
    date:`${starts.getFullYear()}-${pad(starts.getMonth()+1)}-${pad(starts.getDate())}`,
    time:`${pad(starts.getHours())}:${pad(starts.getMinutes())}`,
    court:practice.court,capacity:String(practice.capacity),revision:practice.revision,id:practice.id,startsAt:practice.startsAt,
  }
}

function practiceEnd(start:string,end:string) {
  const finish=new Date(end)
  return new Intl.DateTimeFormat(undefined,{
    weekday:new Date(start).toDateString()===finish.toDateString()?undefined:'short',
    hour:'numeric',minute:'2-digit',timeZoneName:'short',
  }).format(finish)
}

function practiceTools(practice:GroupPractice,copy?:PracticeCalendarCopy) {
  const check=practice.mine!=='in'
  const club=practiceClub(practice.court)
  const event=practiceEvent(practice)
  if(!check&&!club&&!event)return ''
  const apple=event&&hasPracticeEditor()
  const changed=copy&&!samePracticeSlot(copy,practice)
  const key=[practice.id,practice.revision,practice.queue?.mine?.until].join('|')
  return `<div class="practice-tools"${check?` data-practice-check-panel="${html(key)}" data-calendar-at="${new Date(practice.startsAt).toISOString()}"`:''}>
    ${check?'<button class="secondary" type="button" data-practice-check>Check my calendar</button>':''}
    ${event&&changed?'<span class="practice-calendar-change" role="status">Practice changed. Update the time or court in your calendar if you saved it.</span>':''}
    ${event?`<span class="practice-calendar-linked">In your TenAceIQ calendar</span>
      <button class="secondary" type="button" data-group-calendar aria-expanded="false" aria-controls="practice-calendar-options">Calendar options${websiteUi.actionIcons.down}</button>`:''}
    ${club?'<button class="secondary" type="button" data-group-directions>Directions</button>':''}
    ${event?`<div id="practice-calendar-options" class="practice-calendar-options" role="group" aria-label="Practice calendar options" hidden>
      <strong>${html(event.title)}</strong>
      <span class="practice-estimate">${practiceMinutes} min estimated · Ends around <time datetime="${event.end}">${html(practiceEnd(event.start,event.end))}</time></span>
      ${club||event.location!==practice.court.trim()?`<span>${html(club?.destination??event.location)}</span>`:''}
      <button class="secondary" type="button" data-group-export="${apple?'apple':'file'}">${apple?'Apple Calendar':'Calendar file (.ics)'}</button>
      <button class="secondary" type="button" data-group-export="google">Google Calendar</button>
      <span>TenAceIQ follows schedule changes automatically. If you save a copy elsewhere, update it there when the practice moves or is cancelled.</span>
    </div>`:''}
    ${check?`<span aria-live="polite" aria-atomic="true" data-practice-result></span>`:''}
  </div>`
}

const reminderTime:Record<PracticeLead,string>={0:'Off',30:'30 min',60:'1 hour',120:'2 hours',1440:'1 day'}
function reminderOptions(reminder:PracticeReminder,startsAt:string) {
  const {minutes,muted,phone}=reminder
  const time=minutes===0?'Off':muted?'Paused':reminderTime[minutes]+' before'
  const due=Date.parse(startsAt)-minutes*60000
  const channel=!minutes?'Reminders are off. You’re still signed up.':
    muted?'Reminders are paused. Check group mute and Schedule alerts in Settings.':
    phone?'Phone alerts are checked every 15 minutes.':'Updates only. Enable Practice & coaching alerts in Settings for phone reminders.'
  const when=due<=Date.now()?'Due now in Updates':'In Updates · '+new Intl.DateTimeFormat(undefined,{
    weekday:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short',
  }).format(due)
  return `<details class="practice-reminder">
    <summary><span aria-hidden="true">${websiteUi.icons.alerts}</span>My reminder<strong>${time}</strong>${websiteUi.actionIcons.down}</summary>
    <div role="group" aria-label="Remind me before practice">
      ${practiceLeads.map(value=>`<button type="button" class="secondary" data-practice-lead="${value}" aria-pressed="${minutes===value}">${value?reminderTime[value]:'Turn off reminder'}</button>`).join('')}
    </div>
    ${minutes&&!muted?`<p class="practice-reminder-time">${html(when)}</p>`:''}
    <p>${channel} Only you see this setting.</p>
  </details>`
}

function practiceCapacity({capacity,inCount,queue}:GroupPractice) {
  const held=queue?.held??0
  const open=capacity-inCount-held
  return `<span class="practice-spaces" data-practice-availability>
    ${held?`<span>${held} held</span> · `:''}${open} open</span>
    <span class="practice-meter" aria-hidden="true" data-practice-availability>${
      '<i class="filled"></i>'.repeat(inCount)+'<i class="held"></i>'.repeat(held)+'<i></i>'.repeat(open)
    }</span>`
}

export function groupPracticeCard(practice:GroupPractice|null,manage:boolean,draft:GroupPracticeDraft|null,
  {native,canPoll,managed,copy,weekly}:{native:boolean;canPoll:boolean;managed:boolean;copy?:PracticeCalendarCopy;weekly?:WeeklyPractice}) {
  const editing = Boolean(draft?.revision && draft.id===practice?.id)
  if (draft && manage && (editing || !practice && !draft.revision)) return `<section class="group-practice-card${native?' chat-plan-card':''}" aria-labelledby="group-practice-title">
    ${native?planHeading(editing?'Edit practice':'Schedule practice','group-practice-title','calendar'):`<h3 id="group-practice-title">${editing?'Edit practice':'Schedule practice'}</h3>`}
    <form data-group-practice>
      ${canPoll&&!editing?practiceMode(false,!!weekly):''}
      ${practiceDateTime(draft)}
      ${weekly&&!editing?repeatOptions(draft.weeks):''}
      ${weekly?.later.length&&editing?'<p>Changes apply only to this date.</p>':''}
      <label>Court or club<input type="text" name="court" value="${html(draft.court)}" placeholder="Club name, court 2" maxlength="120" required></label>
      <label>Spots<input type="number" inputmode="numeric" name="capacity" value="${html(draft.capacity)}" min="2" max="32" required></label>
      ${editing?'<p>Time or court changes alert players on the list who have schedule alerts on.</p>':''}
      <button type="submit">${editing?'Save changes':'Post practice'}</button>
      <button type="button" class="secondary" data-practice-dismiss>Back</button>
    </form>
  </section>`
  if (!practice) return manage ? '<button type="button" class="secondary" data-practice-start>Schedule practice</button>' : ''
  const starts = new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
    .format(new Date(practice.startsAt))
  const queue=native&&practice.revision?practice.queue:undefined
  const spot=queue?.mine
  const full = practice.inCount+(queue?.held??0)>=practice.capacity
  const response = spot?'':practice.mine==='in'?'You’re on the list.':practice.mine==='out'?'You declined.':full&&!queue?'All spots are taken.':''
  const canWait=queue&&full&&practice.mine!=='in'&&!spot
  const offerNotice=spot?.notice==='paused'?'Alerts are paused. Check here for a spot.':
    spot?.notice==='phone'?'Look for a private alert on your phone and in Updates.':
    spot?.notice==='updates'?'Check Updates for your private offer.':'Check here for your offer.'
  const expires=spot?.until?new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(spot.until)):null
  const waitlist=spot||canWait?`<div class="practice-waitlist" role="status" ${expires?'data-practice-offer':''}>
    <strong>${expires?'Spot held for you':spot?'You’re #'+spot.position+' on the waitlist':queue?.held?'Open spots are reserved':'Practice is full'}</strong>
    <p>${expires?'Claim by '+html(expires)+'.':spot?offerNotice+' You’ll have up to 30 minutes to claim.':
      (queue?.waiting?queue.waiting+' waiting. ':'')+'Join for a private offer when a spot opens.'}</p>
  </div>`:queue?.waiting?`<p class="practice-queue-count">${queue.waiting} on the waitlist</p>`:''
  const players = practice.players.map(player=>`<li>${html(player.name)}</li>`).join('')
  return `<section class="group-practice-card${native?' chat-plan-card':''}${queue||managed?' practice-signup':''}" aria-labelledby="group-practice-title">
    ${native?planHeading('Upcoming practice','group-practice-title','calendar')+practiceDatePicker(practice,weekly)+planFacts(practice.startsAt,starts,practice.court):`<h3 id="group-practice-title">Upcoming practice</h3><p><time datetime="${html(practice.startsAt)}">${html(starts)}</time></p>
    <p>${html(practice.court)}</p>
    `}
    ${managed?practiceTools(practice,copy):''}
    ${managed&&queue?.reminder&&practice.mine==='in'?reminderOptions(queue.reminder,practice.startsAt):''}
    ${native?`<div class="chat-plan-attendance"><strong>${practice.inCount} of ${practice.capacity} spots filled</strong>
      ${queue?practiceCapacity(practice):''}
      ${response?`<span class="chat-plan-status" data-plan-state="${practice.mine??'full'}">${response}</span>`:''}</div>`:`<p><strong>${practice.inCount} of ${practice.capacity} spots filled</strong>${response?' · '+response:''}</p>`}
    ${players?`<details data-practice-players="${html(practice.id)}"><summary>Who’s in</summary><ul role="list">${players}</ul></details>`:''}
    ${waitlist}
    ${native&&practice.mine!=='in'&&(!full||expires)?meetupAdvice:''}
    <div class="player-chat-actions">
      ${expires?'<button type="button" data-practice-queue="claim">Claim spot</button>':''}
      ${spot?`<button type="button" class="secondary" data-practice-queue="leave">${expires?'Pass spot':'Leave waitlist'}</button>`:''}
      ${canWait?'<button type="button" data-practice-queue="wait">Join waitlist</button>':''}
      ${!spot&&practice.mine!=='in'&&!full?'<button type="button" data-practice-rsvp="in">Join practice</button>':''}
      ${!spot&&practice.mine!=='out'?'<button type="button" class="secondary" data-practice-rsvp="out">Can’t make it</button>':''}
    </div>
    ${manage?`<div class="player-chat-actions${native?' chat-plan-admin':''}">${practice.revision?'<button type="button" class="secondary" data-practice-edit>Edit practice</button>':''}
      <button type="button" class="secondary" data-practice-cancel>Cancel practice</button></div>`:''}
  </section>`
}

function hitOptions(starts:string[],reply:boolean,choice?:string) {
  const available=starts.filter(start=>Date.parse(start)>Date.now())
  if(!available.length)return '<p>These times have passed.</p>'
  return `<div class="hit-options" role="group" aria-label="Offered times">
    <small>${reply?'Pick a time to review':'Times offered'}</small>
    ${available.map(startsAt=>{
      const time=`<time datetime="${html(startsAt)}">${html(chatHitWhen({startsAt}))}</time>`
      return reply?`<button type="button" class="secondary" data-hit-option="${html(startsAt)}" aria-pressed="${startsAt===choice}">
        ${time}<span aria-hidden="true">${startsAt===choice?'✓':''}</span><small class="poll-check-result" hidden></small></button>`:time
    }).join('')}
    ${reply&&available.length>1?`<div data-hit-compare>
      <button type="button" class="secondary" data-compare-all>Compare with my calendar</button>
      <p role="status"></p>
    </div>`:''}
  </div>`
}

function hitTools(hit:ChatHit,pendingChange:boolean,copy?:PracticeCalendarCopy,agenda=false) {
  const club=listedHittingClub(hit.clubId)
  const event=chatHitEvent(hit)
  if(!club||!event)return ''
  const phone=clubBookingPhone(club)
  const apple=hasPracticeEditor()
  const changed=copy&&Date.parse(copy.startsAt)>Date.now()&&!samePracticeSlot(copy,{...hit,court:hit.clubId})
  return `<div class="practice-tools hit-tools">
    <span>Reserve the court separately.</span>
    <div class="hit-venue-actions">
      <button type="button" class="secondary" aria-haspopup="dialog" data-chat-hit-directions="${pendingChange?'confirmed':''}"${pendingChange?' aria-label="Directions to confirmed club"':''}>Directions</button>
      ${phone?`<a href="${html(phone.href)}" aria-label="Call club at ${html(phone.label)}">Call club</a>`:''}
    </div>
    <button type="button" class="secondary" data-chat-game-plan="${pendingChange?'confirmed':''}" aria-haspopup="dialog">My game plan</button>
    ${changed?'<span class="practice-calendar-change" role="status">Plan changed. Update your calendar copy if you saved one.</span>':''}
    ${agenda?'<button type="button" data-hit-agenda>View in TenAceIQ Calendar</button>':''}
    <button type="button" class="secondary" data-group-calendar aria-expanded="false" aria-controls="hit-calendar-options">Calendar options${websiteUi.actionIcons.down}</button>
    <div id="hit-calendar-options" class="practice-calendar-options" role="group" aria-label="Confirmed hit calendar options" hidden>
      <strong>${html(chatHitWhen(hit))}</strong>
      <span>${html(hitVenue(event.location,hit))}</span>
      <span>${practiceMinutes} min estimated · Only TenAceIQ follows changes automatically.</span>
      <button type="button" class="secondary" data-hit-export="${apple?'apple':'file'}">${apple?'Apple Calendar':'Calendar file (.ics)'}</button>
      <button type="button" class="secondary" data-hit-export="google">Google Calendar</button>
    </div>
  </div>`
}

export function chatHitCard(hit: ChatHit|null, owner: string, draft: ChatHitDraft|null, saved:SavedCourts,
  confirmedHit:ChatHit|undefined, canSuggest:boolean,native=false,canOffer=false,choice?:string,copy?:PracticeCalendarCopy,agenda=false) {
  const multi=native&&canOffer&&!draft?.replaces
  const options=multi?draft?.options??[]:[]
  if(native&&draft?.shared)return `<section class="group-practice-card chat-plan-card" aria-labelledby="chat-hit-title">
    <div class="quick-play">
      <small>YOUR SHARED TIME</small>
      <h3 id="chat-hit-title" tabindex="-1"><time datetime="${html(draft.shared.start)}">${html(new Date(draft.shared.start).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:hittingPlanTimeZone}))}<br>${html(new Date(draft.shared.start).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZoneName:'short',timeZone:hittingPlanTimeZone}))}</time></h3>
      <p>Once your partner accepts, this hit goes on both TenAceIQ calendars.</p>
    </div>
    <form data-chat-hit-form data-shared-hit>
      <input type="hidden" name="date" value="${html(draft.date)}">
      <input type="hidden" name="time" value="${html(draft.time)}">
      <label>Club<select name="clubId" required>
        <option value="">Choose a club</option>${hittingClubOptions(saved,draft.clubId)}
      </select></label>
      <p data-hit-address aria-live="polite"></p>
      <label>Court number (optional)<input type="text" inputmode="numeric" maxlength="2" autocomplete="off" name="courtNumber" placeholder="If known" value="${html(draft.shared.court)}"></label>
      <p>Reserve the court separately. Meet at the club and let someone know your plans.</p>
      ${hitCalendarMarkup}
      <p data-hit-issue tabindex="-1" role="alert"></p>
      <button type="submit">Send invitation</button>
      <button type="button" class="secondary" data-hit-other-time>Propose a different time</button>
      <button type="button" class="secondary" data-chat-hit-dismiss>Cancel</button>
    </form>
  </section>`
  if (draft) return `<section class="group-practice-card${native?' chat-plan-card':''}" aria-labelledby="chat-hit-title">
    ${native?planHeading(draft.replaces?'Suggest another time':'Plan a hit','chat-hit-title','matchup'):`<h3 id="chat-hit-title" tabindex="-1">${draft.replaces?'Suggest another time':'Plan a hit'}</h3>`}
    <form data-chat-hit-form>
      ${multi?'<p>Offer up to three times at one club. Your partner picks one for both calendars.</p>':''}
      ${options.length?`<div class="hit-options" role="group" aria-label="Times to offer">
        ${options.map((slot,i)=>`<div class="hit-option-saved">
          <time datetime="${html(slot.startsAt)}">${html(chatHitWhen(slot))}<small data-hit-saved-check>${slot.warning?'Check your calendar':''}</small></time>
          <button type="button" class="secondary" data-hit-remove="${i}" aria-label="Remove ${html(chatHitWhen(slot))}">Remove</button>
        </div>`).join('')}
      </div>`:''}
      ${native?quickHitMarkup(draft.replaces && hit?.id===draft.replaces ? hit : undefined,options.map(slot=>slot.startsAt),draft.calendarPicks):''}
      ${native&&!draft.replaces&&!draft.calendarPicks&&!options.length?'<button type="button" class="secondary" data-hit-use-calendar>Check my times</button><small role="status" data-hit-pick-status></small>':''}
      ${practiceDateTime(draft,true)}
      <label>Club<select name="clubId" required>
        <option value="">Choose a club</option>${hittingClubOptions(saved,draft.clubId)}
      </select></label>
      ${native?'<p data-hit-address aria-live="polite"></p>':''}
      ${draft.replaces&&(confirmedHit||hit?.status==='accepted')?'<p>Your confirmed hit stays on both calendars until the change is accepted.</p>':''}
      ${native?meetupAdvice:''}
      ${native?hitCalendarMarkup:''}
      ${multi&&!options.length?'<button type="button" class="secondary" data-hit-backups hidden></button>':''}
      ${native?'<p data-hit-issue tabindex="-1" role="alert"></p>':''}
      ${multi&&options.length<2?'<button type="button" class="secondary" data-hit-add>+ Add another time</button>':''}
      <button type="submit">${draft.replaces?'Send suggestion':options.length?`Send ${options.length+1} times`:'Send proposal'}</button>
      ${options.length?'<button type="button" class="secondary" data-hit-undo>Cancel extra time</button>':
        '<button type="button" class="secondary" data-chat-hit-dismiss>Back</button>'}
    </form>
  </section>`
  const start = '<button type="button" class="secondary" data-chat-hit-start>Plan a hit</button>'
  const court = listedHittingClub(hit?.clubId)
  if (!hit || !court) return start
  const own = hit.proposedBy===owner
  const status = {
    accepted:'Confirmed · On both calendars', proposed:own?'Waiting for a reply':'Waiting for your reply',
    declined:'Declined',cancelled:'Cancelled',
  }[hit.status]
  const reply = hit.status==='proposed' && !own
  const offers=native&&hit.status==='proposed'?hit.offeredStarts:undefined
  const cancel = hit.status==='accepted' || (hit.status==='proposed' && own)
  const confirmedClub=listedHittingClub(confirmedHit?.clubId)
  const tools=native?hitTools(confirmedHit??hit,!!confirmedHit,copy,agenda):''
  return `<section class="group-practice-card${native?' chat-plan-card':''}" aria-labelledby="chat-hit-title">
    ${native?planHeading('Hitting plan','chat-hit-title','matchup'):'<h3 id="chat-hit-title" tabindex="-1">Hitting plan</h3>'}
    ${confirmedHit&&confirmedClub?native?`<div class="chat-plan-confirmed"><p class="chat-plan-status" data-plan-state="confirmed"><strong>Currently confirmed</strong></p>${planFacts(confirmedHit.startsAt,chatHitWhen(confirmedHit),hitVenue(confirmedClub.name,confirmedHit))}${tools}</div>`:`<p><strong>Currently confirmed</strong><br>
      <time datetime="${html(confirmedHit.startsAt)}">${html(chatHitWhen(confirmedHit))}</time> · ${html(confirmedClub.name)}</p>`:''}
    ${native?`<div class="chat-plan-current"><p class="chat-plan-status" data-plan-state="${hit.status}"><strong>${confirmedHit?'Proposed change · ':''}${status}</strong></p>${offers?`<strong>${html(court.name)}</strong>${hitOptions(offers,reply,choice)}`:planFacts(hit.startsAt,chatHitWhen(hit),hitVenue(court.name,hit))}</div>`:`<p><strong>${confirmedHit?'Proposed change · ':''}${status}</strong></p><p><time datetime="${html(hit.startsAt)}">${html(chatHitWhen(hit))}</time></p><p>${html(hitVenue(court.name,hit))}</p>`}
    ${native&&reply&&!offers?`<p>${html(court.destination)}<br>Accept to add this hit to both TenAceIQ calendars. Reserve the court separately.</p>`:''}
    ${!confirmedHit?tools:''}
    ${native&&hit.status==='cancelled'&&copy?.id===hit.id?'<p class="practice-calendar-change" role="status">Remove this hit from your other calendar if you saved a copy.</p>':''}
    ${native&&reply?meetupAdvice+(!offers||choice?hitCalendarMarkup:''):''}
    <div class="player-chat-actions">
      ${reply?`<button type="button" data-chat-hit-reply="accepted" ${offers&&!choice?'disabled':''}>${confirmedHit?'Accept change':offers?'Confirm time':'Accept'}</button><button type="button" class="secondary" data-chat-hit-reply="declined">${confirmedHit?'Keep confirmed hit':'Decline'}</button>`:''}
      ${canSuggest&&(hit.status==='accepted'||hit.status==='proposed')?'<button type="button" class="secondary" data-chat-hit-suggest>Suggest another time</button>':''}
      ${(hit.status==='accepted'&&!tools)||hit.status==='proposed'?`<button type="button" class="secondary" data-chat-hit-directions>${confirmedHit?'Directions to proposed club':'Directions'}</button>`:''}
      ${cancel?`<button type="button" class="secondary" data-chat-hit-cancel>${confirmedHit?'Withdraw suggestion':hit.status==='proposed'?'Withdraw proposal':'Cancel hit'}</button>`:''}
      ${confirmedHit?`${tools?'':'<button type="button" class="secondary" data-chat-hit-directions="confirmed">Directions to confirmed club</button>'}
        <button type="button" class="secondary" data-chat-hit-cancel="confirmed">Cancel confirmed hit</button>`:''}
      ${hit.status==='declined'||hit.status==='cancelled'?start:''}
    </div>
  </section>`
}
