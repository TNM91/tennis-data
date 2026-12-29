import {formatCalendarDay} from '../../lib/calendar-date'
import {listedHittingClub} from '../../lib/hitting-clubs'
import {partnerSkill,readPracticeReply,type PartnerOffer,type PracticeReply,type PracticeShare} from '../../lib/partner-practice'
import {html} from './html'

export type TimeSuggestion={offer:string;date:string;time:string}
export function timeLabel(time:string){
 if(!time)return 'Flexible time'
 const hour=Number(time.slice(0,2))
 return (hour%12||12)+time.slice(2)+(hour>=12?' PM':' AM')+' CT'
}
export function attachedPractice(share:PracticeShare){
 const club=listedHittingClub(share.clubId)
 return `<aside class="partner-attachment"><strong>Practice invite · ${html(partnerSkill(share.cardId).drill.title)}</strong>
 <span>${html(formatCalendarDay(share.date,false))} · ${timeLabel(share.time)}${share.oneRound?' · 5 min':''}${club?' · '+html(club.name):''}</span>
 <button type="button" class="secondary" data-partner-detach>Message only</button></aside>`
}

export function partnerPracticeCard(offer:PartnerOffer,owner:string,suggestion?:TimeSuggestion){
 const mine=offer.by===owner,club=listedHittingClub(offer.clubId)
 const day=new Date(offer.date+'T12:00:00Z')
 const active=suggestion?.offer===offer.id?suggestion:offer
 return `<section class="partner-practice-card" aria-label="Practice invitation" data-partner-offer="${offer.id}">
  <div class="partner-heading">
   <time datetime="${offer.date}">${day.toLocaleDateString('en-US',{month:'short',timeZone:'UTC'})}<b>${day.getUTCDate()}</b></time>
   <div><small>${mine?'Awaiting reply':'Practice invite'}</small>
   <h3>${html(partnerSkill(offer.cardId).drill.title)}</h3>
   <strong>${day.toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'})} · ${timeLabel(offer.time)}</strong></div>
  </div>
  ${club?`<p>${html(club.name)}</p>`:''}
  ${offer.focus?`<p><strong>Focus</strong> · ${html(offer.focus)}</p>`:''}
  ${mine?`<button type="button" class="secondary" data-partner-response="withdraw">Withdraw invitation</button>`:
  `<p>Accept to save this time on both calendars.</p>
   <div class="partner-actions"><button type="button" data-partner-response="accept">Accept</button>
   <button type="button" class="secondary" data-partner-response="decline">Decline</button></div>
   <details ${active===suggestion?'open':''}><summary>Suggest another time</summary>
    <form data-partner-suggest>
     <label>Date<input type="date" name="date" value="${html(active.date)}" required></label>
     <label>Start time (CT)<input type="time" name="time" value="${html(active.time)}" required></label>
     <p>Calendars change only when your partner accepts.</p>
     <p role="alert"></p><button type="submit">Send suggestion</button>
    </form>
   </details>`}
 </section>`
}

export function bindPartnerPractice(dialog:HTMLElement,room:string,offer:PartnerOffer,
 remember:(draft?:TimeSuggestion)=>void,reply:(input:PracticeReply)=>void){
 const card=dialog.querySelector<HTMLElement>('[data-partner-offer]')
 if(!card||card.dataset.partnerOffer!==offer.id)return
 const request=(response:string)=>({action:'partner_reply',offer:offer.id,room,id:crypto.randomUUID(),response})
 card.querySelectorAll<HTMLButtonElement>('[data-partner-response]').forEach(button=>{
  button.onclick=()=>reply(readPracticeReply(request(button.dataset.partnerResponse!)))
 })
 const form=card.querySelector<HTMLFormElement>('form')
 if(!form)return
 const draft=()=>({offer:offer.id,date:form.querySelector<HTMLInputElement>('[name=date]')!.value,
  time:form.querySelector<HTMLInputElement>('[name=time]')!.value})
 const alert=form.querySelector<HTMLElement>('[role=alert]')!
 form.oninput=()=>{remember(draft());alert.textContent=''}
 const details=card.querySelector('details')!
 details.ontoggle=()=>{if(details.isConnected)remember(details.open?draft():undefined)}
 form.onsubmit=event=>{
  event.preventDefault()
  const slot=draft()
  if(slot.date===offer.date&&slot.time===offer.time){alert.textContent='Choose a different time or accept the invitation.';return}
  try{reply(readPracticeReply({...request('suggest'),...slot}))}
  catch{alert.textContent='Choose a valid date and Central time.'}
 }
}
