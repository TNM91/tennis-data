import type {Format} from '../../lib/tiq-performance'
import {shiftCalendarDay} from './calendar-data'
import {tennisDna,reviewAnswers,recurring} from './tiq-dna'
import {evolution,changeText} from './tiq-evolution'
import {scorecardRecommendation,type ReviewCard} from './tiq-match-review'
import {progressMatches,fitsPractice,type CountedPractice} from './tiq-practice-progress'
import type {WeeklyDrill} from './tiq-practice-impact'
import {skillMonthLabel,type SkillMonth} from './skill-month'

export function weekActivity(cards:readonly ReviewCard[],today:string,format?:Format){
 const start=shiftCalendarDay(today,-6),lastStart=shiftCalendarDay(start,-7)
 const matches=progressMatches(cards,today).filter(c=>(!format||c.format===format)&&c.match_date>=lastStart)
 const group=(recent:boolean)=>{
  const rows=matches.filter(c=>(c.match_date>=start)===recent)
  return {rows,wins:rows.filter(c=>c.outcome==='Won').length,count:rows.length}
 }
 return {start,today,week:group(true),prior:group(false)}
}

export function weekReport(owner:string,cards:readonly ReviewCard[],today:string,format:Format){
 const activity=weekActivity(cards,today,format)
 const dna=tennisDna(owner,cards,today,format)
 const trend=evolution(owner,cards,today,format)
 const {reviewed,held,work,missing}=reviewAnswers(owner,activity.week.rows)
 // A more recent opposite answer replaces a focus. Never guess the order
 // of two matches on the same day or turn a mixed answer into a strength.
 const current=(answers:typeof held,other:typeof held)=>answers.filter(a=>{
  const opposite=other.find(b=>b.skill===a.skill)
  return !opposite||a.day>opposite.day
 })
 const strengths=current(held,work),needs=current(work,held)
 const need=recurring(needs),strength=recurring(strengths)??strengths[0]?.skill
 const focus=need??needs[0]?.skill
 const priority=focus??strength??(reviewed?undefined:dna.priority??dna.focus)
 const reason=need?'Repeated this week':focus?'Latest practice need':strength?'Build on a strength':
  dna.priority?'Recurring in your reviews':'From your match history'
 const signal=(skill:typeof priority,answers:typeof held)=>{
  if(!skill)return
  const hits=answers.filter(a=>a.skill===skill)
  const day=hits[0]?.day
  if(!day)return
  const rows=activity.week.rows.filter(r=>r.match_date===day)
  // The count still includes doubleheaders, but no link to a guessed match.
  const match=rows.length===1?rows[0]:undefined
  return {skill,day,match,count:hits.length}
 }
 const kept=signal(strength,held),workOn=signal(focus,work)
 const latest=workOn??kept
 const pick=latest?.match&&scorecardRecommendation(owner,latest.match,cards)
 const detail=pick&&pick.next===priority?pick.debrief?.selected:undefined
 return {...activity,dna,trend,format,reviewed,missing,priority,reason,strength,kept,workOn,detail}
}
export type WeekReport=ReturnType<typeof weekReport>

export function weekPractice(report:WeekReport,practices:readonly CountedPractice[]){
 const compatible=practices.filter(p=>p.day<=report.today&&fitsPractice(p,report.format))
 const rows=compatible.filter(p=>p.day>=report.start)
 return {compatible,rows,days:new Set(rows.map(p=>p.day)).size}
}

// Compare accuracy only where the drill report matched the drill, setting,
// difficulty and rep count. Show a gain separately from player feedback.
export function weekGain(drills:readonly WeeklyDrill[]){
 let gain:{row:WeeklyDrill;skill:WeeklyDrill['latest']['practice']['skill'];from:number;to:number}|undefined
 for(const row of drills){
  const rates=row.accuracy
  if(!rates?.previous||!rates.change||rates.change<=(gain?gain.to-gain.from:0))continue
  gain={row,skill:rates.latest.skill,from:rates.previous.percent,to:rates.recent.percent}
 }
 return gain
}

export function weeklyExercise(data:WeekReport,practice?:ReturnType<typeof weekPractice>|null){
 const signal=data.workOn??data.kept
 if(!signal||!data.detail)return
 // The player may have already worked on this takeaway. In that case
 // retain the measured progression and bring the cue back on match day.
 if(practice?.compatible.some(p=>p.skill===signal.skill&&p.day>signal.day))return
 return data.detail
}

// Closed set of aggregates. Never serialize a scorecard, coach link, free text or session.
export function coachHighlights(report:WeekReport,practice?:ReturnType<typeof weekPractice>,monthly?:SkillMonth|null){
 const {dna,trend,priority,week,reviewed}=report
 const items:{id:string;text:string}[]=[]
 if(week.count)items.push({id:'week',text:`Last 7 days · ${week.wins}W ${week.count-week.wins}L · ${reviewed} reviewed`})
 if(dna.style)items.push({id:'strength',text:`Strength · ${dna.style.skill} in ${dna.rows.find(r=>r.skill===dna.style)!.held} of ${dna.held} strength answers`})
 if(trend)items.push({id:'trend',text:'Earlier to recent · '+changeText(trend.changes[0])})
 if(practice?.rows.length)items.push({id:'practice',text:`Last 7 days · ${practice.rows.length} full drill sessions across ${practice.days} ${practice.days===1?'day':'days'}`})
 if(priority)items.push({id:'priority',text:'Next practice · '+priority.skill+' · '+priority.drill.title})
 if(monthly?.goal&&monthly.month===report.today.slice(0,7)){
  const {skill,count,target}=monthly.goal
  items.push({id:'skill-month',text:`${skillMonthLabel(monthly.month)} goal · ${skill.drill.title} · ${count} of ${target} practice ${target===1?'day':'days'}`})
 }
 return items
}
export function coachDraft(report:WeekReport,items:ReturnType<typeof coachHighlights>,selected:string[]){
 const lines=items.filter(item=>selected.includes(item.id)).map(item=>item.text)
 if(!lines.length)return ''
 const date=new Date(report.today+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
 const goal=items.some(item=>item.id==='skill-month'&&selected.includes(item.id))
 return [`My Tennis DNA · ${report.format==='singles'?'Singles':'Doubles'} · ${date}`,...lines,
  goal?'What should I work on next to improve this skill?':'What should I focus on in our next session?'].join('\n')
}
