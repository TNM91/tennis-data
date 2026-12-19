import {formatCaptainPracticeTimeRange} from '../../lib/captain-practice-invite'
import type {PracticeEditFields} from '../../lib/native-practice-edit'
import {practiceDateLabel,rankPracticeDates,type ScheduleHistory} from './practice-date-ranking'
import {html} from './html'

export function delayPractice(original:Pick<PracticeEditFields,'time'|'endTime'>,minutes:number){
 const shift=(value:string)=>{
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return ''
  const total=Number(value.slice(0,2))*60+Number(value.slice(3))+minutes
  return total>=1440?'':String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0')
 }
 const time=shift(original.time),endTime=shift(original.endTime)
 return !time||original.endTime&&!endTime?null:{time,endTime}
}

export function makeupDays(date:string,history:ScheduleHistory[]){
 return rankPracticeDates(date,history,'').slice(0,3).sort((a,b)=>a.date.localeCompare(b.date))
}

export function practiceDayTaken(date:string,id:string,practices:readonly {id:string;date:string;status:string}[]){
 return practices.some(row=>row.id!==id&&row.status!=='cancelled'&&row.date===date)
}

export function rainoutTools(original:PracticeEditFields,history:ScheduleHistory[],weather:boolean,expanded:boolean){
 const days=makeupDays(original.date,history)
 const delays=[30,60].map(minutes=>{
  const slot=delayPractice(original,minutes)
  return slot?`<button type="button" class="secondary" data-delay="${minutes}" data-start="${slot.time}" data-end="${slot.endTime}">+${minutes} min<small>${html(formatCaptainPracticeTimeRange(slot.time,slot.endTime))}</small></button>`:''
 }).join('')
 return `<details class="rainout-tools" ${expanded?'open':''}>
  <summary>Rain delay or reschedule</summary>
  ${delays?'<strong>Delay from original time</strong><div class="rainout-options">'+delays+'</div>':''}
  ${days.length?`<strong>Makeup dates</strong>
  <div class="rainout-options">${days.map(d=>`<button type="button" class="secondary" data-makeup="${d.date}">${html(practiceDateLabel(d.date))}</button>`).join('')}</div>
  <small>Check courts and match dates before saving.</small>`:''}
  <button type="button" class="secondary" data-move-venue>Change club or court</button>
  <button type="button" class="secondary" data-weather-note aria-pressed="${weather}">Weather note · ${weather?'On':'Off'}</button>
  <small>Optional for your team chat draft.</small>
 </details>`
}
