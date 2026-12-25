import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {Format} from '../../lib/tiq-performance'
import {shiftCalendarDay} from './calendar-data'
import {recurring,reviewAnswers} from './tiq-dna'
import type {ReviewCard} from './tiq-match-review'
import {progressMatches} from './tiq-practice-progress'

// Choose the most even split by date before inspecting any answers. A match
// day never straddles the comparison, even at the 12-scorecard cutoff.
export function evolution(owner:string,cards:readonly ReviewCard[],today:string,format:Format){
 const start=shiftCalendarDay(today,-89)
 const matches=progressMatches(cards,today).filter(m=>m.format===format&&m.match_date>=start)
 const sample=matches.slice(0,12).filter(m=>m.match_date!==matches[12]?.match_date)
 const cut=sample.map((m,i)=>({i,date:m.match_date}))
  .filter(({i,date})=>i>=3&&i<=sample.length-3&&sample[i-1].match_date!==date)
  .sort((a,b)=>Math.abs(2*a.i-sample.length)-Math.abs(2*b.i-sample.length))[0]?.i
 if(!cut)return
 const earlier=reviewAnswers(owner,sample.slice(cut)),recent=reviewAnswers(owner,sample.slice(0,cut))
 const changes=(['held','work'] as const).flatMap(column=>{
  const a=earlier[column],b=recent[column]
  if([a,b].some(group=>group.length<3||new Set(group.map(r=>r.day)).size<2))return []
  return tiqSkills.flatMap(skill=>{
   const count=(answers:typeof a)=>answers.filter(row=>row.skill===skill)
   const before=count(a),after=count(b)
   if(![before,after].some(answers=>new Set(answers.map(r=>r.day)).size>=2))return []
   const difference=after.length/b.length-before.length/a.length
   return [{skill,column,earlier:{hits:before.length,total:a.length},recent:{hits:after.length,total:b.length,days:new Set(after.map(a=>a.day)).size},
    difference,label:column==='held'?'Held up':'Needs work'}]
  })
 }).sort((a,b)=>Math.abs(b.difference)-Math.abs(a.difference))
 if(!changes.length)return
 const previous=recurring(earlier.held),current=recurring(recent.held)
 const shift=previous&&current&&previous!==current&&changes.some(row=>row.column==='held')?{previous,current}:undefined
 return {changes,shift,earlier:sample.length-cut,recent:cut}
}
export type Evolution=NonNullable<ReturnType<typeof evolution>>
export function changeText(change:Evolution['changes'][number]){
 const {skill,label,earlier,recent}=change
 return `${skill.skill} · ${label} · ${earlier.hits}/${earlier.total} → ${recent.hits}/${recent.total} answers`
}
