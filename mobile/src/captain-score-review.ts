import {scoreCheckPrefix} from '../../lib/captain-score-check'
import type {PlayerChatMessage} from '../../lib/player-chats-contract'
import {html} from './html'
import websiteUi from '../generated/website-ui.json'

// Only opened from a private message with a pending, server-issued check.
export function openScoreReview(post:PlayerChatMessage,button:HTMLButtonElement,
  onReply:(decision:'confirmed'|'questioned',note?:string)=>void){
  const dialog=document.createElement('dialog')
  dialog.className='team-invite-dialog captain-courtside score-review'
  dialog.setAttribute('aria-label','Review score')
  const [title,date,result,...lines]=post.body.slice(scoreCheckPrefix.length).split('\n')
  const tally=/^(Won|Lost|Tied) (\d{1,2}–\d{1,2}) on courts$/.exec(result)
  const scores:string[]=[]
  while(lines.length){
    const court=/^(Court \d+)\s+·\s+(.+)$/.exec(lines[0])
    if(!court)break
    scores.push(`<li><span>${html(court[1])}</span><strong>${html(court[2])}</strong></li>`)
    lines.shift()
  }
  dialog.innerHTML=`
    <div class="captain-head"><span aria-hidden="true">${websiteUi.icons.tournaments}</span>
      <small>Captain to captain</small><h2 tabindex="-1">Review score</h2></div>
    <div class="recap-ticket">
     ${tally?`<div class="recap-score"><small>Their tally</small><strong>${html(tally[2])}</strong></div>`:''}
     <div class="recap-fixture"><strong>${html(title)}</strong><span>${html(date)}</span></div>
     ${scores.length?`<ol>${scores.join('')}</ol>`:''}
     <p class="score-check-lines">${html((tally?lines:[result,...lines]).join('\n').trim())}</p>
    </div>
    <p>Your reply goes only to ${html(post.name)}. It won’t change the posted score.</p>
    <button type="button" data-confirm-score>Confirm score</button>
    <button type="button" class="secondary" data-question-score>Request correction</button>
    <form hidden>
     <label>What needs changing?<textarea required maxlength="200" rows="3" placeholder="Court 2 was 6-3, 6-4"></textarea></label>
     <button type="submit">Send correction</button>
    </form>
    <button type="button" class="secondary" data-cancel>Back to chat</button>`
  const dispose=()=>{if(dialog.open)dialog.close();dialog.remove()}
  const close=()=>{dispose();button.focus({preventScroll:true})}
  const accept=dialog.querySelector<HTMLButtonElement>('[data-confirm-score]')!
  const question=dialog.querySelector<HTMLButtonElement>('[data-question-score]')!
  const form=dialog.querySelector('form')!
  const note=form.querySelector('textarea')!
  accept.onclick=()=>{close();onReply('confirmed')}
  question.onclick=()=>{
    accept.hidden=question.hidden=true
    form.hidden=false
    note.focus()
    form.scrollIntoView({block:'nearest'})
  }
  form.onsubmit=event=>{
    event.preventDefault()
    const text=note.value.trim()
    if(!text){note.value='';note.reportValidity();return}
    close()
    onReply('questioned',text)
  }
  dialog.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick=close
  dialog.oncancel=e=>{e.preventDefault();close()}
  document.body.append(dialog)
  dialog.showModal()
  dialog.querySelector('h2')!.focus()
  return {isOpen:()=>dialog.open,dispose,close}
}
