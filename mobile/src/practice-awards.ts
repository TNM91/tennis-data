import {clearTiqMilestones} from './tiq-milestones'
import { getWeeklyLevelUpPlanWeekStart } from '../../lib/level-up/weekly-plan'
import { shiftCalendarDay } from './calendar-data'
import { LEVEL_UP_CARDS } from '../../lib/level-up/level-up-cards'
import { fullSessionGains, drillHistoryKey, readDrillEvidence } from './drill-progress'
import type { TrainingSession } from './level-up-data'

const tiers = ['', 'Bronze', 'Silver', 'Gold']

export function weeklyStreak(owner:string,history:TrainingSession[],now=new Date()){
  const current=getWeeklyLevelUpPlanWeekStart(now)
  const weeks=new Set<string>()
  let oldest=current
  for(const session of history){
    const when=new Date(session.completedAt)
    if(session.playerUserId!==owner||!(when<=now))continue
    const week=getWeeklyLevelUpPlanWeekStart(when)
    weeks.add(week)
    if(week<oldest)oldest=week
  }
  const logged=weeks.has(current)
  let cursor=logged?current:shiftCalendarDay(current,-7)
  let count=0
  while(weeks.has(cursor)){
    count++
    cursor=shiftCalendarDay(cursor,-7)
  }
  // A gap inside the loaded window is known. An older week outside it isn't.
  const limited=history.length>=80&&cursor<oldest
  const milestone=logged&&!limited&&(count===2||count%4===0)
  return {count,logged,limited,milestone}
}

export function weeklyStreakHtml(streak:ReturnType<typeof weeklyStreak>){
  const {count,logged,limited,milestone}=streak
  if(!count||count===1&&logged&&!limited)return ''
  const next=count<2?2:4*(Math.floor(count/4)+1)
  const title=count===1&&!limited?'Keep it going':count+(limited?'+':'')+' weeks in a row'
  const cue=!logged?'Log a practice by Sunday to keep your streak.':
    limited?'Based on your latest 80 sessions.':
    milestone?'Weekly milestone reached!':'Next milestone · '+next+' weeks'
  return `<div class="training-streak" data-milestone="${milestone}">
    ${medalHtml({id:'streak',tier:milestone?'Weekly':''})}
    <div><strong>${title}</strong><div>${cue}</div></div>
  </div>`
}

export function weeklyMilestoneHtml(owner:string,history:TrainingSession[],saved:TrainingSession,now=new Date()){
  if(saved.playerUserId!==owner)return ''
  const when=new Date(saved.completedAt)
  if(!(when<=now))return ''
  const streak=weeklyStreak(owner,history,when)
  if(!streak.milestone)return ''
  const start=getWeeklyLevelUpPlanWeekStart(when)
  if(history.some(row=>row.playerUserId===owner&&row.id!==saved.id&&Date.parse(row.completedAt)<=when.getTime()&&
    getWeeklyLevelUpPlanWeekStart(new Date(row.completedAt))===start))return ''
  return weeklyStreakHtml(streak)
}

export function practiceMilestone(owner:string,sessions:TrainingSession[],now=new Date()){
  const days=new Set<number>()
  const year=now.getFullYear()
  for(const row of sessions){
    const when=new Date(row.completedAt)
    if(row.playerUserId!==owner||when.getFullYear()!==year||when>now)continue
    days.add(new Date(year,when.getMonth(),when.getDate()).getTime())
  }
  const dates=[...days].sort((a,b)=>a-b)
  if(!dates.length)return ''
  const goals=[1,5,10,20,30,50,75]
  const reached=goals.filter(goal=>goal<=dates.length).at(-1)!
  const next=goals.find(goal=>goal>dates.length)
  const date=new Date(dates[reached-1]).toLocaleDateString('en-US',{month:'short',day:'numeric'})
  const limited=sessions.length>=80
  return `<div class="practice-milestone">
    <small>${year} training${limited?' · Last 80 sessions':''}</small>
    <h4>${dates.length} practice day${dates.length===1?'':'s'}</h4>
    ${limited?'':`<span>${reached===1?'First practice':reached+' days reached'} · ${date}</span>`}
    ${next?`<progress aria-label="Practice days toward ${next}" value="${dates.length}" max="${next}"></progress>
    <span>${next-dates.length} more ${next-dates.length===1?'day':'days'} to reach ${next}</span>`:''}
  </div>`
}
const awards = [
  { id: 'rhythm', name: 'Rally Rhythm', goals: [3,4,5], detail: (goal: number) => `Practice on ${goal} different days in any 7 days.` },
  { id: 'precision', name: 'Pinpoint', goals: [2,2,2], detail: (_goal: number, index: number) => `Hit ${8+index}/10${index === 2 ? '' : ' or better'} in two rounds of one session.` },
  { id: 'pressure', name: 'Pressure Proof', goals: [3,5,8], detail: (goal: number) => `In the same pressure drill, hit 7/10 or better in two rounds on each of ${goal} days.` },
  { id: 'record', name: 'Personal Best', goals: [1,3,5], detail: (goal:number) => `Beat your best full drill score on ${goal === 1 ? 'one day' : goal+' days'}. Match the difficulty and playing setting.` },
  { id: 'streak', name: 'Court Streak', goals: [2,3,5], detail: (goal:number) => `Save practice on ${goal} consecutive days.` },
] as const

function practiceAwardProgress(owner: string, sessions: TrainingSession[], now: Date, saved: string[]) {
  const days = new Set<number>()
  const pressure = new Map<string, Set<number>>()
  const precision = [0,0,0]
  for (const row of sessions) {
    const date = new Date(row.completedAt)
    if (row.playerUserId !== owner || !(date <= now)) continue
    // Compare calendar dates across daylight saving changes.
    const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
    days.add(day)
    const card = LEVEL_UP_CARDS.find(item => item.id === drillHistoryKey(row))
    if (!card) continue
    const result = readDrillEvidence(card, row)
    if (!result || result.attempts !== result.recorded * 10) continue
    const hits = (min: number) => result.counts.filter(n => n !== null && n >= min).length
    for (let i=0; i<3; i++) precision[i] = Math.max(precision[i], hits(8+i))
    if (result.version !== 'pressure' || hits(7) < 2) continue
    const earned = pressure.get(card.id) ?? new Set<number>()
    earned.add(day)
    pressure.set(card.id, earned)
  }
  const records = new Set(fullSessionGains(owner,sessions,now).filter(item=>item.best).map(item=>item.day)).size
  const dates = [...days].sort((a,b)=>a-b)
  let streak=0, run=0
  dates.forEach((day,index)=>{
    run=day===dates[index-1]+1 ? run+1 : 1
    streak=Math.max(streak,run)
  })
  const best = Math.max(0, ...dates.map(start => dates.filter(d => d >= start && d < start + 7).length))
  const pressureDays = Math.max(0, ...Array.from(pressure.values(), set => set.size))
  const medals=awards.map(({ id, name, goals, detail }) => {
    const score = (i: number) => ({rhythm:best,pressure:pressureDays,precision:precision[i],record:records,streak})[id]
    // Legacy IDs represent the original (bronze) thresholds.
    const rank = goals.reduce<number>((highest, goal, i) =>
      score(i) >= goal || saved.includes(i ? id + ':' + (i+1) : id) ? i+1 : highest, 0)
    const target = Math.min(rank, 2)
    const goal = goals[target]
    const floor = rank && id !== 'precision' ? goals[rank-1] : 0
    const count = rank === 3 ? goal : Math.max(floor, score(target))
    const reached=goals[rank-1]
    const achievement=rank ? {
      rhythm:`You practiced on ${reached} days in a seven-day stretch.`,
      precision:`You hit ${7+rank}/10${rank===3?'':' or better'} in two rounds of one session.`,
      pressure:`You hit 7/10 or better twice under pressure on ${reached} days.`,
      record:`You set a new full-session best on ${reached===1?'one day':reached+' different days'}.`,
      streak:`You practiced ${reached} days in a row.`
    }[id] : ''
    return { id, name, count, goal, achievement, rank, tier: tiers[rank], next: tiers[rank+1], detail: detail(goal, target) }
  })
  return {medals,pressure}
}

export function practiceAwards(owner: string, sessions: TrainingSession[], now = new Date(), saved: string[] = []) {
  return practiceAwardProgress(owner,sessions,now,saved).medals
}

export type MedalTarget=NonNullable<ReturnType<typeof nextPracticeMedal>>
// A saved tier is permanent, but a streak or weekly window can expire.
export function nextPracticeMedal(owner:string, history:TrainingSession[], medals:ReturnType<typeof practiceAwards>, now=new Date()){
  const day=(date:Date)=>Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000
  const today=day(now)
  const rows=history.filter(row=>row.playerUserId===owner&&Date.parse(row.completedAt)<=now.getTime())
    .sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))
  const days=new Set(rows.map(row=>day(new Date(row.completedAt))))
  const cards=rows.map(row=>LEVEL_UP_CARDS.find(card=>card.id===drillHistoryKey(row)))
  const control=(card:typeof cards[number])=>card?.playbook?.versions.some(mode=>mode.id==='control'&&mode.reps===10&&mode.rounds>=2)
  const choice=cards.find(control)??LEVEL_UP_CARDS.find(card=>card.id==='wall-rally-rhythm'&&control(card))
  if(!choice)return null
  const pick=(medal:typeof medals[number],cue:string,card=choice,pressure=false)=>({
    medal,cardId:card.id,title:card.title,pressure,cue,
  })
  const pending=medals.filter(m=>m.next)
  if(!days.has(today)){
    for(const id of ['streak','rhythm']){
      const medal=pending.find(m=>m.id===id)
      if(!medal)continue
      const recent=Array.from({length:6},(_,i)=>days.has(today-i-1))
      const ready=id==='streak'?recent.slice(0,medal.goal-1).every(Boolean):recent.filter(Boolean).length>=medal.goal-1
      if(ready)return pick(medal,id==='streak'?'Save a session today for '+medal.goal+' days in a row.':'Save a session today for '+medal.goal+' practice days in a week.')
    }
  }
  const pressure=pending.find(m=>m.id==='pressure')
  const byCard=new Map<string,Set<number>>()
  if(pressure){
    for(const [i,row] of rows.entries()){
      const card=cards[i]
      if(!card)continue
      const result=readDrillEvidence(card,row)
      if(result?.version!=='pressure'||result.attempts!==10*result.recorded||result.counts.filter(n=>n!==null&&n>=7).length<2)continue
      const qualified=byCard.get(card.id)??new Set<number>()
      qualified.add(day(new Date(row.completedAt)))
      byCard.set(card.id,qualified)
      if(qualified.size===pressure.goal-1&&!qualified.has(today))return pick(pressure,'Hit 7/10 or better in two pressure rounds today.',card,true)
    }
  }
  const precision=pending.find(m=>m.id==='precision')
  if(precision)return pick(precision,precision.detail)
  if(pressure){
    const best=cards.filter(card=>card?.playbook?.versions.some(mode=>mode.id==='pressure'&&mode.reps===10&&mode.rounds>=2))
      .sort((a,b)=>(byCard.get(b!.id)?.size??0)-(byCard.get(a!.id)?.size??0))[0]
    if(best&&!days.has(today))return pick(pressure,pressure.detail,best,true)
  }
  return null
}

const key = (owner: string) => 'practice-trophies:v1:' + owner
const courtKey=(owner:string)=>'team-practice-days:v1:'+owner
export function teamPracticeMedal(owner:string,attended=0){
 let best=attended
 try{
  const saved=Number(localStorage.getItem(courtKey(owner)))
  if(Number.isInteger(saved)&&saved>0&&saved<=40)best=Math.max(best,saved)
  if(best>saved)localStorage.setItem(courtKey(owner),String(best))
 }catch{/* Keep the current achievement visible without storage. */}
 const tier=best>=10?'Gold':best>=5?'Silver':best>=1?'Bronze':''
 if(!tier)return ''
 return `<div class="practice-milestone team-court-medal"><h4>Court regular · ${tier}</h4>
 <small>${tier==='Gold'?'10':tier==='Silver'?'5':'1'}+ captain-marked practices with one team · Personal best on this device</small></div>`
}
export function clearPracticeAwards(owner: string) {
  try { localStorage.removeItem(courtKey(owner));localStorage.removeItem(key(owner));clearTiqMilestones(owner) } catch { /* Storage may be disabled. */ }
}

function savedTiers(owner:string){
  try { return localStorage.getItem(key(owner)) || '' } catch { return '' }
}

export function readPracticeAwards(owner:string,sessions:TrainingSession[],now:Date){
  return practiceAwardProgress(owner,sessions,now,savedTiers(owner).split(','))
}

export function rememberPracticeAwards(owner: string, sessions: TrainingSession[]) {
  const saved = savedTiers(owner)
  const results = practiceAwards(owner, sessions, new Date(), saved.split(','))
  const ids = results.filter(item => item.rank).map(item => item.rank === 1 ? item.id : item.id + ':' + item.rank).join(',')
  try {
    if (ids && ids !== saved) localStorage.setItem(key(owner), ids)
  } catch { /* Storage may be disabled. */ }
  return results
}

const motifs = {
  record: '<path d="M8 32h24M10 28v-7h6v7m1 0V17h6v11m1 0V14h6v14"/><path d="m8 16 7-6 5 2 9-7m-6 0h6v6"/>',
  streak: '<path d="M10 25a11 11 0 0 1 3-12l1 6c4-3 7-9 6-14 6 4 11 11 10 19a10 10 0 0 1-20 1Z"/><circle cx="20" cy="25" r="6"/><path d="M14 24q5 0 5 7m2-12q0 6 5 7"/>',
  monthly: '<rect x="7" y="9" width="26" height="24" rx="4"/><path d="M7 16h26M14 6v6m12-6v6M14 24l4 4 8-8"/>',
  improvement: '<path d="M8 30 18 20l5 4 10-15m-10 1 10-1-1 10M8 34h25"/>',
  consistency: '<path d="M9 18a11 11 0 0 1 20-4l2 3m0-8v8h-8M31 22a11 11 0 0 1-20 4l-2-3m0 8v-8h8"/>',
  sportsmanship: '<path d="M20 32 9 21C0 11 14 3 20 14 26 3 40 11 31 21Z"/><path d="m15 20 4 4 6-7"/>',
  performance: '<path d="m7 13 7 6 6-10 6 10 7-6-4 14H11zm5 18h16"/>',
  weekly: '<path d="m20 5 4.3 9.7 10.5 1.1-7.9 7 2.2 10.4-9.1-5.4-9.1 5.4 2.2-10.4-7.9-7 10.5-1.1z"/><circle cx="20" cy="20" r="3" fill="currentColor"/>',
  rhythm: '<path d="M8 19h5l4-10 6 22 5-16 3 6h3"/><circle cx="32" cy="11" r="2" fill="currentColor"/>',
  precision: '<circle cx="20" cy="20" r="11"/><circle cx="20" cy="20" r="5"/><path d="M20 20 33 7m-1 1v5m0-5h-5"/>',
  pressure: '<path d="m20 7 11 4v8q0 9-11 14Q9 28 9 19v-8z"/><path d="m22 12-7 9h5l-2 6 7-9h-5z" fill="currentColor"/>',
}
export function medalHtml(item: {id:keyof typeof motifs;tier:string}) {
  return `<i class="practice-medal" data-metal="${item.tier}" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${motifs[item.id]}</svg></i>`
}
