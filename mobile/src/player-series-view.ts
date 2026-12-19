import {CapacitorHttp} from '@capacitor/core'
import type {SupabaseClient} from '@supabase/supabase-js'
import {freezePlayerPracticeReply,playerPracticeReplyMatches,type PlayerPractice} from '../../lib/native-player-practice-contract'
import {formatCaptainPracticeDate,formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import {calendarRequest,readCalendar,calendarOccurrences,shiftCalendarDay,localCalendarDate,type CalendarOccurrence} from './calendar-data'
import {scheduleSummary} from './calendar-planner'
import {parsePlayerPractices} from './player-practices-data'
import {practiceCourtDisplayLocation} from './practice-court'
import type {TeamScope} from './team-room-data'
import {html} from './html'

type Choice='in'|'maybe'|'out'
const labels={in:'In',maybe:'Maybe',out:'Out',unanswered:'No reply',waitlist:'Waitlisted'}

export function seriesConflict(p:PlayerPractice,events:CalendarOccurrence[]){
 if(!p.time)return ''
 const key='team-practice:'+p.id
 const target:CalendarOccurrence={key,id:p.id,title:p.title,date:p.date,time:p.time,endTime:p.endTime,location:p.facility,kind:'practice',source:'team',detail:'',recurring:false,readiness:'In'}
 return events.find(e=>e.key!==key&&scheduleSummary([target,e]).conflicts.has(key))?.title||''
}

export function openPlayerSeries(client:SupabaseClient,owner:string,scope:TeamScope,anchor:PlayerPractice,current:()=>boolean,refresh:()=>void){
 const dialog=document.createElement('dialog'),previous=document.activeElement as HTMLElement|null
 dialog.className='captain-lineup-dialog training-dialog practice-occurrence-dialog player-series'
 dialog.setAttribute('aria-label','Series RSVPs')
 let closed=false,busy=false,changed=false,discard=false,review=false,warning='',notice='',reload=false
 let rows:PlayerPractice[]=[]
 const choices=new Map<string,Choice>(),conflicts=new Map<string,string>()
 const active=()=>!closed&&current()
 const dispose=()=>{closed=true;dialog.remove();if(current()&&previous?.isConnected)previous.focus({preventScroll:true})}
 const back=()=>{
  if(busy)return
  if(reload){dispose();if(changed&&current())refresh();return}
  if(review){review=false;render();return}
  if(choices.size&&!discard){discard=true;render();return}
  dispose();if(changed&&current())refresh()
 }
 const checkCalendar=async()=>{
  conflicts.clear();warning=''
  const days=rows.map(row=>row.date).sort()
  try{
   for(let i=0;i<days.length;){
    const from=shiftCalendarDay(days[i],-1),limit=shiftCalendarDay(from,60)
    const group=days.slice(i).filter(d=>d<=limit)
    const range={from,to:shiftCalendarDay(group[group.length-1],1)}
    const cal=readCalendar(await calendarRequest(client,owner,active,range),owner,range)
    if(!active())return
    if(cal.warnings.length)warning='Some calendar events couldn’t be checked.'
    const events=calendarOccurrences(cal)
    for(const row of rows.filter(r=>group.includes(r.date)))conflicts.set(row.id,seriesConflict(row,events))
    i+=group.length
   }
  }catch{warning='Calendar unavailable. Check your schedule before replying.'}
 }
 const request=async(write=false)=>{
  if(busy||!active())return
  const edits=rows.filter(r=>choices.has(r.id)).map(r=>freezePlayerPracticeReply(r,choices.get(r.id)!,r.mine.note))
  if(write&&(!review||!edits.length))return
  busy=true;reload=false;notice=write?'Saving replies…':'Checking practice dates and your calendar…';render()
  try{
   const session=await client.auth.getSession()
   if(session.error||session.data.session?.user.id!==owner||!active())throw Error()
   const options={url:'https://www.tenaceiq.com/api/mobile/practices/series?'+new URLSearchParams({team:scope.teamName,league:scope.leagueName,flight:scope.flight,eventId:anchor.id}),
    headers:{Authorization:'Bearer '+session.data.session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},
    disableRedirects:true,webFetchExtra:{cache:'no-store' as const},responseType:'json' as const,readTimeout:30000,connectTimeout:12000}
   if(write)changed=true
   const res=write?await CapacitorHttp.patch({...options,data:{changes:edits}}):await CapacitorHttp.get(options)
   const check=await client.auth.getSession()
   if(!active()||check.error||check.data.session?.user.id!==owner)throw Error()
   if(res.status===409){notice='A practice or reply changed. No changes saved. Refresh and review the dates again.';reload=true;return}
   if(res.status!==200)throw Error()
   const result=parsePlayerPractices(res.data,owner,scope).practices
   if(result.length>6||!result.some(p=>p.id===anchor.id)||result.some(p=>!p.seriesDate)||write&&edits.some(edit=>!result.some(p=>playerPracticeReplyMatches(edit,p))))throw Error()
   rows=result.filter(p=>p.date>=localCalendarDate()&&['confirmed','proposed'].includes(p.status)).sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time))
   choices.clear();review=false;discard=false
   if(!write)await checkCalendar()
   notice=!rows.length?'No upcoming dates in this series.':write?edits.length+(edits.length===1?' reply saved.':' replies saved.'):''
  }catch{reload=true;notice=write?'Save not confirmed. Refresh to check your replies.':'Couldn’t load this series. Refresh to try again.'}
  finally{busy=false;if(active())render()}
 }
 const render=()=>{
  const list=review?rows.filter(r=>choices.has(r.id)):rows
  dialog.innerHTML=`<h1 tabindex="-1">${discard?'Discard replies?':review?'Review replies':'Series RSVPs'}</h1>
  <p class="practice-occurrence-team">${html(scope.teamName)}</p><p role="status">${html(notice)}</p>
  ${busy?'':reload?'<button data-refresh>Refresh dates</button>':discard?'<button data-keep>Keep editing</button>':!rows.length?'':`
   <p class="series-hint">${html(warning||'Checked against your TenAceIQ calendar. Untimed events aren’t compared.')}</p>
   ${list.map(p=>{
    const clash=conflicts.get(p.id),choice=choices.get(p.id),date=formatCaptainPracticeDate(p.date)
    const status=p.mine.confirmedAt?'Confirmed':labels[p.mine.displayStatus]
    const full=p.capacity!==null&&p.inCount>=p.capacity&&p.mine.response!=='in'
    return `<div class="series-choice" role="group" aria-label="${html(date)}">
     <div><strong>${html(date)}</strong><span>${html(status)}${choice?' → '+labels[choice]:''}</span></div>
     <p>${html(formatCaptainPracticeTimeRange(p.time,p.endTime)||'Time TBD')} · ${html(practiceCourtDisplayLocation(p.facility)||'Location TBD')}</p>
     ${clash?'<p class="series-clash">Overlaps '+html(clash)+'</p>':''}
     ${full?'<p>Full · In may put you on the waitlist.</p>':''}
     ${choice&&choice!=='in'&&p.mine.confirmedAt?'<p class="series-clash">You’ll give up your confirmed spot.</p>':''}
     ${review?'':'<div class="series-choices">'+(['in','maybe','out'] as const).map(v=>'<button class="secondary" data-id="'+p.id+'" value="'+v+'" aria-pressed="'+((choice||p.mine.response)===v)+'">'+labels[v]+'</button>').join('')+'</div>'}
    </div>`
   }).join('')}
   ${review?'<button data-save>Save '+choices.size+(choices.size===1?' reply':' replies')+'</button>':'<button data-review '+(choices.size?'':'disabled')+'>Review replies ('+choices.size+')</button>'}`}
  <button class="secondary" data-close ${busy?'disabled':''}>${discard?'Discard changes':review&&!reload?'Edit replies':'Back to practice'}</button>`
  dialog.querySelectorAll<HTMLButtonElement>('[data-id]').forEach(button=>button.onclick=()=>{
   const id=button.dataset.id!,choice=button.value as Choice,row=rows.find(r=>r.id===id)!
   if(choice===row.mine.response||choice===choices.get(id))choices.delete(id);else choices.set(id,choice)
   const y=dialog.scrollTop;notice='';render();dialog.scrollTop=y
   dialog.querySelector<HTMLElement>('[data-id="'+id+'"][value="'+choice+'"]')?.focus({preventScroll:true})
  })
  dialog.querySelector('[data-review]')?.addEventListener('click',()=>{review=true;render()})
  dialog.querySelector('[data-refresh]')?.addEventListener('click',()=>void request())
  dialog.querySelector('[data-save]')?.addEventListener('click',()=>void request(true))
  dialog.querySelector('[data-keep]')?.addEventListener('click',()=>{discard=false;render()})
  dialog.querySelector('[data-close]')?.addEventListener('click',back)
  dialog.scrollTop=0;dialog.querySelector('h1')?.focus({preventScroll:true})
 }
 dialog.oncancel=e=>{e.preventDefault();back()}
 document.body.append(dialog);dialog.showModal();void request()
 return {dispose,back,isOpen:()=>!closed}
}
