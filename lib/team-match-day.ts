import {fixtureId} from './team-fixtures-contract'
import {readTeamCourtScore,readTeamCourtTally} from './team-results-contract'

export const phases={ready:'Ready',warming:'Warming up',playing:'Playing',finished:'Finished'} as const
export type Phase=keyof typeof phases
export type DayAction={kind:'read'}|{kind:'post';scores:string[]}|
 {kind:'stage';court:number;expected:string|null;phase:Phase;score?:string;won?:boolean}|
 {kind:'withdraw'|'return'|'accept'|'decline'|'offer'|'cancel'|'invite'|'available'|'unavailable'|'retract';court:number;expected:string|null;player:string;reserve?:string}
export type MatchDay={
 captain:boolean;draft:boolean
 invitations?:{player:string;reserve?:string|null;stamp:string;state:'waiting'|'available'|'unavailable';mine:boolean;name:string|null}[]
 progress:{court:number;stamp:string;phase:Phase;score:string|null;won:boolean|null}[]
 requests:{player:string;stamp:string;pending:boolean;offered:boolean|null;name:string|null}[]
 reserves:{id:string;name:string}[]
}
export function dayAction(input:unknown):DayAction|null{
 if(!input||typeof input!=='object')return null
 const {kind,court,expected,phase,score,scores,player,reserve}=input as Record<string,unknown>
 if(kind==='read')return {kind}
 if(kind==='post'){
  const tally=readTeamCourtTally(scores)
  return tally?{kind,scores:tally.courtScores}:null
 }
 if(typeof court!=='number'||!Number.isInteger(court)||court<1||court>30||expected!==null&&!fixtureId(expected))return null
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
