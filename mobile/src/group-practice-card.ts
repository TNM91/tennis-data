import type { GroupPractice } from '../../lib/group-practice-contract'
import type { ChatHit } from '../../lib/chat-hit-contract'
import { listedHittingClub } from '../../lib/hitting-clubs'
import { hittingClubOptions } from './hitting-club-picker'
import { chatHitWhen, quickHitMarkup } from './chat-hit-times'
import { hitCalendarMarkup } from './chat-hit-calendar'
import type { SavedCourts } from './explore-saved-courts'
import { html } from './html'
import {meetupAdvice} from './chat-safety-copy'
import websiteUi from '../generated/website-ui.json'

export type GroupPracticeDraft = {
  date:string;time:string;court:string;capacity:string;revision?:string;id?:string;startsAt?:string
  polling?:boolean;poll?:{starts:string[];clubId:string;date:string;time:string}
}
export type ChatHitDraft = {date:string;time:string;clubId:string;replaces?:string;options?:{startsAt:string;warning:boolean}[]}
const pad = (value:number) => String(value).padStart(2,'0')
export const planHeading=(title:string,id:string,topic:'calendar'|'matchup')=>`<header class="chat-plan-heading"><span class="chat-plan-symbol" aria-hidden="true">${websiteUi.icons[topic]}</span><h3 id="${html(id)}" tabindex="-1">${html(title)}</h3></header>`
export const practiceMode=(poll:boolean)=>`<div class="practice-mode" role="group" aria-label="Scheduling method">
  <button class="secondary" type="button" data-practice-mode="single" aria-pressed="${!poll}">One time</button>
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

export function groupPracticeCard(practice:GroupPractice|null,manage:boolean,draft:GroupPracticeDraft|null,native=false,canPoll=false) {
  const editing = Boolean(draft?.revision && draft.id===practice?.id)
  if (draft && manage && (editing || !practice && !draft.revision)) return `<section class="group-practice-card${native?' chat-plan-card':''}" aria-labelledby="group-practice-title">
    ${native?planHeading(editing?'Edit practice':'Schedule practice','group-practice-title','calendar'):`<h3 id="group-practice-title">${editing?'Edit practice':'Schedule practice'}</h3>`}
    <form data-group-practice>
      ${canPoll&&!editing?practiceMode(false):''}
      ${practiceDateTime(draft)}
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
  const expires=spot?.until?new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(spot.until)):null
  const waitlist=spot||canWait?`<div class="practice-waitlist" role="status" ${expires?'data-practice-offer':''}>
    <strong>${expires?'Spot held for you':spot?'You’re #'+spot.position+' on the waitlist':queue?.held?'Open spots are reserved':'Practice is full'}</strong>
    <p>${expires?'Claim by '+html(expires)+'.':spot?'Check here for your offer. You’ll have up to 30 minutes to claim.':
      (queue?.waiting?queue.waiting+' waiting. ':'')+'Join for a private offer when a spot opens.'}</p>
  </div>`:queue?.waiting?`<p class="practice-queue-count">${queue.waiting} on the waitlist${queue.held?' · '+queue.held+' held':''}</p>`:''
  const players = practice.players.map(player=>`<li>${html(player.name)}</li>`).join('')
  return `<section class="group-practice-card${native?' chat-plan-card':''}${queue?' practice-signup':''}" aria-labelledby="group-practice-title">
    ${native?planHeading('Upcoming practice','group-practice-title','calendar')+planFacts(practice.startsAt,starts,practice.court):`<h3 id="group-practice-title">Upcoming practice</h3><p><time datetime="${html(practice.startsAt)}">${html(starts)}</time></p>
    <p>${html(practice.court)}</p>
    `}
    ${native?`<div class="chat-plan-attendance"><strong>${practice.inCount} of ${practice.capacity} spots filled</strong>${response?`<span class="chat-plan-status" data-plan-state="${practice.mine??'full'}">${response}</span>`:''}</div>`:`<p><strong>${practice.inCount} of ${practice.capacity} spots filled</strong>${response?' · '+response:''}</p>`}
    ${players?`<details><summary>Who’s in</summary><ul role="list">${players}</ul></details>`:''}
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
    <small>${reply?'Pick a time to check your calendar':'Times offered'}</small>
    ${available.map(startsAt=>{
      const time=`<time datetime="${html(startsAt)}">${html(chatHitWhen({startsAt}))}</time>`
      return reply?`<button type="button" class="secondary" data-hit-option="${html(startsAt)}" aria-pressed="${startsAt===choice}">
        ${time}<span aria-hidden="true">${startsAt===choice?'✓':''}</span></button>`:time
    }).join('')}
  </div>`
}

export function chatHitCard(hit: ChatHit|null, owner: string, draft: ChatHitDraft|null, saved:SavedCourts,
  confirmedHit:ChatHit|undefined, canSuggest:boolean,native=false,canOffer=false,choice?:string) {
  const multi=native&&canOffer&&!draft?.replaces
  const options=multi?draft?.options??[]:[]
  if (draft) return `<section class="group-practice-card${native?' chat-plan-card':''}" aria-labelledby="chat-hit-title">
    ${native?planHeading(draft.replaces?'Suggest another time':'Plan a hit','chat-hit-title','matchup'):`<h3 id="chat-hit-title" tabindex="-1">${draft.replaces?'Suggest another time':'Plan a hit'}</h3>`}
    <form data-chat-hit-form>
      ${multi?'<p>Offer up to three times at one club. Your partner picks one for both calendars.</p>':''}
      ${options.length?`<div class="hit-options" role="group" aria-label="Times to offer">
        ${options.map((slot,i)=>`<div class="hit-option-saved">
          <time datetime="${html(slot.startsAt)}">${html(chatHitWhen(slot))}${slot.warning?'<small>Check your calendar</small>':''}</time>
          <button type="button" class="secondary" data-hit-remove="${i}" aria-label="Remove ${html(chatHitWhen(slot))}">Remove</button>
        </div>`).join('')}
      </div>`:''}
      ${native?quickHitMarkup(draft.replaces && hit?.id===draft.replaces ? hit : undefined,options.map(slot=>slot.startsAt)):''}
      ${practiceDateTime(draft,true)}
      <label>Club<select name="clubId" required>
        <option value="">Choose a club</option>${hittingClubOptions(saved,draft.clubId)}
      </select></label>
      ${native?'<p data-hit-address aria-live="polite"></p>':''}
      ${draft.replaces&&(confirmedHit||hit?.status==='accepted')?'<p>Your confirmed hit stays on both calendars until the change is accepted.</p>':''}
      ${native?meetupAdvice:''}
      ${native?hitCalendarMarkup:''}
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
  return `<section class="group-practice-card${native?' chat-plan-card':''}" aria-labelledby="chat-hit-title">
    ${native?planHeading('Hitting plan','chat-hit-title','matchup'):'<h3 id="chat-hit-title" tabindex="-1">Hitting plan</h3>'}
    ${confirmedHit&&confirmedClub?native?`<div class="chat-plan-confirmed"><p class="chat-plan-status" data-plan-state="confirmed"><strong>Currently confirmed</strong></p>${planFacts(confirmedHit.startsAt,chatHitWhen(confirmedHit),confirmedClub.name)}</div>`:`<p><strong>Currently confirmed</strong><br>
      <time datetime="${html(confirmedHit.startsAt)}">${html(chatHitWhen(confirmedHit))}</time> · ${html(confirmedClub.name)}</p>`:''}
    ${native?`<div class="chat-plan-current"><p class="chat-plan-status" data-plan-state="${hit.status}"><strong>${confirmedHit?'Proposed change · ':''}${status}</strong></p>${offers?`<strong>${html(court.name)}</strong>${hitOptions(offers,reply,choice)}`:planFacts(hit.startsAt,chatHitWhen(hit),court.name)}</div>`:`<p><strong>${confirmedHit?'Proposed change · ':''}${status}</strong></p><p><time datetime="${html(hit.startsAt)}">${html(chatHitWhen(hit))}</time></p><p>${html(court.name)}</p>`}
    ${native&&reply?meetupAdvice+(!offers||choice?hitCalendarMarkup:''):''}
    <div class="player-chat-actions">
      ${reply?`<button type="button" data-chat-hit-reply="accepted" ${offers&&!choice?'disabled':''}>${confirmedHit?'Accept change':offers?'Confirm time':'Accept'}</button><button type="button" class="secondary" data-chat-hit-reply="declined">${confirmedHit?'Keep confirmed hit':'Decline'}</button>`:''}
      ${canSuggest&&(hit.status==='accepted'||hit.status==='proposed')?'<button type="button" class="secondary" data-chat-hit-suggest>Suggest another time</button>':''}
      ${hit.status==='accepted'||hit.status==='proposed'?`<button type="button" class="secondary" data-chat-hit-directions>${confirmedHit?'Directions to proposed club':'Directions'}</button>`:''}
      ${cancel?`<button type="button" class="secondary" data-chat-hit-cancel>${confirmedHit?'Withdraw suggestion':hit.status==='proposed'?'Withdraw proposal':'Cancel hit'}</button>`:''}
      ${confirmedHit?`<button type="button" class="secondary" data-chat-hit-directions="confirmed">Directions to confirmed club</button>
        <button type="button" class="secondary" data-chat-hit-cancel="confirmed">Cancel confirmed hit</button>`:''}
      ${hit.status==='declined'||hit.status==='cancelled'?start:''}
    </div>
  </section>`
}
