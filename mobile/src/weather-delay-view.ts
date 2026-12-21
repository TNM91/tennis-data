import type {SupabaseClient} from '@supabase/supabase-js'
import {scenarioOwner,type ScenarioSend} from './captain-scenarios-data'
import {html} from './html'
import {readWeatherContext,readWeatherWrite,reviewedWeatherDelay,type WeatherContext,type WeatherWrite} from '../../lib/native-weather-delay'
import {formatCalendarDay} from '../../lib/calendar-date'
import {formatTournamentEventTime} from '../../lib/tournament-event-presentation'

export function openWeatherDelay(client:SupabaseClient,owner:string,source:WeatherContext['source'],id:string,current:()=>boolean,send:ScenarioSend,trigger:HTMLElement,onClose:(changed:boolean)=>void){
 const dialog=document.createElement('dialog');dialog.className='captain-lineup-dialog competitions-dialog weather-delay-dialog';dialog.setAttribute('aria-label','Weather delay')
 let disposed=false,busy=false,context:WeatherContext|null=null,pending:WeatherWrite|null=null,attempted=false,retryAllowed=false,changed=false,leaving=false,failed=false,notice='',date='',minutes='30',notify=true
 let selected=new Set<string>(),reason=''
 const active=()=>!disposed&&current(),focus=()=>dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})
 const dispose=()=>{if(disposed)return;disposed=true;context=null;pending=null;selected.clear();dialog.remove();onClose(changed||attempted);if(current()&&trigger.isConnected)trigger.focus({preventScroll:true})}
 const back=()=>{if(!active()){dispose();return true}if(busy)return true;if(leaving){leaving=false;render();focus()}else if(pending&&!attempted){pending=null;render();focus()}else if(pending||selected.size||reason.trim()){leaving=true;render();focus()}else dispose();return true}
 async function load(write?:WeatherWrite,check=false){
  if(!active()||busy)return
  busy=true;notice=write?'Saving the reviewed delay…':check?'Checking the saved delay…':'Checking the current schedule…';failed=false;if(write){attempted=true;retryAllowed=false}render()
  try{
   const session=await scenarioOwner(client,owner,active)
   const params=new URLSearchParams({source,id,...(check&&pending?{request:pending.request}:{})})
   const response=await send({url:'https://www.tenaceiq.com/api/mobile/first-party/competitions/delay?'+params,method:write?'POST':'GET',
    headers:{Authorization:'Bearer '+session.access_token,'Cache-Control':'no-store',...(write?{'Content-Type':'application/json'}:{})},...(write?{data:write}:{}),
    responseType:'json',disableRedirects:true,webFetchExtra:{cache:'no-store'},connectTimeout:12000,readTimeout:30000})
   await scenarioOwner(client,owner,active)
   if(!active())return
   if(response.status!==200||response.data?.ok!==true||response.data.scope!=='first-party')throw Error(response.data?.message||'The delay could not be confirmed. Check the saved delay before retrying.')
   context=readWeatherContext(response.data.context,owner,source,id)
   if(pending&&(check||write)){
    if(context.receipt===pending.request){changed=true;pending=null;attempted=false;selected.clear();reason='';notice='Delay saved. The current schedule is shown.'}
    else{retryAllowed=context.revision===pending.revision;notice=retryAllowed?'No receipt was found. You can retry this same reviewed delay.':'No receipt was found. Discard this delay and review the current schedule.'}
   }else{notice='';selected=new Set([...selected].filter(id=>context!.matches.some(m=>m.id===id&&m.canDelay)))}
   if(!context.matches.some(m=>m.date===date))date=context.matches.find(m=>m.canDelay)?.date??context.matches[0]?.date??''
  }catch(error){if(active()){failed=true;notice=error instanceof Error?error.message:'Schedule unavailable.';if(!pending)context=null}}
  finally{if(active()){busy=false;render();focus()}}
 }
 function preview(){
  if(!context||!pending)return ''
  return reviewedWeatherDelay(context,pending,null).map(({before,after})=>`<li><strong>${html(before.a)} vs ${html(before.b)}</strong><p>Was: ${html(formatCalendarDay(before.date))} · ${html(formatTournamentEventTime(before.time))}<br>Now: ${html(formatCalendarDay(after.date))} · ${html(formatTournamentEventTime(after.time))}<br>${html(after.court||'Venue assignment unchanged')}</p></li>`).join('')
 }
 function render(){
  if(!active())return
  let changes='';try{changes=preview()}catch{changes='<li>Current details differ from this review. Check the saved delay or discard and review again.</li>'}
  const dates=[...new Set(context?.matches.map(m=>m.date).filter(Boolean))].sort()
  dialog.innerHTML=`<header class="competition-header"><button type="button" class="secondary" data-delay-back ${busy?'disabled':''}>${pending?'Edit selection':'Back'}</button>${!pending?`<button type="button" class="secondary" data-delay-refresh ${busy?'disabled':''}>Refresh schedule</button>`:''}</header><div class="competition-hero"><small>${source==='league'?'League':'Tournament'} operations</small><h2 tabindex="-1">${leaving?'Leave this delay?':pending?'Review weather delay':'Weather delay'}</h2>${context?`<p>${html(context.name)} · ${html(context.zone)}</p>`:''}</div><p role="${failed?'alert':'status'}">${html(notice)}</p>${leaving?`<p>${attempted?'This delay may already be saved. Check the current schedule before making another change.':'Your unsaved match selection will be discarded.'}</p><button type="button" data-delay-keep>Keep reviewing</button><button type="button" class="secondary" data-delay-discard>Discard and close</button>`:pending?`<p>${pending.matches.length} ${pending.matches.length===1?'match':'matches'} · ${pending.minutes} minutes later. Courts stay unchanged.</p><ul class="event-day-list">${changes}</ul><p>${pending.notify?'Add an update for affected linked players or captains. Muted accounts stay muted. Players without an app account need a separate follow-up.':'No in-app notification will be sent.'}</p><p>All selected changes must pass the current schedule checks before any are saved.</p>${attempted?'<button type="button" class="secondary" data-delay-check>Check saved delay</button>':''}<button type="button" data-delay-save ${busy||attempted&&!retryAllowed?'disabled':''}>${attempted?'Retry same delay':'Save reviewed delay'}</button>`:context?`<p>Move unfinished matches together after a weather interruption. Called or on-court matches must return to the queue first.</p><label>Matches on<select data-delay-date ${busy?'disabled':''}>${dates.map(day=>`<option value="${html(day)}" ${day===date?'selected':''}>${html(formatCalendarDay(day))}</option>`).join('')}</select></label><button type="button" class="secondary" data-delay-all ${busy?'disabled':''}>Select available matches (up to 50)</button><ul class="event-day-list">${context.matches.filter(m=>m.date===date).map(m=>`<li><label class="event-day-check"><input type="checkbox" data-delay-match="${html(m.id)}" ${selected.has(m.id)?'checked':''} ${busy||!m.canDelay?'disabled':''}><span><strong>${html(m.a)} vs ${html(m.b)}</strong><small>${html(m.time?formatTournamentEventTime(m.time):'Time needed')} · ${html(m.court||'Court needed')}</small>${m.canDelay?'':'<small>Not available for this batch. Review the match separately.</small>'}</span></label></li>`).join('')}</ul><p data-delay-count>${selected.size} selected across all dates</p><label>Move start times later by (minutes)<input type="number" data-delay-minutes min="1" max="1440" step="1" inputmode="numeric" value="${html(minutes)}" ${busy?'disabled':''}></label><label class="event-day-check"><input type="checkbox" data-delay-notify ${notify?'checked':''} ${busy?'disabled':''}>Notify affected app accounts in Updates</label><button type="button" data-delay-review ${busy||!selected.size?'disabled':''}>Review delay</button>${!context.matches.length?'<p>No upcoming matches are available to move.</p>':''}`:''}`
  dialog.querySelector('[data-delay-back]')?.addEventListener('click',back)
  if(pending&&source==='tournament'&&!leaving&&!attempted){
   const count=pending.matches.length
   dialog.querySelector('.event-day-list')?.insertAdjacentHTML('beforebegin',
    `<p class="event-shift" data-delay-summary><strong>${count} ${count===1?'match':'matches'} · ${pending.minutes} min later</strong><br>${pending.notify?'Public events send an update per match to eligible entry accounts with schedule alerts on.':'No player alerts for this change.'}</p>`)
  }
  if(pending?.reason&&!leaving){const list=dialog.querySelector('.event-day-list');list?.insertAdjacentHTML('afterend',`<p class="schedule-change-note"><strong>Organizer note:</strong> ${html(pending.reason)}</p>`)}
  if(context&&!pending&&!leaving){const review=dialog.querySelector('[data-delay-review]');review?.insertAdjacentHTML('beforebegin',`<label>Reason for the change (optional)<input data-delay-reason maxlength="200" value="${html(reason)}" ${busy?'disabled':''}></label>`)}
  dialog.querySelector<HTMLInputElement>('[data-delay-reason]')?.addEventListener('input',e=>{reason=(e.target as HTMLInputElement).value})
  dialog.querySelector('[data-delay-refresh]')?.addEventListener('click',()=>{void load()})
  dialog.querySelector('[data-delay-keep]')?.addEventListener('click',()=>{leaving=false;render();focus()})
  dialog.querySelector('[data-delay-discard]')?.addEventListener('click',dispose)
  dialog.querySelector('[data-delay-save]')?.addEventListener('click',()=>{if(pending)void load(pending)})
  dialog.querySelector('[data-delay-check]')?.addEventListener('click',()=>{void load(undefined,true)})
  dialog.querySelector<HTMLSelectElement>('[data-delay-date]')?.addEventListener('change',e=>{date=(e.target as HTMLSelectElement).value;render()})
  dialog.querySelector<HTMLInputElement>('[data-delay-minutes]')?.addEventListener('input',e=>{minutes=(e.target as HTMLInputElement).value})
  dialog.querySelector<HTMLInputElement>('[data-delay-notify]')?.addEventListener('change',e=>{notify=(e.target as HTMLInputElement).checked})
  dialog.querySelector('[data-delay-all]')?.addEventListener('click',()=>{for(const m of context?.matches??[])if(m.date===date&&m.canDelay&&selected.size<50)selected.add(m.id);render()})
  dialog.querySelectorAll<HTMLInputElement>('[data-delay-match]').forEach(input=>{input.onchange=()=>{if(input.checked&&selected.size>=50){input.checked=false;notice='Select up to 50 matches per delay.';failed=true;render();return}if(input.checked)selected.add(input.dataset.delayMatch!);else selected.delete(input.dataset.delayMatch!);const count=dialog.querySelector('[data-delay-count]');if(count)count.textContent=selected.size+' selected across all dates';const button=dialog.querySelector<HTMLButtonElement>('[data-delay-review]');if(button)button.disabled=!selected.size}})
  dialog.querySelector('[data-delay-review]')?.addEventListener('click',()=>{if(!context||busy)return;try{const write=readWeatherWrite({source,id,revision:context.revision,request:crypto.randomUUID(),minutes:Number(minutes),matches:[...selected],notify,...(reason.trim()?{reason:reason.trim()}:{})});reviewedWeatherDelay(context,write);pending=write;attempted=false;retryAllowed=false;failed=false;notice='';render();focus()}catch(error){notice=error instanceof Error?error.message:'Check the selected matches.';failed=true;render()}})
 }
 dialog.oncancel=e=>{e.preventDefault();back()};document.body.append(dialog);dialog.showModal();void load();return {dispose,back,isOpen:()=>!disposed}
}
