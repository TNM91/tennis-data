import type {Format} from '../../lib/tiq-performance'
import {shiftCalendarDay} from './calendar-data'
import {tennisDna,reviewAnswers,recurring} from './tiq-dna'
import {evolution,changeText} from './tiq-evolution'
import type {ReviewCard} from './tiq-match-review'
import {progressMatches,fitsPractice,type CountedPractice} from './tiq-practice-progress'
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
 const strength=recurring(held),need=recurring(work)
 const priority=need??work[0]?.skill??dna.priority??strength??dna.focus
 const reason=need?'Repeated this week':work.length?'Latest practice need':dna.priority?'Recurring in your reviews':
  strength?'Build on a strength':'From your match history'
 return {...activity,dna,trend,format,reviewed,missing,priority,reason,strength:strength!==need?strength:undefined}
}
export type WeekReport=ReturnType<typeof weekReport>

export function weekPractice(report:WeekReport,practices:readonly CountedPractice[]){
 const compatible=practices.filter(p=>p.day<=report.today&&fitsPractice(p,report.format))
 const rows=compatible.filter(p=>p.day>=report.start)
 return {compatible,rows,days:new Set(rows.map(p=>p.day)).size}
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
