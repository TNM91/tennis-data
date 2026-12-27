import {fixtureId} from './team-fixtures-contract'
import {readTeamCourtScore,readTeamCourtTally} from './team-results-contract'

export const phases={ready:'Ready',warming:'Warming up',playing:'Playing',finished:'Finished'} as const
export type Phase=keyof typeof phases
export const boardHeader='X-TenAceIQ-Match-Day'
export const disruptions={weather:'Weather delay',postponed:'Match postponed',resume:'Play resumed',venue:'Venue changed',time:'New start time'} as const
export type DayUpdate={reason:keyof typeof disruptions;venue?:string;time?:string}
export const scoreCorrections={
 winner:{label:'Winner',tip:'Check who won. If the scores are reversed, swap sides.'},
 games:{label:'Set score',tip:'Check the games in each set. Enter our team’s score first.'},
 sets:{label:'Missing set',tip:'Check for a missing set and enter all sets in order.'},
 tiebreak:{label:'Tiebreak',tip:'Check the tiebreak score and who won it.'},
} as const
export type ScoreCorrection=keyof typeof scoreCorrections
export function isScoreCorrection(value:unknown):value is ScoreCorrection{
 return typeof value==='string'&&Object.hasOwn(scoreCorrections,value)
}
export type BoardAction=
 |{kind:'report';court:number;expected:string|null;score:string;won?:boolean;prior:string|null}
 |{kind:'approve'|'ack';court:number;expected:string}
 |{kind:'returnScore';court:number;expected:string;reason?:ScoreCorrection}
 |{kind:'assign';court:number;expected:string|null;number:number|null}
 |{kind:'games';court:number;expected:string|null;score:string;prior:string|null}
 |{kind:'announce';court:0;expected:string|null;update:DayUpdate}
export type DayBoard={
 reports:{court:number;stamp:string;player:string;score:string;won:boolean;returned:boolean;reason?:ScoreCorrection}[]
 locations:{court:number;stamp:string;number:number|null}[]
 games:{court:number;stamp:string;score:string}[]
 notice:(DayUpdate & {stamp:string;mine:boolean;seen?:string[];paused?:'weather'|'postponed'})|null
 late?:string[]
 decisions:number[]
}
export type DayAction={kind:'read'}|{kind:'post';scores:string[]}|
 BoardAction|
 {kind:'stage';court:number;expected:string|null;phase:Phase;score?:string;won?:boolean}|
 {kind:'withdraw'|'return'|'accept'|'decline'|'offer'|'cancel'|'invite'|'available'|'unavailable'|'retract';court:number;expected:string|null;player:string;reserve?:string}
export type MatchDay={
 captain:boolean;draft:boolean
 board?:DayBoard
 invitations?:{player:string;reserve?:string|null;stamp:string;state:'waiting'|'available'|'unavailable';mine:boolean;name:string|null}[]
 progress:{court:number;stamp:string;phase:Phase;score:string|null;won:boolean|null}[]
 requests:{player:string;stamp:string;pending:boolean;offered:boolean|null;name:string|null}[]
 reserves:{id:string;name:string}[]
}

// A completed set may precede the set in play. Two set wins require a final.
function liveGames(value:string){
 if(!/^[0-7]-[0-7](?:, [0-7]-[0-7]){0,2}$/.test(value))return false
 const sets=value.split(', ')
 let ours=0,theirs=0
 return sets.every((set,i)=>{
  const [us,them]=set.split('-').map(Number)
  const high=Math.max(us,them),low=Math.min(us,them)
  if(high===7&&low!==5&&low!==6)return false
  if(high===7||high===6&&low<=4)return (us>them?++ours:++theirs)<2
  return i===sets.length-1
 })
}

export function dayAction(input:unknown):DayAction|null{
 if(!input||typeof input!=='object')return null
 const {kind,court,expected,phase,score,scores,player,reserve}=input as Record<string,unknown>
 if(kind==='read')return {kind}
 if(kind==='post'){
  const tally=readTeamCourtTally(scores)
  return tally?{kind,scores:tally.courtScores}:null
 }
 if(typeof court!=='number'||!Number.isInteger(court)||court<0||court>30||expected!==null&&!fixtureId(expected))return null
 const {number,prior,update}=input as Record<string,unknown>
 if(kind==='ack')return court===0&&expected?{kind,court,expected}:null
 if(kind==='announce'){
  if(court!==0||!update||typeof update!=='object')return null
  const {reason,venue,time}=update as Record<string,unknown>
  if(reason==='weather'||reason==='postponed'||reason==='resume')return {kind,court,expected,update:{reason}}
  if(reason==='time'&&typeof time==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))return {kind,court,expected,update:{reason,time}}
  if(reason==='venue'&&typeof venue==='string'&&venue.trim().length>=2&&venue.length<=120&&!/[\p{Cc}\p{Cf}]/u.test(venue))return {kind,court,expected,update:{reason,venue:venue.trim()}}
  return null
 }
 if(court===0)return null
 if(kind==='assign')return number===null||typeof number==='number'&&Number.isInteger(number)&&number>=1&&number<=999?{kind,court,expected,number}:null
 if(kind==='returnScore'){
  const {reason}=input as Record<string,unknown>
  if(!expected)return null
  if(reason===undefined)return {kind,court,expected} // Older captains can still return a score.
  return isScoreCorrection(reason)?{kind,court,expected,reason}:null
 }
 if(kind==='approve')return expected?{kind,court,expected}:null
 if(kind==='report'||kind==='games'){
  if(prior!==null&&!fixtureId(prior))return null
  if(kind==='games'){
   if(typeof score!=='string'||score.length>32)return null
   const normalized=score.trim().replace(/–/g,'-').replace(/[,\s]+/g,', ')
   return liveGames(normalized)?{kind,court,expected,score:normalized,prior}:null
  }
  const result=readTeamCourtScore(score)
  return result&&!result.defaulted?{kind,court,expected,score:result.score,won:result.won,prior}:null
 }
 if(kind==='stage'){
  if(phase==='ready'||phase==='warming'||phase==='playing')return {kind,court,expected,phase}
  const result=readTeamCourtScore(score)
  return phase==='finished'&&result?{kind,court,expected,phase,score:result.score,won:result.won}:null
 }
 if(!fixtureId(player))return null
 if(kind==='withdraw')return expected===null?{kind,court,expected,player}:null
 if(kind==='invite'&&expected===null&&fixtureId(reserve)&&reserve!==player)return {kind,court,expected,player,reserve}
 if(!expected)return null
 if(kind==='available'||kind==='unavailable'||kind==='retract')return {kind,court,expected,player}
 if(kind==='offer'&&fixtureId(reserve))return {kind,court,expected,player,reserve}
 if(kind==='return'||kind==='cancel'||kind==='accept'||kind==='decline')return {kind,court,expected,player}
 return null
}

export function dayTotals(day:MatchDay,count:number){
 const scores=Array.from({length:count},(_,i)=>day.progress.find(p=>p.court===i+1&&p.phase==='finished'))
 const won=scores.filter(p=>p?.won===true).length,lost=scores.filter(p=>p?.won===false).length
 return {won,lost,remaining:count-won-lost,scores:scores.map(p=>p?.score??'')}
}

// Use the order of approved results. Court order is not the order of play.
export function clinchingCourt(day:MatchDay,count:number){
 const threshold=Math.floor(count/2)+1
 let ours=0,theirs=0
 const order=day.board?.decisions??[]
 if(order.length!==day.progress.filter(p=>p.phase==='finished').length)return
 for(const court of order){
  const result=day.progress.find(p=>p.court===court)
  if(result?.won===true&&++ours===threshold)return {court,ours:true}
  if(result?.won===false&&++theirs===threshold)return {court,ours:false}
 }
}
