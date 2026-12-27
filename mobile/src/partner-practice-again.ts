import {formatCalendarDay} from '../../lib/calendar-date'
import {hittingPlanStart,hittingPlanTimeZone} from '../../lib/hitting-plan'
import {listedHittingClub,stLouisHittingClubs} from '../../lib/hitting-clubs'
import {partnerSkill,type PartnerSession} from '../../lib/partner-practice'
import {html} from './html'
import {timeLabel} from './partner-practice-card'

type Draft={date:string;time:string;club:string;focus:string;review:boolean;revision:string}
function centralDay(now:Date){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:hittingPlanTimeZone,month:'2-digit',day:'2-digit',year:'numeric'}).formatToParts(now)
 const part=(name:string)=>parts.find(p=>p.type===name)?.value
 return `${part('year')}-${part('month')}-${part('day')}`
}
function plusDays(day:string,n:number){
 const next=new Date(day+'T12:00:00Z')
 next.setUTCDate(next.getUTCDate()+n)
 return next.toISOString().slice(0,10)
}
function future(slot:Draft,now:Date){
 const today=centralDay(now)
 if(!slot.date||slot.date>plusDays(today,365))return false
 return slot.time?(hittingPlanStart(slot)?.getTime()??0)>now.getTime():slot.date>today
}
// Preserve the day of week and the court's local time across clock changes.
export function nextPractice(s:PartnerSession,now=new Date()):Draft{
 const draft={date:plusDays(s.date,7),time:s.time,club:s.clubId??'',focus:s.nextFocus??'',revision:s.revision,review:false}
 if(!future(draft,now))draft.date=plusDays(draft.date,7)
 return draft
}

function editor(d:Draft){
 const today=centralDay(new Date())
 return `<form data-again-form>
  <div class="again-slot">
   <label>Date<input name="date" required type="date" min="${today}" max="${plusDays(today,365)}" value="${html(d.date)}"></label>
   <label>Start time (CT)<input name="time" type="time" value="${html(d.time)}"></label>
  </div>
  <label>Club<select name="club"><option value="">Decide together</option>${stLouisHittingClubs.map(c=>
    `<option value="${html(c.id)}" ${d.club===c.id?'selected':''}>${html(c.name.replace(/ Racquet (Sports|Club)$/,''))}</option>`).join('')}</select></label>
  <label>Focus for next time<textarea name="focus" rows="2" maxlength="160" required>${html(d.focus)}</textarea></label>
  <p role="alert"></p><button type="submit">Review invite</button>
 </form>`
}
function review(d:Draft,s:PartnerSession,name:string){
 return `<div class="again-review">
  <strong tabindex="-1">Invite ${html(name)}</strong>
  <p>${html(formatCalendarDay(d.date))} · ${timeLabel(d.time)}</p>
  <p>${html(listedHittingClub(d.club)?.name??'Choose a club together')}</p>
  <strong>${html(partnerSkill(s.cardId).drill.title)}</strong>
  <p>${html(d.focus)}</p>
 </div>
 <p>When accepted, this practice goes on both calendars. Reserve the court separately.</p>
 <p role="alert"></p>
 <div class="again-actions"><button type="button" class="secondary" data-edit-again>Edit</button>
 <button type="button" data-send-again>Send invite</button></div>`
}
function body(d:Draft,s:PartnerSession,name:string){
 return d.review?review(d,s,name):editor(d)
}
function practiceAgainCard(s:PartnerSession,name:string,draft?:Draft){
 return `<details class="practice-again" ${draft?'open':''}>
   <summary>Practice again</summary>
   <div data-again-body>${body(draft??nextPractice(s),s,name)}</div>
  </details>`
}

export function practiceAgain(){
 const drafts=new Map<string,Draft>()
 return {
  hasDraft:()=>drafts.size>0,
  sync(sessions:PartnerSession[],pending:boolean){
   for(const [id,d] of drafts)if(pending||!sessions.some(s=>s.id===id&&s.nextFocus&&s.revision===d.revision))drafts.delete(id)
  },
  card(s:PartnerSession,name:string){return practiceAgainCard(s,name,drafts.get(s.id))},
  bind(card:HTMLElement,s:PartnerSession,name:string,send:(change:Record<string,unknown>)=>void){
   const section=card.querySelector<HTMLDetailsElement>('.practice-again')
   if(!section)return
   const content=section.querySelector<HTMLElement>('[data-again-body]')!
   let draft=drafts.get(s.id)??nextPractice(s)
   function draw(next:Draft){
    draft=next
    drafts.set(s.id,draft)
    content.innerHTML=body(draft,s,name)
    bind()
    content.querySelector<HTMLElement>(draft.review?'[tabindex]':'[name=date]')?.focus({preventScroll:true})
    const area=card.closest('.player-chat-content')
    if(area&&card.offsetHeight+24<=area.clientHeight)card.scrollIntoView({block:'nearest'})
    else section?.scrollIntoView({block:'start'})
   }
   function bind(){
    const form=content.querySelector<HTMLFormElement>('form')
    const alert=content.querySelector<HTMLElement>('[role=alert]')!
    if(form){
     const remember=()=>{
      const data=new FormData(form)
      const field=(key:string)=>String(data.get(key)??'')
      draft={...draft,date:field('date'),time:field('time'),focus:field('focus'),club:field('club')}
      drafts.set(s.id,draft)
      alert.textContent=''
     }
     form.oninput=remember
     form.onchange=remember
     form.onsubmit=e=>{
      e.preventDefault()
      remember()
      if(!future(draft,new Date())){alert.textContent='Choose a future start in the next year. For flexible time, choose a later day.';return}
      const focus=draft.focus.replace(/[\r\n]+/g,' ').trim()
      if(!focus||/\p{Cc}/u.test(focus)){alert.textContent='Add a focus for your next practice.';return}
      draw({...draft,focus,review:true})
     }
    }else{
     content.querySelector<HTMLButtonElement>('[data-edit-again]')!.onclick=()=>draw({...draft,review:false})
     content.querySelector<HTMLButtonElement>('[data-send-again]')!.onclick=()=>{
      if(!future(draft,new Date())){alert.textContent='Edit your invite and choose a future start.';return}
      const {date,time,club,focus}=draft
      send({action:'partner_again',cardId:s.cardId,date,time,focus,...(club?{clubId:club}:{})})
     }
    }
   }
   section.ontoggle=()=>{
    if(!section.isConnected)return
    if(section.open){
     drafts.set(s.id,draft)
     if(section.offsetHeight+24>=(card.closest('.player-chat-content')?.clientHeight??0))
      section.scrollIntoView({block:'start'})
     else section.scrollIntoView({block:'nearest'})
    }
    else drafts.delete(s.id)
   }
   bind()
  }
 }
}
