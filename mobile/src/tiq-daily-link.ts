import {isValidCalendarDate} from '../../lib/calendar-date'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import {shiftCalendarDay} from './calendar-data'
import {tennisDna} from './tiq-dna'
import type {ReviewCard} from './tiq-match-review'
import {drillComparison,progressMatches,type CountedPractice} from './tiq-practice-progress'

export type AssessmentFocus={id:string;date:string}

// Only fill an open day. An explicit match takeaway, a weekly drill and a
// calendar commitment all have their own route and must keep it.
export function openDayDrill(owner:string,today:string,cards:readonly ReviewCard[],practices:CountedPractice[],focus?:AssessmentFocus){
 const start=shiftCalendarDay(today,-89)
 const matches=progressMatches(cards,today)
 const latest=matches[0]
 const clearFormat=latest&&latest.match_date>=start&&!matches.some(m=>
  m.match_date===latest.match_date&&m.format!==latest.format)
 const dna=clearFormat?tennisDna(owner,matches,today,latest.format):undefined
 const repeat=dna&&!dna.mixed?dna.priority:undefined
 const assessed=focus&&isValidCalendarDate(focus.date)&&focus.date>=start&&focus.date<=today?
  tiqSkills.find(s=>s.drill.id===focus.id):undefined
 const skill=repeat??assessed
 if(!skill)return
 const reason=repeat?'A recurring focus in your '+latest.format+' reviews':'From your TiQ assessment'
 const eligible=practices.filter(p=>p.day>=start&&p.day<=today&&
  (!repeat||p.context==='alone'||p.context==='partner'||p.context===latest.format))
 const pair=drillComparison(eligible,skill.drill.id)
 const tally=(p:CountedPractice)=>p.result.clean+'/'+p.result.attempts
 const previous=pair.latest?' · Last time '+tally(pair.latest)+(pair.prior?' (was '+tally(pair.prior)+')':''):''
 return {id:skill.drill.id,title:skill.drill.title,cue:skill.target,reason:reason+previous,label:repeat?'Match focus':'TiQ focus'}
}
