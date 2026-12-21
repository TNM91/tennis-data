import {fixtureId,readTeamNextMatchChange,type ReviewedNextMatch} from './team-fixtures-contract'
import {isTeamMatchChoice,type TeamMatchChoice} from './team-match-replies-contract'

export type LineupWatch={hours:number;needed:number;stamp:string|null}
export function validLineupWatch(raw:unknown,empty=false):raw is LineupWatch{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return false
 const {hours,needed,stamp}=raw as LineupWatch
 return Object.keys(raw).length===3&&[0,24,48,72].includes(hours)&&Number.isInteger(needed)&&
  (needed>=1&&needed<=60||empty&&needed===0&&hours===0&&stamp===null)&&(stamp===null||fixtureId(stamp))
}

export type SeasonChange={kind:'list'}|{kind:'publish';matches:ReviewedNextMatch[]}|{kind:'reply';id:string;choice:TeamMatchChoice}|{kind:'cancel';id:string}|{kind:'activate';id:string;expected:string|null}
export type SeasonRow={id:string;match:ReviewedNextMatch;choice:TeamMatchChoice|null;counts:number[]|null}
function matchOf(nextMatch:unknown){
 return readTeamNextMatchChange({revision:'00000000-0000-4000-8000-000000000001',expected:null,nextMatch})?.nextMatch
}
export function seasonChange(input:unknown):SeasonChange|null{
 if(!input||typeof input!=='object'||Array.isArray(input))return null
 const {kind,id,expected,choice,matches}=input as Record<string,unknown>
 const size=Object.keys(input).length
 if(kind==='list'&&size===1)return {kind}
 if(kind==='publish'&&size===2&&Array.isArray(matches)&&matches.length&&matches.length<=52){
  const rows:ReviewedNextMatch[]=[]
  for(const item of matches){
   const match=matchOf(item)
   if(!match||match.date<=(rows.at(-1)?.date??''))return null
   rows.push(match)
  }
  return {kind,matches:rows}
 }
 if(!fixtureId(id))return null
 if(kind==='reply'&&size===3&&isTeamMatchChoice(choice))return {kind,id,choice}
 if(kind==='cancel'&&size===2)return {kind,id}
 if(kind==='activate'&&size===3&&(expected===null||fixtureId(expected)))return {kind,id,expected}
 return null
}
export function seasonRows(value:unknown):SeasonRow[]{
 const error=new Error('Season unavailable.')
 if(!Array.isArray(value)||value.length>54)throw error
 return value.map(row=>{
  const match=matchOf(row?.match)
  if(!match||!fixtureId(row.id)||(row.choice!==null&&!isTeamMatchChoice(row.choice))||
   (row.counts!==null&&(!Array.isArray(row.counts)||row.counts.length!==3||!row.counts.every((n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0))))throw error
  return {match,id:row.id,choice:row.choice,counts:row.counts}
 })
}