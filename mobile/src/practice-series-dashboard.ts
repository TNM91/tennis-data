import {formatCaptainPracticeDate,formatCaptainPracticeTime} from '../../lib/captain-practice-invite'
import {practiceId} from '../../lib/native-player-practice-contract'
import {html} from './html'

const replyLabels={in:'In',confirmed:'Captain-confirmed',waitlist:'Waitlisted',maybe:'Maybe',out:'Out',unanswered:'No reply'}
type Invitation={name:string;reply:keyof typeof replyLabels}
function invitationSummary(rows:Invitation[]=[]){
 if(!rows.length)return ''
 const attending=rows.filter(row=>row.reply==='in'||row.reply==='confirmed').length
 const pending=rows.filter(row=>row.reply==='unanswered').length
 return `<details class="series-invites"><summary>Invites (${rows.length}) · ${attending} in${pending?' · '+pending+' pending':''}</summary>
  <ul>${rows.map(row=>`<li class="series-row"><strong>${html(row.name)}</strong><span data-invite-reply="${row.reply}">${replyLabels[row.reply]}</span></li>`).join('')}</ul>
 </details>`
}
export type SeriesDay={
 invitations?:Invitation[]
 id:string;date:string;time:string;status:string;active:boolean;upcoming:boolean;original:boolean;offerable?:boolean
 capacity:number|null;expected:number;waiting:number;confirmed:number;maybe:number;unanswered:number
}
export function validSeriesDays(days:SeriesDay[]){
 return days.length>=2&&days.length<=7&&days.filter(d=>d.original).length===1&&
  new Set(days.map(d=>d.id)).size===days.length&&days.every(d=>
   (d.invitations===undefined||Array.isArray(d.invitations)&&d.invitations.length<=250&&d.invitations.every(r=>
    typeof r?.name==='string'&&r.name.trim()&&r.name.length<=300&&typeof r.reply==='string'&&Object.hasOwn(replyLabels,r.reply)))&&
   practiceId(d.id)&&['confirmed','proposed','cancelled','completed'].includes(d.status)&&
   typeof d.original==='boolean'&&typeof d.active==='boolean'&&typeof d.upcoming==='boolean'&&
   (!d.upcoming||d.active&&!d.original)&&(!d.active||['confirmed','proposed'].includes(d.status))&&
   (d.capacity===null||Number.isInteger(d.capacity)&&d.capacity>0&&d.capacity<=100)&&
   [d.expected,d.confirmed,d.waiting,d.maybe,d.unanswered].every(n=>Number.isInteger(n)&&n>=0)&&
   d.confirmed<=d.expected&&d.expected+d.waiting+d.maybe+d.unanswered<=250)
}
const openings=(d:SeriesDay)=>d.capacity===null?0:Math.max(0,d.capacity-d.expected)
export function seriesDashboard(days:SeriesDay[]){
 const active=days.filter(d=>d.active)
 const under=active.filter(openings).length
 const pending=active.reduce((sum,d)=>sum+d.unanswered,0)
 const waiting=active.reduce((sum,d)=>sum+d.waiting,0)
 const card=(d:SeriesDay)=>{
  const pendingInvites=d.invitations?.filter(row=>row.reply==='unanswered').length??0
  const spots=openings(d),over=d.capacity!==null&&d.expected>d.capacity
  const fill=d.capacity===null?'No limit':over?'Over capacity':spots?spots+(spots===1?' spot open':' spots open'):'Full'
  const date=html(formatCaptainPracticeDate(d.date))
  return `<li><button class="secondary" data-roster-date="${d.id}">
   <span class="series-row"><strong>${date}</strong><span>${html(formatCaptainPracticeTime(d.time)||'Time TBD')} ›</span></span>
   ${d.active?`<span class="series-row"><span>${d.expected}${d.capacity?' / '+d.capacity:''} expected</span><b class="${over?'over':''}">${fill}</b></span>
   ${d.capacity?'<progress aria-label="Spots filled" value="'+Math.min(d.expected,d.capacity)+'" max="'+d.capacity+'"></progress>':''}
   <small>${d.confirmed} confirmed · ${d.maybe} maybe</small>`:
   '<small>'+(d.status==='cancelled'?'Cancelled':d.status==='completed'?'Completed':'Earlier practice')+'</small>'}
   </button>
   ${invitationSummary(d.invitations)}
   ${d.active&&d.waiting?`<button class="secondary series-pending" data-waiting="${d.id}" aria-label="Waitlist for ${date}, ${d.waiting} waiting">${d.waiting} waitlisted <span aria-hidden="true">›</span></button>`:''}
   ${spots&&d.active&&d.unanswered>pendingInvites&&active.some(other=>other.waiting)&&d.offerable===true?`<button class="secondary series-pending series-open" data-offers="${d.id}" aria-label="Invite from waitlist for ${date}">Invite from waitlist <span aria-hidden="true">›</span></button>`:''}
   ${d.active&&d.unanswered?`<button class="secondary series-pending" data-no-reply="${d.id}" aria-label="No reply for ${date}, ${d.unanswered} outstanding">No reply (${d.unanswered}) <span aria-hidden="true">›</span></button>`:''}
  </li>`
 }
 const past=days.filter(d=>!d.active)
 return `<div class="series-overview" role="group" aria-label="Upcoming practices">
  <span><b>${under}</b>Underfilled</span><span><b>${waiting}</b>Waitlisted</span><span><b>${pending}</b>No reply</span></div>
  <p class="series-caption">Counts across ${active.length} upcoming ${active.length===1?'practice':'practices'}. Confirmed players count toward expected attendance.</p>
  <ol class="series-roster">${active.map(card).join('')}</ol>
  ${past.length?'<details><summary>Earlier &amp; cancelled ('+past.length+')</summary><ol class="series-roster">'+past.reverse().map(card).join('')+'</ol></details>':''}
  <button class="secondary" data-reload>Refresh sign-ups</button>`
}
