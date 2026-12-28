import {answers,events,type SchoolBoard,type SchoolPost} from '../../lib/school-dashboard'
import type {GuardianRecord} from '../../lib/school-guardian'
import {drills,medals} from '../../lib/school-practice'
import websiteUi from '../generated/website-ui.json'
import {html} from './html'
import './guardian-week.css'

export const needsChoice=(item:GuardianRecord)=>item.followUp?.consent===false&&!item.declined
type Snapshot=Pick<SchoolBoard,'role'|'coaching'|'guardianActivity'|'posts'>

// The calendar and these ranges use the device's local dates, including DST.
// Only the current family response can contribute records to the recap.
export function guardianWeek(b:Snapshot,now=new Date()){
 if(b.role!=='guardian'||!b.guardianActivity)return null
 const midnight=(offset:number)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+offset).getTime()
 const since=midnight(-6),until=midnight(7),time=now.getTime()
 const upcoming=b.posts.filter(p=>p.starts&&!p.cancelled&&Date.parse(p.starts)>=time)
  .sort((a,b)=>Date.parse(a.starts!)-Date.parse(b.starts!))
 const week=upcoming.filter(p=>Date.parse(p.starts!)<until)
 const starts=new Map(b.coaching.recent.map(r=>[r.post,Date.parse(r.starts)]))
 const records=b.coaching.shared?b.guardianActivity.items.flatMap(item=>{
  const at=starts.get(item.post)
  if(at===undefined||at>time||!Number.isFinite(at))return []
  return [{item,at}]
 }).sort((a,b)=>b.at-a.at):[]
 const recent=records.filter(r=>r.at>=since)
 const attendance={present:0,away:0,unmarked:0}
 for(const {item} of recent)attendance[item.attendance]++
 const feedback=records.flatMap(({item,at})=>{
  const replied=item.followUp?.respondedAt?Date.parse(item.followUp.respondedAt):0
  if(item.followUp?.response&&replied>=since&&replied<=time)return [{item,at:replied,title:drills[item.drill],reply:true}]
  if(at<since)return []
  const title=item.medal!=='none'?medals[item.medal]:item.cue!=='none'?'Coach’s cue':''
  return title?[{item,at,title,reply:false}]:[]
 }).sort((a,b)=>b.at-a.at)
 // A permission request must remain reachable even after the recap week ends.
 return {since,time,until,week,later:upcoming[week.length],attendance,feedback,
  review:records.filter(r=>needsChoice(r.item)),recent}
}

const day=(time:number)=>html(new Date(time).toLocaleDateString(undefined,{month:'short',day:'numeric'}))
const range=(from:number,to:number)=>`${day(from)} – ${day(to)}`
const arrow='<span aria-hidden="true" class="gw-arrow">›</span>'

function eventRow(p:SchoolPost,lesson:boolean){
 const date=new Date(p.starts!)
 const title=lesson?'Lesson':events[p.topic as keyof typeof events]
 const time=html(date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit',timeZoneName:'short'}))
 return `<button type="button" class="secondary gw-link" data-brief-post="${p.id}">
  <span><strong>${title}</strong><time datetime="${html(p.starts!)}">${day(+date)} · ${time}</time></span>
  <span class="gw-answer${p.answer?'':' needs-reply'}">${p.answer?answers[p.answer]:'Reply'}</span>${arrow}</button>`
}

export function guardianWeekCard(b:Snapshot,lesson:boolean,now=new Date()){
 const snapshot=guardianWeek(b,now)
 if(!snapshot)return ''
 const {since,time,until,week,later,attendance:a,review,feedback,recent}=snapshot
 const cancellation=b.posts.find(p=>p.cancelled&&p.starts&&!p.seen)
 const news=!lesson&&b.posts.find(p=>!p.starts&&!p.cancelled&&!p.seen)
 const hidden=week.slice(2),waiting=hidden.filter(p=>!p.answer).length
 const jump=(post:string,title:string,hint:string,action:'feedback'|'review')=>`<button type="button" class="secondary gw-link" data-week-entry="${post}" data-week-action="${action}">
  <span class="gw-icon" aria-hidden="true">${action==='review'?websiteUi.icons.alerts:websiteUi.icons.coach}</span>
  <span class="gw-copy"><strong>${html(title)}</strong><span>${html(hint)}</span></span>${arrow}</button>`
 const latest=feedback[0]
 return `<section class="guardian-week" aria-label="Weekly recap">
  ${cancellation?`<button type="button" class="secondary gw-link" data-brief-post="${cancellation.id}"><strong>Cancelled · ${day(Date.parse(cancellation.starts!))}</strong>${arrow}</button>`:''}
  ${review.length?jump(review[0].item.post,review.length===1?'Review drill check-in':`Review ${review.length} drill check-ins`,drills[review[0].item.drill],'review'):''}
  <h2>Next 7 days <span>${range(time,until-1)}</span></h2>
  ${week.length?week.slice(0,2).map(p=>eventRow(p,lesson)).join(''):
    `<p>${lesson?'No lessons scheduled this week.':'No events scheduled this week.'}</p>${later?'<h2>Later on the calendar</h2>'+eventRow(later,lesson):''}`}
  ${hidden.length?`<details><summary>${hidden.length} more${waiting?` · ${waiting} awaiting reply`:''}</summary>${hidden.map(p=>eventRow(p,lesson)).join('')}</details>`:''}
  ${news?`<button type="button" class="secondary gw-link" data-brief-post="${news.id}">Read team update ${arrow}</button>`:''}
  ${b.coaching.shared?`<h2>Last 7 days <span>${range(since,time)}</span></h2>
   ${recent.length?`<p>${lesson?'Lesson':'Practice'} attendance</p>
    <dl class="gw-stats">${[[a.present,'Present'],[a.away,'Absent'],[a.unmarked,'Unmarked']].map(([n,label])=>
      `<div><dt>${label}</dt><dd>${n}</dd></div>`).join('')}</dl>`:
    `<p>No ${lesson?'lesson':'practice'} records this week.</p>`}
   ${latest?jump(latest.item.post,latest.reply?'Coach replied':'Coach feedback',latest.title+' · '+day(latest.at),'feedback'):''}`:''}
 </section>`
}
