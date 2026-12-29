import {tiqSkills,type TiqSkillId} from '../../lib/tiq-assessment-skills'
import type {Format} from '../../lib/tiq-performance'
import {localCalendarDate,shiftCalendarDay} from './calendar-data'
import type {TrainingSession} from './level-up-data'
import type {ReviewCard} from './tiq-match-review'
import {recurring,reviewAnswers} from './tiq-dna'
import {countedPractices,progressMatches} from './tiq-practice-progress'
import {practiceOutings,type Outing} from './tiq-practice-impact'

type Log={matches:readonly ReviewCard[];more:boolean}
type Paired=Extract<Outing,{match:ReviewCard}>
function profile(owner:string,sample:ReviewCard[]){
 const {held,work,reviewed}=reviewAnswers(owner,sample)
 const strength=recurring(held),focus=recurring(work)
 return {strength:strength===focus?undefined:strength?.skill,focus:focus?.skill,reviewed}
}

// Compare two equal windows. A tournament day alone, mixed reviews, ties or
// missing history must not be interpreted as a new strength or a lost skill.
function evolution(owner:string,rows:ReviewCard[],today:string,cutoff:string){
 const start=shiftCalendarDay(today,-29),prior=shiftCalendarDay(start,-30)
 const current=profile(owner,rows.filter(m=>m.match_date>=start))
 const previous=profile(owner,rows.filter(m=>m.match_date>=prior&&m.match_date<start))
 return {current:cutoff<start?current:null,previous:cutoff<prior?previous:null}
}

export function monthImpact(owner:string,history:TrainingSession[],log:Log|null,now:Date,posted:readonly ReviewCard[]=[]){
 if(!log)return []
 const today=localCalendarDate(now),start=today.slice(0,8)+'01'
 const cutoff=log.more?log.matches.at(-1)?.match_date??today:''
 const from=shiftCalendarDay(start,-28)
 const matches=progressMatches([...posted,...log.matches],today).filter(m=>m.match_date>cutoff)
 const practices=countedPractices(owner,history,now).filter(p=>p.day>=from&&p.day>=cutoff)
 const limited=cutoff>=from||(history.length>=80&&history.every(row=>localCalendarDate(new Date(row.completedAt))>=from))
 return (['singles','doubles'] as const).flatMap(format=>{
  const cards=matches.filter(m=>m.format===format)
  const dna=evolution(owner,cards,today,cutoff)
  const pairs=practiceOutings(owner,cards,practices,today,format)
   .filter((p):p is Paired=>!!p.match&&p.match.match_date>=start)
  const skills=tiqSkills.flatMap(skill=>{
   // Practices are newest first. Keep the latest complete run before each
   // first eligible match, including lower scores and changes of difficulty.
   const byMatch=new Map<string,Paired>()
   for(const pair of pairs)if(pair.practice.skill.id===skill.id&&!byMatch.has(pair.match.id))byMatch.set(pair.match.id,pair)
   const list=[...byMatch.values()].sort((a,b)=>b.match.match_date.localeCompare(a.match.match_date))
   if(!list.length)return []
   const held=list.filter(p=>p.state==='Held up'),work=list.filter(p=>p.state==='Needs work')
   const mixed=list.filter(p=>p.state==='Mixed').length
   const rated=held.length+work.length+mixed
   const open=list.find(p=>p.state==='To review')?.match
   const next=open&&{id:open.id,match_date:open.match_date,format:open.format,score:open.score,outcome:open.outcome,calendar_match_id:open.calendar_match_id}
   const days=(items:Paired[])=>new Set(items.map(p=>p.match.match_date)).size
   const milestone=!limited&&days(held)>=2&&held.length===rated
   const priority=!limited&&days(work)>=2&&work.length>held.length
   return [{skill,format,held:held.length,work:work.length,mixed,rated,total:list.length,
    latest:list[0].match.match_date,latestReview:list[0].state,next,priority,milestone,limited}]
  }).sort((a,b)=>Number(b.priority)-Number(a.priority)||b.work-a.work||b.rated-a.rated||b.latest.localeCompare(a.latest))
  if(!skills.length&&!dna.current?.reviewed&&!dna.previous?.reviewed)return []
  return [{format,dna,skills,limited}]
 })
}
export type MonthImpact=ReturnType<typeof monthImpact>
export type ImpactSkill=MonthImpact[number]['skills'][number]

// Coach sharing is opt-in for one selected format and the assigned skill.
// Avoid scorecards, opponents, dates, personal notes and inferences about ability.
export function impactProof(report:MonthImpact,skill:TiqSkillId,format:Format){
 const row=report.find(r=>r.format===format)?.skills.find(s=>s.skill.id===skill)
 if(!row||row.limited||!row.rated)return
 return `This month · ${row.skill.skill} after practice (${format}) · ${row.held} held up, ${row.work} needs work, ${row.mixed} mixed.`
}
