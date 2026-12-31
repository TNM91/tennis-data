import type {TiqSkillId} from '../../lib/tiq-assessment-skills'
import {planSkills} from './game-plan-card'
import {practiceDebrief} from './match-debrief'
import type {IqEntry} from './match-iq'
import type {StrategyChange} from './strategy-review'
import type {ReviewCard} from './tiq-match-review'
import type {CountedPractice} from './tiq-practice-progress'
import {practiceOutings,scorecardPractices} from './tiq-practice-impact'

type Format=ReviewCard['format']
export function strategyLabel(change:StrategyChange,format:Format,detail?:string){
 const {from,area,result}=change
 const tactic=practiceDebrief(area,format,result,detail).selected?.label
 const first=from&&from!==area?planSkills[from]+' → ':'Adjusted '
 return first+planSkills[area]+(tactic?' · '+tactic:'')+(result==='best'?' · Helped':' · Needs work')
}

export type TimelineEvent=
 |{day:string;row:IqEntry;index:number}
 |{day:string;session:CountedPractice;prior?:CountedPractice}

// Compare against the previous session with the same setup, even when
// it's outside the visible page. Tied timestamps have no reliable order.
export function timelineEvents(history:IqEntry[],compatible:CountedPractice[]){
 const events:TimelineEvent[]=history.map((row,index)=>({day:row.card.match_date,row,index}))
 const older=new Map<string,{session:CountedPractice;tied:boolean}>()
 for(let i=compatible.length-1;i>=0;i--){
  const session=compatible[i]
  const key=[session.skill.drill.id,session.context,session.result.version].join('/')
  const last=older.get(key)
  const tied=last?.session.time===session.time
  const prior=!tied&&!last?.tied?last?.session:undefined
  events.push({day:session.day,session,prior})
  older.set(key,{session,tied})
 }
 return events.sort((a,b)=>{
  const day=b.day.localeCompare(a.day)
  if(day)return day
  if('session' in a)return 'session' in b?b.session.time-a.session.time:1
  return 'session' in b?-1:a.index-b.index
 })
}

export type TimelineFocus=TiqSkillId|'all'
export function timelinePage(events:TimelineEvent[],focus:TimelineFocus,limit=8){
 const matches=focus==='all'?events:events.filter(e=>'session' in e?e.session.skill.id===focus:
  e.row.best?.id===focus||e.row.work?.id===focus||e.row.mixed?.id===focus)
 // Keep a doubleheader together. No time-of-day ordering of matches is inferred.
 let end=Math.min(matches.length,limit)
 while(end>0&&end<matches.length&&matches[end].day===matches[end-1].day)end++
 return {items:matches.slice(0,end),total:matches.length}
}

// Use the same first eligible match as the scorecard. A later win or
// a better review must never displace an earlier, unreviewed result.
export function timelineCheck(owner:string,cards:readonly ReviewCard[],today:string,format:Format,
 history:IqEntry[],events:TimelineEvent[]){
 const sessions=events.flatMap(e=>'session' in e?[e.session]:[])
 if(!sessions.length)return
 const linked=practiceOutings(owner,cards,sessions,today,format).find(row=>row.match)
 if(!linked?.match)return
 const match=linked.match
 const index=history.findIndex(r=>r.card===match)
 if(index<0)return
 const check=scorecardPractices(owner,cards,sessions,match,today).find(c=>c.practice===linked.practice)
 if(!check)return
 return {...check,index}
}
