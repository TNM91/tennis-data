import {eventCalendarStart} from '../../lib/calendar-date'
import type {CalendarOccurrence} from './calendar-data'

type Start=Pick<CalendarOccurrence,'date'|'time'|'timeZone'>
export function leaveBy(event:Start,travel:number,early:number){
 const time=event.time?.slice(0,5)
 if(!time||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||![travel,early].every(n=>Number.isInteger(n)&&n>=0&&n<=999))return ''
 const timeZone=event.timeZone||undefined
 const start=timeZone?eventCalendarStart(event.date,time,timeZone):new Date(event.date+'T'+time)
 if(!start||!Number.isFinite(start.getTime()))return ''
 const departure=new Date(start.getTime()-(travel+early)*60000)
 const day=new Intl.DateTimeFormat('en-US',{timeZone,month:'short',day:'numeric'})
 const clock=new Intl.DateTimeFormat('en-US',{timeZone,hour:'numeric',minute:'2-digit',timeZoneName:'short'})
 return (day.format(start)!==day.format(departure)?day.format(departure)+' · ':'')+clock.format(departure)
}

const routines:Record<string,string[]>={
 'serve-target-ladder':['Split six serves between wide and body.','Aim at the body, then play deep to the open side.'],
 'return-depth-lane':['Block four returns deep through the middle.','Start with a compact return. Recover before the next shot.'],
 'crosscourt-consistency':['Build two rallies of eight crosscourt balls.','Stay crosscourt until you get a short ball.'],
 'doubles-return-first-move':['Rehearse the return and first move with your partner.','Agree on the middle ball before each return.']
}
export function mountMatchPrep(panel:HTMLDetailsElement,owner:string,active:()=>boolean){
 const storageKey='tiq:match-prep:'+owner
 const steps=['Rackets and court shoes','Water and towel','Warm-up drill complete']
 panel.innerHTML=`<summary>Match prep <b></b></summary>
 <div class="match-routine"><small></small><div></div><div></div></div>
 <div class="prep-time">
  <label>Travel (min)<input type="text" inputmode="numeric" maxlength="3" placeholder="Min" autocomplete="off"></label>
  <label>Arrive early<select>${[0,10,15,20,30,45,60].map(n=>'<option value="'+n+'">'+n+' min</option>').join('')}</select></label>
 </div><output></output>
 ${steps.map(step=>'<label class="prep-step"><input type="checkbox">'+step+'</label>').join('')}
 <div class="prep-note"></div>`
 const travel=panel.querySelector('input')!,early=panel.querySelector('select')!
 const checks=Array.from(panel.querySelectorAll<HTMLInputElement>('input[type=checkbox]'))
 const note=panel.querySelector<HTMLElement>('.prep-note')!
 const timing=panel.querySelector<HTMLElement>('.prep-time')!
 let current=''
 type Plan={travel:string;early:string;done:boolean[]}
 const plans=new Map<string,Plan>()
 try{
  const rows=JSON.parse(localStorage.getItem(storageKey)||'[]')
  if(Array.isArray(rows))for(const [id,plan] of rows.slice(-16)){
   if(typeof id==='string'&&typeof plan?.travel==='string'&&typeof plan.early==='string'&&Array.isArray(plan.done))plans.set(id,plan)
  }
 }catch{/* The checklist also works in memory. */}
 const routine=panel.querySelector<HTMLElement>('.match-routine')!
 return (match?:CalendarOccurrence,cardId='',source='')=>{
  const [warm,point]=routines[cardId]??['Start with short rallies, then move back to the baseline.','Pick a high-margin target and recover after contact.']
  routine.children[0].textContent=source==='Your last takeaway'?'From your last takeaway':source==='Recent results'?'From recent results':'Opening plan'
  routine.children[1].textContent='Before play · '+warm
  routine.children[2].textContent='First game · '+point
  panel.hidden=!match
  const id=match?JSON.stringify([match.key,match.date,match.time,match.timeZone,match.location]):''
  if(current===id)return
  current=id
  panel.open=false
  if(!match)return
  const saved=plans.get(id)
  travel.value=saved?.travel??''
  early.value=saved?.early??'20'
  checks.forEach((box,i)=>{box.checked=saved?.done[i]===true})
  timing.hidden=!leaveBy(match,0,0)
  note.textContent='Private to this device'
  const update=()=>{
   const count=checks.filter(box=>box.checked).length
   panel.querySelector('b')!.textContent=count===checks.length?'Ready':count+' / '+checks.length
   const when=/^\d{1,3}$/.test(travel.value)?leaveBy(match,Number(travel.value),Number(early.value)):''
   panel.querySelector('output')!.textContent=timing.hidden?'Match time to be confirmed':when?'Leave by '+when:travel.value?'Enter 0 to 999 minutes.':'Enter travel time to plan your departure.'
  }
  panel.oninput=()=>{
   if(!active()||!panel.isConnected)return
   update()
   plans.delete(id)
   plans.set(id,{travel:travel.value,early:early.value,done:checks.map(box=>box.checked)})
   try{localStorage.setItem(storageKey,JSON.stringify([...plans].slice(-16)))}
   catch{note.textContent='Saved for this visit only'}
  }
  update()
 }
}
