import type { PracticePoll,PracticePollAction } from '../../lib/group-practice-poll'
import type { PlayerChatRoom } from '../../lib/player-chats-contract'
import { hittingPlanStart } from '../../lib/hitting-plan'
import { listedHittingClub } from '../../lib/hitting-clubs'
import { chatHitWhen, quickHitMarkup } from './chat-hit-times'
import { meetupAdvice } from './chat-safety-copy'
import type { SavedCourts } from './explore-saved-courts'
import { planHeading,practiceMode,type GroupPracticeDraft } from './group-practice-card'
import { hittingClubOptions } from './hitting-club-picker'
import { html } from './html'

export type Ballot = {id:string;starts:string[]}
type PollDraft=NonNullable<GroupPracticeDraft['poll']>
const when=(startsAt:string)=>html(chatHitWhen({startsAt}))
const timeTag=(start:string)=>`<time datetime="${html(start)}">${when(start)}</time>`

export function addPollTime(starts:string[],date:string,time:string) {
  const start=hittingPlanStart({date,time})
  if(!start||start.getTime()<=Date.now()||start.getTime()>Date.now()+365*86400000)
    throw Error('Choose an upcoming Central time in the next year.')
  const iso=start.toISOString()
  if(starts.includes(iso))throw Error('That time is already in the poll.')
  if(starts.length>=3)throw Error('Remove a time before adding another.')
  return [...starts,iso].sort()
}

export function pollBuilder(draft:PollDraft,capacity:string,saved:SavedCourts,weekly=false) {
  const count=draft.starts.length
  return `<section class="group-practice-card chat-plan-card poll-builder" aria-labelledby="group-practice-title">
    ${planHeading('Schedule practice','group-practice-title','calendar')}
    <form data-poll-builder>
      ${practiceMode(true,weekly)}
      <p>Offer two or three times. You’ll choose one after the group votes.</p>
      <div class="poll-location">
        <label>Club<select name="clubId" required><option value="">Choose a club</option>${hittingClubOptions(saved,draft.clubId)}</select></label>
        <label>Spots<input type="number" inputmode="numeric" name="capacity" min="2" max="32" required value="${html(capacity)}"></label>
      </div>
      ${count?`<div class="hit-options" role="group" aria-label="Poll times">
        ${draft.starts.map((start,i)=>`<div class="hit-option-saved">${timeTag(start)}
          <button type="button" class="secondary" data-hit-remove-poll="${i}" aria-label="Remove ${when(start)}">Remove</button>
        </div>`).join('')}
      </div>`:''}
      <p aria-live="polite" data-poll-count tabindex="-1">${count} of 3 times added</p>
      ${count<3?`${quickHitMarkup(undefined,draft.starts)}
        <details ${draft.date||draft.time?'open':''}><summary>Custom time</summary>
          <div class="group-practice-fields">
            <label>Date<input name="date" type="date" value="${html(draft.date)}"></label>
            <label>Start time (CT)<input name="time" type="time" value="${html(draft.time)}"></label>
          </div>
          <button class="secondary" type="button" data-poll-custom>Add time</button>
        </details>`:''}
      <p role="alert" tabindex="-1" data-hit-issue></p>
      <button type="submit" ${count<2?'disabled':''}>Start poll</button>
      <button type="button" class="secondary" data-practice-dismiss>Back</button>
    </form>
  </section>`
}

export function currentVote(poll:PracticePoll,ballot?:Ballot) {
  return poll.options.filter(slot=>Date.parse(slot.startsAt)>Date.now()&&
    (ballot?.id===poll.id?ballot.starts.includes(slot.startsAt):slot.mine)).map(slot=>slot.startsAt)
}

export function practicePollCard(poll:PracticePoll,manage:boolean,ballot?:Ballot) {
  const options=poll.options.filter(slot=>Date.parse(slot.startsAt)>Date.now())
  const selected=currentVote(poll,ballot)
  const best=Math.max(0,...options.map(slot=>slot.count))
  const tied=options.filter(slot=>slot.count===best).length>1
  const changed=ballot?.id===poll.id&&(!poll.voted||options.some(slot=>slot.mine!==selected.includes(slot.startsAt)))
  const empty=ballot?.id===poll.id||poll.voted
  const heading=planHeading('Practice poll','practice-poll-title','calendar')
  const top=`<section class="group-practice-card chat-plan-card practice-poll" aria-labelledby="practice-poll-title">${heading}`
  if(!options.length)return `${top}<p>All times have passed.</p><button type="button" class="secondary" data-poll-refresh>Refresh group</button></section>`
  return `${top}
    <div class="poll-meta"><strong>${html(poll.court)}</strong><span>${poll.capacity} spots · ${poll.replies} ${poll.replies===1?'reply':'replies'}</span></div>
    <p>Pick all times that work. The group sees totals only. Sign up after voting closes.</p>
    <div class="poll-calendar" data-poll-calendar="${html(poll.id)}">
      <button type="button" class="secondary" data-poll-check aria-describedby="poll-calendar-status">Check my calendar</button>
      <span role="status" id="poll-calendar-status">Only you see your TenAceIQ conflicts.</span>
    </div>
    <div class="poll-choices" role="group" aria-label="Your availability">
      ${options.map(({startsAt,count})=>`<button type="button" class="secondary" data-poll-slot="${html(startsAt)}" aria-pressed="${selected.includes(startsAt)}">
        <span class="poll-mark" aria-hidden="true">${selected.includes(startsAt)?'✓':''}</span>
        <span>${timeTag(startsAt)}<span class="poll-line">${best>0&&count===best?`<strong>${tied?'Tied for best':'Best turnout'}</strong>`:''}${count} available</span>
          <progress aria-hidden="true" value="${count}" max="${Math.max(1,poll.replies)}"></progress>
          <span class="poll-check-result" hidden></span>
        </span>
      </button>`).join('')}
      <button class="secondary" type="button" data-poll-none aria-pressed="${empty&&!selected.length}">None of these times</button>
    </div>
    ${changed?`<button type="button" data-poll-save>${poll.voted?'Update availability':'Save availability'}</button>`:
        poll.voted?'<p class="poll-saved" role="status">Availability saved</p>':''}
    ${manage?`<details class="poll-post"><summary>Choose practice time</summary>
      <p>Post one time to open sign-ups.</p>
      ${options.slice().sort((a,b)=>b.count-a.count).map(slot=>`<button type="button" class="secondary" data-poll-post="${html(slot.startsAt)}">
        ${timeTag(slot.startsAt)} · ${slot.count} available</button>`).join('')}
      <button type="button" class="secondary" data-poll-cancel>Cancel poll</button>
    </details>`:''}
    ${meetupAdvice}
  </section>`
}

export function pollDraftIssue(draft:PollDraft) {
  if(!listedHittingClub(draft.clubId))return 'Choose a club.'
  if(draft.starts.length<2)return 'Add at least two times.'
  if(draft.date||draft.time)return 'Add the custom time or clear both fields first.'
  if(draft.starts.some(t=>Date.parse(t)<=Date.now()))return 'Remove the time that has passed.'
  return ''
}

export function bindPracticePoll(dialog:HTMLDialogElement,room:PlayerChatRoom,draft:GroupPracticeDraft|null,
  ballot:Ballot|undefined,home:string|undefined,render:()=>void,choose:(value:Ballot)=>void,
  act:(input:PracticePollAction)=>void,refresh:()=>void) {
  const focus=(selector:string)=>{
    render()
    dialog.querySelector<HTMLElement>(selector)?.focus({preventScroll:true})
  }
  if(draft&&room.manage&&room.practicePoll===null&&!draft.revision){
    for(const button of dialog.querySelectorAll<HTMLButtonElement>('[data-practice-mode]'))button.onclick=()=>{
      draft.polling=button.dataset.practiceMode==='poll'
      if(draft.polling)draft.poll??={starts:[],clubId:listedHittingClub(home)?.id??'',date:'',time:''}
      focus('[data-practice-mode][aria-pressed=true]')
    }
    const form=dialog.querySelector<HTMLFormElement>('[data-poll-builder]')
    const poll=draft.poll
    if(!form||!poll)return
    const update=()=>{
      const fields=new FormData(form)
      draft.capacity=String(fields.get('capacity')??'')
      poll.clubId=String(fields.get('clubId')??'')
      poll.date=String(fields.get('date')??'')
      poll.time=String(fields.get('time')??'')
    }
    const alert=form.querySelector<HTMLElement>('[data-hit-issue]')!
    const issue=(message:string)=>{alert.textContent=message;alert.focus()}
    form.oninput=()=>{update();alert.textContent=''}
    for(const button of form.querySelectorAll<HTMLButtonElement>('[data-hit-date],[data-poll-custom]'))button.onclick=()=>{
      update()
      try {
        const quick=!!button.dataset.hitDate
        poll.starts=addPollTime(poll.starts,button.dataset.hitDate??poll.date,button.dataset.hitTime??poll.time)
        if(!quick){poll.date='';poll.time=''}
        focus('[data-poll-count]')
      } catch(error){issue(error instanceof Error?error.message:'Check the time.')}
    }
    for(const button of form.querySelectorAll<HTMLButtonElement>('[data-hit-remove-poll]'))button.onclick=()=>{
      update()
      poll.starts.splice(Number(button.dataset.hitRemovePoll),1)
      focus('[data-poll-count]')
    }
    form.onsubmit=event=>{
      event.preventDefault()
      update()
      const error=pollDraftIssue(poll)
      if(error){issue(error);return}
      act({action:'poll_create',room:room.id,id:crypto.randomUUID(),clubId:poll.clubId,capacity:Number(draft.capacity),starts:poll.starts})
    }
    return
  }
  const poll=room.practicePoll
  const card=dialog.querySelector<HTMLElement>('.practice-poll')
  if(!poll||!card)return
  const target={room:room.id,id:poll.id}
  const button=(selector:string,handle:()=>void)=>{
    const control=card.querySelector<HTMLButtonElement>(selector)
    if(control)control.onclick=handle
  }
  const eligible=(start:string)=>poll.options.some(slot=>slot.startsAt===start)&&Date.parse(start)>Date.now()
  button('[data-poll-refresh]',refresh)
  for(const control of card.querySelectorAll<HTMLButtonElement>('[data-poll-slot]'))control.onclick=()=>{
    const start=control.dataset.pollSlot!
    if(!eligible(start)){refresh();return}
    const selected=new Set(currentVote(poll,ballot))
    if(selected.has(start))selected.delete(start)
    else selected.add(start)
    choose({id:poll.id,starts:[...selected].sort()})
    focus(`[data-poll-slot="${start}"]`)
  }
  button('[data-poll-none]',()=>{
    choose({id:poll.id,starts:[]})
    focus('[data-poll-none]')
  })
  button('[data-poll-save]',()=>{
    if(!ballot||ballot.id!==poll.id)return
    if(!ballot.starts.every(eligible)){refresh();return}
    act({...target,action:'poll_vote',starts:ballot.starts})
  })
  if(!room.manage)return
  button('[data-poll-cancel]',()=>{
    if(confirm('Cancel the poll and clear everyone’s votes?'))act({...target,action:'poll_cancel'})
  })
  for(const control of card.querySelectorAll<HTMLButtonElement>('[data-poll-post]'))control.onclick=()=>{
    const choice=control.dataset.pollPost!
    if(!eligible(choice)){refresh();return}
    if(confirm(`Post practice at ${poll.court} for ${chatHitWhen({startsAt:choice})}? This closes voting and opens ${poll.capacity} spots. Everyone signs up separately.`))
      act({...target,action:'poll_post',choice})
  }
}
