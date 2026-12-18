import {getCoachAssignmentReview,getPlayerAssignmentCheckIn} from '../../lib/coach-storage'
import type {TrainingCoachWork} from './training-inbox-data'
import {coachMedals,isCoachMedal,type CoachMedal} from '../../lib/coach-medals'
import {html} from './match-details'
import {medalHtml} from './practice-awards'

export function coachMedalHtml(id:unknown,title='') {
  if (!isCoachMedal(id)) return ''
  return `<div class="coach-medal">${medalHtml({id,tier:'Coach'})}
    <div><small>Coach award</small><strong>${coachMedals[id]}</strong>${title?`<span>${html(title)}</span>`:''}</div></div>`
}

export function coachMedalPicker(selected:string) {
  return `<label for="coach-medal">Trophy Case medal (optional)</label>
    <select id="coach-medal" name="medal"><option value="">No medal</option>
    ${Object.entries(coachMedals).map(([id,name])=>`<option value="${id}" ${selected===id?'selected':''}>${name}</option>`).join('')}</select>
    <div data-medal-preview aria-live="polite">${coachMedalHtml(selected)}</div>`
}

type Award={title:string;assignmentId?:string;date:string;time:number}
function awardDate(row:{awardedAt?:unknown;reviewedAt?:unknown}){
  for(const [label,value] of [['Awarded',row.awardedAt],['Reviewed',row.reviewedAt]]){
    if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT/.test(value))continue
    const time=Date.parse(value)
    if(!Number.isFinite(time))continue
    const day=new Date(time).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
    return {time,date:`<time datetime="${new Date(time).toISOString()}">${label} ${day}</time>`}
  }
  return {time:0,date:''}
}
function awardTitle(award:Award,medal:CoachMedal){
  const title=html(award.title)+award.date
  if(!award.assignmentId)return title
  return `<button type="button" class="secondary" data-medal-feedback="${html(award.assignmentId)}">
    ${title}<span>Read feedback<span class="sr-only"> for ${coachMedals[medal]}</span> <b aria-hidden="true">›</b></span>
  </button>`
}

export function coachMedalsHtml(rows:unknown,canRead=false) {
  if (rows === null) return '<p>Coach medals unavailable. Refresh to retry.</p>'
  if (!Array.isArray(rows)) return ''
  const groups=new Map<CoachMedal,Award[]>()
  for(const row of rows.slice(0,50)){
    if(!isCoachMedal(row?.medal)||typeof row.title!=='string')continue
    const awards=groups.get(row.medal)??[]
    const assignmentId=canRead&&typeof row.assignmentId==='string'&&/^[\w-]{1,128}$/.test(row.assignmentId)?row.assignmentId:undefined
    awards.push({title:row.title,assignmentId,...awardDate(row)})
    groups.set(row.medal,awards)
  }
  const items=Array.from(groups,([id,awards])=>{
    awards.sort((a,b)=>b.time-a.time)
    const label=awards.length===1?'Coach award':`${rows.length>50?'At least':'Earned'} ${awards.length} times`
    const history='coach-history-'+id
    return `<div class="coach-medal">
      ${medalHtml({id,tier:'Coach'})}
      <div><small>${label}</small><strong>${coachMedals[id]}</strong><span>${awardTitle(awards[0],id)}</span></div>
      ${awards.length===1?'':`<button type="button" class="secondary" data-medal-history aria-controls="${history}" aria-expanded="false">
        Earlier awards (${awards.length-1})<span class="sr-only"> for ${coachMedals[id]}</span>
      </button>
      <ol id="${history}" hidden>${awards.slice(1).map(award=>`<li>${awardTitle(award,id)}</li>`).join('')}</ol>`}
    </div>`
  }).join('')
  return items?`<h3>Coach medals</h3>${rows.length>50?'<p>Showing the latest 50 medals.</p>':''}${items}`:''
}

const seenKey=(owner:string)=>'coach-medals-seen:v1:'+owner
export function medalReceipts(owner:string) {
  const key=seenKey(owner)
  const read=()=>{
    try {
      const saved=JSON.parse(localStorage.getItem(key) || '[]')
      if(Array.isArray(saved))return saved.filter((v):v is string=>typeof v==='string')
    } catch { /* Device storage may be unavailable. */ }
    return []
  }
  return {
    unseen(work:TrainingCoachWork){
      const seen=new Set(read())
      return work.assignments.flatMap(a=>{
        if(a.status!=='completed'&&!getPlayerAssignmentCheckIn(a.assignment))return []
        const review=getCoachAssignmentReview(a.assignment)
        if(!review?.medal||seen.has(JSON.stringify([a.id,review.medal])))return []
        return [{id:a.id,title:a.title,medal:review.medal,time:Date.parse(review.reviewedAt)||Date.parse(a.updatedAt)}]
      }).sort((a,b)=>b.time-a.time)
    },
    mark(id:string,medal:string){
      const receipt=JSON.stringify([id,medal])
      const saved=read()
      if(saved.includes(receipt))return false
      try { localStorage.setItem(key,JSON.stringify([...saved,receipt].slice(-400))) } catch { /* Display the award even if storage is unavailable. */ }
      return true
    },
    clear(){try {localStorage.removeItem(key)}catch { /* Storage unavailable. */ }}
  }
}
