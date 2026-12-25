import {isValidCalendarDate} from '../../lib/calendar-date'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {TiqAssessment} from '../../lib/tiq-self-assessment'
import {localCalendarDate} from './calendar-data'
import {fullSessionGains} from './drill-progress'
import type {TrainingSession} from './level-up-data'
import {matchPatterns,recordOf} from './player-performance'
import {readReview,type ReviewCard} from './tiq-match-review'

export type SeasonStat={label:string;value:string;detail:string}
type Highlight={label:string;title:string;detail:string}
const short=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
const formats=['singles','doubles'] as const

// Use the log's current captain posting before a personal copy. Deduplicate
// before filtering so a date correction can also move a result out of a year.
export function seasonLog(personal:readonly ReviewCard[],loaded:readonly ReviewCard[]){
 const seen=new Set<string>()
 const posted=loaded.filter(card=>'scoreOrder' in card&&card.calendar_match_id)
 return [...posted,...personal].filter(card=>{
  const id=card.calendar_match_id||card.id
  if(seen.has(id))return false
  seen.add(id)
  return isValidCalendarDate(card.match_date)
 }).sort((a,b)=>b.match_date.localeCompare(a.match_date))
}

function standoutWin(rows:ReviewCard[]):Highlight|undefined{
 const wins=rows.filter(m=>m.outcome==='Won').map(match=>({match,pattern:matchPatterns([match])}))
 // A recorded win alone does not establish the set order or opponent strength.
 const pick=wins.find(w=>w.pattern.closed&&!w.pattern.starts)??wins.find(w=>w.pattern.closed)??wins.find(w=>w.pattern.scored)
 if(!pick)return
 const {pattern,match}=pick
 const title=pattern.closed?(pattern.starts?'Won the decider':'Won from a set down'):'Straight-sets win'
 return {label:'Match spotlight',title,detail:short(match.match_date)+' · '+match.format+' · '+match.score}
}

function nextFocus(owner:string,rows:ReviewCard[],assessment?:TiqAssessment){
 const reviews=rows.map(row=>readReview(owner,row)?.work).filter(s=>!!s)
 const frequent=[...new Set(reviews)].map(skill=>({skill,count:reviews.filter(s=>s.id===skill.id).length}))
  .sort((a,b)=>b.count-a.count)[0]
 if(frequent&&frequent.count>=2)return {skill:frequent.skill,why:'You picked this in '+frequent.count+' match reviews.'}
 const pattern=matchPatterns(rows).suggestion
 const skill=tiqSkills.find(s=>s.drill.id===pattern?.id)
 if(pattern&&skill)return {skill,why:pattern.reason}
 if(frequent)return {skill:frequent.skill,why:'From your most recent review with a focus.'}
 if(assessment){
  const ranked=[...tiqSkills].sort((a,b)=>assessment.answers[a.id]-assessment.answers[b.id])
  if(assessment.answers[ranked[0].id]<assessment.answers[ranked.at(-1)!.id])
   return {skill:ranked[0],why:'One of your lowest self-rated skills this season.'}
 }
}

export function partnerRecord(matches:ReviewCard[],selected:Set<string>){
 const pair=matches.filter(m=>m.format==='doubles'&&selected.has(m.id))
 if(!pair.length)return
 const {closed,deciders}=matchPatterns(pair)
 return {record:recordOf(pair),count:pair.length,closed,deciders}
}

export function seasonWrapped(owner:string,year:string,now:Date,log:readonly ReviewCard[],history:TrainingSession[],
 assessments:TiqAssessment[],awards:number){
 const today=localCalendarDate(now)
 const inYear=(day:string)=>day.startsWith(year+'-')&&day<=today
 const rows=log.filter(m=>inYear(m.match_date))
 const sessions=history.filter(s=>s.playerUserId===owner&&Date.parse(s.completedAt)<=now.getTime()&&inYear(localCalendarDate(new Date(s.completedAt))))
 const practiceDays=new Set(sessions.map(s=>localCalendarDate(new Date(s.completedAt))))
 const days=new Set([...practiceDays,...rows.map(m=>m.match_date)])
 const months=Array<number>(12).fill(0)
 for(const day of days)months[Number(day.slice(5,7))-1]++
 const peak=months.indexOf(Math.max(...months))
 const highlights:Highlight[]=[]
 const win=standoutWin(rows)
 if(win)highlights.push(win)
 const gain=fullSessionGains(owner,sessions,now).sort((a,b)=>b.gain-a.gain||b.time-a.time)[0]
 const entries=assessments.filter(a=>inYear(a.date))
 const first=entries.at(-1),last=entries[0]
 if(gain)highlights.push({label:'Biggest drill gain',title:gain.title,
  detail:gain.before+'/'+gain.attempts+' → '+gain.after+'/'+gain.attempts+' on target · '+gain.setting+' · '+gain.mode})
 else if(first&&last&&first.date!==last.date){
  const improved=tiqSkills.map(skill=>({skill,change:last.answers[skill.id]-first.answers[skill.id]}))
   .sort((a,b)=>b.change-a.change)[0]
  if(improved.change>0)highlights.push({label:'Self-rated progress',title:improved.skill.skill,
   detail:'Up '+improved.change+(improved.change===1?' level':' levels')+' from '+short(first.date)+' to '+short(last.date)+'.'})
 }
 const wins=rows.filter(m=>m.outcome==='Won').length
 const milestone=[100,75,50,25,10,5].find(target=>wins>=target)
 if(milestone)highlights.push({label:'Season milestone',title:milestone+' wins reached',
  detail:wins+' wins across your loaded scorecards.'})
 if(awards)highlights.push({label:'Trophy Case',title:awards+(awards===1?' award earned':' awards earned'),
  detail:'From competition honors and coach medals in '+year+'.'})
 const pattern=matchPatterns(rows)
 const deciders:SeasonStat|undefined=pattern.deciders?{label:'Deciding sets',value:pattern.closed+' / '+pattern.deciders,
  detail:'Won in three sets · Loaded scorecards'}:undefined
 return {rows,days:days.size,practiceDays:practiceDays.size,months,highlights,deciders,
  peak:days.size?new Date(Number(year),peak,1).toLocaleDateString('en-US',{month:'long'}):null,
  peakDays:months[peak],next:nextFocus(owner,rows,last),
  doubles:rows.filter(m=>m.format==='doubles'),
  formats:formats.flatMap(format=>{
   const matches=rows.filter(m=>m.format===format)
   return matches.length?[{format,record:recordOf(matches)}]:[]
  })}
}
export type SeasonWrapped=ReturnType<typeof seasonWrapped>
