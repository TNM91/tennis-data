import type { SupabaseClient } from '@supabase/supabase-js'
import {hitOption,type ChatHit} from '../../lib/chat-hit-contract'
import { listedHittingClub } from '../../lib/hitting-clubs'
import { hittingPlanStart, hittingPlanTimeZone } from '../../lib/hitting-plan'
import { todayDateKey } from '../../lib/team-room-match-flow'
import { addDaysToDateString } from '../../lib/tiq-league-calendar'
import { calendarOccurrences, type CalendarOccurrence } from './calendar-data'
import { needsCalendarReply, playing, scheduleSlots } from './calendar-planner'
import { loadCalendarSources } from './calendar-practices-data'
import {chatHitWhen,quickHitTimes,type HitPick} from './chat-hit-times'

type Slot = { start:number; finish:number|null; label:string; hitId?:string; lesson:boolean; bufferUntil?:number }
const halfHour=30*60_000
type Check = { slots:Slot[]; preferred:HitPick[]; partial:boolean }
type CheckedDays = {from:string;to:string}
type Selection = Pick<ChatHit,'date'|'time'>
const clock = new Intl.DateTimeFormat('en-US',{
  timeZone:hittingPlanTimeZone,weekday:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short',
})

// Keep the final review in the same chronological order as the outgoing proposal.
function offerReview(form:HTMLFormElement,offers:{startsAt:string;label:string}[]){
  const review=document.createElement('div')
  review.dataset.hitReview=''
  const heading=document.createElement('strong')
  heading.dataset.hitReviewClub=''
  heading.textContent=reviewClub(form)
  review.append(heading)
  for(const {startsAt,label} of offers.sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt))){
    const row=document.createElement('time')
    row.dateTime=startsAt
    row.textContent=chatHitWhen({startsAt})
    if(label){
      const warning=document.createElement('span')
      warning.textContent=label
      row.prepend(warning)
    }
    review.append(row)
  }
  return review
}

function reviewClub(form:HTMLFormElement){
  const club=form.querySelector<HTMLSelectElement>('[name=clubId]')
  return listedHittingClub(club?.value)?.name??'Choose a club'
}

// Personal notes follow the phone clock. Chat always uses Central time.
// Skip a missing local clock time on a DST transition, rather than moving it.
function localStart(event:CalendarOccurrence){
  const time=event.time.slice(0,5)||'00:00'
  const date=new Date(event.date+'T'+time)
  return date.toTimeString().slice(0,5)===time?date:undefined
}

export function preferredHitTimes(events:CalendarOccurrence[]):HitPick[]{
  const times=new Map<number,HitPick>()
  for(const e of events){
    if(e.source!=='personal'||e.kind!=='availability'||e.availabilityStatus!=='available'||!e.time)continue
    const start=localStart(e)
    if(!start||times.has(start.getTime()))continue
    try{
      const {date,time}=hitOption(start.toISOString())
      times.set(start.getTime(),{date,time,start})
    }catch{/* An ambiguous club time cannot be offered. */}
  }
  return [...times.values()].sort((a,b)=>a.start.getTime()-b.start.getTime())
}

// Keep only timing and generic categories in this dialog. No titles, names or locations.
export function hitCalendarSlots(events:CalendarOccurrence[],protectReply?:string):Slot[] {
  const active=events.filter(e=>playing(e)&&e.practiceCompletion?.state!=='completed'&&
    (!needsCalendarReply(e)||e.key===protectReply))
  const slots:Slot[]=scheduleSlots(active,!!protectReply).map(({start,finish,event:e})=>({
    start,finish,hitId:e.chatHit?.id,lesson:e.kind==='lesson',
    bufferUntil:protectReply&&finish!==null?finish+halfHour:undefined,
    label:e.chatHit||e.hittingPlan?'Hitting plan':e.kind==='lesson'?'Lesson':e.kind==='practice'?'Practice':
      e.kind==='league'?'League match':e.kind==='tournament'?'Tournament':'Match',
  }))
  for(const e of events){
    if(e.source!=='personal'||e.kind!=='availability'||e.availabilityStatus!=='unavailable')continue
    const start=localStart(e)
    if(!start)continue
    const end=new Date(start)
    end.setDate(end.getDate()+1)
    slots.push({start:start.getTime(),finish:e.time?null:end.getTime(),lesson:false,label:'Unavailable'})
  }
  return slots
}

// Offer one start per day within the dates actually loaded. Leave a half hour
// after known finishes and use the same nearby-start checks as the chat editor.
export function hitRescheduleOptions(events:CalendarOccurrence[],range:CheckedDays,hit:ChatHit,protectReply='chat-hit:'+hit.id,now=Date.now()){
  const picks:HitPick[]=[]
  if(hit.status!=='accepted'||!(Date.parse(hit.startsAt)>now)||!listedHittingClub(hit.clubId))return picks
  const slots=hitCalendarSlots(events,protectReply).filter(s=>s.hitId!==hit.id)
  const through=addDaysToDateString(hit.date,7)
  for(const pick of preferredHitTimes(events)){
    const stamp=pick.start.getTime()
    if(pick.date<range.from||pick.date<hit.date||pick.date>range.to||pick.date>through||
      stamp===Date.parse(hit.startsAt)||stamp-now<halfHour||stamp-now>365*86400000)continue
    if(!hitCalendarWarning(slots,stamp)&&!picks.some(p=>p.date===pick.date))picks.push(pick)
    if(picks.length===2)return picks
  }
  const [hour,minute]=hit.time.split(':').map(Number)
  for(let day=0;day<=3&&picks.length<2;day++){
    const date=addDaysToDateString(hit.date,day)
    if(date>range.to)break
    if(date<range.from||picks.some(p=>p.date===date))continue
    // Prefer a later time today, then the same club time on nearby dates.
    const shifts=day?[0,30,-30,60,-60]:[30,60,90,120,150,180,-30,-60,-90,-120,-150,-180]
    for(const shift of shifts){
      const minutes=hour*60+minute+shift
      if(minutes<420||minutes>1260)continue
      const time=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')
      const start=hittingPlanStart({date,time})
      if(!start||start.getTime()-now<halfHour||start.getTime()-now>365*86400000)continue
      if(hitCalendarWarning(slots,start.getTime()))continue
      picks.push({date,time,start})
      break
    }
  }
  return picks
}

export function hitCalendarWarning(slots:Slot[], start:number, replacing?:string) {
  const relevant=slots.filter(slot=>!replacing||slot.hitId!==replacing)
  const overlap=relevant.find(slot=>slot.start===start || (slot.start<start && slot.finish!==null && slot.finish>start))
  if(overlap)return {label:overlap.label==='Unavailable'?'Marked unavailable':overlap.start===start?'Same start time':'Schedule overlap',event:overlap}
  const tight=relevant.find(s=>s.bufferUntil!==undefined&&s.finish!==null&&s.finish<=start&&start<s.bufferUntil)
  if(tight)return {label:'Less than 30 min between plans',event:tight}
  // Without a confirmed end, nearby starts are a heads-up, not a known overlap.
  const nearby=relevant.filter(slot=>{
    if(slot.label==='Unavailable'||slot.start<start && slot.finish!==null)return false
    const minutes=slot.start<start&&slot.lesson?60:90
    return Math.abs(slot.start-start)<minutes*60000
  }).sort((a,b)=>Math.abs(a.start-start)-Math.abs(b.start-start))[0]
  if(nearby)return {label:'Starts '+Math.round(Math.abs(nearby.start-start)/60000)+' min apart',event:nearby}
}

// Offer a nearby edit on the same club day, never a reservation or an automatic reply.
export function laterHitTime(slots:Slot[],slot:Selection,replacing?:string,now=Date.now()) {
  const [hour,minute]=slot.time.split(':').map(Number)
  const from=hour*60+minute
  for(let minutes=from+30;minutes<=Math.min(from+120,21*60);minutes+=30){
    if(minutes<7*60)continue
    const time=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')
    const stamp=hittingPlanStart({date:slot.date,time})?.getTime()
    if(!stamp||stamp<=now||stamp-now>365*86400000)continue
    if(slots.some(s=>s.start===stamp&&s.hitId&&s.hitId===replacing))continue
    if(!hitCalendarWarning(slots,stamp,replacing))return {time,stamp}
  }
}

export const hitCalendarMarkup=`<div class="hit-calendar" data-hit-calendar hidden>
  <div aria-live="polite" aria-atomic="true" tabindex="-1"></div>
  <button type="button" class="secondary" data-hit-check-again hidden>Check again</button>
  <button type="button" data-hit-later hidden></button>
</div>`

// Share one short-lived read across edits, quick picks and redraws of this player's chat.
export function hitCalendarForChat(client:SupabaseClient,owner:string,active:()=>boolean) {
  const ttl=60000
  let cache: (CheckedDays & {until:number;result:Promise<Check|null>;protectReply?:string})|undefined
  function read(date:string,force:boolean,protectReply?:string) {
    if(!force&&cache&&cache.protectReply===protectReply&&cache.from<=date&&date<=cache.to&&cache.until>Date.now())return cache
    const from=addDaysToDateString(date,-1),to=addDaysToDateString(date,7)
    // Include adjacent days for venue zones that cross midnight.
    const range={from:addDaysToDateString(from,-1),to:addDaysToDateString(to,1)}
    const result=loadCalendarSources(client,owner,active,range).then(calendar=>{
      const events=calendarOccurrences(calendar)
      return {slots:hitCalendarSlots(events,protectReply),preferred:preferredHitTimes(events),
        partial:calendar.warnings.length>0||!!calendar.practicesUnavailable}
    }).catch(()=>null)
    cache={from,to,until:Date.now()+ttl,result,protectReply}
    return cache
  }

  // Only compare when asked. Keep hints in this dialog, separate from votes and sign-ups.
  type Hint={state:'warning'|'clear'|'missing';text:string}
  type Preview={key:string;until:number;result:Promise<Hint[]>}
  let preview:Preview|undefined
  let expiry:ReturnType<typeof setTimeout>|undefined
  function compare(starts:string[]) {
    let window:typeof cache
    const missing:Hint={state:'missing',text:'Couldn’t check this time'}
    const hints=starts.map(async (start):Promise<Hint>=>{
      const date=start.slice(0,10)
      if(!window||date<window.from||date>window.to)window=read(date,true)
      const check=await window.result
      if(!check)return missing
      const conflict=hitCalendarWarning(check.slots,Date.parse(start))
      if(conflict)return {state:'warning',text:conflict.event.label==='Unavailable'?conflict.label:conflict.label+' · '+conflict.event.label}
      return check.partial?missing:{state:'clear',text:check.preferred.some(p=>p.start.getTime()===Date.parse(start))?'Fits your availability':'No conflicts found'}
    })
    return new Promise<Hint[]>(resolve=>{
      const timeout=setTimeout(()=>resolve(starts.map(()=>missing)),6500)
      void Promise.all(hints).then(resolve,()=>resolve(starts.map(()=>missing))).finally(()=>clearTimeout(timeout))
    })
  }

  function bindPreview(panel:HTMLElement) {
    const practice=panel.dataset.calendarAt
    const direct=panel.hasAttribute('data-hit-compare')
    const choices=practice?[]:Array.from(panel.parentElement!.querySelectorAll<HTMLElement>(direct?'[data-hit-option]':'[data-poll-slot]'))
    const starts=practice?[practice]:choices.map(choice=>direct?choice.dataset.hitOption!:choice.dataset.pollSlot!)
    const key=[practice?'practice':direct?'direct':'poll',panel.dataset.practiceCheckPanel??panel.dataset.pollCalendar,...starts].join('|')
    const button=panel.querySelector<HTMLButtonElement>('[data-poll-check],[data-practice-check],[data-compare-all]')!
    const status=panel.querySelector<HTMLElement>('[role=status],[data-practice-result]')!
    const current=()=>active()&&panel.isConnected
    const display=(hints?:Hint[])=>choices.forEach((choice,index)=>{
      const label=choice.querySelector<HTMLElement>('.poll-check-result')!
      label.hidden=!hints
      label.textContent=hints?.[index].text??''
      label.dataset.state=hints?.[index].state??''
    })
    const expire=()=>{
      if(!current())return
      display()
      delete status.dataset.state
      status.textContent='Calendar check expired. Check again for changes.'
    }
    const show=async (request:Preview)=>{
      button.setAttribute('aria-disabled','true')
      delete status.dataset.state
      status.textContent='Checking your TenAceIQ calendar…'
      const hints=await request.result
      if(!current()||request!==preview)return
      button.removeAttribute('aria-disabled')
      button.textContent='Check again'
      if(request.until<=Date.now()){expire();return}
      if(practice){
        const hint=hints[0]
        status.dataset.state=hint.state
        status.textContent=hint.state==='missing'?'Calendar incomplete. You can still reply.':
          hint.text==='No conflicts found'?'No conflicts found on your TenAceIQ calendar.':hint.text+'. Only you see this.'
      }else{
        display(hints)
        const warnings=hints.filter(h=>h.state==='warning').length
        status.textContent=direct?(hints.some(h=>h.state==='missing')?'Calendar incomplete. Check the time before you confirm.':'Only you see these checks. Pick a time to confirm.'):
          hints.some(h=>h.state==='missing')?'Calendar incomplete. You can still vote.':
          warnings?`Only you see ${warnings} schedule ${warnings===1?'alert':'alerts'}.`:'No conflicts found. Only you see this.'
      }
      expiry=setTimeout(expire,request.until-Date.now())
    }
    button.onclick=()=>{
      if(!current()||button.hasAttribute('aria-disabled'))return
      clearTimeout(expiry)
      display()
      preview={key,until:Date.now()+ttl,result:compare(starts)}
      void show(preview)
    }
    if(preview?.key===key&&preview.until>Date.now())void show(preview)
  }

  function rankedStarts(check:Check,range:CheckedDays){
    const options:HitPick[]=[]
    const now=Date.now()
    for(const pick of [...check.preferred,...quickHitTimes()]){
      if(pick.date<range.from||pick.date>range.to||pick.start.getTime()-now<halfHour||
        options.some(p=>p.date===pick.date)||hitCalendarWarning(check.slots,pick.start.getTime()))continue
      options.push(pick)
    }
    return options
  }
  async function suggestedStart(){
    // A slow calendar must not keep the player waiting to edit a draft.
    const request=read(todayDateKey(new Date(),hittingPlanTimeZone),false)
    let timer:ReturnType<typeof setTimeout>|undefined
    const limit=new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),2000)})
    const check=await Promise.race([request.result,limit]).finally(()=>clearTimeout(timer))
    if(!active()||!check||check.partial)return
    const calendarPicks=rankedStarts(check,request).slice(0,3)
    const pick=calendarPicks[0]
    return {date:pick?.date??'',time:pick?.time??'',calendarPicks:calendarPicks.sort((a,b)=>a.start.getTime()-b.start.getTime())}
  }

  async function partnerWindow(){
    const check=await read(todayDateKey(new Date(),hittingPlanTimeZone),true).result
    if(!active()||!check||check.partial)return
    const clear=(start:string)=>{
      const stamp=Date.parse(start),lead=stamp-Date.now()
      return lead>=halfHour&&lead<=7*86400000&&!hitCalendarWarning(check.slots,stamp)
    }
    const preferred=new Set(check.preferred.map(p=>p.start.toISOString()))
    const options=[...new Set([...preferred,...quickHitTimes().map(p=>p.start.toISOString())])]
      .filter(clear).sort((a,b)=>Number(preferred.has(b))-Number(preferred.has(a))||a.localeCompare(b))
    return {clear,preferred,options}
  }

  function bind(dialog:HTMLDialogElement,incoming?:ChatHit|null,replacing?:string,suggest?:(time:string)=>void,addBackups?:(starts:string[])=>void,protectReply?:string) {
    clearTimeout(expiry)
    const checkPanel=dialog.querySelector<HTMLElement>('[data-poll-calendar],[data-practice-check-panel],[data-hit-compare]')
    if(checkPanel)bindPreview(checkPanel)
    else preview=undefined
    const panel=dialog.querySelector<HTMLElement>('[data-hit-calendar]')
    if(!panel)return
    const form=panel.closest('form')
    const shared=form?.hasAttribute('data-shared-hit')
    const button=dialog.querySelector<HTMLButtonElement>('[data-chat-hit-form] button[type="submit"],[data-chat-hit-reply="accepted"]')!
    const standard=button.textContent!
    const add=form?.querySelector<HTMLButtonElement>('[data-hit-add]')
    const backups=form?.querySelector<HTMLButtonElement>('[data-hit-backups]')
    const saved=Array.from(form?.querySelectorAll<HTMLTimeElement>('.hit-option-saved time')??[])
    const status=panel.querySelector<HTMLElement>('[aria-live]')!
    const retry=panel.querySelector<HTMLButtonElement>('[data-hit-check-again]')!
    const later=panel.querySelector<HTMLButtonElement>('[data-hit-later]')!
    const current=()=>active()&&panel.isConnected
    // Reuse the same private read for every time in range, including after a refresh.
    function reviewSaved(check:Check|null,range?:CheckedDays){
      return saved.map(time=>{
        const startsAt=time.dateTime
        const start=new Date(startsAt)
        const date=todayDateKey(start,hittingPlanTimeZone)
        const covered=range&&range.from<=date&&date<=range.to
        const conflict=covered&&check&&hitCalendarWarning(check.slots,start.getTime())
        const label=conflict?conflict.label:!covered||!check||check.partial?'Check your calendar':''
        time.querySelector<HTMLElement>('[data-hit-saved-check]')!.textContent=label
        return {startsAt,label}
      })
    }
    const selected=():Selection|undefined=>form?{
      date:form.querySelector<HTMLInputElement>('[name=date]')!.value,
      time:form.querySelector<HTMLInputElement>('[name=time]')!.value,
    }:incoming??undefined
    let target='',readyUntil=0,revision=0
    let timer:ReturnType<typeof setTimeout>
    const show=(label:string,detail='',incomplete=false)=>{
      panel.hidden=false
      later.hidden=true
      later.onclick=null
      button.classList.toggle('secondary',!!detail||incomplete)
      panel.dataset.state=detail?'warning':incomplete?'missing':'clear'
      panel.removeAttribute('data-saved-warning')
      status.textContent=label
      if(detail){
        const line=document.createElement('strong')
        line.textContent=detail
        status.append(line)
      }
      retry.hidden=!incomplete
    }
    function expired() {
      button.disabled=true
      show('This start time has passed. Suggest a new time.')
    }
    const update=(force=false)=>{
      const slot=selected(),start=slot&&hittingPlanStart(slot)
      const key=start?start.toISOString():''
      if(!force&&key===target)return
      clearTimeout(timer)
      const version=++revision
      target=key
      readyUntil=0
      if(backups){backups.hidden=true;backups.onclick=null}
      button.textContent=standard
      button.disabled=false
      if(add){add.textContent='+ Add another time';add.disabled=false}
      if(!slot||!start||start.getTime()<=Date.now()){
        if(!form)expired()
        else{panel.hidden=true;button.classList.remove('secondary')}
        return
      }
      button.disabled=true
      if(add)add.disabled=true
      show('Checking your TenAceIQ calendar…')
      const finish=(check:Check|null,until:number,range?:CheckedDays)=>{
        if(!current()||version!==revision)return
        if(!form&&start.getTime()<=Date.now()){expired();return}
        const conflict=check&&hitCalendarWarning(check.slots,start.getTime(),replacing)
        const incomplete=!check||check.partial
        const previous=reviewSaved(check,range)
        const warning=previous.some(slot=>slot.label)
        if(conflict){
          const event=conflict.event
          show('Your calendar · '+conflict.label,event.label==='Unavailable'?'Check your availability before you reply.':event.label+' · '+clock.format(event.start),incomplete)
          if(incomplete)status.append('Some dates couldn’t load.')
          else if(!shared&&check&&(form||suggest)){
            const other=laterHitTime(check.slots,slot,replacing)
            if(other){
              later.hidden=false
              later.textContent='Try '+clock.format(other.stamp)
              later.onclick=()=>{
                if(!current()||!later.isConnected||version!==revision)return
                if(!form){suggest?.(other.time);return}
                form.querySelector<HTMLInputElement>('[name=time]')!.value=other.time
                form.dispatchEvent(new Event('input',{bubbles:true}))
                status.focus()
              }
            }
          }
        }else if(incomplete)show(check?'Some dates couldn’t load.':'Your calendar couldn’t load.','',true)
        else if(warning)show(clock.format(start)+' · No conflicts found for this time.')
        else if(saved.length)show((saved.length+1)+' times · No conflicts found on your TenAceIQ calendar.')
        else if(check.preferred.some(p=>p.start.getTime()===start.getTime()))show(clock.format(start)+' · Fits your availability.')
        else show(clock.format(start)+' · No conflicts found on your TenAceIQ calendar.')
        if(warning){
          panel.setAttribute('data-saved-warning','')
          button.classList.add('secondary')
        }
        if(form&&previous.length)status.append(offerReview(form,[...previous,{startsAt:key,label:conflict?.label??(incomplete?'Check your calendar':'')}]))
        if(backups&&addBackups&&check&&!incomplete&&!conflict&&range&&until>Date.now()){
          const picks=rankedStarts(check,range).filter(p=>p.date>slot.date).slice(0,2).sort((a,b)=>a.start.getTime()-b.start.getTime())
          if(picks.length){
            backups.textContent=picks.length===1?'+ Add a backup time':'+ Add 2 backup times'
            const times=document.createElement('small')
            times.textContent=picks.map(p=>clock.format(p.start)).join(' · ')
            backups.append(times)
            backups.hidden=false
            backups.onclick=()=>{
              if(!current()||version!==revision)return
              const next=selected()
              if(Date.now()>=until||Date.now()>=start.getTime()||!next||hittingPlanStart(next)?.toISOString()!==key){
                update(true)
                return
              }
              addBackups(picks.map(p=>p.start.toISOString()))
            }
          }
        }
        if(shared&&(conflict||incomplete)){
          button.disabled=true
          retry.hidden=false
          status.append(' Recheck or propose another time.')
          return
        }
        button.textContent=conflict?(form?'Send anyway':'Accept anyway'):incomplete?(form?'Send without checking':'Accept without checking'):standard
        if(add){
          add.textContent=conflict?'Add this time anyway':incomplete?'Add without checking':
            backups&&!backups.hidden?'Choose a custom backup':'+ Add another time'
          add.disabled=false
        }
        readyUntil=until
        button.disabled=false
        if(force)status.focus()
      }
      timer=setTimeout(()=>{
        if(!current())return
        const request=read(slot.date,force,protectReply)
        timer=setTimeout(()=>{
          finish(null,Date.now()+ttl)
          revision++
        },6500)
        void request.result.then(check=>{
          if(version!==revision)return
          clearTimeout(timer)
          finish(check,request.until,request)
        })
      },form&&!force?200:0)
    }
    retry.onclick=()=>update(true)
    form?.addEventListener('input',()=>{
      const club=status.querySelector<HTMLElement>('[data-hit-review-club]')
      if(club)club.textContent=reviewClub(form)
      update()
    })
    update()
    // Also cover implicit form submissions and an app resumed after a long break.
    return ()=>{
      if(!current())return false
      const slot=selected(),start=slot&&hittingPlanStart(slot)
      if(!start||start.getTime()<=Date.now()){
        if(!form)expired()
        return false
      }
      if(target!==start.toISOString()||Date.now()>=readyUntil){
        if(!button.disabled)update(true)
        return false
      }
      return true
    }
  }
  return Object.assign(bind,{suggestedStart,partnerWindow})
}
