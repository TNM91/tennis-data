import {seasonDates} from './season-plans.mjs'
import {playerInsights} from './player-insights.mjs'
import {blockedFrom,blockedUntil,endsAt} from './schedule-change.mjs'
import {maxCourts} from './school-roster.mjs'

const staffOnly=d=>d.me.role==='coach'&&d.supervised
const openEvent=e=>!e.cancelled&&!e.started&&!e.closed&&!e.pastDay
const squads=['Varsity','JV']
export function programPractices(d){
 if(!staffOnly(d))return []
 return d.events.filter(e=>e.kind==='Practice'&&openEvent(e)&&e.starts>=d.schoolDay&&endsAt(e)<=d.expires).sort((a,b)=>a.starts.localeCompare(b.starts))
}
export function programWeek(d){
 if(!staffOnly(d))return []
 const days=seasonDates(d.schoolDay)
 return programPractices(d).filter(e=>days.includes(e.starts.slice(0,10)))
}

// An explicit booking always wins over the school default.
export function courtsFor(e){
 const first=e.firstCourt??1,last=e.lastCourt??(e.venue==='Indoor tennis center'?3:e.venue==='School courts'?e.schoolCourts??6:6)
 return Array.from({length:Math.min(maxCourts,Math.max(0,last-first+1))},(_,i)=>first+i)
}
function playersFor(e,groups){
 const out=new Set(e.answers.filter(a=>a.role==='athlete'&&a.answer==='Unavailable').map(a=>a.actor))
 return groups.slice(0,2).map(g=>g.filter(p=>!out.has(p.id)))
}
export function planStamp(e,groups){
 return JSON.stringify([e.id,e.rev,e.starts,e.minutes,e.venue,courtsFor(e),playersFor(e,groups).map(g=>g.map(p=>p.id).sort())])
}
export function practiceProposal(d,e,groups,previous){
 if(!programPractices(d).includes(e))return null
 const stamp=planStamp(e,groups)
 if(previous?.revision===e.rev&&previous.venue===e.venue)return {...previous,stamp,staff:[...previous.staff],closed:[...previous.closed]}
 const players=playersFor(e,groups)
 let index=0
 return {stamp,revision:e.rev,venue:e.venue,staff:players.map(g=>g.length?d.coaches[index++]?.id??'':''),closed:[],split:null}
}
export function coverage(d,e,groups,plan){
 if(!plan||!programPractices(d).includes(e)||plan.stamp!==planStamp(e,groups))return null
 const players=playersFor(e,groups)
 const courts=courtsFor(e),open=courts.filter(c=>!plan.closed.includes(c))
 const [v,j]=players.map(g=>g.length)
 const min=v?1:0,max=open.length-(j?1:0)
 const ideal=Math.round(open.length*v/Math.max(1,v+j))
 const split=v?j?Math.min(Math.max(min,plan.split??ideal),Math.max(0,max)):open.length:0
 const issues=[]
 const start=Date.parse(e.starts+'Z'),end=start+e.minutes*60000
 const overlap=d.events.find(x=>x.id!==e.id&&!x.cancelled&&!x.closed&&Date.parse(blockedFrom(x)+'Z')<end&&blockedUntil(x)>start)
 if(overlap)issues.push('Overlaps '+overlap.title+'. Change the time in Family updates.')
 if(!v&&!j)issues.push('Both squads are empty.')
 if(open.length<min+(j?1:0))issues.push('Open at least one court for each active squad.')
 const sides=players.map((list,i)=>{
  const coach=d.coaches.find(c=>c.id===plan.staff[i])
  const assigned=i?open.slice(split):open.slice(0,split)
  if(list.length&&!coach)issues.push('Choose a coach for '+squads[i]+'.')
  return {players:list,coach,courts:assigned,waiting:Math.max(0,list.length-assigned.length*4)}
 })
 if(v&&j&&plan.staff[0]&&plan.staff[0]===plan.staff[1])issues.push('Choose a different coach for each squad.')
 return {sides,courts,split,min,max,issues}
}

// Compare each skill only with the same skill. An unrated athlete has no score.
export function developmentRows(d,groups,sessions){
 if(!staffOnly(d))return []
 return groups.flatMap((people,side)=>people.map(player=>{
  const {current,trends}=playerInsights(d,player.id,sessions(d,player.id))
  const trend=trends.find(t=>t.direction==='Needs attention')??trends.find(t=>t.direction==='Improved')??trends[0]
  const review=current?.stage==='practiced'
  const needs=review||trend?.direction==='Needs attention'
  const detail=review?'Review '+current.skill.toLowerCase()+' goal':trend?trend.title+' · '+trend.direction:current?current.skill+' · Goal set':'Set a first goal'
  return {player,side,needs,review,detail,improved:trend?.direction==='Improved',rated:!!trend}
 })).sort((a,b)=>Number(b.review)-Number(a.review)||Number(b.needs)-Number(a.needs)||Number(b.improved)-Number(a.improved)||a.player.display.localeCompare(b.player.display))
}
