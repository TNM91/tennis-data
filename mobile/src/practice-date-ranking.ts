import type {NativePractice} from './captain-practices-data'
import type {TeamPoll} from '../../lib/team-poll-contract'

export const practiceQuestion='Which day works best for team practice?'
export const practiceDateLabel=(day:string)=>new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const weekday=(day:string)=>new Date(day+'T12:00:00Z').getUTCDay()
export type ScheduleHistory=Pick<NativePractice,'status'|'date'|'roster'>
export function rankPracticeDates(today:string,practices:ScheduleHistory[],matchDate:string,poll?:TeamPoll){
 const start=Date.parse(today+'T12:00:00Z')
 const blocked=new Set([matchDate])
 const history=new Map<number,{players:number;count:number}>()
 for(const p of practices){
  if(p.status==='cancelled')continue
  if(p.date>=today){blocked.add(p.date);continue}
  if(!p.roster.length||start-Date.parse(p.date+'T12:00:00Z')>84*86400000)continue
  const key=weekday(p.date),stat=history.get(key)??{players:0,count:0}
  stat.players+=p.roster.filter(person=>person.response==='in').length
  stat.count++
  history.set(key,stat)
 }
 const votes=new Map(poll?.question===practiceQuestion?poll.options.map(o=>[o.label,o.count]):[])
 return Array.from({length:14},(_,i)=>new Date(start+(i+1)*86400000).toISOString().slice(0,10))
  .filter(date=>!blocked.has(date)).map(date=>{
   const stat=history.get(weekday(date))
   return {date,votes:votes.get(practiceDateLabel(date)),average:stat?stat.players/stat.count:0,sample:stat?.count??0}
  }).sort((a,b)=>(b.votes??0)-(a.votes??0)||b.average-a.average||a.date.localeCompare(b.date))
}
