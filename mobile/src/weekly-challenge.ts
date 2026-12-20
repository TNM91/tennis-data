import { LEVEL_UP_CARDS } from '../../lib/level-up/level-up-cards'
import { getWeeklyLevelUpPlanWeekStart } from '../../lib/level-up/weekly-plan'
import { localCalendarDate, shiftCalendarDay } from './calendar-data'
import { drillHistoryKey, readDrillEvidence } from './drill-progress'
import type { TrainingSession } from './level-up-data'
import { html } from './match-details'
import { medalHtml } from './practice-awards'

type Challenge = { start:string; cardId:string; target:number; fromTiq:boolean }
export const weeklyMedal = { id:'weekly', tier:'Weekly', name:'Court Star' } as const
const key = (owner:string) => 'practice-challenge:v1:' + owner
const cardFor = (id:string) => LEVEL_UP_CARDS.find(card => card.id === id)
const modeFor = (id:string) => cardFor(id)?.playbook?.versions.find(mode => mode.id === 'control' && mode.rounds >= 2)
const dateLabel = (day:string) => new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})

export function challengeStore(owner:string) {
  const read = () => {
    let current:Challenge|null = null
    const wins = new Set<string>()
    try {
      const {challenge,earned} = JSON.parse(localStorage.getItem(key(owner)) || '{}')
      if (Array.isArray(earned)) for (const day of earned) {
        if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day))) wins.add(day)
      }
      if (challenge && cardFor(challenge.cardId) && Number.isInteger(challenge.target) &&
        (modeFor(challenge.cardId) ? challenge.target >= 1 && challenge.target <= modeFor(challenge.cardId)!.reps : challenge.target === 0)) current = challenge
    } catch { /* Ignore unavailable or invalid device data. */ }
    return {current,wins}
  }
  const write = (challenge:Challenge,wins:Set<string>) => {
    try { localStorage.setItem(key(owner),JSON.stringify({challenge,earned:[...wins]})) } catch { /* Keep the current session usable. */ }
  }
  return {read,write,clear:()=>{try {localStorage.removeItem(key(owner))} catch { /* Storage unavailable. */ }}}
}

export function weeklyChallenge(owner:string, history:TrainingSession[], focusId?:string, now=new Date(), fallback?:Challenge|null) {
  const start=getWeeklyLevelUpPlanWeekStart(now)
  const store=challengeStore(owner)
  const {current,wins}=store.read()
  const rows=history.filter(row=>row.playerUserId===owner && Date.parse(row.completedAt)<=now.getTime())
    .sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))
  let challenge=current?.start===start?current:fallback?.start===start?fallback:null
  if (!challenge) {
    // Only generate a new goal when the player opens the weekly plan.
    if (focusId===undefined) return null
    const focus=cardFor(focusId)
    const card=focus ?? rows.map(row=>cardFor(drillHistoryKey(row))).find(item=>item?.playbook)
    if (!card) return null
    const mode=modeFor(card.id)
    const previous=rows.filter(row=>localCalendarDate(new Date(row.completedAt))<start && drillHistoryKey(row)===card.id)
      .map(row=>readDrillEvidence(card,row)).find(result=>result?.version==='control' && result.recorded>=2)
    const target=mode ? Math.min(mode.reps,Math.max(Math.ceil(mode.reps/2),previous ?
      Math.floor(previous.clean/previous.recorded)+1 : Math.ceil(mode.reps*0.7))) : 0
    challenge={start,cardId:card.id,target,fromTiq:Boolean(focus)}
    store.write(challenge,wins)
  }
  const {cardId,target}=challenge
  const card=cardFor(cardId)!
  const mode=modeFor(cardId)
  const attempts=rows.filter(row=>drillHistoryKey(row)===cardId && localCalendarDate(new Date(row.completedAt))>=start)
  const best=mode ? Math.max(0,...attempts.map(row=>{
    const result=readDrillEvidence(card,row)
    return result?.version==='control'?result.counts.filter(n=>n!==null && n>=target).length:0
  })) : new Set(attempts.map(row=>localCalendarDate(new Date(row.completedAt)))).size
  const unlocked=best>=2 && !wins.has(start)
  if (unlocked) { wins.add(start);store.write(challenge,wins) }
  const count=wins.has(start)?2:best
  const goal=mode ? `${mode.label} · Reach ${target}/${mode.reps} or better in two rounds of one session.` : 'Save this drill on two different days.'
  const end=dateLabel(shiftCalendarDay(start,6))
  const status=count===2?'Court Star earned':count+' of 2 '+(mode?'rounds':'days')+' · Earn Court Star'
  const meter=`<span class="court-star-meter" aria-hidden="true"><i data-done="${count>=1}"></i><i data-done="${count===2}"></i></span>`
  const summary=`<div class="court-star-summary">
   ${medalHtml({...weeklyMedal,tier:count===2?'Weekly':''})}
   <div><small>Court Star · <span>Ends ${end}</span></small><b>${html(card.title)}</b>${meter}<strong>${status}</strong></div>
  </div>`
  return {challenge,unlocked,count,goal,summary,markup:`<section class="court-star" aria-label="Weekly challenge">
    ${medalHtml({...weeklyMedal,tier:count===2?'Weekly':''})}
    <div><small>Weekly challenge · Ends ${end}</small><h2>${html(card.title)}</h2></div>
    <p>${challenge.fromTiq?'TiQ focus':'Recent practice'} · ${html(goal)}</p>
    <strong>${meter}${status}</strong>
    ${count===1?`<p>${mode?'Best session so far. Hit the target twice in the same session to earn the medal.':'Save another session on a different day this week.'}</p>`:''}
    ${count===2?'':`<button type="button" data-progress-control="week-pick-challenge" data-card="${html(card.id)}" data-history-version="control">Open challenge drill</button>`}
  </section>`}
}

export function weeklyHonors(owner:string) {
  const weeks=[...challengeStore(owner).read().wins].sort()
  return weeks.length?`<article data-weekly-honor data-earned="true">${medalHtml(weeklyMedal)}<div><h4>Court Star</h4><small>${weeks.length} weekly ${weeks.length===1?'challenge':'challenges'} won</small></div>
    <p>Latest · Week of ${dateLabel(weeks[weeks.length-1])}</p></article>`:''
}
