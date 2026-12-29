import {listedHittingClub} from '../../lib/hitting-clubs'
import {hittingPlanStart} from '../../lib/hitting-plan'
import {partnerSkill,practiceArrivals,readPartnerUpdate,type PartnerSession,type PartnerUpdate} from '../../lib/partner-practice'
import {html} from './html'
import {timeLabel} from './partner-practice-card'
import {practiceAgain} from './partner-practice-again'
import {challengeDisclosure} from './partner-challenge'

const phases={scheduled:'Confirmed',arriving:'Check in',playing:'Practice today',recap:'Practice recap'}
const arrivals={way:'On the way',late:'Running late',here:'At the court'}
const leads={0:'Off',30:'30 min before',60:'1 hour before',120:'2 hours before'}
type Recap={win:string;next:string}

function reminder(s:PartnerSession){
 if(!s.time)return '<p>Flexible time. Check in on practice day.</p>'
 const remaining=((hittingPlanStart(s)?.getTime()??0)-Date.now())/60000
 const available=s.phone&&!s.muted
 const options=([0,30,60,120] as const).filter(n=>!n||n===s.minutes||(available&&remaining>n))
 const hint=!available?'<p>'+(s.muted?'Unmute the chat and enable schedule alerts for reminders.':'Enable practice notifications on your phone for reminders.')+'</p>':''
 if(options.length===1)return hint
 return `${hint}<form data-personal-reminder>
  <label>Remind me · Private<select name="minutes">${options.map(n=>`<option value="${n}" ${n===s.minutes?'selected':''}>${leads[n]}</option>`).join('')}</select></label>
  <button type="submit" hidden>Save reminder</button>
 </form>`
}

function controls(s:PartnerSession,draft?:Recap){
 if(s.shared)return `<p>${s.partnerShared?'You both shared a recap.':'Your recap is in chat.'}</p>`
 const club=listedHittingClub(s.clubId)
 return `${club?`<p>${html(club.name)}</p>`:''}
 ${s.focus?`<p><strong>Focus</strong> · ${html(s.focus)}</p>`:''}
 ${s.phase==='scheduled'&&s.time?'<p>Check-in opens 2 hours before practice.</p>':''}
 ${s.phase==='arriving'||s.phase==='playing'?`<div class="partner-arrival">
  <p>Partner · <strong>${s.partnerArrival?arrivals[s.partnerArrival]:'No check-in yet'}</strong></p>
  <div role="group" aria-label="Share your arrival in chat">${Object.entries(practiceArrivals).map(([key,label])=>
   `<button type="button" class="secondary" data-arrival="${key}" aria-pressed="${key===s.arrival}" ${key===s.arrival?'disabled':''}>${label}</button>`).join('')}</div>
  ${s.arrival?'':'<p>Tap to share your status in chat.</p>'}
 </div>`:''}
 ${!s.arrival&&(s.phase==='scheduled'||s.phase==='arriving')?reminder(s):''}
 ${s.phase==='playing'||s.phase==='recap'?`<details class="partner-recap" ${draft||s.phase==='recap'?'open':''}>
  <summary>Share a recap</summary>
  ${s.partnerShared?'<p>Your partner shared a recap in chat.</p>':''}
  <form data-practice-recap>
   <label>What worked<textarea name="win" rows="2" maxlength="160" required>${html(draft?.win??'')}</textarea></label>
   <label>Next time<textarea name="next" rows="2" maxlength="160" required>${html(draft?.next??'')}</textarea></label>
   <p>Only these answers go to your partner. Training notes stay private.</p>
   <button type="submit">Share in chat</button>
  </form>
 </details>`:''}<p role="alert"></p>`
}

// Keep unsent notes in this room only, including during a refresh or retry.
export function partnerDay(){
 const drafts=new Map<string,Recap>()
 const again=practiceAgain()
 let expanded:string|undefined
 return {
  sync(sessions:PartnerSession[]=[],focus?:string,pending=false){
   again.sync(sessions,pending)
   for(const id of drafts.keys())if(!sessions.some(s=>s.id===id&&!s.shared))drafts.delete(id)
   if(focus&&sessions.some(s=>s.id===focus))expanded=focus
   else if(!sessions.length||expanded&&!sessions.some(s=>s.id===expanded))expanded=undefined
  },
  hasDraft:()=>drafts.size>0||again.hasDraft(),
  cards(sessions:PartnerSession[],pending:boolean,name:string){
   const selected=expanded??(pending?'':sessions.find(s=>!s.shared||s.nextFocus)?.id)
   return sessions.map(s=>{
    const day=new Date(s.date+'T12:00:00Z')
    return `<section class="partner-practice-card partner-session" data-partner-session="${s.id}" aria-label="Confirmed practice">
     <details ${s.id===selected?'open':''}><summary class="partner-heading">
      <time datetime="${s.date}">${day.toLocaleDateString('en-US',{month:'short',timeZone:'UTC'})}<b>${day.getUTCDate()}</b></time>
      <span><small>${s.shared?'Recap shared':phases[s.phase]}</small>
      <span class="partner-title">${html(partnerSkill(s.cardId).drill.title)}</span>
      <strong>${day.toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'})} · <span>${timeLabel(s.time).replaceAll(' ','\u00a0')}</span></strong></span>
     </summary>
     ${s.myEvent?`<div class="partner-my-drill">
      <button type="button" class="secondary" data-partner-drill aria-haspopup="dialog">${s.phase==='recap'?'My drill &amp; next steps':'Open my drill'}</button>
      <small role="status">Log your rounds privately. Get your next drill after confirming completion.</small>
     </div>${challengeDisclosure()}` :''}
     ${controls(s,drafts.get(s.id))}${s.nextFocus&&!pending?again.card(s,name):''}</details>
    </section>`
   }).join('')
  },
  bind(root:HTMLElement,room:string,sessions:PartnerSession[],name:string,submit:(input:PartnerUpdate)=>void){
   const cards=root.querySelectorAll<HTMLElement>('[data-partner-session]')
   for(const card of cards){
    const session=sessions.find(s=>s.id===card.dataset.partnerSession)
    if(!session)continue
    const {id,revision,minutes}=session
    const details=card.querySelector('details')!
    details.ontoggle=()=>{
     if(!card.isConnected)return
     if(details.open){
      expanded=id
      for(const other of cards)if(other!==card)other.querySelector('details')!.open=false
     }else{
      if(expanded===id)expanded=''
      // A hidden challenge must not hold live chat updates or show stale credit on return.
      const challenge=details.querySelector<HTMLDetailsElement>('[data-partner-week]')
      if(challenge)challenge.open=false
     }
    }
    const send=(change:Record<string,unknown>)=>{
     expanded=id
     let update:PartnerUpdate
     try{update=readPartnerUpdate({room,practice:id,revision,id:crypto.randomUUID(),...change})}
     catch(e){card.querySelector('[role=alert]')!.textContent=e instanceof Error?e.message:'Check your answers.';return}
     submit(update)
    }
    for(const button of card.querySelectorAll<HTMLButtonElement>('[data-arrival]')){
     button.onclick=()=>send({action:'partner_arrival',arrival:button.dataset.arrival})
    }
    again.bind(card,session,name,send)
    const select=card.querySelector<HTMLSelectElement>('[data-personal-reminder] select')
    if(select?.form){
     const save=select.form.querySelector('button')!
     select.onchange=()=>{save.hidden=Number(select.value)===minutes;save.textContent=select.value==='0'?'Turn off reminder':'Save reminder'}
     select.form.onsubmit=e=>{e.preventDefault();if(!save.hidden)send({action:'partner_reminder',minutes:Number(select.value)})}
    }
    const form=card.querySelector<HTMLFormElement>('[data-practice-recap]')
    if(form){
     const values=()=>({win:form.querySelector<HTMLTextAreaElement>('[name=win]')!.value,next:form.querySelector<HTMLTextAreaElement>('[name=next]')!.value})
     form.oninput=()=>{
      card.querySelector('[role=alert]')!.textContent=''
      const notes=values()
      if(notes.win||notes.next)drafts.set(id,notes)
      else drafts.delete(id)
     }
     form.onsubmit=e=>{
      e.preventDefault()
      const {win,next}=values()
      send({action:'partner_recap',win:win.replace(/[\r\n]+/g,' '),next:next.replace(/[\r\n]+/g,' ')})
     }
    }
   }
  }
 }
}
