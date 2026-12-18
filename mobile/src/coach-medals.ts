import {getCoachAssignmentReview,getPlayerAssignmentCheckIn} from '../../lib/coach-storage'
import type {TrainingCoachWork} from './training-inbox-data'
import {coachMedals,isCoachMedal} from '../../lib/coach-medals'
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

export function coachMedalsHtml(rows:unknown) {
  if (rows === null) return '<p>Coach medals unavailable. Refresh to retry.</p>'
  if (!Array.isArray(rows)) return ''
  const items=rows.slice(0,50).map(row=>typeof row?.title==='string'?coachMedalHtml(row.medal,row.title):'').join('')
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
