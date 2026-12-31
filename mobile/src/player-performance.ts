import {scorecardFocusOptions} from '../../lib/level-up/scorecard-practice'
import type {TiqAnswers} from '../../lib/tiq-self-assessment'
import {inferTiqBestOfThreeWinner,parseTennisScoreSets} from '../../lib/tiq-scoring'
import {tiqSkills} from '../../lib/tiq-assessment-skills'
import type {PersonalMatch} from './personal-match-data'

type Match=Pick<PersonalMatch,'match_date'|'score'|'outcome'|'format'>
export function weeklyDrill(takeaway:string|null,format:string|undefined,pattern:ReturnType<typeof matchPatterns>['suggestion'],answers:TiqAnswers|undefined,sessions:readonly {cardId:string}[]){
 const saved=scorecardFocusOptions.find(option=>option.cardId===takeaway&&(!('doublesOnly' in option)||format==='doubles'))
 const counts=new Map<string,number>()
 for(const {cardId} of sessions)counts.set(cardId,(counts.get(cardId)??0)+1)
 const count=(id:string)=>counts.get(id)??0
 if(saved)return {id:saved.cardId,reason:'Your match takeaway',context:'',target:saved.target,completed:count(saved.cardId)}
 const skill=pattern?tiqSkills.find(item=>item.drill.id===pattern.id):answers&&[...tiqSkills].sort((a,b)=>
  answers[a.id]-answers[b.id]||count(a.drill.id)-count(b.drill.id))[0]
 if(!skill)return
 return {id:skill.drill.id,reason:pattern?'Match form · Last 28 days':'Self-rated TiQ · '+skill.skill,
  context:pattern?.reason??'',target:skill.target,completed:count(skill.drill.id)}
}

export function recordOf(matches:Match[]){
 const wins=matches.filter(row=>row.outcome==='Won').length
 return wins+'W · '+(matches.length-wins)+'L'
}

export function matchPatterns(matches:Match[]){
 const played=matches.flatMap(row=>{
  const winner=inferTiqBestOfThreeWinner(row.score)
  if(!winner)return []
  const sets=parseTennisScoreSets(row.score)
  if(sets.length!==2&&sets.length!==3)return []
  const won=row.outcome==='Won'
  // Some logs put the winner first. Relate the opening set to the recorded outcome.
  const firstWinner=sets[0].sideAGames>sets[0].sideBGames?'A':'B'
  return [{won,started:(firstWinner===winner)===won,decider:sets.length===3}]
 })
 const starts=played.filter(p=>p.started).length
 const thirds=played.filter(p=>p.decider)
 const closed=thirds.filter(p=>p.won).length
 const focus=thirds.length>=2&&thirds.length-closed>=2&&closed*2<thirds.length?'points':
  played.length>=3&&starts*2<played.length?'rally':undefined
 const skill=tiqSkills.find(s=>s.id===focus)
 const suggestion=skill?{...skill.drill,reason:focus==='points'?'You lost '+(thirds.length-closed)+' deciders. Practice closing out tight games.':'You dropped '+(played.length-starts)+' opening sets. Build rhythm before your next match.'}:null
 const formats=(['singles','doubles'] as const).flatMap(format=>{
  const rows=matches.filter(row=>row.format===format)
  return rows.length?[{format,record:recordOf(rows)}]:[]
 })
 return {formats,scored:played.length,starts,deciders:thirds.length,closed,suggestion}
}

export function periodTotals(dates:{day:string;seconds:number}[],matches:Match[],from:string,to:string){
 const sessions=dates.filter(row=>row.day>=from&&row.day<=to)
 const log=matches.filter(row=>row.match_date>=from&&row.match_date<=to)
 return {sessions:sessions.length,minutes:Math.round(sessions.reduce((n,x)=>n+x.seconds,0)/60),
  matches:log.length,record:recordOf(log),days:new Set([...sessions.map(s=>s.day),...log.map(m=>m.match_date)]).size}
}

export function monthBests(sessions:{day:string;seconds:number}[],matches:Match[],today:string){
 const start=today.slice(0,8)+'01'
 const inMonth=(day:string)=>day>=start&&day<=today
 const days=new Set(matches.filter(m=>inMonth(m.match_date)).map(m=>m.match_date))
 let longest=0
 for(const session of sessions){
  if(!inMonth(session.day))continue
  days.add(session.day)
  longest=Math.max(longest,session.seconds)
 }
 let streak=0,best=0,previous=0
 for(const day of [...days].sort()){
  const utc=Date.parse(day)
  streak=utc-previous===86400000?streak+1:1
  previous=utc
  best=Math.max(streak,best)
 }
 return {streak:best,longestSeconds:longest}
}

export function monthlyMilestones(dates:{day:string;seconds:number}[],matches:Match[],today:string,cutoff:string){
 const start=today.slice(0,8)+'01'
 const previousEnd=new Date(Date.parse(start)-86400000).toISOString().slice(0,10)
 const previousStart=previousEnd.slice(0,8)+'01'
 const previous=periodTotals(dates,matches,previousStart,previousEnd).days
 const days=periodTotals(dates,matches,start,today).days
 const wins=matches.filter(m=>m.match_date>=start&&m.match_date<=today&&m.outcome==='Won').length
 const {streak}=monthBests(dates,matches,today)
 const compare=cutoff<previousStart&&previous>0
 return [
  {id:'consistency',name:'On a Roll',count:streak,target:3,detail:'Play or train three days in a row.'},
  {id:'improvement',name:'Raise the Bar',count:days,target:compare?previous+1:0,
   detail:compare?'Beat last month’s '+previous+' active day'+(previous===1?'':'s')+'.':cutoff>=previousStart?'Last month’s history is incomplete.':'Log a full month of activity to set a baseline.'},
  {id:'performance',name:'Triple Win',count:wins,target:3,detail:'Log three match wins this month.'}
 ] as const
}

export function remainingActiveDays(today:string,playedToday:boolean){
 const end=new Date(Date.parse(today))
 end.setUTCMonth(end.getUTCMonth()+1,0)
 return end.getUTCDate()-Number(today.slice(-2))+(playedToday?0:1)
}

export function activeDayChallenge(today:string,days:number,playedToday:boolean,previous:number|null){
 const left=remainingActiveDays(today,playedToday)
 if(left<=0)return null
 const beat=previous&&previous>=days&&previous+1<=days+left?previous+1:0
 const target=beat||days+Math.min(left,days?2:4)
 const more=target-days
 return {target,reason:beat?'Beat last month’s '+previous+' active day'+(previous===1?'':'s')+'.':
  days?'Play or train on '+more+' more day'+(more===1?'':'s')+' this month.':
  'Start with '+target+' active day'+(target===1?'':'s')+' this month.'}
}
